/*
 * 3D Family Network: everything that moves people. They fly from their places in the family to those in a shape, and back;
 * and they come and go while the history of the family is played, or their moves on a map.
 *
 * Where someone is, how big and how bright, is worked out here and written to the drawing by `paint`; the colours come
 * from NetworkScene.emphasise.
 */

import { yearOf } from "./family_network_3d_data.js";
import { routesOf, standings } from "./family_network_3d_journeys.js";

const FLIGHT = 1500; // in milliseconds, as is the next: how long each person takes
const STAGGER = 900; // the last ones set off this much later than the first
const SWIRL = 1.1; // how far they turn around the middle on the way, in radians
const FADE_PART = 0.35; // the lines go in the first part of a flight, and those of the new shape come in the last
const MAX_SPARKS = 400; // those that fly from place to place
const SPARK_TIME = 4200;
const FAR_AWAY = 1e7;
const MOMENT = 0.6; // how long it takes someone to appear, or to fade, in seconds
const NEAR_YEARS = 6; // births this near to a year slow it down
const QUIET = 0.12; // how long a year without births takes, next to the 1 more of the year with the most
const HISTORY_SECONDS = { min: 16, max: 45, perYear: 1 / 11 };
const MOVES_SECONDS = { min: 24, max: 70, perYear: 1 / 6 };
const JOURNEY = 1.8; // how long a move across the map takes, in seconds
const ROUTE_PIECES = 32;
const SETTLING = 9; // how fast people take their places in a tower: the higher, the faster
const LIVED_TO = 70; // for those whose death isn't known, unless they could still be alive
const OLDEST = 100;
const DEAD = 0.3; // how much of their colour people keep once they have died
const GOLD = "#fcb815";
const THIS_YEAR = new Date().getFullYear();

const clamp = (value) => Math.min(Math.max(value, 0), 1);
const smooth = (t) => t * t * (3 - 2 * t);
/** Goes a little too far, and comes back: for people appearing. */
const spring = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** The way from one place to another: a point on it, or the whole curve, is worked out from its top. */
function topOf(from, to) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return [
        (from[0] + to[0]) / 2,
        // There and back again aren't the same line.
        (from[1] + to[1]) / 2 + (from[0] < to[0] ? -1 : 1) * length * 0.1,
        Math.max(from[2], to[2]) + length * 0.45,
    ];
}
const along = (from, top, to, t) => from.map((x, i) => x * (1 - t) ** 2 + 2 * top[i] * t * (1 - t) + to[i] * t ** 2);
const lessMovement = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Motion {
    /** @param {NetworkScene} scene with its people, links and rings in place */
    constructor(scene) {
        this.scene = scene;
        const { THREE, positions, labels, nodes } = scene;
        this.home = positions.map((p) => p.clone());
        this.goals = this.home; // where everyone is, or is going
        this.homeSizes = Float32Array.from(nodes, (_, i) => labels[i].size);
        this.sizes = this.homeSizes.slice(); // 0 for those who aren't there
        this.bright = new Float32Array(nodes.length).fill(1);
        this.flash = new Float32Array(nodes.length); // the glow of the newly born
        this.shape = null;
        this.flight = null;
        this.history = null;
        this.props = null; // what belongs to the shape: its lines, headings and sparks
        this.present = new Uint8Array(nodes.length); // who was on the map a moment ago
        this.matrix = new THREE.Matrix4();
        this.point = new THREE.Vector3();
    }

    /** Whether people are anywhere else than in their own places in the family. */
    get away() {
        return Boolean(this.shape || this.flight);
    }

    /** Whether someone can be seen and clicked. */
    isHere(i) {
        return this.sizes[i] > this.homeSizes[i] * 0.05;
    }

    /** Whether someone's name should be shown when there is room. */
    hasName(i) {
        if (!this.isHere(i)) return false;
        return !this.away && (!this.history || this.bright[i] > 0.6);
    }

    /** What the view should show: the points to fit in it, their middle, and the direction to look from. */
    frame() {
        const { THREE, centre, ringPoints } = this.scene;
        if (!this.shape) {
            return { points: [...this.home, ...ringPoints], centre, direction: new THREE.Vector3(0, -1, 0.22) };
        }
        const { points, direction } = this.shape;
        return { points, centre, direction: new THREE.Vector3(...direction) };
    }

    /**
     * Sends everyone to their places in a shape, or back to the family. Those who have no place in it shrink away.
     * @param {?object} shape see family_network_3d_shapes.js
     */
    arrange(shape) {
        const { scene } = this;
        if (!shape && !this.shape) return;
        this.stopHistory();
        const { THREE, nodes, positions } = scene;
        const fromSizes = this.sizes.slice();
        this.removeProps();
        if (shape) {
            // In the middle of where the family is, so that the view needn't go far.
            const box = new THREE.Box3();
            const corners = shape.corners || [...shape.spots.values(), ...shape.headings.map((h) => h.at)];
            for (const corner of corners) box.expandByPoint(this.point.fromArray(corner));
            const shift = scene.centre.clone().sub(box.getCenter(new THREE.Vector3()));
            if (!corners.length) shift.set(0, 0, 0);
            const move = (at) => new THREE.Vector3(...at).add(shift);
            this.goals = nodes.map(({ profile }, i) => {
                const spot = shape.spots.get(profile);
                return spot ? move(spot) : positions[i].clone();
            });
            const points = corners.map(move);
            this.shape = { ...shape, shift, points: points.length ? points : [scene.centre.clone()] };
            this.shapeRadius = corners.length ? box.getSize(new THREE.Vector3()).length() / 2 : 0;
            this.addProps(shape, shift);
        } else {
            this.shape = null;
            this.shapeRadius = 0;
            this.goals = this.home;
        }
        this.flight = {
            start: this.scene.now(),
            from: positions.map((p) => p.clone()),
            fromSizes,
            toSizes: this.homeSizes.map((size, i) =>
                !shape ? size : shape.spots.has(nodes[i].profile) ? scene.dotSize : 0
            ),
            treeFrom: this.treeOpacity ?? 1,
            quick: lessMovement(),
        };
        scene.emphasise();
        scene.resetView();
    }

    fly() {
        const { positions, centre } = this.scene;
        const { start, from, fromSizes, toSizes, treeFrom, quick } = this.flight;
        const time = quick ? Infinity : this.scene.now() - start;
        const { goals, sizes } = this;
        for (let i = 0; i < positions.length; i++) {
            const delay = ((i * 0.618034) % 1) * STAGGER; // spread evenly, but in no order that can be seen
            const t = smooth(clamp((time - delay) / FLIGHT));
            const position = positions[i].lerpVectors(from[i], goals[i], t);
            const angle = Math.sin(Math.PI * t) * SWIRL;
            if (angle > 1e-4) {
                const [x, y] = [position.x - centre.x, position.y - centre.y];
                position.x = centre.x + x * Math.cos(angle) - y * Math.sin(angle);
                position.y = centre.y + x * Math.sin(angle) + y * Math.cos(angle);
            }
            if (!this.history || this.history.journeys) sizes[i] = fromSizes[i] + (toSizes[i] - fromSizes[i]) * t;
        }
        const done = clamp(time / (FLIGHT + STAGGER));
        const leaving = clamp(1 - done / FADE_PART);
        const arriving = clamp((done - 1 + FADE_PART) / FADE_PART);
        this.fadeTree(this.shape ? Math.min(treeFrom, leaving) : Math.max(treeFrom, arriving));
        this.fadeProps(arriving);
        if (done === 1) {
            this.flight = null;
            // Now that everyone has gone, the first can come.
            if (this.history?.journeys) {
                this.goals = positions;
                this.history.before = this.scene.now();
            }
        }
        this.paint();
    }

    /** How much of the links, the rings and the clouds can be seen. */
    fadeTree(opacity) {
        const { scene } = this;
        this.treeOpacity = opacity;
        for (const lines of [...scene.lines.map((l) => l.lines), scene.ringLines]) {
            lines.visible = opacity > 0;
            lines.material.transparent = opacity < 1;
            lines.material.opacity = opacity;
        }
        scene.showExtras();
    }

    /** The lines of a shape, its headings, the sparks along its routes, and the map it stands on. */
    addProps({ headings, lines, routes = [], ground }, shift) {
        const { scene } = this;
        const { THREE } = scene;
        const add = (points, colour, width, opacity = 1) => {
            const object = scene.addLines(points, colour, width);
            object.position.copy(shift);
            object.material.transparent = true;
            return { object, opacity };
        };
        const drawn = lines.map(({ points, colour, width }) => add(points, colour, width));
        if (ground) drawn.push({ object: this.addGround(ground, shift), opacity: 1 });
        const curves = [];
        for (const { from, to, colour, people } of routes) {
            const [a, b] = [from, to].map((at) => new THREE.Vector3(...at));
            const top = a.clone().add(b).multiplyScalar(0.5);
            top.z = Math.max(a.z, b.z) + a.distanceTo(b) * 0.55;
            // Two routes between the same places, there and back, don't share a line.
            top.y += (from[0] < to[0] ? -1 : 1) * a.distanceTo(b) * 0.12;
            const curve = new THREE.QuadraticBezierCurve3(a, top, b);
            const path = curve.getPoints(32);
            const points = path.slice(1).flatMap((p, i) => [...path[i].toArray(), ...p.toArray()]);
            drawn.push(add(points, colour, Math.min(1 + Math.log2(people) * 0.6, 5), 0.45));
            curves.push({ curve, people, colour: new THREE.Color(colour) });
        }
        const elements = headings.map(({ text, note, at, gold, colour, tint = "", rank = 0 }) => {
            const element = document.createElement("div");
            element.className = `fn3d-heading${gold ? " fn3d-gold" : ""}`;
            element.style.color = tint;
            const name = document.createElement("b");
            if (colour) name.append(Object.assign(document.createElement("i"), { style: `background:${colour}` }));
            name.append(text);
            const small = document.createElement("small");
            small.textContent = note;
            element.append(name, ...(note ? [small] : []));
            scene.labelsRoot.append(element);
            return { element, small, position: new THREE.Vector3(...at).add(shift), width: 0, rank, off: false };
        });
        this.props = { drawn, headings: elements, sparks: curves.length ? this.addSparks(curves, shift) : null };
        for (const heading of elements) heading.width = heading.element.offsetWidth;
        this.fadeProps(0);
    }

    /** A picture lying flat, with the middle at the shift. */
    addGround({ canvas, width, height }, shift) {
        const { scene } = this;
        const { THREE } = scene;
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = scene.renderer.capabilities.getMaxAnisotropy(); // sharp from the side as well
        const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false });
        const object = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
        object.position.copy(shift);
        object.renderOrder = -1; // under the lines and the glows
        scene.scene.add(object);
        return object;
    }

    /** One for each person who moved, unless there are too many. */
    addSparks(curves, shift) {
        const { scene } = this;
        const { THREE } = scene;
        const total = curves.reduce((sum, c) => sum + c.people, 0);
        const share = Math.min(1, MAX_SPARKS / total);
        const sparks = curves.flatMap(({ curve, people, colour }) =>
            Array.from({ length: Math.max(1, Math.round(people * share)) }, (_, i, all = people * share) => ({
                curve,
                colour,
                phase: (i / Math.max(all, 1) + ((i * 0.618034) % 1) * 0.15) % 1,
            }))
        );
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(sparks.length * 3), 3));
        const colours = sparks.flatMap(({ colour }) => colour.clone().lerp(new THREE.Color("#ffffff"), 0.45).toArray());
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
        const material = new THREE.PointsMaterial({
            size: scene.dotSize * 7,
            map: scene.spot([
                [0, 1],
                [0.18, 0.9],
                [0.35, 0.25],
                [1, 0],
            ]),
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            fog: false,
        });
        const object = new THREE.Points(geometry, material);
        object.position.copy(shift);
        object.frustumCulled = false;
        scene.scene.add(object);
        return { object, sparks, still: lessMovement(), placed: false };
    }

    moveSparks() {
        const { sparks } = this.props;
        if (sparks.still && sparks.placed) return;
        sparks.placed = true;
        const { position } = sparks.object.geometry.attributes;
        const now = sparks.still ? 0 : this.scene.now() / SPARK_TIME;
        sparks.sparks.forEach(({ curve, phase }, i) => {
            curve.getPoint(smooth((phase + now) % 1), this.point);
            position.setXYZ(i, this.point.x, this.point.y, this.point.z);
        });
        position.needsUpdate = true;
        this.scene.needsDrawing = true;
    }

    fadeProps(opacity) {
        if (!this.props) return;
        const { drawn, headings, sparks } = this.props;
        for (const { object, opacity: full } of drawn) object.material.opacity = opacity * full;
        for (const { element } of headings) element.style.opacity = opacity;
        if (sparks) sparks.object.material.opacity = opacity;
    }

    removeProps() {
        if (!this.props) return;
        const { drawn, headings, sparks } = this.props;
        for (const object of [...drawn.map((d) => d.object), sparks?.object].filter(Boolean)) this.discard(object);
        for (const { element } of headings) element.remove();
        this.props = null;
    }

    discard(object) {
        object.removeFromParent();
        object.geometry.dispose();
        object.material.map?.dispose();
        object.material.dispose();
    }

    /**
     * Plays the years from the first birth to the last death. Everyone appears in the year they were born and fades when
     * they die, and the links are drawn as a golden ring passes down through the years.
     * @param {(state: {year: number, playing: boolean}) => void} onYear called as the years go by
     */
    startHistory(onYear) {
        this.arrange(null);
        this.stopHistory();
        const { scene } = this;
        const { THREE, nodes, centre, ringRadius } = scene;
        const lives = this.lives();
        const from = Math.min(...nodes.map((n) => n.year)) - 3;
        const to = Math.max(...lives.map((l) => l.end), ...nodes.map((n) => n.year + 1));
        const times = this.timesOf(
            from,
            to,
            HISTORY_SECONDS,
            lives.map((l) => l.start)
        );

        const circle = [];
        for (let i = 0; i < 128; i++) {
            for (const side of [i, i + 1]) {
                const angle = (side / 128) * Math.PI * 2;
                circle.push(centre.x + Math.cos(angle) * ringRadius, centre.y + Math.sin(angle) * ringRadius, 0);
            }
        }
        const ring = scene.addLines(circle, GOLD, 3);
        const disc = new THREE.Mesh(
            new THREE.CircleGeometry(ringRadius, 96),
            new THREE.MeshBasicMaterial({
                color: GOLD,
                map: scene.spot([
                    [0, 0.05],
                    [0.7, 0.12],
                    [1, 0.5],
                ]),
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.3,
                depthWrite: false,
                fog: false,
            })
        );
        disc.position.set(centre.x, centre.y, 0);
        scene.scene.add(disc);
        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // nothing is drawn below it
        scene.renderer.localClippingEnabled = true;
        for (const { lines } of scene.lines) lines.material.clippingPlanes = [plane];
        this.history = { from, to, year: from, times, speed: 1, playing: true };
        Object.assign(this.history, { lives, ring, disc, plane, onYear, before: this.scene.now() });
        scene.select(-1);
        this.goToYear(from);
    }

    /**
     * Plays the years on a map: people appear where they were born, and fly to where they moved.
     * @param {object} journeys from journeysOf, with `ground`: the picture of its map, and its width and height
     * @param {number} unit the distance between people who stand next to each other
     * @param {(state: {year: number, playing: boolean}) => void} onYear called as the years go by
     */
    startJourneys(journeys, unit, onYear) {
        const { scene } = this;
        const { towers, stays, moves, ground } = journeys;
        const spots = standings(journeys, unit);
        const top = ({ at, height }) => [...at, height + unit];
        const headings = towers.map((tower) => ({ text: tower.name, note: "0", at: top(tower), colour: tower.colour }));
        const corners = towers.flatMap((tower) => [[...tower.at, 0], top(tower)]);
        this.arrange({ spots: new Map(), headings, lines: [], ground, corners, direction: [0, -1, 1] });
        const { shift } = this.shape;

        const all = this.lives();
        const lives = all.map((life, person) => ({ ...life, person })).filter(({ person }) => stays[person].length);
        const from = Math.min(...lives.map((l) => l.start)) - 3;
        const to = Math.max(...lives.map((l) => Math.max(l.end, l.start + 1)));
        const times = this.timesOf(from, to, MOVES_SECONDS, [
            ...lives.map((l) => l.start),
            ...moves.flatMap(({ year }) => [year, year]), // there is more to see when people move
        ]);
        this.history = {
            from,
            to,
            year: from,
            times,
            speed: 1,
            playing: true,
            lives,
            onYear,
            before: this.scene.now(),
        };
        const moved = ([x, y, z]) => [x + shift.x, y + shift.y, z + shift.z];
        const plans = spots.map((list) =>
            list.map(({ year, spot, from: before }) => ({
                time: this.timeOf(year),
                spot: moved(spot),
                from: before && moved(before),
            }))
        );
        const routes = routesOf(moves).map(({ from: a, to: b, years }) => {
            const [start, end] = [a, b].map((i) => moved([...towers[i].at, unit]));
            const middle = topOf(start, end);
            const points = [];
            for (let i = 0; i < ROUTE_PIECES; i++) {
                points.push(...along(start, middle, end, i / ROUTE_PIECES));
                points.push(...along(start, middle, end, (i + 1) / ROUTE_PIECES));
            }
            const object = scene.addLines(points, towers[a].colour, Math.min(1.2 + Math.log2(years.length) * 0.5, 4.5));
            object.material.transparent = true;
            object.visible = false;
            this.props.drawn.push({ object, opacity: 0 });
            return { object, times: years.map((year) => this.timeOf(year)) };
        });
        this.history.journeys = {
            plans,
            routes,
            stays: stays.map((list) => list.map(({ tower, year }) => ({ tower, time: this.timeOf(year) }))),
            towers: towers.map(({ width }) => ({ width, floor: shift.z, unit })),
            settled: false,
        };
        scene.select(-1);
        onYear({ year: from, playing: true });
    }

    /** Puts everyone where they are on the map at this time. Those who aren't there yet, or only just, go nearer. */
    travel(now, seconds) {
        const { history, scene, sizes, bright, flash } = this;
        const { plans, routes, stays, towers } = history.journeys;
        const { positions, dotSize } = scene;
        const still = lessMovement();
        const nearer = still ? 1 : 1 - Math.exp(-seconds * SETTLING);
        const living = towers.map(() => 0);
        const present = towers.map(() => 0);
        let settled = true;
        sizes.fill(0);
        for (const { person, start, end } of history.lives) {
            if (history.year < start) continue;
            const plan = plans[person];
            let at = plan.length - 1;
            while (at > 0 && plan[at].time > now) at--;
            let leg = at; // their last move to another tower
            while (leg > 0 && !plan[leg].from) leg--;
            const { from, time } = plan[leg];
            const { spot } = plan[at];
            const part = from && !still ? clamp((now - time) / JOURNEY) : 1;
            const target = part < 1 ? along(from, topOf(from, spot), spot, smooth(part)) : spot;
            const position = positions[person];
            const fresh = !this.present[person];
            this.point.fromArray(target);
            position.lerp(this.point, fresh ? 1 : nearer);
            if (position.distanceToSquared(this.point) > (dotSize * 0.02) ** 2) settled = false;
            this.present[person] = 1;
            const age = now - this.timeOf(start);
            sizes[person] = dotSize * spring(clamp(age / MOMENT));
            flash[person] = Math.max(clamp(1 - age / (MOMENT * 2.5)), part < 1 ? 0.8 : 0);
            bright[person] = 1 - (1 - DEAD) * clamp((now - this.timeOf(end)) / MOMENT);
            const { tower } = stays[person].findLast((stay) => stay.time <= now) || stays[person][0];
            present[tower]++;
            if (history.year <= end) living[tower]++;
        }
        for (let i = 0; i < sizes.length; i++) if (!sizes[i]) this.present[i] = flash[i] = 0;
        history.journeys.settled = settled;

        for (const { object, times } of routes) {
            const used = times.filter((time) => time <= now);
            object.visible = used.length > 0;
            if (!used.length) continue;
            const grown = still ? 1 : clamp((now - used[0]) / JOURNEY);
            object.geometry.instanceCount = Math.ceil(smooth(grown) * ROUTE_PIECES);
            const lately = still ? 0 : Math.exp(-Math.max(now - used.at(-1) - JOURNEY, 0) / 1.5);
            object.material.opacity = 0.25 + 0.2 * (used.length / times.length) + 0.45 * lately;
        }
        this.props.headings.forEach((heading, i) => {
            const { width, floor, unit } = towers[i];
            heading.off = !present[i];
            heading.rank = towers.length - i; // they are in order, and stay so, as their names would flicker otherwise
            heading.position.z = floor + (Math.ceil(present[i] / width) * 0.9 + 1.6) * unit;
            const text = living[i] ? living[i].toLocaleString("en") : "";
            if (heading.small.textContent !== text) heading.small.textContent = text;
        });
    }

    /**
     * When each year comes, in seconds: the years with many births take longest, and those with hardly any fly by.
     * @param {{min: number, max: number, perYear: number}} length how long it all takes
     * @param {number[]} years those of the births, or of whatever else there is to see
     * @returns {number[]} for the years from the first
     */
    timesOf(from, to, { min, max, perYear }, years) {
        const seconds = Math.min(Math.max((to - from) * perYear, min), max);
        const births = new Array(Math.ceil(to - from) + 1).fill(0);
        for (const year of years) {
            for (let near = -NEAR_YEARS; near <= NEAR_YEARS; near++) {
                const i = Math.round(year - from) + near;
                if (i in births) births[i] += 1 - Math.abs(near) / (NEAR_YEARS + 1);
            }
        }
        const most = Math.max(...births);
        let time = 0;
        const times = births.map((n) => (time += QUIET + Math.sqrt(n / most)));
        return times.map((t) => ((t - times[0]) / (time - times[0] || 1)) * seconds);
    }

    /** When this year comes in the history, in seconds from its start. */
    timeOf(year) {
        const { from, times } = this.history;
        const at = Math.min(Math.max(year - from, 0), times.length - 1);
        const i = Math.floor(at);
        return times[i] + ((times[i + 1] ?? times[i]) - times[i]) * (at - i);
    }

    /** The year that comes at this time. */
    yearAt(time) {
        const { from, times } = this.history;
        const next = times.findIndex((t) => t > time);
        if (next < 1) return next ? from + times.length - 1 : from;
        return from + next - 1 + (time - times[next - 1]) / (times[next] - times[next - 1]);
    }

    /** When everyone was born and died, or probably did. */
    lives() {
        return this.scene.nodes.map(({ profile, year }) => {
            const died = yearOf(profile.DeathDate);
            const end = died || (year > THIS_YEAR - OLDEST ? THIS_YEAR + 1 : year + LIVED_TO);
            return { start: year, end: Math.max(end, year) };
        });
    }

    /** Goes on playing, or stops for a moment. At the end, it starts again. */
    playHistory(on) {
        const { history } = this;
        if (!history) return;
        if (on && history.year >= history.to) history.year = history.from;
        history.playing = on;
        history.before = this.scene.now();
        this.goToYear(history.year);
    }

    advanceHistory() {
        const { history } = this;
        const now = this.scene.now();
        // Not all at once after the page was hidden for a while.
        const seconds = Math.min((now - history.before) / 1000, 0.5);
        history.before = now;
        history.passed = seconds;
        // While the map is coming, nobody is there yet; and once it stops, people still take their places.
        if (history.journeys && this.flight) return;
        if (!history.playing) {
            if (history.journeys && !history.journeys.settled) this.goToYear(history.year);
            return;
        }
        this.goToYear(this.yearAt(this.timeOf(history.year) + seconds * history.speed));
    }

    goToYear(year) {
        const { history, scene } = this;
        if (!history) return;
        history.year = Math.min(Math.max(year, history.from), history.to);
        if (history.year >= history.to) history.playing = false;
        if (history.journeys) {
            if (this.flight) return;
            this.travel(history.year < history.to ? this.timeOf(history.year) : Infinity, history.passed || 0);
            this.paint();
            history.onYear({ year: history.year, playing: history.playing });
            return;
        }
        const level = scene.levelOf(history.year);
        history.plane.constant = -level;
        history.ring.position.z = level;
        history.disc.position.z = level;
        const under = history.year < history.to;
        history.ring.visible = history.disc.visible = under;
        const now = this.timeOf(history.year);
        history.lives.forEach(({ start, end }, i) => {
            const age = now - this.timeOf(start);
            const here = history.year >= start;
            this.sizes[i] = here ? this.homeSizes[i] * spring(clamp(age / MOMENT)) : 0;
            this.flash[i] = here ? clamp(1 - age / (MOMENT * 2.5)) : 0;
            this.bright[i] = 1 - (1 - DEAD) * clamp((now - this.timeOf(end)) / MOMENT);
        });
        this.paint();
        history.onYear({ year: history.year, playing: history.playing });
    }

    stopHistory() {
        const { history, scene } = this;
        if (!history) return;
        this.history = null;
        if (!history.journeys) {
            this.discard(history.ring);
            this.discard(history.disc);
            for (const { lines } of scene.lines) lines.material.clippingPlanes = null;
            this.sizes.set(this.homeSizes); // from the map, they grow on their way home
        }
        this.bright.fill(1);
        this.flash.fill(0);
        scene.controls.autoRotate = false;
        this.paint();
    }

    /** Called for each frame. */
    tick() {
        if (this.flight) this.fly();
        if (this.history) this.advanceHistory();
        if (this.props?.sparks) this.moveSparks();
        const { controls, glide } = this.scene;
        // Turns slowly, unless the view is on its way somewhere.
        controls.autoRotate = Boolean(this.history?.playing && !this.history.journeys) && !glide && !lessMovement();
    }

    /** Writes where everyone is, how big, and in what colour. */
    paint() {
        const { scene, sizes, bright, flash } = this;
        const { spheres, glows, positions, tints, glowTints, background, clouds } = scene;
        const { position, color } = glows.geometry.attributes;
        const colours = spheres.instanceColor.array;
        positions.forEach((at, i) => {
            const size = sizes[i];
            spheres.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(at));
            position.setXYZ(i, size ? at.x : FAR_AWAY, at.y, at.z); // even a black glow would show
            const strength = bright[i] ** 2 * clamp(size / this.homeSizes[i]) * (1 + flash[i] * 2.5);
            for (let c = 0; c < 3; c++) {
                color.array[i * 3 + c] = glowTints[i * 3 + c] * strength;
                const lit = tints[i * 3 + c] + (1 - tints[i * 3 + c]) * flash[i] * 0.7;
                colours[i * 3 + c] = background[c] + (lit - background[c]) * bright[i];
            }
        });
        for (const attribute of [spheres.instanceMatrix, spheres.instanceColor, position, color]) {
            attribute.needsUpdate = true;
        }
        spheres.boundingSphere = null; // worked out again when it's needed
        if (clouds?.visible) {
            const { position: puffs, color: haze } = clouds.geometry.attributes;
            const now = this.history && this.timeOf(this.history.year);
            const perYear = scene.levelOf(1);
            for (let i = 0; i < puffs.count; i++) {
                const since = this.history ? now - this.timeOf(puffs.getZ(i) / perYear) : 1;
                haze.setW(i, scene.hazes[i] * clamp(since));
            }
            haze.needsUpdate = true;
        }
        scene.needsDrawing = true;
    }

    /**
     * Puts the headings of the shape where they belong. Of those that would overlap, only the most important is shown, or
     * else the nearest.
     */
    placeHeadings() {
        if (!this.props) return;
        const { camera, width, height } = this.scene;
        const placed = this.props.headings.map((heading) => ({
            heading,
            at: heading.position.clone().project(camera),
        }));
        placed.sort((a, b) => b.heading.rank - a.heading.rank || a.at.z - b.at.z);
        const boxes = [];
        for (const { heading, at } of placed) {
            const [x, y] = [(at.x * 0.5 + 0.5) * width, (0.5 - at.y * 0.5) * height];
            const box = { left: x - heading.width / 2, right: x + heading.width / 2, top: y - 34, bottom: y };
            const free =
                !heading.off &&
                Math.abs(at.z) < 1 &&
                !boxes.some(
                    (b) => b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom
                );
            heading.element.style.visibility = free ? "" : "hidden";
            if (!free) continue;
            boxes.push(box);
            heading.at = [x, y];
            heading.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        }
    }
}
