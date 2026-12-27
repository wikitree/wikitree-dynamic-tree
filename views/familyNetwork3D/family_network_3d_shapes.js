/*
 * 3D Family Network: the shapes that people line up in to show a statistic. Everyone keeps their own dot, so a chart is
 * made of the people themselves.
 *
 * A shape is {spots: Map of profile => [x, y, z], headings: {text, note, at: [x, y, z]}[], lines: {points: number[],
 * colour, width}[], routes: {from, to: [x, y, z], colour, people: number}[], direction: [x, y, z] to look from,
 * colours: ?Map of profile => colour}. z goes up, and x to the right as seen from the front. `gap` is always the distance
 * between neighbouring dots.
 */

import { count } from "./family_network_3d_dom.js";
import { MONTHS } from "./family_network_3d_statistics.js";

export const FEMALE = "#ff9ec0"; // as the dots, as are the next two
export const MALE = "#8fb8ff";
export const OTHER = "#cfd9c8";
export const GOLD = "#fcb815";
const GRID = "#3d6353";
const FRONT = [0, -1, 0.3];
const MAX_ROW = 8; // more towers than this are easier to read in two rows

/** The oldest at the bottom, and those without a year on top. */
const byYear = (people) => [...people].sort((a, b) => (a.year || Infinity) - (b.year || Infinity));

/**
 * How many dots wide to make each side of the towers for the tallest to have about this height.
 * @param {number} most the people in the tallest
 * @param {(side: number) => number} heightFor in dots, for towers with sides of so many dots
 */
function sideFor(most, heightFor) {
    let side = 1;
    while (most / side ** 2 > heightFor(side)) side++;
    return side;
}

/** Stacks people into a square tower, layer by layer, around this point on the ground. Returns how high its top is. */
function stack(spots, people, side, gap, [x, y], angle = 0, floor = 0) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    byYear(people).forEach((person, i) => {
        const across = ((i % side) - (side - 1) / 2) * gap;
        const deep = ((Math.floor(i / side) % side) - (side - 1) / 2) * gap;
        spots.set(person, [
            x + across * cos - deep * sin,
            y + across * sin + deep * cos,
            floor + (Math.floor(i / side ** 2) + 0.5) * gap,
        ]);
    });
    return floor + Math.ceil(people.length / side ** 2) * gap;
}

/** The outline of a square on the ground, under a tower. */
function plot(side, gap, [x, y], angle = 0, floor = 0) {
    const half = (side * gap) / 2 + gap * 0.35;
    const corners = [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half],
    ].map(([a, b]) => [
        x + a * Math.cos(angle) - b * Math.sin(angle),
        y + a * Math.sin(angle) + b * Math.cos(angle),
        floor,
    ]);
    return corners.flatMap((corner, i) => [...corner, ...corners[(i + 1) % 4]]);
}

/**
 * Towers side by side in a shallow curve, open towards the viewer. Several rows stand on terraces, each above the last.
 * @param {{name: string, people: object[], colour: ?string}[][]} rows from top to bottom, and from left to right
 */
function skyline(rows, gap) {
    const spots = new Map();
    const headings = [];
    const lines = [];
    const places = [];
    const sizeOf = (group) => group.people.length;
    const longest = Math.max(1, ...rows.map((row) => row.length));
    const most = Math.max(1, ...rows.flat().map(sizeOf));
    const side = sideFor(most, (n) => Math.max((rows.length > 1 ? 0.32 : 0.42) * longest * (n + 2), 6));
    const step = Math.max(side + 2, 4) * gap;
    const wide = Math.max((longest - 1) * step, 1);
    let floor = 0;
    for (const groups of [...rows].reverse()) {
        const start = ((groups.length - 1) * step) / 2;
        let highest = 0;
        groups.forEach(({ name, people, colour }, i) => {
            const x = i * step - start;
            const at = [x, -0.9 * wide * (x / wide) ** 2];
            const top = stack(spots, people, side, gap, at, 0, floor);
            highest = Math.max(highest, top);
            headings.push({ text: name, note: people.length.toLocaleString("en"), at: [...at, top + gap * 0.8] });
            lines.push({ points: plot(side, gap, at, 0, floor), colour: colour || GRID, width: 1.5 });
            places.push({ at, top });
        });
        floor = highest + (highest - floor) * 0.3 + gap * 4;
    }
    return { spots, headings, lines, places, direction: FRONT };
}

/** The commonest names: women's above and men's below. */
function namesShape({ names }, gap) {
    const rows = [names.female, names.male].map((row) => row.slice(0, 8)).filter((row) => row.length);
    return skyline(rows, gap);
}

/** How many children there were in the families people grew up in. */
function siblingsShape({ siblings }, gap) {
    const groups = siblings.sizes.map(({ size, people }) => ({
        name: count(size, "child", "children"),
        people,
    }));
    const half = groups.length > MAX_ROW ? Math.ceil(groups.length / 2) : groups.length;
    return skyline(
        [groups.slice(0, half), groups.slice(half)].filter((row) => row.length),
        gap
    );
}

/** Where people were born, with an arc for each way that people moved. */
function placesShape({ places, moves }, gap) {
    const middle = []; // the commonest in the middle
    places.forEach((place, i) => (i % 2 ? middle.push(place) : middle.unshift(place)));
    const shape = skyline([middle], gap);
    const colours = new Map(places.flatMap(({ people, colour }) => people.map((p) => [p, colour])));
    const placeOfName = new Map(middle.flatMap(({ ids }, i) => ids.map((id) => [id, i])));
    const routes = new Map();
    for (const { from, to, people } of moves.routes) {
        const [a, b] = [from, to].map((name) => placeOfName.get(name.toLowerCase()));
        if (a === undefined || b === undefined || a === b) continue;
        const route = routes.get(`${a} ${b}`) || { a, b, people: 0 };
        route.people += people.length;
        routes.set(`${a} ${b}`, route);
    }
    const end = ({ at, top }) => [...at, top + gap * 0.3];
    return {
        ...shape,
        colours,
        direction: [0, -1, 0.42],
        routes: [...routes.values()].map(({ a, b, people }) => ({
            from: end(shape.places[a]),
            to: end(shape.places[b]),
            colour: middle[a].colour,
            people,
        })),
    };
}

/** The months people were born in, as a clock face with January at the back. */
function monthsShape({ months }, gap) {
    const spots = new Map();
    const headings = [];
    const lines = [];
    const most = Math.max(1, ...months.map((m) => m.people.length));
    const radiusFor = (side) => ((12 * (side + 1.6)) / (2 * Math.PI)) * 1.1 + side / 2;
    const side = sideFor(most, (n) => Math.max(radiusFor(n) * 0.85, 5));
    const radius = radiusFor(side) * gap;
    months.forEach(({ people }, i) => {
        const angle = Math.PI / 2 - (i / 12) * 2 * Math.PI; // clockwise from the back
        const at = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        const top = stack(spots, people, side, gap, at, angle);
        // Higher than over other towers, as these are seen from above.
        headings.push({ text: MONTHS[i], note: people.length.toLocaleString("en"), at: [...at, top + gap * 2] });
        lines.push({ points: plot(side, gap, at, angle), colour: GRID, width: 1.5 });
    });
    return { spots, headings, lines, direction: [0, -1, 0.85] };
}

/**
 * Everyone by a year, from left to right, and an age, going up; with lines for the averages.
 * @param {{person: object, year: number, age: number}[]} points
 * @param {object} scale
 * @param {[number, number]} scale.ages the lowest and the highest
 * @param {number} scale.step between the ages that are written beside the chart
 * @param {{points: object[], colour: string, look: object, below: boolean}[]} averages the lines; `look` is for the numbers
 */
function agesChart(points, { ages: [low, high], step }, averages, gap) {
    const spots = new Map();
    const headings = [];
    if (!points.length) return { spots, headings, lines: [], direction: FRONT };
    const years = points.map((p) => p.year);
    const [first, last] = [Math.min(...years), Math.max(...years)];
    const spacing = last - first > 600 ? 100 : last - first > 250 ? 50 : last - first > 80 ? 25 : 10;
    const from = Math.floor(first / spacing) * spacing;
    const to = Math.max(Math.ceil((last + 1) / spacing) * spacing, from + spacing);
    const tall = Math.max(26, Math.sqrt(points.length) * 1.1) * gap;
    const wide = tall * 1.9;
    const x = (year) => ((year - from) / (to - from) - 0.5) * wide;
    const z = (age) => ((age - low) / (high - low)) * tall;

    // Where people would be in the same spot, they stand behind each other.
    const taken = new Map();
    for (const { person, year, age } of points) {
        const cell = `${Math.round(x(year) / gap)} ${Math.round(z(age) / gap)}`;
        const behind = taken.get(cell) || 0;
        taken.set(cell, behind + 1);
        spots.set(person, [x(year), behind * gap, z(age)]);
    }
    const back = Math.max(...taken.values()) * gap;
    const grid = [];
    for (let age = low; age <= high; age += step) {
        grid.push(x(from), back, z(age), x(to), back, z(age));
        headings.push({
            text: String(age),
            note: age === high ? "years old" : "",
            at: [x(from) - gap * 2, back, z(age)],
        });
    }
    for (let year = from; year <= to; year += spacing) {
        grid.push(x(year), back, 0, x(year), back, z(high));
        headings.push({ text: String(year), note: "", at: [x(year), 0, -gap * 2.5] });
    }
    const lines = [{ points: grid, colour: GRID, width: 1 }];
    for (const { points: some, colour, look, below } of averages) {
        const path = [];
        for (let year = from; year < to; year += spacing) {
            const here = some.filter((p) => p.year >= year && p.year < year + spacing);
            if (here.length < 5) continue; // too few to mean anything
            const average = here.reduce((sum, p) => sum + p.age, 0) / here.length;
            const middle = x(year + spacing / 2);
            path.push([middle, -gap, z(average)]);
            headings.push({
                text: String(Math.round(average)),
                note: "",
                ...look,
                at: [middle, -gap, z(average) + (below ? -gap * 2.5 : gap)],
            });
        }
        lines.push({ points: path.slice(1).flatMap((p, i) => [...path[i], ...p]), colour, width: 4 });
    }
    return { spots, headings, lines: lines.filter((line) => line.points.length), direction: [0.12, -1, 0.12] };
}

/** The year people were born and the age they reached, with the average in gold. */
function livesShape({ facts }, gap) {
    const points = facts.filter((f) => f.age !== null).map(({ person, born, age }) => ({ person, year: born, age }));
    return agesChart(points, { ages: [0, 100], step: 20 }, [{ points, colour: GOLD, look: { gold: true } }], gap);
}

/** The year something happened to people and how old they were, with an average for the women and one for the men. */
function eventShape({ ages }, gap) {
    const oldest = Math.max(50, ...ages.map((p) => p.age));
    const averages = [
        ["female", FEMALE],
        ["male", MALE],
    ].map(([gender, colour]) => ({
        points: ages.filter((p) => p.gender === gender),
        colour,
        look: { tint: colour, rank: 1 },
        below: gender === "female", // women were usually younger
    }));
    const shape = agesChart(ages, { ages: [10, Math.ceil(oldest / 10) * 10], step: 10 }, averages, gap);
    const colours = new Map(
        ages.map(({ person, gender }) => [person, { female: FEMALE, male: MALE }[gender] || OTHER])
    );
    return { ...shape, colours };
}

const SHAPES = {
    lives: livesShape,
    weddings: ({ weddings }, gap) => eventShape(weddings, gap),
    parents: ({ firstChildren }, gap) => eventShape(firstChildren, gap),
    names: namesShape,
    places: placesShape,
    months: monthsShape,
    siblings: siblingsShape,
};

/**
 * @param {string} topic
 * @param {object} numbers as Statistics.about gives them; for the places, with `places` too: {name, ids, colour, people}[]
 * @param {number} gap
 */
export const shapeFor = (topic, numbers, gap) => SHAPES[topic](numbers, gap);
