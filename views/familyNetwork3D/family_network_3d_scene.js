/*
 * 3D Family Network: the 3D drawing of one or more connected groups. Time runs down the vertical axis, marked by rings like
 * those of a tree; the two other axes are only used to spread people out so that linked people are near each other.
 */

import { displayName, missingParents, surnames } from "./family_network_3d_data.js";
import { Motion } from "./family_network_3d_motion.js";

// three.js is only downloaded when a graph is first drawn, so it costs the other Tree Apps nothing.
// The controls import this same build of three.js, so there is only one copy of it.
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm";
const LINES_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/lines";
const CONTROLS_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm";

// Chosen to stay distinct on the dark background for colour-blind people too.
export const LINK_COLOURS = { parent: "#d9b45b", spouse: "#b18cff", sibling: "#e6ede4", bio: "#2f9f86" };
// The same bricks as in CC7 Views and the WikiTree Browser Extension, by what missingParents gives. The colours are for
// the glow around them.
const bricks = (colour) => new URL(`../cc7/images/${colour}_bricks_small.jpg`, import.meta.url).href;
export const BRICK_WALLS = {
    father: { picture: bricks("blue"), colour: "#2f8fe6", text: "no father" },
    mother: { picture: bricks("pink"), colour: "#ff7ab8", text: "no mother" },
    both: { picture: bricks("purple"), colour: "#9a5cf0", text: "neither parent" },
};
const REPEAT_COLOUR = "#fcb815"; // the glow around those who are in more than one place
const BRICK_SIZE = 1.8; // compared with the dots, which they cover
const UNITS_PER_YEAR = 4;
const BACKGROUND = "#12251e"; // about the middle of the gradient in the style sheet: what is far away fades into it
const RING_COLOUR = "#3d6353";
const EDGE = 20; // pixels: someone nearer than this to the edge of the view doesn't count as being in it
const DIMMED = 0.13; // how much of their colour people and links keep while others are picked out
const LINK_WIDTH = { parent: 1.5, spouse: 1.5, sibling: 1.5, bio: 1 };
const PICK_REACH = 12; // a click or the pointer picks the nearest person within this many pixels
const LABEL_HEIGHT = 14; // in pixels, as are the next two: the rough size of the labels, to stop them overlapping
const LABEL_LETTER = 6.2;
const LABEL_CELL = 10;
const PHOTO_PIXELS = { min: 24, max: 84 }; // how wide the photos are drawn, depending on how near the person is
const PHOTO_SIZE = 4.4; // compared with the radius of the dot
const MAX_PHOTOS = 80; // at once
const PHOTO_CHECKS = 3; // how many pictures to ask WikiTree about at once
const WIKITREE = "https://www.wikitree.com";
// How the glow around a dot and the haze of a cloud fade, for spot().
const GLOW = [
    [0, 0.55],
    [0.35, 0.2],
    [1, 0],
];
const HAZE = [
    [0, 0.5],
    [0.3, 0.44],
    [0.6, 0.2],
    [0.85, 0.05],
    [1, 0],
];
const CLOUD_SIZE = 14; // the radius of the haze around someone, compared with the radius of their dot
const ZOOM_REACH = 60; // zooming goes to the person nearest the pointer, if there is one this near
const DRAG_PIXELS = 5; // a press that moves further than this is a drag, not a click

export async function loadThree() {
    const names = ["LineSegments2", "LineSegmentsGeometry", "LineMaterial"];
    const [THREE, controls, ...lines] = await Promise.all([
        import(THREE_URL),
        import(CONTROLS_URL),
        ...names.map((name) => import(`${LINES_URL}/${name}.js/+esm`)),
    ]);
    return Object.assign({ THREE, OrbitControls: controls.OrbitControls }, ...lines);
}

export function genderColour(gender) {
    if (/^female/i.test(gender || "")) return "#ff9ec0";
    if (/^male/i.test(gender || "")) return "#8fb8ff";
    return "#cfd9c8";
}

/** Pulls couples to a fixed distance from each other. */
function spouseForce(links, distance) {
    return () => {
        for (const { source, target } of links) {
            let dx = target.x - source.x;
            let dy = target.y - source.y;
            let current = Math.hypot(dx, dy);
            if (current < 1e-6) {
                dx = current = 1;
                dy = 0;
            }
            const move = (current - distance) / 2 / current;
            source.x += dx * move;
            source.y += dy * move;
            target.x -= dx * move;
            target.y -= dy * move;
        }
    };
}

export class NetworkScene {
    /**
     * @param {object} lib from loadThree
     * @param {HTMLElement} root the element to draw in
     * @param {{groupCount: number, nodes: object[], links: object[]}} graph from NetworkData.graphOf
     * @param {?(profile: object) => string} colourOf gives the colour of a person's dot; without it, men and women differ
     * @param {object} options
     * @param {(profile: object|null, family: object) => void} options.onSelect called when a person is chosen, with the
     *   people of the graph who are their parents, spouses and children, or when nobody is any more (null)
     * @param {(profile: object|null) => ?object} options.overlayFor what to pick out when that person, or nobody, is
     *   chosen: {people: Set of profiles, link: (link, one, other) => whether it's lit, colours: ?Map, notes: ?Map of
     *   texts}; or null for their close family
     * @param {(profile: object) => Promise<boolean>} options.isPhoto whether their picture is a photo, not a source
     * @param {Map<object, {numbers: string[], total: number}>} options.numbers shown before the names
     * @param {?object} options.start the profile that everything starts from, whose name is outlined
     */
    constructor(lib, root, graph, colourOf, { onSelect, overlayFor, isPhoto, numbers, start }) {
        this.lib = lib;
        this.THREE = lib.THREE;
        this.root = root;
        this.nodes = graph.nodes;
        this.links = graph.links;
        this.groupCount = graph.groupCount;
        this.colourOf = colourOf || ((profile) => genderColour(profile.Gender));
        this.onSelect = onSelect;
        this.overlayFor = overlayFor;
        this.isPhoto = isPhoto;
        this.photosOnly = false; // whether to leave out the pictures that aren't photos
        this.photoChecks = 0; // how many are being asked about
        this.overlay = null;
        this.numbers = numbers;
        this.start = start;
        this.shownPhotos = new Map(); // label => where its photo is
        this.needsDrawing = true;
        this.clock = null; // the time, in milliseconds, while a picture is made; see now()
        this.film = null; // {isDue, take}, while someone records what they do
        this.magnified = 1; // how many of the page's pixels one of the graph's takes up: see magnify
        this.shownLabels = new Set();
        this.selected = -1; // the index of the person chosen, if any
        this.hovered = -1;
        this.spotlit = -1;
        this.found = new Set(); // the indexes of the people found by name
        this.walls = null; // the blocks of bricks, once they have been asked for
        this.wallsShown = false;
        this.repeats = [...this.nodes.keys()].filter((i) => numbers.get(this.nodes[i].profile)?.total > 1);
        this.repeatsShown = false;
        this.shapeColours = null; // by profile, if the shape that people are in gives them others
        this.covered = { left: 0, top: 0 }; // how much of the view is under a box in its corner: 0 to 1
        this.background = new lib.THREE.Color(BACKGROUND).toArray();

        this.canvas = document.createElement("canvas");
        this.labelsRoot = document.createElement("div");
        this.labelsRoot.className = "fn3d-labels";
        // For the arrow keys.
        this.canvas.tabIndex = 0;
        this.canvas.setAttribute("role", "application");
        this.canvas.ariaLabel =
            "The family in 3D. Arrow keys: up for the father, Shift and up for the mother, down for the first child, left and " +
            "right for brothers and sisters, Shift and right for the husband or wife.";
        root.replaceChildren(this.canvas, this.labelsRoot);

        this.layOut();
        this.setUpScene(lib.OrbitControls);
        this.addPeople();
        this.addLinks();
        this.addTimeRings();
        this.motion = new Motion(this);
        this.addEvents();

        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(root);
        this.resize();
        this.resetView(true);
        this.animate = this.animate.bind(this);
        this.animate();
    }

    /** Spreads people out with a flat force simulation; their height is their year. */
    layOut() {
        const { THREE } = this;
        const all = this.links.map((l) => ({ ...l, source: this.nodes[l.source], target: this.nodes[l.target] }));
        const spouses = all.filter((l) => l.type === "spouse");
        const others = all.filter((l) => l.type !== "spouse");
        const simulation = d3.forceSimulation(this.nodes);
        // Nothing links separate groups, so without this they would drift far apart.
        if (this.groupCount > 1)
            simulation.force("x", d3.forceX().strength(0.05)).force("y", d3.forceY().strength(0.05));
        simulation
            .force(
                "link",
                d3
                    .forceLink(others)
                    .distance((l) => (l.type === "bio" ? 200 : 60))
                    .strength((l) => (l.type === "bio" ? 0.1 : 0.5))
            )
            .force("charge", d3.forceManyBody().strength(-30))
            .force("collide", d3.forceCollide(15))
            .force("spouses", spouseForce(spouses, 35))
            .stop()
            .tick(this.nodes.length > 1500 ? 120 : 300);
        this.positions = this.nodes.map((n) => new THREE.Vector3(n.x, n.y, this.levelOf(n.year)));
    }

    /** The time that everything moves by, in milliseconds. It only goes on frame by frame while a picture is made. */
    now() {
        return this.clock ?? performance.now();
    }

    /** How high a year is. */
    levelOf(year) {
        return -year * UNITS_PER_YEAR;
    }

    setUpScene(OrbitControls) {
        const { THREE } = this;
        this.bounds = new THREE.Box3().setFromPoints(this.positions);
        this.centre = this.bounds.getCenter(new THREE.Vector3());
        const size = this.bounds.getSize(new THREE.Vector3());
        this.radius = Math.max(size.x, size.y, size.z, 100) / 2;

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(BACKGROUND, 1, 2); // the distances are set in animate
        // Transparent: the background is the gradient in the style sheet.
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

        this.camera = new THREE.PerspectiveCamera(45, 1, this.radius / 1000, this.radius * 40);
        this.camera.up.set(0, 0, 1);
        // The light comes from over the viewer's shoulder, wherever they are.
        const sky = new THREE.HemisphereLight("#ffffff", "#a9c4b8", 2.6);
        sky.position.set(0, 0, 1);
        this.scene.add(sky, this.camera);
        const light = new THREE.DirectionalLight("#fff4dc", 1.8);
        light.position.set(-1, 1.5, 1);
        this.camera.add(light);
        this.controls = new OrbitControls(this.camera, this.canvas);
        this.controls.enableDamping = true;
        // The wheel is handled in addEvents.
        this.controls.enableZoom = false;
        this.controls.zoomToCursor = true; // for pinching
        this.controls.minDistance = this.radius / 50;
        this.controls.maxDistance = this.radius * 15;
    }

    /** Back to seeing everything. At the start (`opening`), the view swings in from further away. */
    resetView(opening = false) {
        const { points, centre: middle, direction } = this.motion.frame();
        direction.normalize();
        const { centre, distance } = this.viewOf(points, middle, direction, this.uncovered());
        const position = direction.multiplyScalar(distance).add(centre);
        if (opening) {
            this.controls.target.copy(centre);
            this.camera.position.set(centre.x - distance, centre.y - distance * 1.1, centre.z + distance);
        }
        this.glideTo(position, centre, opening ? 1800 : 700);
    }

    /** What to keep free at each edge: what is covered there, and for a shape, room for its headings and the key. */
    uncovered() {
        if (!this.motion.shape) return this.covered;
        const { left, top } = this.covered;
        const side = 34 / this.width;
        return { left: left + side, right: side, top: top + 40 / this.height, bottom: 56 / this.height };
    }

    /** How much of the view is covered by a box in its corner, of so many pixels: at its side, or on a phone, at the top. */
    coverOf({ width, height }) {
        const [across, down] = [width, height].map((pixels) => pixels / this.magnified);
        const beside = across < this.width / 2;
        return { left: beside ? across / this.width : 0, top: beside ? 0 : down / this.height };
    }

    /** Moves the view, without turning it, to show these people beside or under a box in its corner, of so many pixels. */
    glideToPeople(people, box) {
        const points = this.motion.goals.filter((_, i) => people.has(this.nodes[i].profile));
        if (!points.length) return;
        const { position, target } = this.glide?.to || { position: this.camera.position, target: this.controls.target };
        const direction = position.clone().sub(target).normalize();
        const middle = new this.THREE.Box3().setFromPoints(points).getCenter(new this.THREE.Vector3());
        const view = this.viewOf(points, middle, direction, this.coverOf(box));
        const distance = Math.max(view.distance * 1.6, Math.min(this.radius * 0.6, 200)); // with room for the names
        this.glideTo(direction.multiplyScalar(distance).add(view.centre), view.centre, 1200);
    }

    /**
     * The point to look at from this direction, and how far from it to be, for all these points to fit.
     * @param middle the middle of the points
     * @param covered how much of the width is covered at the left and right, and of the height at the top and bottom: 0 to 1
     */
    viewOf(points, middle, direction, covered = { left: 0, top: 0 }) {
        const { Vector3 } = this.THREE;
        const right = new Vector3().crossVectors(this.camera.up, direction).normalize();
        const up = new Vector3().crossVectors(direction, right);
        const half = Math.tan((this.camera.fov * Math.PI) / 360);
        const { left, top, right: end = 0, bottom = 0 } = covered;
        const across = half * this.camera.aspect;
        const corners = points.map((p) => {
            const corner = p.clone().sub(middle);
            return { x: corner.dot(right), y: corner.dot(up), near: corner.dot(direction) };
        });
        // What is near looks bigger, so each edge is fitted on its own, and the camera is moved to suit them all. `low` and
        // `high` are how far the view goes to each side of its middle, for each unit of distance.
        const fit = (axis, low, high) => {
            let below = -Infinity;
            let above = -Infinity;
            for (const corner of corners) {
                below = Math.max(below, low * corner.near - corner[axis]);
                above = Math.max(above, high * corner.near + corner[axis]);
            }
            const middleAt = (distance) => (above - high * distance + low * distance - below) / 2;
            return { distance: (above + below) / (low + high), middleAt };
        };
        const wide = fit("x", across * (1 - 2 * left), across * (1 - 2 * end));
        const tall = fit("y", half * (1 - 2 * bottom), half * (1 - 2 * top));
        const { minDistance, maxDistance } = this.controls;
        const distance = Math.min(Math.max(wide.distance, tall.distance, minDistance) * 1.06, maxDistance);
        const centre = up
            .multiplyScalar(tall.middleAt(distance))
            .addScaledVector(right, wide.middleAt(distance))
            .add(middle);
        return { centre, distance };
    }

    /** Moves the camera smoothly, or at once for people who have asked their computer for less movement. */
    glideTo(position, target, duration) {
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.glide = {
            from: { position: this.camera.position.clone(), target: this.controls.target.clone() },
            to: { position: position.clone(), target: target.clone() },
            start: this.now(),
            duration: still ? 0 : duration,
        };
        this.needsDrawing = true;
    }

    moveAlongGlide() {
        const { from, to, start, duration } = this.glide;
        const done = duration ? Math.min((this.now() - start) / duration, 1) : 1;
        const eased = 1 - (1 - done) ** 3;
        this.camera.position.lerpVectors(from.position, to.position, eased);
        this.controls.target.lerpVectors(from.target, to.target, eased);
        if (done === 1) this.glide = null;
        this.needsDrawing = true;
    }

    /** Brings a person to the middle of the view, coming nearer if they are far away. */
    glideToPerson(index) {
        const target = this.motion.goals[index];
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.setLength(Math.min(offset.length(), Math.max(this.radius * 0.9, 250)));
        this.glideTo(target.clone().add(offset), target, 900);
    }

    /** Brings a person into the view, which stays as it is if they can be seen already. */
    showPerson(index) {
        // While the view is still moving, such as when a group has just been drawn, nobody has set it up.
        if (this.glide || !this.isInView(index)) this.glideToPerson(index);
    }

    /** Whether a person is in the view, and not at its very edge or under a box such as the card. */
    isInView(index) {
        if (!this.motion.isHere(index)) return false;
        this.camera.updateMatrixWorld();
        const point = this.motion.goals[index].clone().project(this.camera);
        if (Math.abs(point.z) > 1) return false;
        const x = ((point.x + 1) * this.width) / 2;
        const y = ((1 - point.y) * this.height) / 2;
        if (Math.min(x, y, this.width - x, this.height - y) < EDGE) return false;
        const view = this.root.getBoundingClientRect();
        return [...this.root.parentElement.children].every((box) => {
            if (box === this.root) return true;
            // The card is measured as tall as it can get, since it grows when the biography arrives.
            const isCard = box.classList.contains("fn3d-card");
            const grows = isCard && getComputedStyle(box.querySelector(".fn3d-card-body")).display !== "none";
            if (grows) box.style.height = "100%";
            const { left, right, top, bottom } = box.getBoundingClientRect();
            if (grows) box.style.height = "";
            const [across, down] = [view.left + x * this.magnified, view.top + y * this.magnified];
            return across < left || across > right || down < top || down > bottom;
        });
    }

    /** Where the mouse is on the canvas, in the units of three.js: -1 to 1, with the middle at 0. */
    pointerAt(event) {
        const rect = this.canvas.getBoundingClientRect();
        return new this.THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            1 - ((event.clientY - rect.top) / rect.height) * 2
        );
    }

    /** The index of the person drawn nearest to the pointer, or -1 if nobody is within `reach` pixels of it. */
    personNear(pointer, reach) {
        const point = new this.THREE.Vector3();
        let nearest = -1;
        let best = reach;
        for (let i = 0; i < this.positions.length; i++) {
            if (!this.motion.isHere(i)) continue;
            point.copy(this.positions[i]).project(this.camera);
            if (Math.abs(point.z) > 1) continue;
            const distance = Math.hypot(
                ((point.x - pointer.x) * this.width) / 2,
                ((point.y - pointer.y) * this.height) / 2
            );
            if (distance < best) {
                best = distance;
                nearest = i;
            }
        }
        return nearest;
    }

    /** The index of the person under the pointer, or nearly, or -1. */
    personAt(event) {
        const rect = this.canvas.getBoundingClientRect();
        const [x, y] = [event.clientX - rect.left, event.clientY - rect.top].map((n) => n / this.magnified);
        for (const [label, { left, top, width }] of this.shownPhotos) {
            if (Math.hypot(x - left - width / 2, y - top - width / 2) < width / 2) return this.labels.indexOf(label);
        }
        const pointer = this.pointerAt(event);
        this.raycaster ||= new this.THREE.Raycaster();
        this.raycaster.setFromCamera(pointer, this.camera);
        const hit = this.raycaster.intersectObject(this.spheres)[0];
        return hit ? hit.instanceId : this.personNear(pointer, PICK_REACH);
    }

    /**
     * Moves the camera nearer (factor below 1) or further away (above 1). What is under the pointer stays there, so any
     * part of the graph can be zoomed into; without a pointer, that is the middle of the view.
     */
    zoom(factor, pointer = null) {
        const { camera } = this;
        this.glide = null;
        const { target, minDistance, maxDistance } = this.controls;
        const { clamp } = this.THREE.MathUtils;
        const forward = camera.getWorldDirection(new this.THREE.Vector3());
        const person = pointer && this.positions[this.personNear(pointer, ZOOM_REACH)];
        // The view turns around the target, so it's first brought level with the person: that alone changes nothing on
        // the screen.
        const depth = person ? person.clone().sub(camera.position).dot(forward) : camera.position.distanceTo(target);
        const from = clamp(depth, minDistance, maxDistance);
        target.copy(camera.position).addScaledVector(forward, from);

        let fixed = person || target.clone();
        if (pointer && !person) {
            const ray = new this.THREE.Vector3(pointer.x, pointer.y, 0.5)
                .unproject(camera)
                .sub(camera.position)
                .normalize();
            fixed = camera.position.clone().addScaledVector(ray, from / ray.dot(forward));
        }
        const scale = clamp(from * factor, minDistance, maxDistance) / from;
        for (const point of [camera.position, target]) point.sub(fixed).multiplyScalar(scale).add(fixed);
        this.needsDrawing = true;
    }

    addPeople() {
        const { THREE } = this;
        const size = Math.min(Math.max(this.radius * 0.011, 3.5), 9);
        this.dotSize = size;
        const geometry = new THREE.SphereGeometry(1, 20, 14);
        this.spheres = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), this.nodes.length);
        this.spheres.frustumCulled = false; // people move
        // Their colours now, and those of their glows: all red, green and blue one after the other.
        this.tints = new Float32Array(this.nodes.length * 3);
        this.glowTints = new Float32Array(this.nodes.length * 3);
        const linked = new Array(this.nodes.length).fill(0);
        for (const { source, target } of this.links) {
            linked[source]++;
            linked[target]++;
        }
        const matrix = new THREE.Matrix4();
        this.colours = this.nodes.map(({ profile }) => new THREE.Color(this.colourOf(profile)));
        this.labels = this.nodes.map(({ profile }, i) => {
            // People with many links are a little bigger.
            const scale = size * (0.85 + Math.min(linked[i], 12) * 0.05);
            this.spheres.setMatrixAt(i, matrix.makeScale(scale, scale, scale).setPosition(this.positions[i]));
            this.spheres.setColorAt(i, this.colours[i]);

            const label = document.createElement("button");
            label.type = "button";
            label.className = this.labelClass(profile);
            const number = document.createElement("b");
            const { numbers = [], total = 0 } = this.numbers.get(profile) || {};
            const others = total > 1 ? ` +${(total - 1).toLocaleString("en")}` : "";
            number.textContent = total ? `${numbers[0]}${others} ` : "";
            const note = document.createElement("i"); // such as how much DNA is shared
            const name = [profile.FirstName || profile.RealName, surnames(profile)].filter(Boolean).join(" ");
            label.append(number, name || displayName(profile), note);
            const wall = BRICK_WALLS[missingParents(profile)];
            const id = profile.Name && ` (${profile.Name})`;
            label.title = `${displayName(profile)}${id}${wall ? `: ${wall.text} on WikiTree` : ""}`;
            label.addEventListener("click", () => this.select(i));
            label.style.display = "none";
            this.labelsRoot.appendChild(label);
            const photo = profile.PhotoData?.url;
            return {
                index: i,
                element: label,
                position: this.positions[i],
                priority: 0,
                size: scale,
                beside: 1,
                note,
                photo,
            };
        });
        this.scene.add(this.spheres);
        this.addGlow(size);
    }

    labelClass(profile, extra = "") {
        return ["fn3d-label", profile === this.start && "fn3d-start", extra].filter(Boolean).join(" ");
    }

    /** Shows the people with a parent missing as blocks of bricks, and dims everyone else; or stops doing so. */
    showWalls(on) {
        if (on && !this.walls) this.addWalls();
        this.wallsShown = on;
        for (const { people } of this.walls || []) {
            for (const i of people) this.labels[i].beside = on ? BRICK_SIZE * Math.SQRT2 : 1; // clear of the corners
        }
        this.emphasise();
    }

    /** Picks out the people who are in more than one place, such as an ancestor on both sides, or stops doing so. */
    showRepeats(on) {
        this.repeatsShown = on;
        this.emphasise();
    }

    /** The walls and the clouds belong to people's places in the family, so they go when people do. */
    showExtras() {
        const opacity = this.motion.treeOpacity ?? 1;
        for (const { mesh } of this.walls || []) mesh.visible = this.wallsShown && opacity === 1;
        if (!this.clouds) return;
        this.clouds.visible = opacity > 0;
        this.clouds.material.opacity = opacity * (this.nodes.length > 1500 ? 0.75 : 1);
    }

    addWalls() {
        const { THREE } = this;
        const geometry = new THREE.BoxGeometry(2, 2, 2);
        geometry.rotateX(Math.PI / 2); // so that the rows of bricks are level
        const matrix = new THREE.Matrix4();
        this.walls = [];
        for (const [kind, { picture, colour }] of Object.entries(BRICK_WALLS)) {
            const people = [...this.nodes.keys()].filter((i) => missingParents(this.nodes[i].profile) === kind);
            if (!people.length) continue;
            const map = new THREE.TextureLoader().load(picture, () => (this.needsDrawing = true));
            map.colorSpace = THREE.SRGBColorSpace;
            const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ map }), people.length);
            people.forEach((person, i) => {
                const scale = this.labels[person].size * BRICK_SIZE;
                mesh.setMatrixAt(i, matrix.makeScale(scale, scale, scale).setPosition(this.motion.home[person]));
            });
            this.scene.add(mesh);
            this.walls.push({ mesh, people, colour: new THREE.Color(colour) });
        }
    }

    /**
     * A hazy cloud of colour for each place, such as each country, around everyone from there. Each person has a puff of
     * haze, and there are more along each link between two people of the same place, so that a family from one place is
     * wrapped in one cloud. Where puffs of one colour overlap, the brighter wins rather than their adding up, so that the cloud is
     * even all through and shows no puffs inside it.
     * @param {?Map<object, string>} colours by profile
     */
    showClouds(colours) {
        const { THREE } = this;
        this.clouds?.geometry.dispose();
        this.clouds?.material.map.dispose();
        this.clouds?.material.dispose();
        this.clouds?.removeFromParent();
        this.clouds = null;
        this.needsDrawing = true;
        if (!colours) return;
        const many = this.nodes.length > 1500;
        const points = [];
        const sizes = [];
        this.cloudPeople = []; // for each puff, the people whose puff it is
        this.cloudColours = [];
        // The sizes of points are reckoned for a view of 90 degrees.
        const wider = 1 / Math.tan((this.camera.fov * Math.PI) / 360);
        const placeColour = this.nodes.map(({ profile }) => colours.get(profile));
        const rgb = new Map([...new Set(placeColour)].filter(Boolean).map((c) => [c, new THREE.Color(c).toArray()]));
        const add = (position, size, people, colour) => {
            points.push(position.x, position.y, position.z);
            sizes.push(size * 2 * wider);
            this.cloudPeople.push(people);
            this.cloudColours.push(rgb.get(colour));
        };
        this.nodes.forEach((node, i) => {
            if (placeColour[i]) add(this.motion.home[i], this.labels[i].size * CLOUD_SIZE, [i], placeColour[i]);
        });
        // Puffs along the links between people of the same place join their clouds into one.
        const along = new THREE.Vector3();
        for (const { source, target } of this.links) {
            const colour = placeColour[source];
            if (!colour || placeColour[target] !== colour) continue;
            const size = ((this.labels[source].size + this.labels[target].size) / 2) * CLOUD_SIZE;
            const length = this.motion.home[source].distanceTo(this.motion.home[target]);
            const steps = Math.min(Math.floor(length / (size * (many ? 0.6 : 0.3))), many ? 6 : 16);
            for (let step = 1; step <= steps; step++) {
                along.lerpVectors(this.motion.home[source], this.motion.home[target], step / (steps + 1));
                add(along, size * 0.9, [source, target], colour);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
        geometry.setAttribute("puff", new THREE.Float32BufferAttribute(sizes, 1));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(sizes.length * 4), 4));
        const material = new THREE.PointsMaterial({
            size: 1,
            map: this.spot(HAZE),
            vertexColors: true,
            // The brighter of the puff and what is behind it, rather than a mixture: puffs of one colour don't add up.
            blending: THREE.CustomBlending,
            blendEquation: THREE.MaxEquation,
            premultipliedAlpha: true, // so that the edges of the puffs fade out
            depthWrite: false,
            depthTest: false,
            fog: false,
        });
        // Points are all of one size unless the shader is told otherwise.
        material.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader
                .replace("uniform float size;", "uniform float size; attribute float puff;")
                .replace("gl_PointSize = size;", "gl_PointSize = size * puff;");
        };
        this.clouds = new THREE.Points(geometry, material);
        // Not "transparent", so that it is drawn first of all, behind everything else.
        this.clouds.renderOrder = -1;
        this.clouds.frustumCulled = false;
        this.scene.add(this.clouds);
        this.emphasise();
    }

    /** Leaves out the pictures that aren't photos, or shows them all. */
    showPhotosOnly(on) {
        this.photosOnly = on;
        // Those that WikiTree didn't answer about are tried again.
        for (const label of this.labels) if (label.photoCheck === "failed") label.photoCheck = "";
        this.needsDrawing = true;
    }

    /** Whether to show someone's picture, for which there is room. If WikiTree has to be asked first, not until it answers. */
    mayShowPhoto(label) {
        if (!this.photosOnly) return true;
        // While the view glides, pictures only pass by. After each answer, it's looked at again which are in view.
        if (!label.photoCheck && !this.glide && this.photoChecks < PHOTO_CHECKS) {
            label.photoCheck = "asked";
            this.photoChecks++;
            this.isPhoto(this.nodes[label.index].profile)
                .then(
                    (isPhoto) => (label.photoCheck = isPhoto ? "photo" : "source"),
                    () => (label.photoCheck = "failed")
                )
                .then(() => {
                    this.photoChecks--;
                    this.needsDrawing = true;
                });
        }
        return label.photoCheck === "photo";
    }

    /** Someone's photo in a circle, only made when it's first shown. The pointer goes through it to the graph. */
    photoOf(label) {
        if (!label.picture) {
            const picture = document.createElement("img");
            picture.className = "fn3d-photo";
            picture.alt = "";
            picture.style.borderColor = `#${this.colours[this.labels.indexOf(label)].getHexString()}`;
            picture.addEventListener("error", () => {
                label.photo = ""; // the dot is shown instead
                picture.remove();
                this.needsDrawing = true;
            });
            picture.classList.toggle("fn3d-dimmed", label.element.classList.contains("fn3d-dimmed"));
            picture.src = WIKITREE + encodeURI(label.photo);
            this.labelsRoot.prepend(picture);
            label.picture = picture;
        }
        return label.picture;
    }

    /** A round white spot that fades outwards: `stops` are [how far from the middle, how opaque]. */
    spot(stops) {
        const picture = document.createElement("canvas");
        picture.width = picture.height = 64;
        const context = picture.getContext("2d");
        const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [distance, opacity] of stops) gradient.addColorStop(distance, `rgba(255, 255, 255, ${opacity})`);
        context.fillStyle = gradient;
        context.fillRect(0, 0, 64, 64);
        return new this.THREE.CanvasTexture(picture);
    }

    /** A soft glow around everyone. */
    addGlow(size) {
        const { THREE } = this;

        const geometry = new THREE.BufferGeometry().setFromPoints(this.positions);
        geometry.setAttribute(
            "color",
            new THREE.Float32BufferAttribute(
                this.colours.flatMap((c) => c.toArray()),
                3
            )
        );
        const material = new THREE.PointsMaterial({
            size: size * 9,
            map: this.spot(GLOW),
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            // Where thousands of people are close together, their glows would add up to white.
            opacity: this.nodes.length > 1000 ? 0.25 : 0.6,
            depthWrite: false,
            fog: false,
        });
        this.glows = new THREE.Points(geometry, material);
        this.glows.frustumCulled = false;
        this.scene.add(this.glows);
    }

    /**
     * Links to children flow down like roots; the others are straight. `this.lines` remembers which part of the drawing
     * belongs to which link, so that links can be dimmed.
     */
    addLinks() {
        const { THREE } = this;
        const pieces = this.links.length > 3000 ? 6 : 14;
        this.lines = [];
        const kinds = Object.keys(LINK_COLOURS).map((type) => [type, false]);
        for (const [type, dashed] of [...kinds, ["parent", true]]) {
            const colour = LINK_COLOURS[type];
            const links = this.links.filter((l) => l.type === type && Boolean(l.nonBiological) === dashed);
            if (!links.length) continue;
            const count = type === "parent" ? pieces : 1;
            const points = [];
            for (const link of links) {
                const from = this.positions[link.source];
                const to = this.positions[link.target];
                const middle = (from.z + to.z) / 2;
                const curve = new THREE.CubicBezierCurve3(
                    from,
                    new THREE.Vector3(from.x, from.y, middle),
                    new THREE.Vector3(to.x, to.y, middle),
                    to
                );
                const path = count > 1 ? curve.getPoints(count) : [from, to];
                for (let i = 0; i < count; i++) points.push(...path[i].toArray(), ...path[i + 1].toArray());
            }
            const lines = this.addLines(points, colour, LINK_WIDTH[type], dashed);
            this.lines.push({ lines, links, count, colour: new THREE.Color(colour) });
        }
        this.colourLinks(() => true);
    }

    /** @param {number[]} points x, y and z of both ends of each piece */
    addLines(points, colour, width, dashed = false) {
        const { LineSegments2, LineSegmentsGeometry, LineMaterial } = this.lib;
        const geometry = new LineSegmentsGeometry().setPositions(points);
        const material = new LineMaterial({
            color: colour,
            linewidth: width,
            fog: true,
            dashed,
            dashSize: 6,
            gapSize: 5,
        });
        const lines = new LineSegments2(geometry, material);
        if (dashed) lines.computeLineDistances();
        this.scene.add(lines);
        return lines;
    }

    /** Dims the links for which `isLit(link)` is false. */
    colourLinks(isLit) {
        const background = new this.THREE.Color(BACKGROUND);
        for (const { lines, links, count, colour } of this.lines) {
            const lit = colour.toArray();
            const dimmed = background.clone().lerp(colour, DIMMED).toArray();
            const colours = links.flatMap((link) => new Array(count * 2).fill(isLit(link) ? lit : dimmed).flat());
            if (!lines.material.vertexColors) {
                lines.geometry.setColors(colours);
                lines.material.color.set("#ffffff");
                lines.material.vertexColors = true;
                lines.material.needsUpdate = true;
            } else {
                const { data } = lines.geometry.attributes.instanceColorStart;
                data.array.set(colours);
                data.needsUpdate = true;
            }
        }
    }

    /**
     * Picks out the people found by name; or else what overlayFor gave; or else the person chosen with their close
     * family; or else the brick walls and those in more than one place, if they are shown. Everyone else is dimmed.
     */
    emphasise() {
        const { selected, found } = this;
        const walls = this.wallsShown && !this.motion.shape ? this.walls : [];
        const wallColours = new Map(walls.flatMap(({ people, colour }) => people.map((i) => [i, colour])));
        const repeats = this.repeatsShown && !this.motion.shape ? this.repeats : [];
        const repeatColour = new this.THREE.Color(REPEAT_COLOUR);
        const glowColours = new Map([...repeats.map((i) => [i, repeatColour]), ...wallColours]);
        const byName = selected < 0 && found.size > 0;
        const overlay = byName ? null : this.overlay;
        const byKind = selected < 0 && !byName && !overlay;
        const lit = new Set(selected >= 0 ? [selected] : byKind ? glowColours.keys() : byName ? found : []);
        if (overlay) {
            this.nodes.forEach(({ profile }, i) => overlay.people.has(profile) && lit.add(i));
        } else if (selected >= 0) {
            for (const { source, target } of this.links) {
                if (source === selected) lit.add(target);
                if (target === selected) lit.add(source);
            }
        }
        const all = !lit.size && !overlay;
        const special = new Map(); // the colours that the overlay gives
        for (const [profile, value] of overlay?.colours || []) special.set(profile, new this.THREE.Color(value));
        const background = new this.THREE.Color(BACKGROUND);
        const colour = new this.THREE.Color();
        const black = new this.THREE.Color(0);
        const shapeColours = new Map();
        for (const [profile, value] of this.shapeColours || []) shapeColours.set(profile, new this.THREE.Color(value));
        this.nodes.forEach(({ profile }, i) => {
            const on = all || lit.has(i);
            const own = special.get(profile) || shapeColours.get(profile) || this.colours[i];
            (on ? own : colour.copy(background).lerp(own, DIMMED)).toArray(this.tints, i * 3);
            (on ? glowColours.get(i) || own : black).toArray(this.glowTints, i * 3);
            const { element, note, picture } = this.labels[i];
            const text = (on && overlay?.notes?.get(profile)) || "";
            if (note.textContent !== text) note.textContent = text;
            picture?.classList.toggle("fn3d-dimmed", !on);
            element.classList.toggle("fn3d-dimmed", !on);
            element.classList.toggle("fn3d-selected", i === selected);
            this.labels[i].priority =
                i === selected ? 3 : (!all && on ? 2 : 0) + (on && profile === this.start ? 0.5 : 0);
        });
        for (const { mesh, people } of walls) {
            people.forEach((person, i) => mesh.setColorAt(i, colour.setScalar(all || lit.has(person) ? 1 : DIMMED)));
            mesh.instanceColor.needsUpdate = true;
        }
        if (this.clouds) {
            const { color } = this.clouds.geometry.attributes;
            this.hazes = this.cloudPeople.map((people, i) => {
                color.setXYZ(i, ...this.cloudColours[i]);
                return all || people.every((person) => lit.has(person)) ? 1 : DIMMED;
            });
        }
        this.colourLinks(
            all
                ? () => true
                : overlay
                ? (link) => overlay.link(link, this.nodes[link.source].profile, this.nodes[link.target].profile)
                : selected >= 0
                ? (link) => link.source === selected || link.target === selected
                : byKind
                ? ({ source, target }) =>
                      wallColours.has(source) || wallColours.has(target) || (lit.has(source) && lit.has(target))
                : (link) => lit.has(link.source) && lit.has(link.target)
        );
        this.showExtras();
        this.motion.paint();
    }

    /** Asks again what to pick out. */
    refresh() {
        this.overlay = this.overlayFor(this.nodes[this.selected]?.profile || null);
        this.emphasise();
    }

    indexOf(profile) {
        return this.nodes.findIndex((node) => node.profile === profile);
    }

    /** Chooses a person by their index, or nobody (-1). */
    select(index, glide = false) {
        const changed = index !== this.selected;
        this.selected = index;
        if (changed) this.refresh();
        this.family = null;
        if (index < 0) {
            this.onSelect(null, {});
            return;
        }
        const family = { parents: [], siblings: [], spouses: [], children: [] };
        const relative = (i) => ({ index: i, profile: this.nodes[i].profile, year: this.nodes[i].year });
        for (const { source, target, type } of this.links) {
            if (type === "bio" || (source !== index && target !== index)) continue;
            const other = source === index ? target : source;
            const list =
                { spouse: "spouses", sibling: "siblings" }[type] || (source === index ? "children" : "parents");
            family[list].push(relative(other));
        }
        const parents = new Set(family.parents.map((p) => p.index));
        const siblings = new Set(
            this.links.filter((l) => l.type === "parent" && parents.has(l.source)).map((l) => l.target)
        );
        siblings.delete(index);
        family.siblings.push(...[...siblings].map(relative));
        for (const list of [family.siblings, family.children]) list.sort((a, b) => a.year - b.year);
        this.family = family;
        if (glide) this.glideToPerson(index);
        this.onSelect(this.nodes[index].profile, family);
    }

    /**
     * The relative to go to from the person chosen, for the arrow keys.
     * @param {"father"|"mother"|"child"|"spouse"|"lastSpouse"|"older"|"younger"} way
     * @returns {number} their index, or -1 if there is nobody
     */
    relativeOf(way) {
        const { selected, family } = this;
        if (selected < 0 || !family) return -1;
        const { profile, year } = this.nodes[selected];
        const { parents, spouses, children } = family;
        const parent = (field, gender) =>
            parents.find((p) => p.profile.Id === Number(profile[field])) ||
            parents.find((p) => p.profile.Gender === gender);
        const besides = (step) => {
            const all = [...family.siblings, { index: selected, year }];
            all.sort((a, b) => a.year - b.year || a.index - b.index);
            return all[all.findIndex((p) => p.index === selected) + step];
        };
        const found = {
            father: () => parent("Father", "Male"),
            mother: () => parent("Mother", "Female"),
            child: () => children[0],
            spouse: () => spouses[0],
            lastSpouse: () => spouses.at(-1),
            older: () => besides(-1),
            younger: () => besides(1),
        }[way]();
        return found?.index ?? -1;
    }

    /** The person to start from when nobody has been chosen: the one everything starts from, or whoever is in the middle. */
    startIndex() {
        const start = this.start ? this.indexOf(this.start) : -1;
        return start >= 0 ? start : this.personNear({ x: 0, y: 0 }, Infinity);
    }

    /** Level rings around everyone, like those of a tree, with their years beside them. */
    addTimeRings() {
        const { THREE } = this;
        const years = this.nodes.map((n) => n.year);
        const span = d3.max(years) - d3.min(years);
        const step = span > 700 ? 100 : span > 250 ? 50 : 25;
        const from = Math.floor(d3.min(years) / step) * step;
        const to = Math.max(Math.ceil(d3.max(years) / step) * step, from + step);
        const { x, y } = this.centre;
        this.ringRadius = Math.max(...this.positions.map((p) => Math.hypot(p.x - x, p.y - y)), 40) * 1.08;
        this.rings = [];
        const points = [];
        const sides = 128;
        for (let year = from; year <= to; year += step) {
            const z = this.levelOf(year);
            for (let i = 0; i < sides; i++) {
                for (const side of [i, i + 1]) {
                    const angle = (side / sides) * Math.PI * 2;
                    points.push(x + Math.cos(angle) * this.ringRadius, y + Math.sin(angle) * this.ringRadius, z);
                }
            }
            const label = document.createElement("div");
            label.className = "fn3d-year";
            label.textContent = year;
            label.style.display = "none";
            this.labelsRoot.appendChild(label);
            const ring = { element: label, position: new THREE.Vector3(x, y, z), priority: 4, isYear: true };
            this.rings.push(ring);
            this.labels.push(ring);
        }
        this.ringLines = this.addLines(points, RING_COLOUR, 1);
        this.ringPoints = [];
        for (let i = 0; i < points.length; i += 24) this.ringPoints.push(new THREE.Vector3().fromArray(points, i));
    }

    /** Keeps the years at the left-hand edge of their rings, from wherever they are seen. */
    placeYears() {
        const right = new this.THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setZ(0).normalize();
        for (const { position } of this.rings) {
            position.x = this.centre.x - right.x * this.ringRadius;
            position.y = this.centre.y - right.y * this.ringRadius;
        }
    }

    addEvents() {
        const { THREE, canvas, controls } = this;
        // On the labels as well as the canvas, so that zooming doesn't stop when the pointer is over a name.
        this.onWheel = (event) => {
            event.preventDefault();
            // Some mice report lines instead of pixels.
            const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
            this.zoom(Math.exp(THREE.MathUtils.clamp(pixels, -50, 50) * 0.005), this.pointerAt(event));
        };
        this.root.addEventListener("wheel", this.onWheel, { passive: false });

        // On a touch screen, two fingers zoom.
        canvas.addEventListener("pointerdown", (e) => (this.controls.enableZoom = e.pointerType === "touch"));
        for (const end of ["pointerup", "pointercancel"]) {
            canvas.addEventListener(end, (e) => e.isPrimary && (this.controls.enableZoom = false));
        }

        controls.addEventListener("start", () => (this.glide = null));

        let pressed = null;
        canvas.addEventListener("pointerdown", (e) => (pressed = { x: e.clientX, y: e.clientY }));
        canvas.addEventListener("click", (event) => {
            if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG_PIXELS) return;
            this.select(this.personAt(event));
        });
        canvas.addEventListener("dblclick", (event) => {
            const person = this.personAt(event);
            if (person < 0) this.resetView();
            else this.select(person, true);
        });
        // The name of the person under the pointer is always shown. Looked up at most once a frame, in animate.
        canvas.addEventListener("pointermove", (event) => {
            if (event.pointerType === "mouse") this.pointerMoved = event.buttons ? null : event;
        });
        canvas.addEventListener("pointerleave", () => {
            this.pointerMoved = null;
            this.hover(-1);
        });
    }

    /** Always shows the name of this person, or of nobody (-1), while the history plays. */
    spotlight(index) {
        this.labels[this.spotlit]?.element.classList.remove("fn3d-spotlit");
        this.labels[index]?.element.classList.add("fn3d-spotlit");
        this.spotlit = index;
        this.needsDrawing = true;
    }

    hover(index) {
        if (index === this.hovered) return;
        this.labels[this.hovered]?.element.classList.remove("fn3d-hovered");
        this.labels[index]?.element.classList.add("fn3d-hovered");
        this.hovered = index;
        this.canvas.style.cursor = index < 0 ? "" : "pointer";
        this.needsDrawing = true;
    }

    /**
     * Picks out the people for whom `classFor(profile)` gives a class name, which their labels get. If there is only one,
     * they are brought into the view.
     */
    highlight(classFor) {
        this.found = new Set();
        this.nodes.forEach(({ profile }, i) => {
            const extra = classFor(profile);
            this.labels[i].element.className = this.labelClass(profile, extra);
            if (extra) this.found.add(i);
        });
        this.selected = -1;
        this.onSelect(null, {});
        this.refresh();
        if (this.found.size === 1) this.showPerson([...this.found][0]);
        return this.found.size;
    }

    resize() {
        const { clientWidth: width, clientHeight: height } = this.root;
        if (width && height && this.clock === null) this.setSize(width / this.magnified, height / this.magnified);
    }

    /**
     * Lays the graph out for a smaller or bigger picture, and shows that at the size of the page: so in a small recording, the
     * names are as big as they should be, and the page shows the same. 1 is as usual.
     */
    magnify(times) {
        if (this.destroyed) return;
        this.magnified = times;
        const size = times === 1 ? "" : `${100 / times}%`;
        Object.assign(this.labelsRoot.style, {
            width: size,
            height: size,
            transformOrigin: "0 0",
            transform: times === 1 ? "" : `scale(${times})`,
        });
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * times);
        this.resize();
    }

    setSize(width, height) {
        this.width = width;
        this.height = height;
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.needsDrawing = true;
    }

    animate() {
        this.frame = requestAnimationFrame(this.animate);
        if (this.clock !== null) return;
        const { film } = this;
        const isDue = film?.isDue();
        if (isDue) this.needsDrawing = true; // the canvas is empty unless it has just been drawn on
        this.advance();
        if (isDue) film.take();
    }

    /**
     * Gets ready for pictures of this size, in the pixels of the page. The view stays as it is, or goes at once to where it was
     * on its way to. Until endCapture, nothing moves but by advance.
     * @param {number} ratio how many pixels to draw for each of the page's
     */
    startCapture(width, height, ratio) {
        this.hover(-1);
        this.pointerMoved = null;
        this.clock = performance.now() + 1e4; // whatever is moving has arrived by then
        this.motion.tick();
        if (this.glide) this.moveAlongGlide();
        this.controls.update();
        const { camera, controls } = this;
        this.captured = { position: camera.position.clone(), target: controls.target.clone() };
        this.labelsRoot.style.visibility = "hidden"; // they are drawn for another size
        this.renderer.setPixelRatio(ratio);
        this.setSize(width, height);
    }

    /** Turns the view around, from what it was at startCapture: 1 is all the way. */
    turnTo(part) {
        const { position, target } = this.captured;
        const up = new this.THREE.Vector3(0, 0, 1);
        const offset = position.clone().sub(target);
        this.camera.position.copy(offset.applyAxisAngle(up, -part * Math.PI * 2).add(target));
    }

    endCapture() {
        if (this.clock === null || this.destroyed) return;
        this.clock = null;
        if (this.motion.history) this.motion.history.before = this.now();
        this.camera.position.copy(this.captured.position);
        this.controls.target.copy(this.captured.target);
        this.labelsRoot.style.visibility = "";
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        this.resize();
    }

    /** Moves everything on, and draws it if anything has changed. While a picture is made, it's told how many seconds passed. */
    advance(seconds = null) {
        this.motion.tick();
        if (this.glide) this.moveAlongGlide();
        if (this.pointerMoved) {
            this.hover(this.personAt(this.pointerMoved));
            this.pointerMoved = null;
        }
        // update() is true while the view is still moving; otherwise there's nothing to redraw.
        if (!this.controls.update(seconds) && !this.needsDrawing && seconds === null) return;
        this.needsDrawing = false;
        // What is beyond the point the view turns around fades away, at any zoom.
        const distance = this.camera.position.distanceTo(this.controls.target);
        this.scene.fog.near = distance;
        this.scene.fog.far = distance + Math.max(this.radius, this.motion.shapeRadius || 0) * 3;
        this.renderer.render(this.scene, this.camera);
        this.placeYears();
        this.placeLabels();
        this.motion.placeHeadings();
    }

    /**
     * Moves the labels to their people. Where labels would overlap, only the most important is shown: the years,
     * then highlighted names, then the people nearest the viewer. (Moving thousands of labels at once is also very slow.)
     */
    placeLabels() {
        const point = new this.THREE.Vector3();
        const candidates = [];
        const hovered = this.labels[this.hovered];
        const spotlit = this.labels[this.spotlit];
        const { near, far, fov } = this.camera;
        const pixels = this.height / 2 / Math.tan((fov * Math.PI) / 360); // how big something 1 unit away looks
        for (const label of this.labels) {
            const { motion } = this;
            const chosen = label === hovered || label.index === this.selected || label.index === this.spotlit;
            const wanted = label.isYear
                ? !motion.away
                : chosen
                ? motion.isHere(label.index)
                : motion.hasName(label.index);
            if (!wanted) continue;
            point.copy(label.position).project(this.camera);
            if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) continue;
            const depth = (2 * near * far) / (far + near - point.z * (far - near));
            // Beside the person, or to the left of the ring.
            const across = (point.x * 0.5 + 0.5) * this.width;
            const radius = label.isYear ? 0 : (label.size * pixels) / depth;
            const x = label.isYear ? Math.max(across - 38, 0) : across + 4 + radius * label.beside;
            const y = (0.5 - point.y * 0.5) * this.height - 8;
            candidates.push({
                label,
                across,
                radius,
                x,
                y,
                order: point.z - (label === hovered || label === spotlit ? 5 : label.priority),
            });
        }
        candidates.sort((a, b) => a.order - b.order);

        const taken = new Set();
        const shown = new Set();
        const photos = new Map();
        for (const { label, across, radius, x: beside, y } of candidates) {
            let x = beside;
            // The bricks of a brick wall matter more than a photo.
            if (label.photo && label.beside === 1 && photos.size < MAX_PHOTOS && !this.motion.away) {
                const { min, max } = PHOTO_PIXELS;
                const width = Math.round(Math.min(Math.max(radius * PHOTO_SIZE, min), max));
                const [left, top] = [across - width / 2, y + 8 - width / 2];
                const cells = [];
                for (let row = Math.floor(top / LABEL_HEIGHT); row <= (top + width) / LABEL_HEIGHT; row++) {
                    for (let column = Math.floor(left / LABEL_CELL); column <= (left + width) / LABEL_CELL; column++) {
                        cells.push(`${row},${column}`);
                    }
                }
                if (!cells.some((cell) => taken.has(cell)) && this.mayShowPhoto(label)) {
                    for (const cell of cells) taken.add(cell);
                    photos.set(label, { left, top, width });
                    const { style } = this.photoOf(label);
                    style.width = style.height = `${width}px`;
                    style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
                    style.display = "";
                    x = left + width + LABEL_CELL + 1;
                }
            }
            const row = Math.floor(y / LABEL_HEIGHT);
            const from = Math.floor(x / LABEL_CELL);
            const to = Math.floor((x + label.element.textContent.length * LABEL_LETTER) / LABEL_CELL);
            const cells = [];
            for (let column = from; column <= to; column++) {
                cells.push(`${row},${column}`, `${row + 1},${column}`);
            }
            if (cells.some((cell) => taken.has(cell))) continue;
            for (const cell of cells) taken.add(cell);
            shown.add(label);
            label.at = [x, y];
            label.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            if (!this.shownLabels.has(label)) label.element.style.display = "";
        }
        for (const label of this.shownLabels) if (!shown.has(label)) label.element.style.display = "none";
        this.shownLabels = shown;
        for (const label of this.shownPhotos.keys()) {
            if (!photos.has(label) && label.picture) label.picture.style.display = "none";
        }
        this.shownPhotos = photos;
    }

    destroy() {
        this.destroyed = true;
        cancelAnimationFrame(this.frame);
        this.resizeObserver.disconnect();
        this.root.removeEventListener("wheel", this.onWheel);
        this.controls.dispose();
        this.scene.traverse((object) => {
            object.geometry?.dispose();
            object.material?.map?.dispose();
            object.material?.dispose();
        });
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.root.replaceChildren();
    }
}
