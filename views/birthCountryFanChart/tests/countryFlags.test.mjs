import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { countries as catalogue } from "../../oneNameTrees/location_data.js";
import { GEOGRAPHIC_REGIONS } from "../geographyData.js";
import { buildCountryModel, normaliseCountry } from "../countryModel.js";
import { flagCountry, flagDefinition, flagImage, loadFlags, sectorFlag } from "../countryFlags.js";

test("flags use only bundled assets, deduplicate countries and leave unknowns unassigned", async (t) => {
    const requested = [];
    t.mock.method(globalThis, "fetch", async (url) => {
        assert.equal(url.protocol, "file:");
        requested.push(url.pathname.split("/").pop());
        return { ok: true, text: () => readFile(url, "utf8") };
    });
    const countries = ["Scotland", "Scotland", "England", "Ireland", "Wales", "Unknown", "Other"];
    assert.equal(await loadFlags(countries), true);
    assert.equal(await loadFlags(countries), false);
    assert.deepEqual(requested, ["gb-sct.svg", "gb-eng.svg", "ie.svg", "gb-wls.svg"]);
    assert.equal(flagImage("Unknown"), undefined);
    assert.equal(flagDefinition("Other"), "");
    assert.match(flagDefinition("Scotland"), /data:image\/svg\+xml;base64,/);
    for (const angle of [90, 45, 180 / 256, 180 / 1024]) {
        const pattern = sectorFlag("Ireland", 42, 800, 790, 456, 600, 180, 180 + angle);
        assert.match(pattern, /href="#bcfc-flag-ie"/);
        assert.doesNotMatch(pattern, /NaN|Infinity/);
    }
});

test("flag mode keeps a single solid Irish share and a matching colour key", async (t) => {
    globalThis.window = globalThis;
    globalThis.View = class {};
    await import("../BirthCountryFanChartView.js");
    t.mock.method(globalThis, "fetch", async (url) => ({ ok: true, text: () => readFile(url, "utf8") }));
    await loadFlags(["Ireland"]);
    const view = new BirthCountryFanChartView();
    view.settings = { flags: true, group: "country", patterns: false };
    view.countries = ["Scotland", "Ireland", "England"];
    view.hiddenCountries = new Set();
    view.slots = new Map([[1, { displayGroup: "Ireland" }]]);
    const panels = new Map();
    view.container = {
        querySelector(selector) {
            if (!panels.has(selector)) panels.set(selector, { querySelector: () => ({}), setAttribute() {} });
            return panels.get(selector);
        },
    };
    view._renderCountryPanels();
    const bar = panels.get(".bcfc-mix-bar").innerHTML;
    const key = panels.get(".bcfc-mix-rows").innerHTML;
    assert.match(panels.get(".bcfc-legend-items").innerHTML, /data:image\/svg/);
    assert.equal(bar.match(/data-bar-country="Ireland"/g).length, 1);
    assert.match(bar, /data-bar-country="Ireland" style="background-color:#169b62;background-image:none/);
    assert.match(key, /background-color:#169b62;background-image:none/);
    assert.doesNotMatch(bar + key, /url\(|gradient\(/);
});

test("every modern country and geographic label resolves to a bundled SVG", async (t) => {
    t.mock.method(globalThis, "fetch", async (url) => {
        assert.equal(url.protocol, "file:");
        return { ok: true, text: () => readFile(url, "utf8") };
    });
    const places = [
        ...catalogue.map(({ name }) => name),
        ...Object.values(GEOGRAPHIC_REGIONS).flatMap(({ countries }) => countries.split("|")),
    ];
    const normalized = places.map((place) => normaliseCountry(place).country);
    await loadFlags(normalized);
    for (const [index, country] of normalized.entries()) {
        assert.ok(flagImage(country), `${places[index]} → ${country}`);
    }
    for (const [name, code] of Object.entries({
        "Brunei": "bn",
        "Micronesia": "fm",
        "Vatican City": "va",
        "United Kingdom": "gb",
        "Saint Helena": "sh",
        "Hong Kong": "hk",
        "Macao": "mo",
        "Svalbard and Jan Mayen Islands": "sj",
        "Åland Islands": "ax",
        "British Virgin Islands": "vg",
        "United States Virgin Islands": "vi",
        "Saint Martin (French Part)": "mf",
        "Sint Maarten (Dutch part)": "sx",
        "Wallis and Futuna Islands": "wf",
        "Falkland Islands (Malvinas)": "fk",
    })) {
        const image = flagImage(normaliseCountry(name).country);
        const svg = Buffer.from(image.split(",")[1], "base64").toString();
        assert.ok(svg.includes(`id="flag-icons-${code}"`), name);
    }
    for (const place of ["Prussia", "Unknown", "Other"]) assert.equal(flagImage(place), undefined);
});

test("UK-only flags preserve unresolved shares and specific branch inferences", () => {
    const model = buildCountryModel({ 1: { Father: 2 }, 2: { BirthLocation: "UK" } }, 1, 1);
    assert.equal(flagCountry(model.slots.get(2)), "UK");
    assert.equal(flagCountry(model.slots.get(3)), "Unknown");
    assert.equal(model.overallMix.Unknown, 1);
    const known = buildCountryModel(
        { 1: { BirthLocation: "Edinburgh, Scotland", Father: 2 }, 2: { BirthLocation: "UK" } },
        1,
        1
    );
    assert.equal(flagCountry(known.slots.get(2)), "Scotland");
    assert.equal(known.overallMix.Scotland, 0.5);
});
