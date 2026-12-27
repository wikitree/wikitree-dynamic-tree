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
