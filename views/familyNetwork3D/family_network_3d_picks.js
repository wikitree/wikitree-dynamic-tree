/*
 * 3D Family Network: what to pick out in the graph, and in which colours: the lines from the first person to the one chosen,
 * a connection, those who share DNA, and the places people come from.
 *
 * What the scene is given is {people: Set of profiles, link: (link, one, other) => boolean, colours: ?Map, notes: ?Map}.
 */

import { displayName } from "./family_network_3d_data.js";
import { pairKey } from "./family_network_3d_kin.js";
import { placeOf } from "./family_network_3d_places.js";

export const DNA_KINDS = {
    y: "Y chromosome",
    mt: "Mitochondrial DNA",
    x: "X chromosome",
    auto: "Autosomal DNA shared",
    confirmed: "Confirmed with DNA",
};
const MIN_SHARE = 1 / 1024; // less than this is as good as nothing
export const PLACE_COLOURS = ["#3f93f5", "#f47230", "#00c79f", "#f2b200", "#f58bb8", "#7fbf2a", "#8f73ff", "#ec4647"];
export const OTHER_PLACE = "#9aa79f";

const isMale = (p) => /^male/i.test(p.Gender || "");
const isFemale = (p) => /^female/i.test(p.Gender || "");

/** The lines of descent between the first person and someone else, in a graph of ancestors or descendants. */
export function linesPick({ kin, show, searched, numbers }, profile) {
    if (show === "relatives") return null;
    const people = new Set();
    const addLines = (person) => {
        for (const start of searched) {
            const [top, bottom] = show === "ancestors" ? [person, start] : [start, person];
            for (const p of kin.linesBetween(top, bottom)) people.add(p);
        }
    };
    addLines(profile);
    // The husband or wife of a descendant isn't on a line, but the descendant is.
    if (!people.size) {
        const partner = (kin.spouses.get(profile) || []).find((p) => numbers.has(p));
        if (!partner) return null;
        addLines(partner);
        people.add(profile);
    }
    if (people.size < 2) return null;
    return {
        people,
        link: ({ type }, one, other) =>
            people.has(one) && people.has(other) && (type === "parent" || one === profile || other === profile),
    };
}

export function pathPick(kin, path) {
    const { people, pairs } = kin.withSharedParents(path);
    return { people, link: (link, one, other) => link.type !== "bio" && pairs.has(pairKey(one, other)) };
}

/**
 * Who shares some kind of DNA with someone, going by the tree; or, for "confirmed", everyone with a parent confirmed by it.
 * @returns {{pick: ?object, text: string}} what to pick out, and what to say about it
 */
export function dnaPick({ kin, links }, kind, person) {
    if (kind === "confirmed") {
        const confirmed = [...links.values()].filter((l) => l.byDna);
        const people = new Set(confirmed.flatMap((l) => [l.source, l.target]));
        const count = confirmed.length === 1 ? "1 parent is" : `${confirmed.length.toLocaleString("en")} parents are`;
        return {
            pick: { people, link: (link) => Boolean(link.byDna) },
            text: `${confirmed.length ? count : "No parents here are"} marked on WikiTree as confirmed with DNA.`,
        };
    }
    if (!person) return { pick: null, text: "Click a person to see who shares this DNA with them." };
    const name = displayName(person);
    const within = (people, passesOn) => (link, one, other) =>
        link.type === "parent" && !link.nonBiological && people.has(one) && people.has(other) && passesOn(one, other);
    const count = (people) => {
        const others = people.size - (people.has(person) ? 1 : 0);
        return `${others.toLocaleString("en")} ${others === 1 ? "other person" : "other people"} here`;
    };
    if (kind === "y") {
        const { people, start } = kin.yLine(person);
        if (!start) return { pick: null, text: `${name} has no Y chromosome, and her father isn't here.` };
        const whose = start === person ? name : `${displayName(start)}, the father of ${name},`;
        return {
            pick: { people, link: within(people, () => true) },
            text: `${whose} should have the same Y chromosome as ${count(
                new Set([...people, person])
            )}: it goes from father to son.`,
        };
    }
    if (kind === "mt") {
        const { people } = kin.mtLine(person);
        return {
            pick: { people, link: within(people, (parent) => isFemale(parent)) },
            text: `${name} should have the same mitochondrial DNA as ${count(
                people
            )}: it goes from a mother to all her children.`,
        };
    }
    if (kind === "x") {
        const { people } = kin.xLine(person);
        return {
            pick: { people, link: within(people, (parent, child) => !isMale(parent) || !isMale(child)) },
            text: `${name} may share DNA of the X chromosome with ${count(people)}: it never goes from father to son.`,
        };
    }
    const shares = new Map([...kin.sharedDna(person)].filter(([, share]) => share >= MIN_SHARE));
    const people = new Set(shares.keys());
    const colours = new Map();
    const notes = new Map();
    for (const [p, share] of shares) {
        colours.set(p, d3.interpolateRgb("#2c6e63", "#ffe07a")(1 + Math.log2(share) / 10));
        const percent = share * 100;
        if (p !== person) notes.set(p, ` ${percent >= 10 ? Math.round(percent) : percent.toPrecision(2)}%`);
    }
    return {
        pick: { people, link: within(people, () => true), colours, notes },
        text:
            `${name} shares autosomal DNA with ${count(people)}. The brighter the dot, the more: the percentages are ` +
            "averages expected from the tree, not test results.",
    };
}

/**
 * A colour for each of the commonest countries or regions.
 * @param {object[]} people
 * @param {"country"|"region"} detail
 * @returns {{colours: Map<object, string>, key: {name: string, colour: string, count: number, ids: string[]}[]}} the ids
 *   are the names in lower case, of which "other places" has many
 */
export function placeColours(people, detail) {
    const places = new Map();
    for (const person of people) {
        const place = placeOf(person, detail);
        if (!place) continue;
        // The same name can be written with and without capitals.
        const id = place.toLowerCase();
        if (!places.has(id)) places.set(id, { name: place, people: [] });
        places.get(id).people.push(person);
    }
    const sorted = [...places.values()].sort((a, b) => b.people.length - a.people.length);
    const colours = new Map();
    const key = [];
    sorted.forEach((place, i) => {
        const colour = PLACE_COLOURS[i] || OTHER_PLACE;
        for (const person of place.people) colours.set(person, colour);
        if (i < PLACE_COLOURS.length)
            key.push({ name: place.name, colour, count: place.people.length, ids: [place.name.toLowerCase()] });
    });
    const others = sorted.slice(PLACE_COLOURS.length);
    if (others.length) {
        const count = others.reduce((sum, place) => sum + place.people.length, 0);
        key.push({
            name: others.length === 1 ? others[0].name : `${others.length} other places`,
            colour: OTHER_PLACE,
            count,
            ids: others.map((place) => place.name.toLowerCase()),
        });
    }
    return { colours, key };
}
