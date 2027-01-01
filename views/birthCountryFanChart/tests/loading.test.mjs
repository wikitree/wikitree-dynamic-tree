import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { API_PROFILE_LIMIT, COUNTRIES } from "../countryModel.js";

globalThis.window = globalThis;
globalThis.View = class {};
await import("../BirthCountryFanChartView.js");

function viewAt(depth) {
    const view = new BirthCountryFanChartView();
    const elements = new Map();
    const classes = new Set();
    view.app = {
        classList: {
            toggle(name, enabled) {
                if (enabled) classes.add(name);
                else classes.delete(name);
            },
        },
    };
    view.container = {
        querySelector(selector) {
            if (!elements.has(selector)) elements.set(selector, { replaceChildren() {} });
            return elements.get(selector);
        },
    };
    view.settings = { generations: depth };
    view.countries = [...COUNTRIES];
    view.personId = 1;
    view.requestSerial = 0;
    view._hideTooltip = () => {};
    view._applyView = () => {};
    view._updateMixPanel = () => {};
    view._renderToolsPanels = () => {};
    view._rebuildModel = () => {};
    view._renderChart = () => {};
    view._setLoading = () => {};
    return { view, elements, classes };
}

test("fresh settings load five generations by default", () => {
    globalThis.localStorage = { getItem: () => null };
    const settings = new BirthCountryFanChartView()._loadSettings({});
    assert.equal(settings.generations, 5);
    assert.equal(2 ** (settings.generations + 1) - 1, 63);
    assert.ok(2 ** (settings.generations + 1) - 2 <= API_PROFILE_LIMIT);
});

test("solid colours are the default and URL choices override saved flags", () => {
    const view = new BirthCountryFanChartView();
    globalThis.localStorage = { getItem: () => null };
    assert.equal(view._loadSettings({}).flags, false);
    assert.equal(view._loadSettings({ flags: "1" }).flags, true);
    globalThis.localStorage = { getItem: () => JSON.stringify({ flags: true }) };
    assert.equal(view._loadSettings({}).flags, true);
    assert.equal(view._loadSettings({ flags: "0" }).flags, false);
    view.settings = view._loadSettings({ group: "region" });
    assert.equal(view._flagsActive(), false);
});

test("saved depth and shared URL depth remain selected instead of being silently reduced", () => {
    globalThis.localStorage = { getItem: () => JSON.stringify({ generations: 7 }) };
    const view = new BirthCountryFanChartView();
    assert.equal(view._loadSettings({}).generations, 7);
    assert.equal(view._loadSettings({ generations: "8" }).generations, 8);
});

test("depths four through eight automatically load in a single ancestor request", async () => {
    const requests = [];
    globalThis.WikiTreeAPI = {
        getPeople: async (_app, _key, _fields, options) => {
            requests.push(options.ancestors);
            assert.equal(options.limit, API_PROFILE_LIMIT);
            assert.equal(options.start, 0);
            return ["", { 1: { Id: 1 } }, fixture];
        },
    };
    for (const depth of [4, 5, 6, 7, 8]) {
        const { view, classes } = viewAt(depth);
        await view._loadData();
        assert.ok(!classes.has("bcfc-awaiting-load"));
        assert.equal(view.peopleById[1].Name, "Root-1");
    }
    assert.deepEqual(requests, [4, 5, 6, 7, 8]);
});

test("larger trees load automatically and fetch additional pages only when required", async () => {
    const requests = [];
    globalThis.WikiTreeAPI = {
        getPeople: async (_app, _key, _fields, options) => {
            requests.push([options.ancestors, options.start]);
            return [options.start ? "" : "Maximum number of profiles reached", { 1: { Id: 1 } }, fixture];
        },
    };
    for (const depth of [9, 10]) {
        const { view, elements } = viewAt(depth);
        await view._loadData();
        assert.equal(elements.has("#bcfc-load-prompt"), false);
        assert.equal(view.peopleById[1].Name, "Root-1");
    }
    assert.deepEqual(requests, [
        [9, 0],
        [9, API_PROFILE_LIMIT],
        [10, 0],
        [10, API_PROFILE_LIMIT],
    ]);
});

test("the deepest loaded tree is reused for smaller depths and returning to a cached larger depth", async () => {
    const requests = [];
    globalThis.WikiTreeAPI = {
        getPeople: async (_app, _key, _fields, options) => {
            requests.push(options.ancestors);
            return ["", { 1: { Id: 1 } }, fixture];
        },
    };
    const { view, classes } = viewAt(8);
    await view._loadData();
    const people = view.peopleById;
    for (const depth of [4, 5, 7, 8]) {
        view.settings.generations = depth;
        await view._loadData();
        assert.equal(view.peopleById, people);
    }
    assert.deepEqual(requests, [8]);
    view.settings.generations = 10;
    await view._loadData();
    for (const depth of [4, 9, 10]) {
        view.settings.generations = depth;
        await view._loadData();
        assert.ok(!classes.has("bcfc-awaiting-load"));
    }
    assert.deepEqual(requests, [8, 10]);
    assert.equal(view.loadedAncestors.depth, 10);
});

test("failed expansions retain the last complete cached tree", async () => {
    let calls = 0;
    globalThis.WikiTreeAPI = {
        getPeople: async () => {
            if (++calls > 1) throw new Error("offline");
            return ["", { 1: { Id: 1 } }, fixture];
        },
    };
    const { view } = viewAt(8);
    await view._loadData();
    view.settings.generations = 10;
    await view._loadData();
    view.settings.generations = 8;
    await view._loadData();
    assert.equal(calls, 2);
    assert.equal(view.peopleById[1].Name, "Root-1");
    assert.equal(view.loadedAncestors.depth, 8);
});

test("changing depth ignores an older response that finishes last", async () => {
    let resolve;
    globalThis.WikiTreeAPI = {
        getPeople: async (_app, _key, _fields, options) =>
            options.ancestors === 8
                ? new Promise((r) => {
                      resolve = r;
                  })
                : ["", { 1: { Id: 1 } }, fixture],
    };
    const { view } = viewAt(8);
    const pending = view._loadData();
    view.settings.generations = 10;
    await view._loadData();
    resolve(["", { 1: { Id: 1 } }, {}]);
    await pending;
    assert.equal(view.peopleById[1].Name, "Root-1");
    assert.equal(view.loadedAncestors.depth, 10);
});

test("settings keep optional nine and ten generations without changing the default", () => {
    globalThis.localStorage = { getItem: () => null };
    const view = new BirthCountryFanChartView();
    assert.equal(view._loadSettings({ generations: "10" }).generations, 10);
    assert.equal(view._loadSettings({ generations: "100" }).generations, 10);
    assert.equal(view._loadSettings({}).generations, 5);
});

test("closing the view releases its ancestor cache", async () => {
    globalThis.WikiTreeAPI = { getPeople: async () => ["", { 1: { Id: 1 } }, fixture] };
    const { view } = viewAt(8);
    await view._loadData();
    assert.ok(view.loadedAncestors);
    const originalDocument = globalThis.document;
    globalThis.document = { body: { classList: { remove() {} } } };
    view.container.classList = { remove() {} };
    view.app.remove = () => {};
    try {
        view.close();
    } finally {
        globalThis.document = originalDocument;
    }
    assert.equal(view.loadedAncestors, null);
    assert.equal(Object.keys(view.peopleById).length, 0);
    assert.equal(view.slots.size, 0);
});

test("link explicitly preserves off values over the recipient's saved options", (t) => {
    const original = { location: globalThis.location, history: globalThis.history, storage: globalThis.localStorage };
    t.after(() =>
        Object.assign(globalThis, {
            location: original.location,
            history: original.history,
            localStorage: original.storage,
        })
    );
    globalThis.location = { pathname: "/", search: "", hash: "#name=Example-1&view=fanChartBirthCountry&patterns=1" };
    globalThis.history = {
        replaceState: (_a, _b, url) => {
            location.hash = url.slice(url.indexOf("#"));
        },
    };
    globalThis.localStorage = {
        getItem: () => JSON.stringify({ patterns: true, flags: true, infer: true, inferUK: true }),
    };
    const view = new BirthCountryFanChartView();
    view.settings = {
        generations: 5,
        group: "region",
        names: "off",
        patterns: false,
        flags: false,
        infer: false,
        inferUK: false,
    };
    view._syncUrlParams();
    const params = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    assert.equal(params.name, "Example-1");
    for (const field of ["patterns", "flags", "infer", "inferUK"]) assert.equal(params[field], "0", field);
    assert.deepEqual(view._loadSettings(params), view.settings);
    assert.equal(view._loadSettings({ ...params, inferUK: "1" }).inferUK, true);
    globalThis.localStorage = { getItem: () => null };
    assert.equal(view._loadSettings({}).inferUK, false);
});

test("failed expansions keep model, focus and depth until retry succeeds", async () => {
    let calls = 0;
    globalThis.WikiTreeAPI = {
        getPeople: async () => {
            if (++calls === 2) throw Error("connection interrupted");
            return ["", { 1: { Id: 1 } }, fixture];
        },
    };
    const { view, elements } = viewAt(5);
    const updates = [];
    view._setLoading = (loading, message, error) => updates.push({ loading, message, error });
    view._rebuildModel = (model) => {
        view.model = model;
        view.slots = model.slots;
    };
    let saves = 0;
    view._saveSettings = () => saves++;
    await view._loadData();
    const first = view.model;
    view.focusSlot = 2;
    await view._loadData(7);
    assert.equal(view.model, first);
    assert.equal(view.focusSlot, 2);
    assert.equal(view.settings.generations, 5);
    assert.equal(elements.get("#bcfc-generations").value, "5");
    assert.equal(view.retryDepth, 7);
    assert.equal(saves, 0);
    assert.match(updates.at(-1).message, /Still showing 5 generations/);
    await view._loadData(view.retryDepth);
    assert.equal(view.model.generations, 7);
    assert.equal(view.focusSlot, null);
    assert.equal(view.retryDepth, null);
    assert.equal(saves, 1);
});

test("unavailable initial profile has no data panels until a successful retry", async (t) => {
    let fail = true;
    globalThis.WikiTreeAPI = { getPeople: async () => ["", { 1: { Id: 1 } }, fail ? {} : fixture] };
    const { view } = viewAt(5);
    const oldDocument = globalThis.document;
    t.after(() => {
        globalThis.document = oldDocument;
    });
    globalThis.document = { activeElement: null };
    delete view._setLoading;
    view.model = null;
    view.container.querySelectorAll = () => [];
    view.container.querySelector("#bcfc-status").classList = { toggle() {} };
    view._rebuildModel = (model) => {
        view.model = model;
        view.slots = model.slots;
    };
    await view._loadData();
    assert.equal(view.model, null);
    assert.equal(view.container.querySelector(".bcfc-results").hidden, true);
    assert.equal(view.container.querySelector("#bcfc-retry").hidden, false);
    assert.equal(view.container.querySelector("#bcfc-present").disabled, true);
    assert.equal(view.retryDepth, 5);
    fail = false;
    await view._loadData(view.retryDepth);
    assert.equal(view.container.querySelector(".bcfc-results").hidden, false);
    assert.equal(view.container.querySelector("#bcfc-retry").hidden, true);
    assert.equal(view.container.querySelector("#bcfc-present").disabled, false);
    assert.equal(view.model.generations, 5);
    assert.equal(view.retryDepth, null);
});

test("delegated chart interaction respects browser shortcuts and ignores empty slots", (t) => {
    const { view } = viewAt(5);
    view.events = new AbortController();
    t.after(() => view.events.abort());
    const handlers = new Map();
    view.container.querySelector("#bcfc-chart").addEventListener = (event, fn) => handlers.set(event, fn);
    view.slots = new Map([
        [2, { slot: 2, person: fixture[2] }],
        [3, { slot: 3, person: null }],
    ]);
    view.suppressClicksUntil = 0;
    view.isFocusing = true;
    const focused = [];
    view._focusBranch = (slot) => focused.push(slot);
    view._bindChartInteractions();
    assert.equal(handlers.size, 7);
    const event = (slot, props = {}) => ({
        target: { closest: () => ({ dataset: { slot } }) },
        key: "f",
        preventDefault() {
            this.prevented = true;
        },
        ...props,
    });
    for (const field of ["ctrlKey", "metaKey", "altKey", "shiftKey", "isComposing"]) {
        const e = event(2, { [field]: true });
        handlers.get("keydown")(e);
        assert.equal(e.prevented, undefined);
    }
    handlers.get("click")(event(3));
    handlers.get("keydown")(event(3));
    assert.deepEqual(focused, []);
    handlers.get("keydown")(event(2));
    handlers.get("click")(event(2));
    assert.deepEqual(focused, [2, 2]);
});
