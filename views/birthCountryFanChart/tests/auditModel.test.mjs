import assert from "node:assert/strict";
import test from "node:test";
import { buildCountryModel as build, normaliseCountry as parse, fetchAncestors } from "../countryModel.js";
import { reviewBirthplaces, formatEvidence } from "../chartTools.js";

test("ambiguous suffixes stay reviewable, clear regional context outranks a country-shaped town", () => {
    for (const [place, country] of [
        ["South America", "Unknown"],
        ["North America", "Unknown"],
        ["America", "Unknown"],
        ["Nova Scotia, British North America", "Canada"],
        ["New York, British Colonial America", "United States"],
        ["New England", "United States"],
        ["New England, Australia", "Australia"],
        ["New Ireland", "Unknown"],
        ["Scotland, Ontario", "Canada"],
        ["Scotland, ON", "Canada"],
        ["Mexico, MO", "United States"],
        ["Scotland, New South Wales", "Australia"],
        ["Mexico, MO, USA", "United States"],
        ["London, ON, England", "England"],
        ["Tbilisi, Georgia", "Georgia"],
        ["Batumi, Georgia", "Georgia"],
        ["Town, Georgia", "Unknown"],
        ["Atlanta, Georgia", "United States"],
        ["Fulton County, Georgia", "United States"],
        ["Georgia", "Georgia"],
        ["Česká republika", "Czechia"],
        ["Czech Republic", "Czechia"],
        ["Ireland.", "Ireland"],
        ["Scotland UK", "Scotland"],
        ["Nairn, Scotland UK", "Scotland"],
        ["United Kingdom of Great Britain and Northern Ireland", "UK"],
        ["Northern Ireland UK", "Ireland"],
    ]) {
        const result = parse(place);
        assert.equal(result.country, country, place);
        assert.equal(result.birthLocation, place);
        assert.equal(result.missing, false);
    }
    for (const place of ["New England", "South America", "Town, Georgia"]) {
        const m = build({ 1: { Id: 1, BirthLocation: place } }, 1, 1);
        assert.equal(reviewBirthplaces(m.slots, "country").length, 1, place);
    }
    const regional = build({ 1: { Father: 2 }, 2: { BirthLocation: "South America" } }, 1, 1, false, "continent");
    assert.equal(regional.overallMix["South America"], 0.5);
    assert.equal(regional.slots.get(2).displayCountry, "Unknown");
});

test("no automatic UK inference, separate UK toggle covers all four home-country categories", () => {
    for (const country of ["Scotland", "England", "Ireland", "Wales", "France"]) {
        const family = { 1: { BirthLocation: country, Father: 2 }, 2: { BirthLocation: "UK" } };
        for (const fill of [false, true]) {
            const plain = build(family, 1, 1, fill);
            assert.equal(plain.slots.get(2).displayCountry, "Unknown");
            const uk = build(family, 1, 1, fill, "country", true);
            assert.equal(uk.slots.get(2).displayCountry, country === "France" ? "Unknown" : country);
            assert.equal(uk.slots.get(3).displayCountry, fill ? country : "Unknown");
        }
    }
});

test("evidence measures the same terminal slots as the shares including repeats and absent ancestors", () => {
    const family = {
        1: { Father: 2, Mother: 3 },
        2: { Father: 4, Mother: 5, BirthLocation: "Wales" },
        3: { Father: 4 },
        4: { BirthLocation: "Ireland" },
        5: { BirthLocation: "UK" },
    };
    const m = build(family, 1, 2, false, "country", true);
    assert.deepEqual(m.branchEvidence(), { recorded: 0.5, inferred: 0.25, unresolved: 0.25 });
    assert.deepEqual(m.branchEvidence(2), { recorded: 0.5, inferred: 0.5, unresolved: 0 });
    assert.deepEqual(m.branchEvidence(3), { recorded: 0.5, inferred: 0, unresolved: 0.5 });
    const grouped = build(family, 1, 2, false, "region", true);
    assert.equal(grouped.slots.get(5).evidence, "recorded");
    assert.equal(m.slots.get(5).evidence, "inferred");
    assert.deepEqual(grouped.branchEvidence(), { recorded: 0.75, inferred: 0, unresolved: 0.25 });
    const unknown = build({ 1: { Father: 2 }, 2: { BirthLocation: "Town, Unassigned" } }, 1, 2, true);
    assert.equal(unknown.branchEvidence().unresolved, 1);
    for (const depth of [4, 7, 10])
        for (const grouping of ["country", "region", "continent"])
            for (const infer of [true, false])
                for (const uk of [true, false]) {
                    const sample = build(family, 1, depth, infer, grouping, uk);
                    for (const node of sample.slots.values()) {
                        const { recorded, inferred, unresolved } = sample.branchEvidence(node.slot);
                        assert.equal(recorded + inferred + unresolved, 1);
                        const mix = sample.branchMix(node.slot);
                        assert.equal(unresolved, (mix.Other || 0) + (mix.Unknown || 0));
                    }
                }
});

async function paged(batches) {
    const original = structuredClone(batches);
    let index = 0;
    const result = await fetchAncestors(
        {
            getPeople: async () => [
                index === batches.length - 1 ? "" : "Maximum number of profiles reached",
                { 1: { Id: 1 } },
                batches[index++],
            ],
        },
        "fixture",
        1,
        10
    );
    assert.deepEqual(batches, original);
    return result.people;
}

test("reused response-local IDs and their parent links stay separate on all three pages", async () => {
    const root = { Id: 1, Father: 2, Mother: 3 };
    const people = await paged([
        { 1: root, 2: { Id: 2, Father: -1, Mother: 4 }, [-1]: { Id: -1, BirthLocation: "Ireland" } },
        {
            1: root,
            3: { Id: 3, Father: -1, Mother: -1 },
            [-1]: { Id: -1, Father: -2, BirthLocation: "France" },
            [-2]: { Id: -2, BirthLocation: "Spain" },
        },
        { 1: root, 4: { Id: 4, Father: "-1" }, [-1]: { Id: -1, BirthLocation: "Canada" } },
    ]);
    const m = build(people, 1, 3);
    assert.deepEqual(
        [4, 6, 7, 12, 10].map((s) => m.slots.get(s).displayCountry),
        ["Ireland", "France", "France", "Spain", "Canada"]
    );
    assert.equal(m.slots.get(6).person, m.slots.get(7).person);
    assert.notEqual(m.slots.get(6).person.Id, m.slots.get(4).person.Id);
    assert.equal(m.slots.get(6).person.Name, undefined);
});

test("a missing negative parent cannot accidentally bind to another response", async () => {
    const people = await paged([
        { 1: { Id: 1, Father: 2, Mother: -2 }, 2: { Id: 2, Father: -1 }, [-2]: { Id: -2, BirthLocation: "Wales" } },
        { 1: { Id: 1, Father: 2, Mother: -1 }, [-1]: { Id: -1, BirthLocation: "France" } },
    ]);
    const m = build(people, 1, 2);
    assert.equal(m.slots.get(3).displayCountry, "Wales");
    assert.equal(m.slots.get(4).person, null);
});

test("review follows the selected name mode and hides identifying profile links", () => {
    const tree = build(
        { 1: { Id: 1, Name: "Example-50", FirstName: "Alex", LastNameAtBirth: "Example", BirthLocation: "UK" } },
        1,
        1
    );
    for (const [mode, label] of [
        ["full", "Alex Example"],
        ["surname", "Example"],
        ["off", "Ancestor #1"],
    ]) {
        const [row] = reviewBirthplaces(tree.slots, "country", mode);
        assert.equal(row.name, label);
        assert.equal(row.profile, mode === "full" ? "Example-50" : "");
    }
});

test("recorded, inferred and unresolved display percentages total 100 even on ties", () => {
    for (const [a, b, c] of [
        [27, 0, 5],
        [13, 13, 6],
        [21, 4, 7],
        [0, 32, 0],
        [7, 0, 1017],
        [847, 105, 72],
    ]) {
        const n = a + b + c;
        const summary = formatEvidence({ recorded: a / n, inferred: b / n, unresolved: c / n });
        const shown = [...summary.matchAll(/([.0-9]+)%/g)].map(([, p]) => Math.round(Number(p) * 100));
        assert.equal(
            shown.reduce((sum, percent) => sum + percent, 0),
            10000,
            summary
        );
        [a, b, c].forEach((value, i) => assert.ok(Math.abs((value / n) * 10000 - shown[i]) < 1));
    }
});
