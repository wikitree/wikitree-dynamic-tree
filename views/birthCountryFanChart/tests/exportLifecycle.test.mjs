import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
globalThis.View = class {};
await import("../BirthCountryFanChartView.js");

function harness(t) {
    const saved = Object.fromEntries(
        ["URL", "Image", "document", "setTimeout"].map((name) => [name, globalThis[name]])
    );
    t.after(() => Object.assign(globalThis, saved));
    const decodes = [];
    const downloads = [];
    const buttons = [{ dataset: { export: "png" }, disabled: false }];
    const status = { hidden: true, textContent: "" };
    const menu = { open: true };
    const chart = {
        cloneNode: () => ({
            querySelector: () => ({ removeAttribute() {} }),
            querySelectorAll: () => [],
            innerHTML: "<g/>",
        }),
    };
    const years = { hidden: false, textContent: "1900–1950" };
    const profileTitle = { textContent: "Example" };
    const profileMeta = { textContent: "Example profile" };
    const container = {
        querySelector(selector) {
            return {
                "#bcfc-svg": chart,
                "#bcfc-export-status": status,
                "#bcfc-export-menu": menu,
                "#bcfc-profile-years": years,
                "#bcfc-profile-title": profileTitle,
                "#bcfc-profile-meta": profileMeta,
            }[selector];
        },
        querySelectorAll(selector) {
            if (selector === "[data-export]") return buttons;
            if (selector === "[data-country-toggle]") return [];
            return [];
        },
    };
    globalThis.URL = { createObjectURL: () => "blob:1", revokeObjectURL() {} };
    globalThis.setTimeout = () => 0;
    globalThis.Image = class Image {
        set src(value) {
            this.value = value;
        }
        decode() {
            return new Promise((resolve, reject) => decodes.push({ resolve, reject }));
        }
    };
    globalThis.document = {
        createElement(tag) {
            if (tag === "canvas")
                return {
                    width: 0,
                    height: 0,
                    getContext: () => ({ drawImage() {} }),
                    toBlob: (cb) => cb(new Blob([], { type: "image/png" })),
                };
            if (tag === "a")
                return {
                    click() {
                        downloads.push(this.download);
                    },
                    remove() {},
                };
        },
        body: { append() {} },
    };
    const view = new BirthCountryFanChartView();
    view.container = container;
    view.model = {};
    view.requestSerial = 1;
    view.settings = { group: "country", generations: 5, names: "full", patterns: false };
    view.overallMix = {};
    view.hiddenCountries = new Set();
    view.slots = new Map();
    view.rootId = 1;
    view._personById = () => ({ Name: "Example-1" });
    view._countryFill = () => "#fff";
    return { view, decodes, downloads, buttons, status };
}

test("stale PNG export cannot download after request invalidation", async (t) => {
    const h = harness(t);
    const pending = h.view._exportChart("png");
    h.view.requestSerial++;
    h.decodes[0].resolve();
    await pending;
    assert.deepEqual(h.downloads, []);
    assert.equal(h.view.isExporting, true);
});

test("stale completion cannot clear a newer export busy state", async (t) => {
    const h = harness(t);
    const pending = h.view._exportChart("png");
    h.view.requestSerial++;
    h.view.isExporting = false;
    const newer = h.view._exportChart("png");
    h.decodes[0].resolve();
    await pending;
    assert.equal(h.view.isExporting, true);
    assert.equal(h.buttons[0].disabled, true);
    assert.deepEqual(h.downloads, []);
    h.decodes[1].resolve();
    await newer;
    assert.equal(h.view.isExporting, false);
    assert.equal(h.buttons[0].disabled, false);
    assert.deepEqual(h.downloads, ["Example-1-birth-country-5gen.png"]);
});

test("PNG download keeps the settings captured before asynchronous conversion", async (t) => {
    const h = harness(t);
    const pending = h.view._exportChart("png");
    h.view.settings.group = "region";
    h.decodes[0].resolve();
    await pending;
    assert.deepEqual(h.downloads, ["Example-1-birth-country-5gen.png"]);
    assert.equal(h.buttons[0].disabled, false);
});

test("failed PNG conversion reports the error and unlocks export controls", async (t) => {
    const h = harness(t);
    const pending = h.view._exportChart("png");
    h.decodes[0].reject(new Error("Decode failed"));
    await pending;
    assert.match(h.status.textContent, /Could not export: Decode failed/);
    assert.equal(h.view.isExporting, false);
    assert.equal(h.buttons[0].disabled, false);
    assert.deepEqual(h.downloads, []);
});

test("focused export and branch heading respect the label mode", async (t) => {
    const { view } = harness(t);
    const node = { slot: 2, person: { Id: -1, BirthNamePrivate: "Fictional Parent", LastNameAtBirth: "Parent" } };
    view.focusSlot = 2;
    view.slots.set(2, node);
    view.model.branchMix = () => ({});
    let image;
    globalThis.URL.createObjectURL = (blob) => {
        image = blob;
        return "blob:2";
    };
    for (const [mode, expected] of [
        ["off", "Ancestor #2"],
        ["surname", "Parent"],
        ["full", "Fictional Parent"],
    ]) {
        view.settings.names = mode;
        assert.equal(view._branchName(node), expected);
        await view._exportChart("svg");
        const svg = await image.text();
        assert.ok(svg.includes("Branch: " + expected));
        if (mode !== "full") assert.ok(!svg.includes("Fictional"));
        if (mode === "off") assert.ok(!svg.includes("Parent"));
    }
});

test("restricted modes remove root identifiers, life dates and identifying filenames from downloads", async (t) => {
    const h = harness(t);
    h.view._personById = () => ({
        Name: "Sample-999",
        BirthName: "Fictional Sample",
        LastNameAtBirth: "Sample",
        BirthDate: "1912-12-12",
        DeathDate: "1998-11-01",
    });
    let image;
    globalThis.URL.createObjectURL = (blob) => {
        image = blob;
        return "blob:3";
    };
    for (const mode of ["off", "surname"]) {
        h.view.settings.names = mode;
        await h.view._exportChart("svg");
        const svg = await image.text();
        assert.doesNotMatch(svg, /Fictional|Sample-999|1912|1998/);
        if (mode === "off") assert.doesNotMatch(svg, /Sample/);
        else assert.ok(svg.includes("Sample"));
        assert.equal(h.downloads.at(-1), "ancestry-birth-country-5gen.svg");
        const pending = h.view._exportChart("png");
        assert.doesNotMatch(await image.text(), /Fictional|Sample-999|1912|1998/);
        h.decodes.at(-1).resolve();
        await pending;
        assert.equal(h.downloads.at(-1), "ancestry-birth-country-5gen.png");
    }
});
