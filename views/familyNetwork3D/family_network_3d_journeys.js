/*
 * 3D Family Network: who was where on the map, and when they moved, going by where they and their children were born and where
 * they died; and the towers of people that this makes. Family Network's Motion plays it, year by year.
 */

import { yearOf } from "./family_network_3d_data.js";
import { couldBeSame, locate } from "./family_network_3d_gazetteer.js";
import { mapOf } from "./family_network_3d_map.js";
import { OTHER_PLACE, PLACE_COLOURS } from "./family_network_3d_picks.js";

const SOON = 25; // people move at most this many years after they were last known to be at a place
const CHILD = 21; // younger than this, they go with a parent
const MAX_ROUTES = 150; // with a line of their own: the busiest
const THE =
    /^(United |Netherlands|Channel|Philippines|Bahamas|British West|Holy|Czech|Faroe|Isle|Dominican|Danish West)/;

const withThe = (name) => (THE.test(name) ? `the ${name}` : name);

/** How many people are next to each other in a tower: the more there are, the wider it is. */
const widthFor = (people) => Math.max(1, Math.round(Math.PI * (people / 40) ** (2 / 3)));
/** The radius of the foot of a tower, compared with the distance between people. */
const footOf = (people) => Math.max(Math.sqrt(widthFor(people) / Math.PI), 0.5);

/** Where someone was known to be, in order, without the places that say no more than others. */
function knownPlaces(person, born, end, children) {
    const known = [];
    const add = (text, year) => {
        const place = locate(text);
        if (place) known.push({ place, first: year, last: year });
    };
    add(person.BirthLocation, born);
    const births = children
        .map((child) => ({ text: child.BirthLocation, year: yearOf(child.BirthDate) }))
        .filter(({ text, year }) => text && year > born && year <= end);
    for (const { text, year } of births.sort((a, b) => a.year - b.year)) add(text, year);
    add(person.DeathLocation, end);
    const places = [];
    for (const next of known) {
        const before = places.at(-1);
        if (before && couldBeSame(before.place, next.place)) {
            before.last = next.last;
            if (before.place.wide && !next.place.wide) before.place = next.place;
        } else {
            places.push(next);
        }
    }
    return places;
}

/** Puts places that are too near to each other on the map for a tower each into one. */
function clusters(places, at, unit) {
    const groups = [...places.values()].map(({ place, people }) => ({ places: [place], people, at: at(place) }));
    for (;;) {
        let nearest = null;
        for (const a of groups) {
            for (const b of groups) {
                if (a === b) break;
                const room =
                    Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) / unit - footOf(a.people) - footOf(b.people);
                if (room < 1.2 && (!nearest || room < nearest.room)) nearest = { a, b, room };
            }
        }
        if (!nearest) break;
        const [into, other] = [nearest.a, nearest.b].sort((a, b) => b.people - a.people);
        groups.splice(groups.indexOf(other), 1);
        const share = other.people / (into.people + other.people);
        into.at = into.at.map((x, i) => x + (other.at[i] - x) * share);
        into.places.push(...other.places); // the busiest first
        into.people += other.people;
    }
    return groups;
}

/** What to call a place, or several that share a tower: "Virginia +2" is Virginia and two others. */
function nameOf({ places }, all) {
    const [first] = places;
    const inside = (list, country) => list.filter((p) => p.country === country);
    if (places.length === 1) {
        const alone = inside(all, first.country).length === 1;
        return first.wide && first.id === first.country && !alone ? `Somewhere in ${withThe(first.name)}` : first.name;
    }
    const countries = [...new Set(places.map((p) => p.country))];
    const [main] = countries.sort((a, b) => inside(places, b).length - inside(places, a).length);
    const here = inside(places, main);
    // The country, if most of what is known of it is here.
    if (here.length > inside(all, main).length / 2) {
        return countries.length > 1 ? `${main} +${countries.length - 1}` : main;
    }
    const exact = places.find((p) => !p.wide) || first;
    return `${exact.name} +${places.length - 1}`;
}

/**
 * Works out everyone's moves.
 * @param {{profile: object, year: number}[]} nodes the people
 * @param {{source: number, target: number, type: string}[]} links
 * @param {{start: number, end: number}[]} lives when each of them was born and died, as far as is known
 * @param {number} unit the distance between people who stand next to each other
 * @returns {{towers: object[], stays: {tower: number, year: number}[][], moves: object[], missing: number, map: ?object}} the
 *   stays are those of each person, in order: none if it isn't known where they were
 */
export function journeysOf(nodes, links, lives, unit) {
    const children = nodes.map(() => []);
    const parents = nodes.map(() => []);
    const spouses = nodes.map(() => []);
    for (const { source, target, type } of links) {
        if (type === "parent") {
            children[source].push(nodes[target].profile);
            parents[target].push(source);
        } else if (type === "spouse") {
            spouses[source].push(target);
            spouses[target].push(source);
        }
    }
    const known = nodes.map(({ profile }, i) => knownPlaces(profile, lives[i].start, lives[i].end, children[i]));
    const missing = known.filter((places) => !places.length).length;
    const byId = new Map();
    for (const { place } of known.flat()) {
        if (!byId.has(place.id)) byId.set(place.id, { place, people: 0 });
        byId.get(place.id).people++;
    }
    if (!byId.size) return { towers: [], stays: [], moves: [], missing, map: null };

    const all = [...byId.values()].map(({ place }) => place);
    const size = (70 + 8 * Math.cbrt(nodes.length)) * unit;
    const map = mapOf(all, size);
    const towers = clusters(byId, map.at, unit).sort((a, b) => b.people - a.people);
    const towerOf = new Map(towers.flatMap(({ places }, i) => places.map((p) => [p.id, i])));
    towers.forEach((tower, i) => {
        tower.name = nameOf(tower, all);
        tower.colour = PLACE_COLOURS[i] || OTHER_PLACE;
    });

    const stays = nodes.map(() => []);
    const moves = [];
    // The oldest first, so that it's known when the parents went.
    const order = nodes.map((_, i) => i).sort((a, b) => lives[a].start - lives[b].start);
    for (const i of order) {
        const places = [];
        for (const { place, first, last } of known[i]) {
            const tower = towerOf.get(place.id);
            if (places.at(-1)?.tower === tower) places.at(-1).last = last;
            else places.push({ tower, place, first, last });
        }
        places.forEach(({ tower, place, first }, n) => {
            if (!n) {
                stays[i].push({ tower, year: lives[i].start });
                return;
            }
            const { tower: from, last } = places[n - 1];
            const together = [
                ...parents[i].map((p) => ({ relative: p, until: lives[i].start + CHILD })),
                ...spouses[i].map((p) => ({ relative: p, until: Infinity })),
            ].flatMap(({ relative, until }) =>
                stays[relative]
                    .filter((stay, s) => s && stay.tower === tower && stays[relative][s - 1].tower === from)
                    .map((stay) => stay.year)
                    .filter((year) => year >= last && year <= Math.min(first, until))
            );
            const year = together[0] ?? last + Math.min((first - last) / 2, SOON);
            stays[i].push({ tower, year });
            moves.push({ person: i, from, to: tower, place, year });
        });
    }
    moves.sort((a, b) => a.year - b.year);
    return { towers, stays, moves, missing, map };
}

/** Where the people of a tower stand: from the ground up, in rounds of so many. */
function standing({ at, width }, slot, unit) {
    const [x, y] = at;
    const inRound = slot % width;
    const radius = width === 1 ? 0 : Math.sqrt((inRound + 0.5) / Math.PI) * unit;
    const angle = inRound * Math.PI * (3 - Math.sqrt(5));
    const z = (Math.floor(slot / width) * 0.9 + 0.45) * unit;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
}

/**
 * Gives everyone their places in the towers, through the years. When someone leaves, the one at the top takes their place, so
 * that there are no holes.
 * @returns {{year: number, spot: number[], from: ?number[]}[][]} for each person, in order: `from` when they come from another
 *   tower
 */
export function standings({ towers, stays }, unit) {
    const events = stays.flatMap((list, person) =>
        list.map(({ tower, year }, i) => ({ person, year, tower, before: i ? list[i - 1].tower : -1 }))
    );
    events.sort((a, b) => a.year - b.year || a.person - b.person);
    for (const tower of towers) tower.most = tower.now = 0;
    for (const { tower, before } of events) {
        if (before >= 0) towers[before].now--;
        towers[tower].most = Math.max(towers[tower].most, ++towers[tower].now);
    }
    const inside = towers.map((tower) => {
        tower.width = widthFor(tower.most);
        tower.height = (Math.ceil(tower.most / tower.width) * 0.9 + 0.5) * unit;
        return [];
    });
    const spots = stays.map(() => []);
    for (const { person, year, tower, before } of events) {
        const from = before >= 0 ? spots[person].at(-1).spot : null;
        if (before >= 0) {
            const slot = inside[before].indexOf(person);
            const top = inside[before].pop();
            if (top !== person) {
                inside[before][slot] = top;
                spots[top].push({ year, spot: standing(towers[before], slot, unit), from: null });
            }
        }
        spots[person].push({ year, spot: standing(towers[tower], inside[tower].length, unit), from });
        inside[tower].push(person);
    }
    return spots;
}

/** The routes that people took, the busiest first: {from, to, years}, with the year of each move. */
export function routesOf(moves) {
    const routes = new Map();
    for (const { from, to, year } of moves) {
        const key = `${from} ${to}`;
        if (!routes.has(key)) routes.set(key, { from, to, years: [] });
        routes.get(key).years.push(year);
    }
    return [...routes.values()].sort((a, b) => b.years.length - a.years.length).slice(0, MAX_ROUTES);
}

/** The first to come to each place from another tower. */
export function firstToMove({ towers, moves }) {
    const seen = new Set();
    return moves
        .filter(({ place }) => !seen.has(place.id) && seen.add(place.id))
        .filter(({ to }) => !/^Somewhere/.test(towers[to].name))
        .map(({ person, place, year }) => ({ person, year, place: withThe(place.name) }));
}
