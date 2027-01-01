/*
 * 3D Family Network: a map to lie on the ground, of the part of the world where the people were. The outlines come from
 * Natural Earth, by way of the packages world-atlas and us-atlas.
 */

const CDN = "https://cdn.jsdelivr.net/npm/";
const WORLD = `${CDN}world-atlas@2.0.2/countries-110m.json`;
const DETAILED = `${CDN}world-atlas@2.0.2/countries-50m.json`;
const STATES = `${CDN}us-atlas@3.0.1/states-10m.json`;
const DETAILED_BELOW = 45; // degrees across: a smaller part of the world than this needs the finer outlines
const PIXELS = 2048; // along the longer side of the picture
const MARGIN = 0.4; // how much more of the map is drawn around the places, at each side, to fade away there
const ROUND = 100; // degrees: more than this is shown as on a map of the world, and less as on a globe seen from above it
const SMALLEST = 5; // degrees: one place alone still has a country around it
const WAIT = 6000; // in milliseconds: after that, the map does without its outlines
const LAND = "#20483a";
const COAST = "#8fc7ab";
const GRID = "#7fb39a";

const loaded = new Map(); // url => promise of the shapes

/** The shapes in a TopoJSON file, as GeoJSON. */
function shapesOf({ transform, arcs, objects }, name) {
    const lines = arcs.map((arc) => {
        let [x, y] = [0, 0];
        return arc.map(([dx, dy]) => {
            x += dx;
            y += dy;
            return [x * transform.scale[0] + transform.translate[0], y * transform.scale[1] + transform.translate[1]];
        });
    });
    // A negative number is an arc drawn the other way round. Each begins where the one before it ended.
    const ring = (numbers) =>
        numbers.flatMap((n, i) => (n < 0 ? lines[~n].slice().reverse() : lines[n]).slice(i ? 1 : 0));
    return objects[name].geometries
        .filter(({ type }) => /Polygon$/.test(type))
        .map(({ type, arcs, properties }) => ({
            type: "Feature",
            properties,
            geometry: {
                type,
                coordinates: type === "Polygon" ? arcs.map(ring) : arcs.map((polygon) => polygon.map(ring)),
            },
        }));
}

/** @returns {Promise<object[]>} empty if they can't be had */
export function loadShapes(url, name) {
    if (!loaded.has(url)) {
        const loading = fetch(url, { signal: AbortSignal.timeout(WAIT) })
            .then((response) => {
                if (!response.ok) throw new Error(`${response.status} for ${url}`);
                return response.json();
            })
            .then((file) => shapesOf(file, name))
            .catch((error) => {
                console.warn("The map has no outlines:", error);
                loaded.delete(url); // it may work the next time
                return [];
            });
        loaded.set(url, loading);
    }
    return loaded.get(url);
}

/** The middle of the part of the globe, from west to east, where these longitudes are: that may be across the Pacific. */
function middleOf(longitudes) {
    const sorted = [...new Set(longitudes)].sort((a, b) => a - b);
    let widest = { gap: sorted[0] + 360 - sorted.at(-1), after: sorted.at(-1) };
    for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i] - sorted[i - 1];
        if (gap > widest.gap) widest = { gap, after: sorted[i - 1] };
    }
    return widest.after + widest.gap + (360 - widest.gap) / 2;
}

/**
 * Lays out the part of the world with these places.
 * @param {{lat: number, lon: number}[]} places
 * @param {number} size how long the longer side of the part with the places should be
 * @returns {{at: (place: object) => [number, number], width: number, height: number, draw: () => Promise<HTMLCanvasElement>}}
 *   where places are, from the middle of the map, and how big the map is with its margins
 */
export function mapOf(places, size) {
    const longitude = middleOf(places.map((p) => p.lon));
    const latitude = d3.mean(d3.extent(places, (p) => p.lat));
    const across = d3.max(places, (p) => Math.abs(((p.lon - longitude + 540) % 360) - 180)) * 2;
    // Both show areas as big as they are, so that Greenland doesn't look like the most important place.
    const projection = (
        across > ROUND
            ? d3.geoEqualEarth().rotate([-longitude, 0])
            : d3.geoAzimuthalEqualArea().rotate([-longitude, -latitude])
    )
        .scale(180 / Math.PI) // about one for each degree
        .translate([0, 0]);
    const points = places.map(({ lon, lat }) => projection([lon, lat]));
    const [[left, right], [top, bottom]] = [0, 1].map((axis) => d3.extent(points, (p) => p[axis]));
    const middle = [(left + right) / 2, (top + bottom) / 2];
    // Not a thin strip, even if all the places are on one line.
    const longer = Math.max(right - left, bottom - top, SMALLEST);
    const [wide, tall] = [right - left, bottom - top].map(
        (side) => Math.max(side, longer * 0.45) + longer * MARGIN * 2
    );
    const scale = size / longer;
    const at = (place) => {
        const [x, y] = projection([place.lon, place.lat]);
        return [(x - middle[0]) * scale, (middle[1] - y) * scale]; // north is up here, but down in a picture
    };

    async function draw() {
        const outlines = [loadShapes(...(longer < DETAILED_BELOW ? [DETAILED, "countries"] : [WORLD, "countries"]))];
        const america = places.filter((p) => p.country === "United States").length > 1;
        if (america) outlines.push(loadShapes(STATES, "states"));
        const [countries, states = []] = await Promise.all(outlines);
        const canvas = document.createElement("canvas");
        const pixels = PIXELS / Math.max(wide, tall);
        canvas.width = Math.round(wide * pixels);
        canvas.height = Math.round(tall * pixels);
        const context = canvas.getContext("2d");
        projection
            .scale((180 / Math.PI) * pixels)
            .translate([canvas.width / 2 - middle[0] * pixels, canvas.height / 2 - middle[1] * pixels])
            .clipExtent([
                [-5, -5],
                [canvas.width + 5, canvas.height + 5],
            ]);
        const path = d3.geoPath(projection, context);
        const stroke = (shape, colour, width, opacity) => {
            context.beginPath();
            path(shape);
            context.strokeStyle = colour;
            context.lineWidth = width;
            context.globalAlpha = opacity;
            context.stroke();
        };
        const step = [1, 2, 5, 10, 15].find((s) => longer / s < 9) || 30;
        stroke(d3.geoGraticule().step([step, step])(), GRID, 1.5, 0.13);
        const all = { type: "FeatureCollection", features: countries };
        context.beginPath();
        path(all);
        context.fillStyle = LAND;
        context.globalAlpha = 0.9;
        context.fill();
        stroke({ type: "FeatureCollection", features: states }, COAST, 1.5, 0.28);
        stroke(all, COAST, 2.5, 0.45);

        // Fades away towards the edges.
        context.globalAlpha = 1;
        context.globalCompositeOperation = "destination-in";
        for (const [x, y] of [
            [canvas.width, 0],
            [0, canvas.height],
        ]) {
            const fade = context.createLinearGradient(0, 0, x, y);
            for (const [stop, opacity] of [
                [0, 0],
                [0.2, 1],
                [0.8, 1],
                [1, 0],
            ]) {
                fade.addColorStop(stop, `rgba(0, 0, 0, ${opacity})`);
            }
            context.fillStyle = fade;
            context.fillRect(0, 0, canvas.width, canvas.height);
        }
        return canvas;
    }

    return { at, width: wide * scale, height: tall * scale, draw };
}
