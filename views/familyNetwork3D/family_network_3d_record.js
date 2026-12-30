/*
 * 3D Family Network: pictures of the graph, still or moving. The names, years and photos lie over the 3D drawing as
 * elements of the page, so they are drawn again here, on top of each frame.
 *
 * A spin or a history isn't made by watching the screen: the graph is moved on by one frame at a time, however long that takes.
 * So it runs smoothly even if the computer is slow. Only what people do themselves is recorded as it happens. Nothing leaves
 * the browser.
 */

// Only downloaded when something is recorded.
const GIF_URL = "https://cdn.jsdelivr.net/npm/gifenc@1.0.3/+esm";
const MP4_URL = "https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/+esm";
const SPARK_SECONDS = 4.2; // as in Motion: a spin takes whole rounds of the sparks, so that it joins up
const HOLD_SECONDS = 2; // how long the end of the history stays
/**
 * `side` is the longer side of the picture, and `ratio` how many of its pixels go into one of the page's: the names stay the
 * same size as on the page, however small the picture is. `spin` is how long a turn takes, and `longest` is for the
 * history, and `live` for what people do themselves, all in seconds.
 */
const FORMATS = {
    gif: { side: 640, ratio: 1, rate: 12.5, spin: 24, longest: 12, live: 30, type: "image/gif" }, // GIFs count hundredths of a second
    mp4: { side: 1280, ratio: 4 / 3, rate: 30, spin: 60, longest: Infinity, live: 180, type: "video/mp4" },
};
const STILL_RATIO = 2;
const COLOURS = 255; // in a GIF, and one more that means "as before"
const BITS_PER_SECOND = { spin: 3e6, history: 6e6, live: 6e6 }; // a slow turn changes little from one frame to the next
const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028"]; // H.264, which plays everywhere, from the best
const PHOTO_WAIT = 8000; // in milliseconds
const DARK = "#0a1612";
const GOLD = "#ffd45e";

/** Lets the page do something else for a moment, without waiting for the screen, which a hidden tab doesn't have. */
const breathe = () =>
    new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
            port1.close();
            resolve();
        };
        port2.postMessage(null);
    });

/** The best setting of this browser for making a video, or null if it can't. */
async function videoConfig(width, height, bitrate = BITS_PER_SECOND.history) {
    if (!window.VideoEncoder) return null;
    for (const codec of CODECS) {
        const config = { codec, width, height, bitrate, framerate: FORMATS.mp4.rate };
        const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({}));
        if (supported) return config;
    }
    return null;
}

export const canMakeVideo = async () => Boolean(await videoConfig(1280, 720));

/** Draws the graph, with everything that lies over it, on a canvas. */
class Painter {
    /**
     * @param {NetworkScene} scene
     * @param {HTMLElement} stage the part of the page with the graph, its key and the player
     * @param {string} title
     */
    constructor(scene, stage, title) {
        this.scene = scene;
        this.stage = stage;
        this.title = title;
        this.photos = new Map(); // address => a promise of the picture, or of null
        this.loaded = new Map(); // address => the picture, once it's here
        this.missing = new Set(); // the photos that couldn't be used
        this.canvas = document.createElement("canvas");
        this.context = this.canvas.getContext("2d", { willReadFrequently: true });
    }

    /** @param {number} ratio how many pixels go into one of the page's */
    setSize(width, height, ratio) {
        this.canvas.width = Math.round(width * ratio);
        this.canvas.height = Math.round(height * ratio);
        this.playerScale = Math.min(Math.max(height / this.stage.clientHeight, 0.6), 1);
    }

    /** The photo from WikiTree. The copy in the browser's cache can't be used here, as it was fetched for showing only. */
    photo(address) {
        if (!this.photos.has(address)) {
            const signal = AbortSignal.timeout(PHOTO_WAIT);
            const picture = fetch(address, { credentials: "include", cache: "reload", signal })
                .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(response.status))))
                .then((blob) => createImageBitmap(blob))
                .then((bitmap) => {
                    this.loaded.set(address, bitmap);
                    return bitmap;
                })
                .catch(() => {
                    this.missing.add(address);
                    return null;
                });
            this.photos.set(address, picture);
        }
        return this.photos.get(address);
    }

    /** To be called as soon as the scene has drawn itself: a moment later, its canvas is empty. */
    async paint() {
        this.paintGraph();
        await Promise.all(this.photosShown().map(([label]) => this.photo(label.picture.src)));
        this.paintRest();
    }

    /** The same, without waiting for photos: those that aren't here yet are left out for now. */
    paintNow() {
        this.paintGraph();
        for (const [label] of this.photosShown()) this.photo(label.picture.src);
        this.paintRest();
    }

    photosShown() {
        return [...this.scene.shownPhotos].filter(([label]) => label.picture);
    }

    paintGraph() {
        const { context, scene, canvas } = this;
        const { width, height } = scene;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalAlpha = 1;
        // If the graph has changed its shape since the recording began, there is a dark strip at two sides.
        const fit = Math.min(canvas.width / width, canvas.height / height);
        const [left, top] = [(canvas.width - width * fit) / 2, (canvas.height - height * fit) / 2];
        context.fillStyle = DARK;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.setTransform(fit, 0, 0, fit, left, top);
        this.paintBackground(width, height);
        context.drawImage(scene.canvas, 0, 0, width, height);
    }

    paintRest() {
        const { context, scene } = this;
        const { width, height } = scene;
        context.save();
        context.beginPath();
        context.rect(0, 0, width, height);
        context.clip();
        for (const [label, place] of this.photosShown()) {
            const picture = this.loaded.get(label.picture.src);
            if (picture) this.paintPhoto(picture, place, label.picture);
        }
        // The most important last, so that they are on top.
        for (const label of [...scene.shownLabels].reverse()) this.paintLabel(label);
        for (const heading of scene.motion.props?.headings || []) this.paintHeading(heading);
        this.paintPlayer(width);
        this.paintFoot(width, height);
        context.restore();
    }

    /** The same gradient as in the style sheet. */
    paintBackground(width, height) {
        const { context } = this;
        const [across, down] = [(width / 2) * Math.SQRT2, height * 0.55 * Math.SQRT2];
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, "#1d3b30");
        gradient.addColorStop(0.55, "#12251e");
        gradient.addColorStop(1, DARK);
        context.save();
        context.translate(width / 2, height * 0.45);
        context.scale(across, down);
        context.fillStyle = gradient;
        context.fillRect(-width / 2 / across, (-height * 0.45) / down, width / across, height / down);
        context.restore();
    }

    paintPhoto(picture, { left, top, width }, element) {
        const { context } = this;
        const side = Math.min(picture.width, picture.height);
        const [x, y] = [left + width / 2, top + width / 2];
        context.save();
        context.globalAlpha = Number(getComputedStyle(element).opacity);
        context.beginPath();
        context.arc(x, y, width / 2 - 1, 0, Math.PI * 2);
        context.save();
        context.clip();
        const [cropLeft, cropTop] = [(picture.width - side) / 2, (picture.height - side) * 0.2]; // as in the style sheet
        context.drawImage(picture, cropLeft, cropTop, side, side, left, top, width, width);
        context.restore();
        context.lineWidth = 2;
        context.strokeStyle = element.style.borderColor;
        context.stroke();
        context.restore();
    }

    /** Writes text with a dark edge, and gives its width. */
    write(text, x, y, { font, colour, edge = true, align = "left", most }) {
        const { context } = this;
        Object.assign(context, { font, textAlign: align, textBaseline: "middle", lineJoin: "round" });
        if (edge) {
            context.lineWidth = 3;
            context.strokeStyle = `${DARK}cc`;
            context.strokeText(text, x, y, most);
        }
        context.fillStyle = colour;
        context.fillText(text, x, y, most);
        return context.measureText(text).width;
    }

    /** Someone's name, or a year, as it looks on the page. */
    paintLabel({ element, at }) {
        if (!at) return;
        const { context } = this;
        const [x, y] = at;
        const style = getComputedStyle(element);
        const pieces = [...element.childNodes]
            .filter((node) => node.textContent)
            .map((node) => {
                const { color, fontWeight } = node.nodeType === Node.ELEMENT_NODE ? getComputedStyle(node) : style;
                return { text: node.textContent, colour: color, font: `${fontWeight} 11px Roboto, sans-serif` };
            });
        const width = pieces.reduce((sum, { text, font }) => {
            context.font = font;
            return sum + context.measureText(text).width;
        }, 0);
        const filled = !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor);
        context.save();
        context.globalAlpha = Number(style.opacity);
        context.beginPath();
        context.roundRect(x, y, width + 8, 15, 4);
        if (filled) {
            context.fillStyle = style.backgroundColor;
            context.fill();
        }
        if (element.classList.contains("fn3d-start")) {
            context.lineWidth = 1;
            context.strokeStyle = "#fcb815";
            context.stroke();
        }
        let left = x + 4;
        for (const { text, ...look } of pieces) left += this.write(text, left, y + 8, { ...look, edge: !filled });
        context.restore();
    }

    /** What stands over the towers of a shape. */
    paintHeading({ element, small, at }) {
        const { visibility, opacity, color } = element.style;
        if (visibility === "hidden" || !at) return;
        const { context } = this;
        const [x, y] = at;
        context.save();
        context.globalAlpha = opacity === "" ? 1 : Number(opacity);
        const name = element.querySelector("b");
        const note = small.textContent;
        const colour = color || getComputedStyle(element).color;
        const line = y - (note ? 22 : 8);
        if (note) this.write(note, x, y - 8, { font: "12px Roboto, sans-serif", colour: "#f1f5ee", align: "center" });
        const width = this.write(name.textContent, x, line, {
            font: "600 13px Roboto, sans-serif",
            colour,
            align: "center",
        });
        const dot = name.querySelector("i");
        if (dot) this.paintDot(dot.style.background, x - width / 2 - 10, line, 4.5);
        context.restore();
    }

    paintDot(colour, x, y, radius) {
        const { context } = this;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fillStyle = colour;
        context.fill();
    }

    /** The year, how many are living, and what happens, while the history plays. */
    paintPlayer(width) {
        const player = this.stage.querySelector(".fn3d-player");
        if (player.hidden) return;
        const { context, playerScale } = this;
        const [year, counts, event] = ["year", "counts", "event"].map(
            (part) => player.querySelector(`.fn3d-player-${part}`).textContent
        );
        const [middle, most] = [width / 2, width - 40];
        context.save();
        const size = Math.round(64 * playerScale);
        this.write(year, middle, 6 + size / 2, {
            font: `300 ${size}px Roboto, sans-serif`,
            colour: GOLD,
            align: "center",
        });
        const font = "14px Roboto, sans-serif";
        this.write(counts, middle, size + 16, { font, colour: "#e6ede4", align: "center", most });
        if (event) {
            context.font = font;
            const wide = Math.min(context.measureText(event).width, most) + 24;
            context.fillStyle = `${DARK}cc`;
            context.beginPath();
            context.roundRect(middle - wide / 2, size + 30, wide, 26, 13);
            context.fill();
            this.write(event, middle, size + 43, { font, colour: "#e6ede4", edge: false, align: "center", most });
        }
        context.restore();
    }

    /** What the colours mean, if the key is shown on the page: lines of [{text, paint}]. */
    keyLines() {
        const isShown = (element) => element.offsetParent && element.textContent.trim();
        const lines = [...this.stage.querySelectorAll(".fn3d-dna-key, .fn3d-key > div")].filter(isShown);
        return lines.map((line) => {
            if (!line.children.length) return [{ text: line.textContent.trim(), room: 0 }];
            const entries = [...line.children].filter(
                (entry) => isShown(entry) && !entry.querySelector("input:not(:checked)")
            );
            return entries.map((entry) => {
                const sign = entry.querySelector("i, b, img");
                return { text: entry.textContent.trim(), sign, room: sign ? (sign.tagName === "I" ? 29 : 18) : 0 };
            });
        });
    }

    paintSign(sign, x, y) {
        const { context } = this;
        if (sign.tagName === "IMG") {
            if (sign.complete && sign.naturalWidth) context.drawImage(sign, x, y - 7, 14, 14);
        } else if (sign.tagName === "B") {
            this.paintDot(sign.style.background, x + 7, y, 6);
        } else {
            const { backgroundColor, backgroundImage } = getComputedStyle(sign);
            const dashed = backgroundImage !== "none"; // the links to parents who aren't biological
            context.fillStyle = dashed ? backgroundImage.match(/rgba?\([^)]*\)/)[0] : backgroundColor;
            for (const from of dashed ? [0, 9, 18] : [0]) context.fillRect(x + from, y - 1.5, dashed ? 6 : 24, 3);
        }
    }

    /** What the picture shows, where it's from, and the key. */
    paintFoot(width, height) {
        const { context } = this;
        const font = "11px Roboto, sans-serif";
        context.save();
        context.font = font;
        const rows = []; // of the key, broken where they would be too long
        for (const line of this.keyLines()) {
            let left = Infinity;
            for (const entry of line) {
                const long = entry.room + context.measureText(entry.text).width;
                if (left + long > width - 12) {
                    rows.push([]);
                    left = 12;
                }
                rows.at(-1).push({ ...entry, x: left });
                left += long + 14;
            }
        }
        const top = height - 30 - rows.length * 17;
        const shade = context.createLinearGradient(0, top - 26, 0, top + 14);
        shade.addColorStop(0, `${DARK}00`);
        shade.addColorStop(1, `${DARK}d9`);
        context.fillStyle = shade;
        context.fillRect(0, top - 26, width, height - top + 26);

        const credit = "WikiTree 3D Family Network";
        const room = width - 24 - context.measureText(credit).width - 16;
        this.write(credit, width - 12, top + 12, { font, colour: "#9dbfae", align: "right" });
        this.write(this.title, 12, top + 12, {
            font: "600 14px Roboto, sans-serif",
            colour: "#ffffff",
            most: Math.max(room, 80),
        });
        rows.forEach((row, i) => {
            const y = top + 32 + i * 17;
            for (const { text, sign, room: before, x } of row) {
                if (sign) this.paintSign(sign, x, y);
                this.write(text, x + before, y, { font, colour: "#e6ede4" });
            }
        });
        context.restore();
    }

    pixels() {
        return this.context.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
    }
}

/**
 * The colours of a GIF, chosen from a few pictures of what will be in it, and all the shades of the gold of the history. One
 * choice for all the frames lets each hold only what has changed, which makes the file several times smaller.
 */
function paletteOf(pictures, quantize) {
    const every = 4; // enough to go by
    const gold = [252, 184, 21];
    const dark = [18, 37, 30];
    const shades = 2000;
    const sample = new Uint8Array(pictures.reduce((sum, p) => sum + Math.ceil(p.length / 4 / every) * 4, shades * 4));
    let end = 0;
    for (const picture of pictures) {
        for (let i = 0; i < picture.length; i += 4 * every, end += 4) {
            for (let c = 0; c < 4; c++) sample[end + c] = picture[i + c];
        }
    }
    for (let i = 0; i < shades; i++, end += 4) {
        for (let c = 0; c < 3; c++) sample[end + c] = dark[c] + ((gold[c] - dark[c]) * i) / shades;
        sample[end + 3] = 255;
    }
    return quantize(sample, COLOURS);
}

async function gifWriter(rate) {
    const { GIFEncoder, applyPalette, quantize } = await import(GIF_URL);
    const gif = GIFEncoder();
    let colours;
    let palette;
    let before = null;
    let waiting = null; // the last frame of a live recording, until it's known how long it stays
    let written = 0; // up to when, in hundredths of a second
    const write = ({ changed, isFirst, width, height }, delay) =>
        gif.writeFrame(changed, width, height, {
            palette: isFirst ? palette : undefined,
            delay,
            transparent: !isFirst,
            transparentIndex: colours.length, // the last of the palette
            dispose: 1, // what is there stays there
        });
    const frameOf = (painter) => {
        const { width, height } = painter.canvas;
        const now = applyPalette(painter.pixels(), colours);
        const changed = now.slice();
        const same = colours.length;
        if (before) for (let i = 0; i < now.length; i++) if (now[i] === before[i]) changed[i] = same;
        const isFirst = !before;
        before = now;
        return { changed, isFirst, width, height };
    };
    const writeWaiting = (time) => {
        const until = Math.max(Math.round(time * 100), written + 2);
        if (waiting) write(waiting, (until - written) * 10);
        if (waiting) written = until;
    };
    return {
        prepare(pictures) {
            colours = paletteOf(pictures, quantize);
            palette = [...colours, [0, 0, 0]];
        },
        add(painter, _, seconds = 1 / rate) {
            write(frameOf(painter), seconds * 1000);
        },
        /** For a live recording: `time` is in seconds from its start. */
        addAt(painter, time) {
            writeWaiting(time);
            waiting = frameOf(painter);
        },
        finish(time) {
            writeWaiting(time);
            gif.finish();
            return gif.bytes();
        },
        close() {},
    };
}

async function videoWriter(rate, width, height, bitrate) {
    const config = await videoConfig(width, height, bitrate);
    if (!config) throw new Error("this browser can't make videos. Try a GIF instead.");
    const { ArrayBufferTarget, Muxer } = await import(MP4_URL);
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: "avc", width, height }, fastStart: "in-memory" });
    let problem = null;
    const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (error) => (problem = error),
    });
    encoder.configure(config);
    let count = 0;
    let nextKey = 0; // when a live recording needs a whole picture again, in seconds
    const encode = async (canvas) => {
        const frame = new VideoFrame(canvas, { timestamp: (count * 1e6) / rate, duration: 1e6 / rate });
        encoder.encode(frame, { keyFrame: count % (rate * 2) === 0 });
        frame.close();
        count++;
        while (encoder.encodeQueueSize > 4 && !problem) await breathe();
        if (problem) throw problem;
    };
    return {
        async add(painter, signal, seconds = 0) {
            for (let i = 0; i < Math.max(1, Math.round(seconds * rate)); i++) {
                signal.throwIfAborted();
                await encode(painter.canvas);
            }
        },
        /** For a live recording: `time` is in seconds from its start. A frame is left out if the encoder is behind. */
        addAt(painter, time) {
            if (problem) throw problem;
            if (encoder.encodeQueueSize > 4) return;
            const frame = new VideoFrame(painter.canvas, { timestamp: Math.round(time * 1e6), duration: 1e6 / rate });
            encoder.encode(frame, { keyFrame: time >= nextKey });
            frame.close();
            if (time >= nextKey) nextKey = time + 2;
        },
        async finish() {
            await encoder.flush();
            if (problem) throw problem;
            muxer.finalize();
            return target.buffer;
        },
        close: () => encoder.state !== "closed" && encoder.close(),
    };
}

/** The graph as it is on the page, twice as sharp. */
export async function takePicture(scene, stage, title) {
    const painter = new Painter(scene, stage, title);
    const { width, height } = scene;
    painter.setSize(width, height, STILL_RATIO);
    scene.startCapture(width, height, STILL_RATIO);
    try {
        scene.advance(0);
        await painter.paint();
    } finally {
        scene.endCapture();
    }
    const blob = await new Promise((resolve) => painter.canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("the picture is too big for this browser.");
    return { blob, missing: painter.missing.size };
}

/** What a recording is painted with and written with, and how big it is. */
async function getReady(scene, stage, { what, format, title }) {
    const { side, ratio, rate } = FORMATS[format];
    const scale = side / ratio / Math.max(scene.width, scene.height);
    // A video needs even numbers.
    const [width, height] = [scene.width, scene.height].map((n) => Math.round((n * scale * ratio) / 2) * 2);
    const painter = new Painter(scene, stage, title);
    painter.setSize(width / ratio, height / ratio, ratio);
    await document.fonts?.ready;
    const writer =
        format === "gif" ? await gifWriter(rate) : await videoWriter(rate, width, height, BITS_PER_SECOND[what]);
    return { painter, writer, width, height, scale };
}

/**
 * Records what people do themselves in the graph, as it happens, until `stop` is aborted or it's long enough.
 * @param {NetworkScene} scene
 * @param {HTMLElement} stage
 * @param {object} options as for record, and:
 * @param {AbortSignal} options.stop ends the recording and keeps it, while `signal` throws it away
 * @param {(time: number, most: number) => void} options.onTime told how many seconds have been recorded, and can be
 * @returns {Promise<{blob: Blob, missing: number}>}
 */
export async function recordLive(scene, stage, { format, title, signal, stop, onTime }) {
    const { rate, live: most, type } = FORMATS[format];
    const { painter, writer, scale } = await getReady(scene, stage, { what: "live", format, title });
    try {
        signal.throwIfAborted();
        if (stop.aborted || scene.destroyed) throw new Error("the graph changed before it began.");
        scene.magnify(1 / scale);
        if (writer.prepare) {
            // All at once, so that nobody sees the graph jump.
            scene.captured = { position: scene.camera.position.clone(), target: scene.controls.target.clone() };
            const pictures = [0.25, 0.5, 0.75, 0].map((turn) => {
                scene.turnTo(turn);
                scene.advance(0);
                painter.paintNow();
                return painter.pixels();
            });
            writer.prepare(pictures);
        }
        let time = 0;
        await new Promise((resolve, reject) => {
            let before = null; // so that the first frame is at 0, as a video needs
            let next = 0;
            const end = (settle) => (value) => {
                scene.film = null;
                settle(value);
            };
            stop.addEventListener("abort", end(resolve));
            signal.addEventListener("abort", () => end(reject)(signal.reason));
            scene.film = {
                isDue() {
                    // In a hidden tab, nothing is drawn: that time is left out.
                    const now = performance.now();
                    time += Math.min(now - (before ?? now), 250) / 1000;
                    before = now;
                    return time >= next;
                },
                take() {
                    try {
                        painter.paintNow();
                        writer.addAt(painter, time);
                        next = Math.max(next + 1 / rate, time);
                        onTime(time, most);
                        if (time >= most) end(resolve)();
                    } catch (error) {
                        end(reject)(error);
                    }
                },
            };
        });
        scene.magnify(1);
        const bytes = await writer.finish(time);
        signal.throwIfAborted();
        return { blob: new Blob([bytes], { type }), missing: painter.missing.size };
    } finally {
        writer.close();
        scene.magnify(1);
    }
}

/**
 * Records the graph turning once around, or the history of the family, which has to have been started.
 * @param {NetworkScene} scene
 * @param {HTMLElement} stage
 * @param {object} options
 * @param {"spin"|"history"} options.what
 * @param {"gif"|"mp4"} options.format
 * @param {string} options.title
 * @param {AbortSignal} options.signal
 * @param {(part: number) => void} options.onProgress from 0 to 1
 * @returns {Promise<{blob: Blob, missing: number}>} `missing` is how many photos couldn't be used
 */
export async function record(scene, stage, { what, format, title, signal, onProgress }) {
    const { ratio, rate, spin, longest, type } = FORMATS[format];
    const { painter, writer, width, height } = await getReady(scene, stage, { what, format, title });
    try {
        signal.throwIfAborted();
        scene.startCapture(width / ratio, height / ratio, ratio);
        // The names on the page are placed for its own size and stay hidden, so the recording itself is shown instead.
        painter.canvas.className = "fn3d-filming";
        stage.append(painter.canvas);
        const { motion } = scene;
        const isHistory = what === "history";
        const { history } = motion;
        if (history) history.playing = false;

        if (writer.prepare) {
            const year = history?.year;
            if (isHistory) motion.goToYear(history.to); // when everyone is there
            const pictures = [];
            for (const turn of [0, 0.25, 0.5, 0.75]) {
                scene.turnTo(turn);
                scene.advance(0);
                await painter.paint();
                signal.throwIfAborted();
                pictures.push(painter.pixels());
            }
            scene.turnTo(0);
            writer.prepare(pictures);
            if (history) motion.goToYear(year);
        }

        const length = isHistory ? history.times.at(-1) : Math.max(1, Math.round(spin / SPARK_SECONDS)) * SPARK_SECONDS;
        const frames = Math.round((isHistory ? Math.min(length, longest) : spin) * rate);
        if (isHistory) {
            history.speed = 1;
            scene.clock += 1e4; // so that what happened last isn't still shown
            motion.goToYear(history.from);
            history.playing = true;
            history.before = scene.now();
        }
        for (let i = 0; i < frames; i++) {
            const last = i === frames - 1;
            if (!isHistory) scene.turnTo(i / frames);
            else if (last) motion.goToYear(history.to);
            const seconds = i ? length / frames : 0;
            scene.clock += seconds * 1000;
            scene.advance(seconds);
            await painter.paint();
            signal.throwIfAborted();
            await writer.add(painter, signal, isHistory && last ? HOLD_SECONDS : undefined);
            onProgress((i + 1) / frames);
            await breathe();
            signal.throwIfAborted();
        }
        const bytes = await writer.finish();
        return { blob: new Blob([bytes], { type }), missing: painter.missing.size };
    } finally {
        writer.close();
        painter.canvas.remove();
        scene.endCapture();
    }
}
