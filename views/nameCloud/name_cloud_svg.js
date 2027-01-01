/*
Created By: Azure Robinson (Robinson-27225)
*/

import {
    BARK_OPACITY,
    COLORS,
    CROWN_SHADOW_OFFSET,
    CROWN_SHADOW_OPACITY,
    GROUND,
    GROUND_OPACITY,
    BACKDROP_OPACITY,
    HEIGHT,
    INNER_BRANCH_OPACITY,
    LIGHT,
    WIDTH,
    barkLines,
    buildTree,
    colorFor,
    crownColors,
    frameOf,
} from "./name_cloud_core.js";
import { showText, treeFontFamily, treeFontWeight, trunkSpan } from "./name_cloud_draw.js";
import {
    BUTTON_FACTOR,
    IDENTITY,
    clientToView,
    panBy,
    transformText,
    viewScale,
    wheelFactor,
    zoomAbout,
} from "./name_cloud_zoom.js";

const NS = "http://www.w3.org/2000/svg";

function svgElement(name, attributes = {}) {
    const el = document.createElementNS(NS, name);
    Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
}

const round = (n) => Math.round(n * 10) / 10;

/** One path for a set of circles. They are all drawn the same way round, so filling it fills their union. */
function circlesPath(circles) {
    return circles
        .map((c) => {
            const r = round(c.r);
            return `M${round(c.x + c.r)} ${round(c.y)}A${r} ${r} 0 1 0 ${round(c.x - c.r)} ${round(
                c.y
            )}A${r} ${r} 0 1 0 ${round(c.x + c.r)} ${round(c.y)}Z`;
        })
        .join("");
}

/** The oak with its shading: gradients, bark, a patch of ground and a shadow under the leaves. */
function addShadedTree(defs, viewport, tree) {
    // trunk and limbs: shaded across from left to right
    const { left, right } = trunkSpan(tree);
    const bark = svgElement("linearGradient", {
        id: "ncloudBark",
        gradientUnits: "userSpaceOnUse",
        x1: round(left),
        y1: 0,
        x2: round(right),
        y2: 0,
    });
    bark.appendChild(svgElement("stop", { "offset": "0", "stop-color": COLORS.trunkLight }));
    bark.appendChild(svgElement("stop", { "offset": "1", "stop-color": COLORS.trunkDark }));
    defs.appendChild(bark);
    const trunkPath = circlesPath(tree.trunk);
    viewport.appendChild(svgElement("path", { class: "ncloud-trunk", fill: "url(#ncloudBark)", d: trunkPath }));

    // ridges of bark up the trunk, kept inside it
    const trunkClip = svgElement("clipPath", { id: "ncloudTrunkClip" });
    trunkClip.appendChild(svgElement("path", { d: trunkPath }));
    defs.appendChild(trunkClip);
    viewport.appendChild(
        svgElement("path", {
            "class": "ncloud-bark",
            "d": barkLines(tree)
                .map((line) => line.map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join(""))
                .join(""),
            "fill": "none",
            "stroke": COLORS.bark,
            "stroke-width": 2.6,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "opacity": BARK_OPACITY,
            "clip-path": "url(#ncloudTrunkClip)",
            "pointer-events": "none",
        })
    );

    // the ground the trunk stands in: a soft patch that fades out at its edges
    const ground = svgElement("radialGradient", { id: "ncloudGround" });
    ground.appendChild(
        svgElement("stop", { "offset": "0", "stop-color": COLORS.groundCentre, "stop-opacity": GROUND_OPACITY })
    );
    ground.appendChild(svgElement("stop", { "offset": "1", "stop-color": COLORS.groundEdge, "stop-opacity": 0 }));
    defs.appendChild(ground);
    viewport.appendChild(
        svgElement("ellipse", {
            "class": "ncloud-ground",
            "cx": GROUND.x,
            "cy": GROUND.y,
            "rx": GROUND.rx,
            "ry": GROUND.ry,
            "fill": "url(#ncloudGround)",
            "pointer-events": "none",
        })
    );

    // the shadow the leaves cast, so the crown stands out from the trunk behind it
    viewport.appendChild(
        svgElement("path", {
            "class": "ncloud-shadow",
            "d": circlesPath(tree.crown),
            "transform": `translate(${CROWN_SHADOW_OFFSET[0]} ${CROWN_SHADOW_OFFSET[1]})`,
            "fill": COLORS.crownShadow,
            "opacity": CROWN_SHADOW_OPACITY,
            "pointer-events": "none",
        })
    );

    // each clump of leaves is lit at its upper left and shadowed at its lower right
    tree.crown.forEach((lobe, i) => {
        const { lit, shade } = crownColors(lobe);
        const fx = round(lobe.x + LIGHT.dx * lobe.r);
        const fy = round(lobe.y + LIGHT.dy * lobe.r);
        const gradient = svgElement("radialGradient", {
            id: `ncloudLeaf${i}`,
            gradientUnits: "userSpaceOnUse",
            cx: fx,
            cy: fy,
            fx,
            fy,
            r: round(lobe.r * LIGHT.spread),
        });
        gradient.appendChild(svgElement("stop", { "offset": "0", "stop-color": lit }));
        gradient.appendChild(svgElement("stop", { "offset": "1", "stop-color": shade }));
        defs.appendChild(gradient);
        viewport.appendChild(
            svgElement("circle", {
                class: "ncloud-crown",
                cx: round(lobe.x),
                cy: round(lobe.y),
                r: round(lobe.r),
                fill: `url(#ncloudLeaf${i})`,
            })
        );
    });

    // the limbs show faintly through the leaves, as branches do in a real tree
    const clip = svgElement("clipPath", { id: "ncloudCrownClip" });
    tree.crown.forEach((lobe) =>
        clip.appendChild(svgElement("circle", { cx: round(lobe.x), cy: round(lobe.y), r: round(lobe.r) }))
    );
    defs.appendChild(clip);
    viewport.appendChild(
        svgElement("path", {
            "class": "ncloud-inner",
            "d": trunkPath,
            "fill": COLORS.trunkInner,
            "opacity": INNER_BRANCH_OPACITY,
            "clip-path": "url(#ncloudCrownClip)",
            "pointer-events": "none",
        })
    );
}

/** The oak in two flat tones, like a silhouette in word art: a solid crown over a solid trunk, nothing shaded. */
function addFlatTree(viewport, tree) {
    viewport.appendChild(
        svgElement("path", {
            class: "ncloud-trunk",
            fill: COLORS.trunkFlat,
            d: circlesPath(tree.trunk),
        })
    );
    viewport.appendChild(
        svgElement("path", {
            class: "ncloud-crown",
            fill: COLORS.crownFlat,
            d: circlesPath(tree.crown),
        })
    );
}

/** The oak as clip art: a trunk and puffs of leaves, each with a dark outline. */
function addOutlinedTree(defs, viewport, tree) {
    const trunkPath = circlesPath(tree.trunk);
    // The trunk's outline is its shape drawn once fat and dark, and again on top in its own colour, so that only the outer edge
    // of the whole shape is outlined and not every circle that it is made of.
    viewport.appendChild(
        svgElement("path", {
            "class": "ncloud-trunk-outline",
            "d": trunkPath,
            "fill": COLORS.trunkOutline,
            "stroke": COLORS.trunkOutline,
            "stroke-width": 7,
            "stroke-linejoin": "round",
        })
    );
    viewport.appendChild(svgElement("path", { class: "ncloud-trunk", fill: COLORS.trunkOutlined, d: trunkPath }));

    const trunkClip = svgElement("clipPath", { id: "ncloudTrunkClip" });
    trunkClip.appendChild(svgElement("path", { d: trunkPath }));
    defs.appendChild(trunkClip);
    viewport.appendChild(
        svgElement("path", {
            "class": "ncloud-bark",
            "d": barkLines(tree)
                .map((line) => line.map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join(""))
                .join(""),
            "fill": "none",
            "stroke": COLORS.trunkOutline,
            "stroke-width": 2.4,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "opacity": 0.55,
            "clip-path": "url(#ncloudTrunkClip)",
            "pointer-events": "none",
        })
    );

    // puffs of leaves, back to front, each lit at its upper left and drawn round with a dark line
    tree.crown.forEach((lobe, i) => {
        const fx = round(lobe.x + LIGHT.dx * lobe.r);
        const fy = round(lobe.y + LIGHT.dy * lobe.r);
        const gradient = svgElement("radialGradient", {
            id: `ncloudPuff${i}`,
            gradientUnits: "userSpaceOnUse",
            cx: fx,
            cy: fy,
            fx,
            fy,
            r: round(lobe.r * LIGHT.spread),
        });
        gradient.appendChild(svgElement("stop", { "offset": "0", "stop-color": COLORS.crownOutlined[0] }));
        gradient.appendChild(svgElement("stop", { "offset": "1", "stop-color": COLORS.crownOutlined[1] }));
        defs.appendChild(gradient);
        viewport.appendChild(
            svgElement("circle", {
                "class": "ncloud-crown",
                "cx": round(lobe.x),
                "cy": round(lobe.y),
                "r": round(lobe.r),
                "fill": `url(#ncloudPuff${i})`,
                "stroke": COLORS.outline,
                "stroke-width": 3.5,
            })
        );
    });
}

/** A dashed band showing where the profile's header will cover the banner (in the preview only: it is not in saved pictures). */
function addClearGuide(viewport, shape) {
    const band = svgElement("rect", {
        "class": "ncloud-clear-guide",
        "x": round(shape.clear.left),
        "y": round(shape.clear.top),
        "width": round(shape.clear.right - shape.clear.left),
        "height": round(shape.clear.bottom - shape.clear.top),
        "fill": "rgba(0, 0, 0, 0.04)",
        "stroke": "#7a7a70",
        "stroke-width": 1,
        "stroke-dasharray": "4 3",
        "pointer-events": "none",
    });
    const title = svgElement("title", {});
    title.textContent = "Left clear for the profile's header";
    band.appendChild(title);
    viewport.appendChild(band);
}

/** The banner's colour behind the words, over its whole frame. */
function addBannerBackground(viewport, shape) {
    viewport.appendChild(
        svgElement("rect", {
            class: "ncloud-banner-bg",
            x: 0,
            y: 0,
            width: shape.bounds.w,
            height: shape.bounds.h,
            fill: shape.background,
        })
    );
}

/** A picture used as the shape, faintly behind the words, so the outline can be seen. */
function addBackdrop(viewport, shape) {
    if (!shape.picture) return;
    const image = svgElement("image", {
        "class": "ncloud-backdrop",
        "x": 0,
        "y": 0,
        "width": WIDTH,
        "height": HEIGHT,
        "opacity": shape.backdropOpacity ?? BACKDROP_OPACITY,
        "pointer-events": "none",
    });
    image.setAttribute("href", shape.picture);
    viewport.appendChild(image);
}

/**
 * Draw the tree as SVG so the words can be hovered, clicked and zoomed as they are. Returns the group that zoom moves and
 * a map from each surname to its words (a name can appear many times, once big and then small to fill gaps).
 * Each word is a <g class="ncloud-word" data-surname="..."> turned to its angle, holding an invisible box, which makes
 * tiny words easy to hit, and the text.
 */
export function renderTreeSvg(svg, items, tree = buildTree(1)) {
    svg.replaceChildren();
    const frameBox = frameOf(tree);
    svg.setAttribute("viewBox", `0 0 ${frameBox.w} ${frameBox.h}`);
    svg.setAttribute("xmlns", NS);
    svg.setAttribute("font-family", treeFontFamily());
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "A word cloud of names");

    const defs = svgElement("defs");
    svg.appendChild(defs);
    // Everything is clipped to the drawing's own frame. Without this, the part of the trunk's foot that is below the ground
    // shows when the page gives the picture a taller box than its shape (the SVG then shows what lies outside its frame).
    const frame = svgElement("clipPath", { id: "ncloudFrame" });
    frame.appendChild(svgElement("rect", { x: 0, y: 0, width: frameBox.w, height: frameBox.h }));
    defs.appendChild(frame);
    const viewport = svgElement("g", { "class": "ncloud-viewport", "clip-path": "url(#ncloudFrame)" });
    svg.appendChild(viewport);

    // What goes behind the words: the picture the member chose, or an oak, shaded or flat.
    const look = tree.look || "shaded";
    if (tree.kind === "banner") {
        addBannerBackground(viewport, tree);
        if (tree.clear) addClearGuide(viewport, tree);
    } else if (tree.kind === "image") addBackdrop(viewport, tree);
    else if (look === "flat") addFlatTree(viewport, tree);
    else if (look === "outlined") addOutlinedTree(defs, viewport, tree);
    else addShadedTree(defs, viewport, tree);

    const words = new Map();
    items.forEach((item) => {
        const first = !words.has(item.text);
        const group = svgElement("g", {
            "class": "ncloud-word",
            "data-surname": item.text,
            "transform": `translate(${round(item.x)} ${round(item.y)}) rotate(${round(item.angle)})`,
        });
        if (first) {
            // one stop per surname for the keyboard, not one for every small repeat
            group.setAttribute("tabindex", "0");
            group.setAttribute("role", "button");
            group.setAttribute(
                "aria-label",
                `${item.text}, ${item.count} ${item.count === 1 ? "profile" : "profiles"}`
            );
        }
        group.appendChild(
            svgElement("rect", {
                x: round(-item.w / 2),
                y: round(-item.h / 2),
                width: round(item.w),
                height: round(item.h),
                fill: "transparent",
            })
        );
        const text = svgElement("text", {
            "y": round(item.size * 0.04),
            "font-size": item.size,
            "font-weight": treeFontWeight(),
            "text-anchor": "middle",
            "dominant-baseline": "central",
            "fill": colorFor(item, look),
        });
        text.textContent = showText(item.text);
        group.appendChild(text);
        viewport.appendChild(group);
        if (!words.has(item.text)) words.set(item.text, []);
        words.get(item.text).push(group);
    });
    return { viewport, words };
}

/**
 * Wheel to zoom about the pointer, drag to move, and buttons (zoomIn, zoomOut, reset). `wasDragged()` is true just after a drag, so the click that
 * ends a drag is not taken as a click on a word.
 */
export function attachZoom(svg, onChange = () => {}, frameNow = () => undefined) {
    let t = IDENTITY;
    let dragged = false;
    // the drawing is replaced whenever the tree is laid out again, so the group to move is looked up each time
    const show = () => {
        svg.querySelector(".ncloud-viewport")?.setAttribute("transform", transformText(t));
        // until the picture is zoomed or moved, one finger on it scrolls the page, as anywhere else
        svg.style.touchAction = t.k === 1 && !t.x && !t.y ? "pan-x pan-y" : "none";
    };
    const apply = (next) => {
        t = next;
        show();
        onChange(t);
    };
    // the frame of the drawing now shown (the banner's is not the tree's)
    const frame = () => {
        const f = frameNow();
        return f ? { w: f.w, h: f.h } : { w: WIDTH, h: HEIGHT };
    };
    const centre = () => ({ x: frame().w / 2, y: frame().h / 2 });

    svg.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            const p = clientToView(svg.getBoundingClientRect(), event.clientX, event.clientY, frame());
            apply(zoomAbout(t, wheelFactor(event), p.x, p.y));
        },
        { passive: false }
    );

    // A mouse, a pen or a finger drags; two fingers pinch to zoom, about the point between them.
    const down = new Map(); // the pointers now pressed: id -> { x, y }
    let from = null; // where the first went down, to tell a drag from a click or tap
    const middle = () => {
        const points = [...down.values()];
        return {
            x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
            y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
            spread: points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0,
        };
    };
    const move = (event) => {
        if (!down.has(event.pointerId)) return;
        const before = middle();
        down.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const now = middle();
        if (down.size > 1 || Math.abs(event.clientX - from.x) + Math.abs(event.clientY - from.y) > 3) dragged = true;
        if (!dragged) return;
        const rect = svg.getBoundingClientRect();
        const scale = viewScale(rect, frame());
        let next = panBy(t, (now.x - before.x) / scale, (now.y - before.y) / scale);
        if (before.spread && now.spread) {
            const p = clientToView(rect, now.x, now.y, frame());
            next = zoomAbout(next, now.spread / before.spread, p.x, p.y);
        }
        apply(next);
    };
    const up = (event) => {
        down.delete(event.pointerId);
        if (down.size) return;
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", up);
        document.removeEventListener("pointercancel", up);
        setTimeout(() => (dragged = false), 0); // after the click that follows the button coming up
    };
    svg.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || down.size > 1) return;
        if (!down.size) {
            dragged = false;
            from = { x: event.clientX, y: event.clientY };
            document.addEventListener("pointermove", move);
            document.addEventListener("pointerup", up);
            document.addEventListener("pointercancel", up); // the browser took the finger to scroll the page
        }
        down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    show();

    return {
        zoomIn: () => apply(zoomAbout(t, BUTTON_FACTOR, centre().x, centre().y)),
        zoomOut: () => apply(zoomAbout(t, 1 / BUTTON_FACTOR, centre().x, centre().y)),
        reset: () => apply(IDENTITY),
        reapply: show,
        transform: () => t,
        wasDragged: () => dragged,
    };
}
