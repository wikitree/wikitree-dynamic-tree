/*
 * Allied Families: the page inside the view container. The family editor, the chart, the side panel, the tooltip and
 * the selection.
 */

import {
    PALETTE,
    INLAW,
    BAR,
    AXIS,
    PAD,
    build,
    layout,
    label,
    loadFromWikiTree,
    name,
    resolveIds,
    startFamily,
} from "./allied_families_model.js";
import { EXAMPLE_FAMILIES, examplePeople } from "./allied_families_example.js";
import { cellMarriages, count, esc, wheelDelta } from "./allied_families_util.js";
import { renderMatrix } from "./allied_families_matrix.js";
import { renderConnections } from "./allied_families_connections.js";
import { renderReport } from "./allied_families_report.js";
import { renderStreams } from "./allied_families_streams.js";
import { discover } from "./allied_families_discover.js";
import { peopleIndex, signedInUser, suggestionHtml } from "./allied_families_suggest.js";

const MODES = [
    ["timeline", "Timeline"],
    ["matrix", "Matrix"],
    ["streams", "Streams"],
    ["connections", "Connections"],
    ["report", "Report"],
];

const GENERATIONS = [3, 4, 5, 6, 7, 8, 9, 10];
const DEFAULT_GENERATIONS = 7;
const DEFAULT_TO = 1950;

/** The line at the top: what the mode in view shows. */
const INTRO = {
    timeline:
        "Several founding families on one timeline. Each person is a bar from birth to death, placed by year, not by " +
        "generation, so a youngest child can marry into the next generation and it still reads clearly. Bold two-colour " +
        "lines mark marriages between the families.",
    matrix:
        "Several founding families, family against family: how many times each pair intermarried, and when. The " +
        "diagonal counts cousin marriages within one family.",
    streams:
        "Several founding families flowing down the generations. Where a child has a parent from another family, that " +
        "family's stream flows into the child's: that's where the families join.",
    connections:
        "Several founding families, with only the lines that join them: for each marriage between two families, the " +
        "line of descent from each spouse's founders down to the couple.",
    report: "Several founding families and the marriages between them, written out, ready to copy into WikiTree.",
};

/** Attributes for a box that offers suggestions. */
const COMBO = 'role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" spellcheck="false"';

const HTML = `
<p class="af-intro"></p>
<section class="af-setup" aria-label="Choose families">
  <div class="af-fams"></div>
  <p class="af-small af-achint" hidden></p>
  <div class="af-suggest" hidden></div>
  <div class="af-row">
    <button class="af-add" type="button">Add a family</button>
    <button class="af-discover" type="button" title="Look for surnames that married into these families more than once">Suggest families</button>
    <label>Generations<select class="af-gens">${GENERATIONS.map((g) => `<option>${g}</option>`).join("")}</select></label>
    <label>From year<input class="af-from" type="number" inputmode="numeric" placeholder="auto"></label>
    <label>To year<input class="af-to" type="number" inputmode="numeric" placeholder="auto"></label>
    <button class="af-load af-primary" type="button" title="Read these families from WikiTree and draw them">Go</button>
  </div>
</section>
<div class="af-status" role="status"></div>
<div class="af-view">
  <div>
    <div class="af-modes" role="group" aria-label="Show as">${MODES.map(([k, t]) => `<button type="button" data-mode="${k}" aria-pressed="false">${t}</button>`).join("")}</div>
    <div class="af-toolbar">
      <button class="af-zout" type="button" aria-label="Zoom out">−</button>
      <button class="af-zin" type="button" aria-label="Zoom in">+</button>
      <button class="af-fit" type="button" title="Fit all the years in the width">Fit</button>
      <label><input type="checkbox" class="af-same" checked> Marriages within a family</label>
      <label><input type="checkbox" class="af-kids" checked> Parent lines</label>
      <input type="search" class="af-find" placeholder="Find a person" aria-label="Find a person">
    </div>
    <div class="af-legend"></div>
    <div class="af-chartwrap"><svg class="af-chart" xmlns="http://www.w3.org/2000/svg"></svg></div>
    <div class="af-alt" hidden></div>
    <p class="af-small af-timelinehelp">Drag to move the chart. Pinch, or hold Ctrl (⌘ on a Mac) and scroll, to zoom the years. Click a person to show only their ancestors, descendants and spouses. Click empty space to clear.
    Dashed outlines are estimated dates.</p>
  </div>
  <aside class="af-side">
    <div class="af-info"></div>
    <h3 class="af-h">Where the families join</h3>
    <ol class="af-joins"></ol>
    <h4>In-laws who married into two families</h4>
    <ol class="af-bridges"></ol>
    <h4>Cousin marriages within one family</h4>
    <ol class="af-cousins"></ol>
  </aside>
</div>
<div class="af-tip"></div>`;

/** "Massey:Massey-1,Massey-2|Snow:Snow-5" → [{ label, keys }]. */
function parseFamilies(s) {
    return String(s)
        .split("|")
        .filter((x) => x.trim())
        .map((x) => {
            const [l, k] = x.includes(":") ? x.split(":") : ["", x];
            return {
                label: l.trim(),
                keys: k
                    .split(",")
                    .map((y) => y.trim())
                    .filter(Boolean)
                    .join(", "),
            };
        });
}
function formatFamilies(fams) {
    const clean = (s) =>
        encodeURIComponent(
            String(s)
                .replace(/[|:,&#]/g, " ")
                .trim()
        );
    return fams.map((f) => `${clean(f.label)}:${f.keys.map(clean).join(",")}`).join("|");
}

export function mountApp(container, personId, opts = {}) {
    const root = document.createElement("div");
    root.className = "allied-families";
    root.innerHTML = HTML;
    container.appendChild(root);
    const $ = (s) => root.querySelector(s);

    const state = {
        people: new Map(),
        fams: [],
        ppy: 6,
        model: null,
        sel: null,
        filter: null,
        L: null,
        mode: "timeline",
        fromWikiTree: false,
        view: { x: 0, y: 0 },
    };
    let loadToken = 0,
        alive = true;

    $(".af-gens").value = String(GENERATIONS.includes(opts.generations) ? opts.generations : DEFAULT_GENERATIONS);
    $(".af-to").value = opts.to || (opts.to === 0 ? "" : DEFAULT_TO);
    if (opts.from) $(".af-from").value = opts.from;

    const famColor = (i) => state.fams[i]?.color || INLAW;
    const status = (t, err) => {
        const s = $(".af-status");
        s.textContent = t;
        s.classList.toggle("af-err", !!err);
    };

    // -----------------------------------------------------------------------
    // Drawing
    // -----------------------------------------------------------------------
    /** Draw the timeline. freeze: keep everyone in the rows they had (while a zoom is in progress). */
    function draw(freeze = false) {
        const M = state.model;
        const svg = $(".af-chartwrap .af-chart");
        if (!M) {
            svg.innerHTML = "";
            return;
        }
        const L = layout(M, state.ppy, freeze ? state.L?.row : null);
        state.L = L;
        const showSame = $(".af-same").checked,
            showKids = $(".af-kids").checked;
        const out = [];
        out.push(`<rect x="0" y="0" width="${L.width}" height="${L.height}" fill="transparent"/>`);

        // Bands
        M.fams.forEach((f, i) => {
            const b = L.bands[i];
            out.push(
                `<rect x="0" y="${b.top}" width="${L.width}" height="${b.h}" fill="${f.color}" fill-opacity="${i % 2 ? 0.06 : 0.1}"/>`
            );
            for (let x = PAD; x < L.width - 150; x += 700)
                out.push(
                    `<text class="af-bandname" x="${x}" y="${b.top + 18}" style="fill:${f.color}">${esc(f.label)}</text>`
                );
        });

        // Axis
        const step = state.ppy >= 4 ? 10 : 50;
        const ax = ['<g class="af-axis">'],
            top = [];
        for (let y = Math.ceil(M.start / 10) * 10; y <= M.end; y += 10) {
            const x = L.X(y);
            ax.push(
                `<line x1="${x}" x2="${x}" y1="${AXIS - 6}" y2="${L.height}" stroke="currentColor" stroke-opacity="${y % 50 ? 0.06 : 0.16}"/>`
            );
            if (y % step === 0) top.push(`<text x="${x}" y="${AXIS - 10}" text-anchor="middle">${y}</text>`);
        }
        ax.push("</g>");
        out.push(ax.join(""));

        // Parent lines: from the parent in the same band, dropped at the child's birth year.
        if (showKids) {
            const pl = ["<g>"];
            for (const c of M.people.values()) {
                const par = [c.f, c.m].map((i) => M.people.get(i)).find((q) => q && q.band === c.band);
                if (!par) continue;
                const x = L.X(c.b),
                    y1 = L.Y(par.id),
                    y2 = L.Y(c.id);
                pl.push(
                    `<path data-k="${c.id}" d="M${x} ${y1}V${y2 + (y2 > y1 ? -BAR / 2 : BAR / 2)}" stroke="${famColor(c.band)}" stroke-opacity=".55" stroke-width="1.2" fill="none"/>`
                );
            }
            pl.push("</g>");
            out.push(pl.join(""));
        }

        // People
        const pp = ["<g>"],
            labs = ["<g>"];
        for (const p of M.people.values()) {
            const x0 = L.X(Math.max(p.b, M.start)),
                x1 = L.X(Math.min(p.d, M.end)),
                y = L.Y(p.id) - BAR / 2;
            const col = p.inlaw ? INLAW : famColor(p.band);
            const extra = [];
            for (let i = 0; i < M.fams.length; i++) if (p.fam & (1 << i) && i !== p.band) extra.push(i);
            const dash = p.est.b ? ' stroke-dasharray="3 2"' : "";
            let g = `<g class="af-p" data-id="${p.id}"><rect class="af-bar" x="${x0}" y="${y}" width="${Math.max(3, x1 - x0)}" height="${BAR}" rx="3" fill="${col}" fill-opacity="${p.est.d ? 0.16 : 0.28}" stroke="${col}" stroke-opacity=".7"${dash}/>`;
            g += `<rect x="${x0}" y="${y}" width="3" height="${BAR}" fill="${col}"/>`;
            extra.forEach((i, k) => {
                g += `<rect x="${x0 + 3 + k * 3}" y="${y}" width="3" height="${BAR}" fill="${famColor(i)}"/>`;
            });
            pp.push(g + "</g>");
            labs.push(
                `<g class="af-lab" data-l="${p.id}"><text x="${x0 + 5 + extra.length * 3}" y="${y + BAR - 3}">${esc(label(p))}</text></g>`
            );
        }
        pp.push("</g>");
        labs.push("</g>");
        out.push(pp.join(""));

        // Marriages on top
        const defs = [],
            ml = ["<g>"];
        M.marriages.forEach((m, i) => {
            if (m.kind === "same" && !showSame) return;
            const a = M.people.get(m.a),
                b = M.people.get(m.b);
            const x = L.X(m.y),
                ya = L.Y(m.a),
                yb = L.Y(m.b);
            const ca = a.inlaw ? INLAW : famColor(a.band),
                cb = b.inlaw ? INLAW : famColor(b.band);
            const dash = m.est ? ' stroke-dasharray="5 3"' : "";
            let g = `<g class="af-m" data-m="${i}">`;
            g += `<line x1="${x}" x2="${x}" y1="${ya}" y2="${yb}" stroke="transparent" stroke-width="10"/>`;
            if (m.kind === "same") {
                g += `<line x1="${x}" x2="${x}" y1="${ya}" y2="${yb}" stroke="${ca}" stroke-width="1.6"${dash}/>`;
                g += `<circle cx="${x}" cy="${ya}" r="2.5" fill="${ca}"/><circle cx="${x}" cy="${yb}" r="2.5" fill="${cb}"/>`;
            } else {
                defs.push(
                    `<linearGradient id="af-g${i}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x}" y1="${ya}" y2="${yb}"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>`
                );
                g += `<line x1="${x}" x2="${x}" y1="${ya}" y2="${yb}" stroke="url(#af-g${i})" stroke-width="${m.kind === "cross" ? 3.5 : 2.5}"${dash}/>`;
                g += `<circle cx="${x}" cy="${ya}" r="4.5" fill="${ca}" stroke="#fff" stroke-width="1.5"/><circle cx="${x}" cy="${yb}" r="4.5" fill="${cb}" stroke="#fff" stroke-width="1.5"/>`;
            }
            if (m.rel) {
                const ym = (ya + yb) / 2;
                g += `<path d="M${x} ${ym - 6}L${x + 6} ${ym}L${x} ${ym + 6}L${x - 6} ${ym}Z" fill="#fff" stroke="#15171c" stroke-width="1.5"/>`;
            }
            ml.push(g + "</g>");
        });
        ml.push("</g>");
        out.push(`<defs>${defs.join("")}</defs>`, ml.join(""), labs.join(""));
        // The years stay along the top while the chart moves up and down.
        svg.innerHTML =
            `<g class="af-pan">${out.join("")}</g>` +
            `<g class="af-topaxis"><rect class="af-axisbg" x="-100000" y="0" width="200000" height="${AXIS - 2}"/><g class="af-axis">${top.join("")}</g></g>`;
        applyView();
        applySelection();
    }

    // -----------------------------------------------------------------------
    // Side panel, legend, tooltip, selection
    // -----------------------------------------------------------------------
    function chips(m) {
        const M = state.model,
            a = M.people.get(m.a),
            b = M.people.get(m.b);
        return `<span class="af-chips"><i style="background:${a.inlaw ? INLAW : famColor(a.band)}"></i><i style="background:${b.inlaw ? INLAW : famColor(b.band)}"></i></span>`;
    }

    function panel() {
        const M = state.model;
        const none = '<li class="af-small af-none">None found</li>';
        const item = (m, i) =>
            `<li data-m="${i}">${chips(m)}<b>${m.est ? "c. " : ""}${m.y}</b> ${esc(name(M.people.get(m.a)))} and ${esc(name(M.people.get(m.b)))}${m.rel ? `<br><span class="af-small">${esc(m.rel.text)}</span>` : ""}</li>`;
        const list = (k) => M.marriages.map((m, i) => (k(m) ? item(m, i) : "")).join("") || none;
        $(".af-joins").innerHTML =
            M.fams.length < 2
                ? '<li class="af-small af-none">Add another family above, then press Go, to see where they join.</li>'
                : list((m) => m.kind === "cross");
        const by = new Map();
        M.marriages.forEach((m, i) => {
            for (const [x, y] of [
                [m.a, m.b],
                [m.b, m.a],
            ]) {
                if (!M.people.get(x).inlaw) continue;
                (by.get(x) || by.set(x, []).get(x)).push([i, M.people.get(y).band]);
            }
        });
        const rows = [];
        for (const [id, l] of by) {
            if (new Set(l.map((x) => x[1])).size < 2) continue;
            rows.push(
                `<li data-p="${id}">${esc(name(M.people.get(id)))} married into ${l
                    .map(
                        ([i, band]) =>
                            `<span style="color:${famColor(band)};font-weight:600">${esc(M.fams[band].label)}</span> (${M.marriages[i].y})`
                    )
                    .join(" and ")}</li>`
            );
        }
        $(".af-bridges").innerHTML = rows.join("") || none;
        $(".af-cousins").innerHTML = list((m) => m.kind === "same" && m.rel);
        const cross = M.marriages.filter((m) => m.kind === "cross").length;
        $(".af-legend").innerHTML =
            M.fams
                .map(
                    (f, i) =>
                        `<span><i style="background:${f.color}"></i>${esc(f.label)} (${[...M.people.values()].filter((p) => p.band === i && !p.inlaw).length})</span>`
                )
                .join("") + `<span><i style="background:${INLAW}"></i>Married in</span><span>◇ related couple</span>`;
        status(
            `${count(M.people.size, "person", "people")}, ${count(M.marriages.length, "marriage")}, ${cross} joining two families.` +
                (M.hidden
                    ? ` ${count(M.hidden, "person", "people")} without usable dates, or born after ${M.end}, ${M.hidden === 1 ? "is" : "are"} left out.`
                    : "")
        );
    }

    function personInfo(p) {
        const M = state.model;
        const fams = M.fams.map((f, i) => (p.fam & (1 << i) ? f.label : null)).filter(Boolean);
        const sps = p.sp
            .map((s) => {
                const q = M.people.get(s.id);
                return q ? `${esc(name(q))}${s.year ? " (" + s.year + ")" : ""}` : null;
            })
            .filter(Boolean);
        return (
            `<b>${esc(name(p))}</b>${p.lastCur && p.lastCur !== p.last ? " (later " + esc(p.lastCur) + ")" : ""}<br>` +
            `${p.est.b ? "about " : ""}${p.b} to ${p.est.d ? "unknown" : p.d}<br>` +
            (p.inlaw ? `Married into ${esc(M.fams[p.band].label)}` : `Descends from ${esc(fams.join(", "))}`) +
            (sps.length ? `<br>Married ${sps.join("; ")}` : "")
        );
    }

    const marriageItem = (m, i) =>
        `<li data-m="${i}">${chips(m)}<b>${m.est ? "c. " : ""}${m.y}</b> ${esc(name(state.model.people.get(m.a)))} and ${esc(name(state.model.people.get(m.b)))}${m.rel ? `<br><span class="af-small">${esc(m.rel.text)}</span>` : ""}</li>`;

    function setInfo() {
        const M = state.model,
            s = state.sel;
        const info = $(".af-info");
        if (!M || !s) {
            info.innerHTML = M
                ? `<p class="af-small">${state.mode === "matrix" ? "Click a cell to list its couples." : "Click a person or a marriage line for details."}</p>`
                : "";
            return;
        }
        if (s.p) {
            const p = M.people.get(s.p);
            info.innerHTML = `<p>${personInfo(p)}${p.wt ? `<br><a href="https://www.wikitree.com/wiki/${encodeURIComponent(p.wt)}" target="_blank" rel="noopener">Go to ${esc(p.wt)}'s profile</a>` : ""}</p>`;
        } else if (s.cell) {
            const [i, j] = s.cell;
            const list = cellMarriages(M, s.cell);
            const head =
                i === j
                    ? `<span style="color:${M.fams[i].color}">${esc(M.fams[i].label)}</span>: ${list.length} cousin marriage${list.length === 1 ? "" : "s"}`
                    : `<span style="color:${M.fams[i].color}">${esc(M.fams[i].label)}</span> and <span style="color:${M.fams[j].color}">${esc(M.fams[j].label)}</span>: ${list.length} marriage${list.length === 1 ? "" : "s"}`;
            info.innerHTML = `<p><b>${head}</b></p><ol>${list.map((k) => marriageItem(M.marriages[k], k)).join("")}</ol>`;
        } else {
            const m = M.marriages[s.m];
            const via = m.rel ? m.rel.via.map((i) => name(M.anyone(i) || {})).join(" and ") : "";
            info.innerHTML = `<p>${chips(m)}<b>${esc(name(M.people.get(m.a)))} and ${esc(name(M.people.get(m.b)))}</b><br>Married ${m.est ? "about " : ""}${m.y}${m.rel ? `<br>They were ${esc(m.rel.text)}, both descended from ${esc(via)}.` : ""}</p>`;
        }
    }

    function related(ids) {
        const M = state.model,
            keep = new Set(ids);
        const up = (id) => {
            for (const a of M.ancestors(id).keys()) keep.add(a);
        };
        const down = (id) => {
            for (const c of M.kids.get(id) || [])
                if (!keep.has(c)) {
                    keep.add(c);
                    down(c);
                }
        };
        for (const id of ids) {
            up(id);
            down(id);
            for (const s of M.people.get(id).sp) if (M.people.has(s.id)) keep.add(s.id);
        }
        return keep;
    }

    /** The people a selection is about: a person, a couple, or every couple in a matrix cell. */
    function selectedIds(s) {
        const M = state.model;
        if (s.p) return [s.p];
        const list = s.cell ? cellMarriages(M, s.cell) : [s.m];
        return list.flatMap((k) => [M.marriages[k].a, M.marriages[k].b]);
    }

    function applySelection() {
        const M = state.model,
            s = state.sel;
        if (!M) return;
        const svg = $(".af-chartwrap .af-chart");
        const keep = s ? related(selectedIds(s)) : null;
        svg.querySelectorAll(".af-p").forEach((g) => {
            const id = +g.dataset.id;
            g.classList.toggle("af-dim", !!keep && !keep.has(id));
            g.classList.toggle("af-sel", !!s && s.p === id);
        });
        svg.querySelectorAll(".af-m").forEach((g) => {
            const m = M.marriages[+g.dataset.m];
            g.classList.toggle("af-dim", !!keep && !(keep.has(m.a) && keep.has(m.b)));
        });
        svg.querySelectorAll("[data-l]").forEach((g) =>
            g.classList.toggle("af-dim", !!keep && !keep.has(+g.dataset.l))
        );
        svg.querySelectorAll("[data-k]").forEach((g) =>
            g.classList.toggle("af-dim", !!keep && !keep.has(+g.dataset.k))
        );
        setInfo();
    }

    function select(sel, scroll) {
        state.sel = sel;
        if (!sel || sel.m !== undefined || sel.cell) state.filter = sel;
        if (state.mode !== "timeline") {
            if (state.mode !== "report") renderMode();
            setInfo();
            return;
        }
        applySelection();
        if (!scroll || !state.L || !sel) return;
        const M = state.model,
            L = state.L;
        let x, y;
        if (sel.p) {
            x = L.X(M.people.get(sel.p).b);
            y = L.Y(sel.p);
        } else {
            const m = M.marriages[sel.m ?? cellMarriages(M, sel.cell)[0]];
            if (!m) return;
            x = L.X(m.y);
            y = (L.Y(m.a) + L.Y(m.b)) / 2;
        }
        state.view.x = $(".af-chartwrap").clientWidth / 3 - x;
        state.view.y = $(".af-chartwrap").clientHeight / 2 - y;
        applyView();
    }

    // -----------------------------------------------------------------------
    // Modes
    // -----------------------------------------------------------------------
    const tip = $(".af-tip");
    let hideTipTimer = 0;
    const hideTipNow = () => {
        tip.style.display = "none";
        hideTipTimer = 0;
    };
    tip.addEventListener("mouseenter", () => {
        if (hideTipTimer) clearTimeout(hideTipTimer);
    });
    tip.addEventListener("mouseleave", hideTipNow);
    const ctx = {
        select: (sel) => select(sel),
        showTip(e, html) {
            if (hideTipTimer) clearTimeout(hideTipTimer);
            tip.innerHTML = html;
            tip.style.display = "block";
            tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + "px";
            tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8) + "px";
        },
        hideTip() {
            if (hideTipTimer) clearTimeout(hideTipTimer);
            hideTipTimer = setTimeout(hideTipNow, 140);
        },
        /** The tooltip for a person or a marriage under the mouse. */
        tipFor(e) {
            const M = state.model;
            const g = M && e.target.closest(".af-p,.af-m");
            if (!g) return ctx.hideTip();
            if (g.dataset.id) ctx.showTip(e, personInfo(M.people.get(+g.dataset.id)));
            else {
                const m = M.marriages[+g.dataset.m];
                ctx.showTip(
                    e,
                    `<b>${esc(name(M.people.get(m.a)))}</b> and <b>${esc(name(M.people.get(m.b)))}</b><br>Married ${m.est ? "about " : ""}${m.y}${m.rel ? "<br>" + esc(m.rel.text) : ""}`
                );
            }
        },
    };

    /** Draw the current mode other than the timeline into .af-alt. */
    function renderMode() {
        const M = state.model;
        const alt = $(".af-alt");
        if (!M) {
            alt.innerHTML = "";
            return;
        }
        ctx.sel = state.sel;
        ctx.filter = state.filter;
        ctx.renderId = (ctx.renderId || 0) + 1;
        ctx.hideTip();
        if (state.mode === "matrix") renderMatrix(alt, M, ctx);
        else if (state.mode === "connections") renderConnections(alt, M, ctx);
        else if (state.mode === "streams") renderStreams(alt, M, ctx);
        else if (state.mode === "report") renderReport(alt, M, ctx);
    }

    function render() {
        if (state.mode === "timeline") draw();
        else renderMode();
    }

    function setMode(mode, save = true) {
        if (!MODES.some(([k]) => k === mode)) mode = "timeline";
        state.mode = mode;
        root.dataset.mode = mode;
        $(".af-intro").textContent = INTRO[mode];
        root.querySelectorAll(".af-modes button").forEach((b) =>
            b.setAttribute("aria-pressed", String(b.dataset.mode === mode))
        );
        $(".af-chartwrap").hidden = mode !== "timeline";
        $(".af-alt").hidden = mode === "timeline";
        render();
        setInfo();
        if (save && state.model) setHashParam("show", mode === "timeline" ? null : mode);
    }

    function setHashParam(k, v) {
        const params = new URLSearchParams(location.hash.slice(1));
        if (!params.has("view")) return; // not inside the Dynamic Tree page
        const rest = location.hash
            .slice(1)
            .split("&")
            .filter((x) => x && !x.startsWith(k + "="));
        if (v) rest.push(`${k}=${v}`);
        history.replaceState(history.state, "", "#" + rest.join("&"));
    }

    // -----------------------------------------------------------------------
    // Timeline zoom and pan (d3-zoom). Zooming stretches the years: the text and the rows keep their size.
    // Drag to move; pinch, or Ctrl/Cmd and the wheel, to zoom; the wheel alone moves up and down.
    // -----------------------------------------------------------------------
    const MIN_PPY = 1,
        MAX_PPY = 40;
    const wrap = $(".af-chartwrap");
    const tsvg = $(".af-chartwrap .af-chart");

    function applyView() {
        if (state.L && wrap.clientWidth) {
            const minX = Math.min(0, wrap.clientWidth - state.L.width),
                minY = Math.min(0, wrap.clientHeight - state.L.height);
            state.view.x = Math.max(minX, Math.min(0, state.view.x));
            state.view.y = Math.max(minY, Math.min(0, state.view.y));
        }
        tsvg.querySelector(".af-pan")?.setAttribute("transform", `translate(${state.view.x},${state.view.y})`);
        tsvg.querySelector(".af-topaxis .af-axis")?.setAttribute("transform", `translate(${state.view.x},0)`);
    }

    let frame = 0,
        settle = 0;
    /** Zoom the years to newPpy pixels a year, keeping the year under px (a position in the chart) where it is. */
    function zoomTo(newPpy, px) {
        newPpy = Math.max(MIN_PPY, Math.min(MAX_PPY, newPpy));
        if (!state.model || Math.abs(newPpy - state.ppy) < 1e-6) return;
        state.view.x = px - PAD - (px - state.view.x - PAD) * (newPpy / state.ppy);
        state.ppy = newPpy;
        // Redraw at most once a frame, keeping everyone in their rows; pack the rows afresh once the zoom stops.
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => draw(true));
        clearTimeout(settle);
        settle = setTimeout(() => state.mode === "timeline" && draw(false), 300);
    }

    function fitYears() {
        const M = state.model;
        if (!M) return;
        state.ppy = Math.max(
            MIN_PPY,
            Math.min(MAX_PPY, (wrap.clientWidth - 2 * PAD - 200) / Math.max(1, M.end - M.start))
        );
        state.view.x = 0;
        draw();
    }

    const d3 = window.d3;
    if (d3?.zoom) {
        let last = null;
        const tzoom = d3
            .zoom()
            .scaleExtent([1e-6, 1e6]) // the limits are on state.ppy instead
            .wheelDelta(wheelDelta)
            .clickDistance(4)
            .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
            .on("start", (e) => (last = e.transform))
            .on("zoom", (e) => {
                const t = e.transform,
                    prev = last || t;
                last = t;
                if (t.k !== prev.k) {
                    const se = e.sourceEvent;
                    const px = se && "clientX" in se ? d3.pointer(se, tsvg)[0] : tsvg.clientWidth / 2;
                    zoomTo(state.ppy * (t.k / prev.k), px);
                } else {
                    state.view.x += t.x - prev.x;
                    state.view.y += t.y - prev.y;
                    applyView();
                }
            });
        d3.select(tsvg).call(tzoom).on("dblclick.zoom", null);
    }
    // The wheel alone moves the chart (Shift and the wheel moves it sideways); at an edge the page scrolls instead.
    function wheelPan(el, move) {
        el.addEventListener(
            "wheel",
            (e) => {
                if (e.ctrlKey || e.metaKey) return;
                const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
                let dx = e.deltaX * unit,
                    dy = e.deltaY * unit;
                if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
                if (move(-dx, -dy)) e.preventDefault();
            },
            { passive: false }
        );
    }
    wheelPan(tsvg, (dx, dy) => {
        if (!state.L) return false;
        const before = state.view.x + "," + state.view.y;
        state.view.x += dx;
        state.view.y += dy;
        applyView();
        return state.view.x + "," + state.view.y !== before;
    });
    ctx.wheelPan = wheelPan;

    // -----------------------------------------------------------------------
    // Family editor
    // -----------------------------------------------------------------------
    function famRows(list) {
        $(".af-fams").innerHTML = list
            .map(
                (f, i) =>
                    `<div class="af-fam"><span class="af-sw" style="background:${PALETTE[i % PALETTE.length]}"></span>` +
                    `<input class="af-famname" ${COMBO} aria-label="Family name ${i + 1}" placeholder="Family name" value="${esc(f.label)}"${f.auto ? ' data-auto="1"' : ""}>` +
                    `<input class="af-famkeys" ${COMBO} aria-label="WikiTree IDs for family ${i + 1}" placeholder="WikiTree IDs of the founding couple (or type a name), e.g. Massey-123, Snow-456" value="${esc(f.keys)}">` +
                    `<button class="af-x" type="button" aria-label="Remove family ${i + 1}" data-rm="${i}">×</button></div>`
            )
            .join("");
    }
    const rowValues = () =>
        [...root.querySelectorAll(".af-fam")].map((r) => {
            const [l, k] = r.querySelectorAll("input");
            return { label: l.value, keys: k.value, auto: !!l.dataset.auto };
        });
    const splitKeys = (v) =>
        v
            .split(/[\s,;]+/)
            .map((s) => s.trim())
            .filter(Boolean);
    function readFams() {
        return rowValues()
            .map((f) => ({ label: f.label, keys: splitKeys(f.keys) }))
            .filter((f) => f.keys.length)
            .map((f, i) => ({
                label: f.label.trim() || f.keys[0].replace(/-\d+$/, "") || "Family " + (i + 1),
                keys: f.keys,
                color: PALETTE[i % PALETTE.length],
            }));
    }

    function show(P, fams) {
        state.people = P;
        state.fams = fams;
        const from = +$(".af-from").value || null,
            to = +$(".af-to").value || null;
        state.model = build(P, fams, { from, to });
        state.sel = null;
        state.filter = null;
        state.view = { x: 0, y: 0 };
        render();
        panel();
        setInfo();
    }

    /** Put the families in the address, so the chart can be shared or opened again. */
    function saveToAddress(fams) {
        const params = new URLSearchParams(location.hash.slice(1));
        for (const k of ["families", "start", "from", "to", "generations", "show"]) params.delete(k);
        let hash = "#" + params.toString() + "&families=" + formatFamilies(fams) + `&start=${+personId || ""}`;
        for (const [k, sel] of [
            ["from", ".af-from"],
            ["to", ".af-to"],
        ])
            if (+$(sel).value) hash += `&${k}=${+$(sel).value}`;
        hash += `&generations=${$(".af-gens").value}`;
        if (state.mode !== "timeline") hash += `&show=${state.mode}`;
        history.replaceState(history.state, "", hash);
    }

    async function loadAndDraw() {
        acClose();
        if (pending.size) {
            status("Looking up the families…");
            await Promise.all([...pending]);
            if (!alive) return;
        }
        const fams = readFams();
        if (!fams.length) {
            status("Add at least one family with a WikiTree ID.", true);
            return;
        }
        const token = ++loadToken;
        const isCurrent = () => alive && token === loadToken;
        $(".af-load").disabled = true;
        try {
            const got = await loadFromWikiTree(fams, +$(".af-gens").value, status, isCurrent);
            if (!got) return;
            resolveIds(fams, got.map, got.keyIds);
            state.fromWikiTree = true;
            show(got.map, fams);
            saveToAddress(fams);
        } catch (e) {
            if (!isCurrent()) return;
            const cors = e instanceof TypeError && /fetch/i.test(e.message);
            status(
                cors
                    ? "This page couldn't reach the WikiTree API from where it's hosted. WikiTree only answers pages on apps.wikitree.com, so run it there."
                    : e.message,
                true
            );
        } finally {
            if (isCurrent()) $(".af-load").disabled = false;
        }
    }

    // -----------------------------------------------------------------------
    // Suggestions while typing (from the user's ancestors and watchlist), and
    // filling in the rest of a family from one person: their spouse, and the
    // family name (the husband's birth surname).
    // -----------------------------------------------------------------------
    let index = null;
    const hint = $(".af-achint");
    function showHint() {
        const t = index?.summary() || "";
        hint.textContent = t;
        hint.hidden = !t;
    }
    // After the first chart has had its turn with the API.
    setTimeout(() => {
        if (!alive) return;
        index = peopleIndex({ userName: signedInUser(), startKey: personId, isAlive: () => alive, onChange: showHint });
    }, 1500);

    const ac = document.createElement("ul");
    ac.className = "af-ac";
    ac.id = "af-ac-" + Math.random().toString(36).slice(2, 8);
    ac.setAttribute("role", "listbox");
    ac.hidden = true;
    $(".af-setup").append(ac);
    let acFor = null,
        acItems = [],
        acActive = -1,
        acPick = null;
    function acShow(input, items, heading, onPick) {
        if (!items.length) return acClose();
        if (acFor && acFor !== input) acFor.setAttribute("aria-expanded", "false");
        Object.assign(ac.dataset, { heading: heading ? "1" : "" });
        acFor = input;
        acItems = items;
        acActive = -1;
        acPick = onPick;
        ac.innerHTML =
            (heading ? `<li class="af-achead" role="presentation">${esc(heading)}</li>` : "") +
            items
                .map(
                    (e, i) =>
                        `<li role="option" id="${ac.id}-${i}" data-i="${i}" aria-selected="false">${suggestionHtml(e)}</li>`
                )
                .join("");
        const s = $(".af-setup").getBoundingClientRect(),
            r = input.getBoundingClientRect();
        ac.style.left = r.left - s.left + "px";
        ac.style.top = r.bottom - s.top + 2 + "px";
        ac.style.minWidth = Math.min(r.width, s.width - 16) + "px";
        ac.hidden = false;
        // Keep it inside the setup box on a narrow screen.
        ac.style.left = Math.max(8, Math.min(r.left - s.left, s.width - ac.offsetWidth - 8)) + "px";
        input.setAttribute("aria-expanded", "true");
        input.setAttribute("aria-controls", ac.id);
        input.removeAttribute("aria-activedescendant");
    }
    function acClose() {
        ac.hidden = true;
        acFor?.setAttribute("aria-expanded", "false");
        acFor?.removeAttribute("aria-activedescendant");
        acFor = null;
        acItems = [];
    }
    function acMove(d) {
        acActive = (acActive + d + acItems.length + (acActive < 0 && d < 0 ? 1 : 0)) % acItems.length;
        ac.querySelectorAll("[role=option]").forEach((li, i) =>
            li.setAttribute("aria-selected", String(i === acActive))
        );
        acFor.setAttribute("aria-activedescendant", `${ac.id}-${acActive}`);
        ac.querySelector(`[data-i="${acActive}"]`).scrollIntoView({ block: "nearest" });
    }
    function acChoose(i) {
        const e = acItems[i],
            input = acFor,
            pick = acPick;
        acClose();
        if (e && pick) pick(e, input);
    }
    ac.addEventListener("mousedown", (e) => {
        const li = e.target.closest("[data-i]");
        e.preventDefault(); // keep the focus in the box
        if (li) acChoose(+li.dataset.i);
    });
    root.addEventListener("mousedown", (e) => {
        if (!ac.hidden && !ac.contains(e.target) && e.target !== acFor) acClose();
    });
    $(".af-fams").addEventListener("focusout", () =>
        setTimeout(() => {
            // A typing list goes when the box loses focus; the spouse list stays until a choice or a click elsewhere.
            if (acFor && !ac.dataset.heading && document.activeElement !== acFor) acClose();
        })
    );

    const rowInputs = (row) => row.querySelectorAll("input");
    $(".af-fams").addEventListener("input", (e) => {
        const row = e.target.closest(".af-fam");
        if (!row) return;
        const [nameIn, keysIn] = rowInputs(row);
        if (e.target === nameIn) delete nameIn.dataset.auto;
        if (e.target === keysIn) delete row.dataset.filled;
        if (!index) return;
        if (e.target === keysIn) acShow(keysIn, index.search(keysIn.value.split(/[,;]/).at(-1)), "", pickId);
        else if (!keysIn.value.trim()) acShow(nameIn, index.search(nameIn.value), "", pickFromName);
        else acClose();
    });
    $(".af-fams").addEventListener("change", (e) => {
        if (e.target.classList.contains("af-famkeys")) fillRow(e.target.closest(".af-fam"));
    });
    /** A person chosen in the IDs box: put their ID in place of what was being typed. */
    function pickId(p, keysIn) {
        const parts = keysIn.value.split(/[,;]/).map((s) => s.trim());
        parts[parts.length - 1] = p.wt;
        keysIn.value = parts.filter(Boolean).join(", ");
        keysIn.focus();
        fillRow(keysIn.closest(".af-fam"));
    }
    /** A person chosen in the name box: they start the family. */
    function pickFromName(p, nameIn) {
        const row = nameIn.closest(".af-fam");
        const keysIn = rowInputs(row)[1];
        keysIn.value = p.wt;
        nameIn.value = p.last || nameIn.value;
        nameIn.dataset.auto = "1";
        keysIn.focus();
        fillRow(row);
    }

    /** Lookups in progress; Go waits for them. */
    const pending = new Set();
    /** With one person in a row's IDs box: add their spouse (or offer a choice of spouses), and fill in the family name. */
    function fillRow(row) {
        if (!row) return;
        const [nameIn, keysIn] = rowInputs(row);
        const keys = splitKeys(keysIn.value);
        if (keys.length !== 1 || row.dataset.filled === keys[0].toLowerCase()) return;
        const key = keys[0];
        row.dataset.filled = key.toLowerCase();
        const setName = (label) => {
            if (label && (!nameIn.value.trim() || nameIn.dataset.auto)) {
                nameIn.value = label;
                nameIn.dataset.auto = "1";
            }
        };
        const job = startFamily(key)
            .then((f) => {
                if (!alive || !f || !row.isConnected || splitKeys(keysIn.value).join() !== key) return;
                keysIn.value = f.keys;
                setName(f.label);
                if (f.spouses.length > 1)
                    acShow(
                        keysIn,
                        f.spouses.map((s) => ({ ...s, tag: "" })),
                        "Add a spouse?",
                        (s) => {
                            keysIn.value = `${f.keys}, ${s.wt}`;
                            setName(s.label);
                        }
                    );
            })
            .catch(() => {}) // a mistyped ID: Go will say so
            .finally(() => pending.delete(job));
        pending.add(job);
    }

    // -----------------------------------------------------------------------
    // Events (all on elements inside root, so they go when root is removed)
    // -----------------------------------------------------------------------
    $(".af-add").addEventListener("click", () => {
        const f = rowValues();
        if (f.length < PALETTE.length) {
            f.push({ label: "", keys: "" });
            famRows(f);
            root.querySelectorAll(".af-fam input")[f.length * 2 - 2].focus();
        } else status(`At most ${PALETTE.length} families.`, true);
    });
    $(".af-fams").addEventListener("click", (e) => {
        const i = e.target.dataset.rm;
        if (i === undefined) return;
        const f = rowValues();
        f.splice(+i, 1);
        famRows(f.length ? f : [{ label: "", keys: "" }]);
    });
    $(".af-fams").addEventListener("keydown", (e) => {
        if (e.target.tagName !== "INPUT") return;
        if (!ac.hidden && acFor === e.target) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                acMove(e.key === "ArrowDown" ? 1 : -1);
                return;
            }
            if (e.key === "Enter" && acActive >= 0) {
                e.preventDefault();
                acChoose(acActive);
                return;
            }
            if (e.key === "Escape") {
                e.preventDefault();
                acClose();
                return;
            }
        }
        if (e.key === "Enter") {
            fillRow(e.target.closest(".af-fam"));
            loadAndDraw();
        }
    });
    $(".af-load").addEventListener("click", loadAndDraw);

    /** The built-in example (address option example=1): typed in from published family histories. */
    function showExample() {
        loadToken++; // drop any load in progress
        $(".af-load").disabled = false;
        famRows(EXAMPLE_FAMILIES);
        $(".af-from").value = "";
        $(".af-to").value = String(DEFAULT_TO);
        try {
            const P = examplePeople(),
                fams = readFams();
            resolveIds(fams, P);
            state.fromWikiTree = false;
            show(P, fams);
            status(
                $(".af-status").textContent +
                    " Example data typed in from published family histories, not from WikiTree; a few dates may be approximate."
            );
        } catch (e) {
            status(e.message, true);
        }
    }

    root.querySelector(".af-modes").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-mode]");
        if (b) setMode(b.dataset.mode);
    });

    // Discover: suggest families from the surnames that married in more than once.
    let discoverToken = 0;
    const box = $(".af-suggest");
    $(".af-discover").addEventListener("click", async () => {
        const M = state.model;
        if (!M) {
            status("Draw at least one family first; the suggestions come from the people who married into it.", true);
            return;
        }
        const token = ++discoverToken;
        const isCurrent = () => alive && token === discoverToken && state.model === M;
        $(".af-discover").disabled = true;
        const before = $(".af-status").textContent;
        try {
            const found = await discover(M, state.people, state.fromWikiTree, status, isCurrent);
            if (!found || !isCurrent()) return;
            status(before);
            const have = new Set(readFams().flatMap((f) => f.keys.map((k) => k.toLowerCase())));
            const span = (ms) => {
                const ys = ms.map((m) => m.y);
                return Math.min(...ys) === Math.max(...ys) ? `${ys[0]}` : `${Math.min(...ys)}–${Math.max(...ys)}`;
            };
            const items = found.map((g, i) => {
                const added = g.founders.length && g.founders.every((f) => have.has(f.key.toLowerCase()));
                const who = g.founders.length
                    ? `${g.shared < g.members.length ? `${g.shared} of the ${g.members.length} descend` : g.members.length === 2 ? "Both descend" : `All ${g.members.length} descend`} from ${g.founders.map((f) => esc(f.text)).join(" and ")}.`
                    : `No shared ancestor found within 5 generations.`;
                const btn = !g.founders.length
                    ? ""
                    : added
                      ? '<span class="af-small">Added</span>'
                      : `<button type="button" data-add="${i}">Add</button>`;
                return `<li><div><b>${esc(g.surname)}</b>: ${g.members.length} married into ${esc(g.families.join(", "))} (${span(g.marriages)}). <span class="af-small">${who}</span></div>${btn}</li>`;
            });
            box.innerHTML =
                `<div class="af-suggesthead"><b>Surnames that married in more than once</b><button type="button" class="af-x" data-close aria-label="Close suggestions">×</button></div>` +
                (items.length
                    ? `<ol>${items.join("")}</ol>`
                    : `<p class="af-small">None of the people who married into these families share a birth surname.</p>`) +
                (found.singles
                    ? `<p class="af-small">${found.singles} other surname${found.singles === 1 ? "" : "s"} married in once.</p>`
                    : "");
            box.hidden = false;
            box.onclick = (e) => {
                if (e.target.closest("[data-close]")) {
                    box.hidden = true;
                    return;
                }
                const b = e.target.closest("button[data-add]");
                if (!b) return;
                const g = found[+b.dataset.add];
                const rows = rowValues().filter((f) => f.keys.trim());
                if (rows.length >= PALETTE.length) return status(`At most ${PALETTE.length} families.`, true);
                rows.push({ label: g.surname, keys: g.founders.map((f) => f.key).join(", ") }, { label: "", keys: "" });
                famRows(rows);
                b.outerHTML = '<span class="af-small">Added</span>';
                if (state.fromWikiTree) status(`Added ${g.surname}. Press Go to include it.`);
                else {
                    try {
                        const fams = readFams();
                        resolveIds(fams, state.people);
                        show(state.people, fams);
                    } catch (err) {
                        status(err.message, true);
                    }
                }
            };
        } catch (e) {
            if (isCurrent()) status(e.message, true);
        } finally {
            if (alive && token === discoverToken) $(".af-discover").disabled = false;
        }
    });

    $(".af-zin").addEventListener("click", () => zoomTo(state.ppy * 1.4, wrap.clientWidth / 2));
    $(".af-zout").addEventListener("click", () => zoomTo(state.ppy / 1.4, wrap.clientWidth / 2));
    $(".af-fit").addEventListener("click", fitYears);
    $(".af-same").addEventListener("change", draw);
    $(".af-kids").addEventListener("change", draw);
    $(".af-find").addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase();
        if (q.length < 2 || !state.model) return;
        const hit = [...state.model.people.values()].find(
            (p) => name(p).toLowerCase().includes(q) || p.wt.toLowerCase() === q
        );
        if (hit) select({ p: hit.id }, true);
    });

    const chart = $(".af-chartwrap .af-chart");
    chart.addEventListener("mousemove", (e) => ctx.tipFor(e));
    chart.addEventListener("mouseleave", () => ctx.hideTip());
    chart.addEventListener("click", (e) => {
        if (!state.model) return;
        const g = e.target.closest(".af-p,.af-m");
        select(g ? (g.dataset.id ? { p: +g.dataset.id } : { m: +g.dataset.m }) : null);
    });
    $(".af-side").addEventListener("click", (e) => {
        const li = e.target.closest("li[data-m],li[data-p]");
        if (!li) return;
        select(li.dataset.m !== undefined ? { m: +li.dataset.m } : { p: +li.dataset.p }, true);
    });

    // -----------------------------------------------------------------------
    // Start: the families from the address, or the start person's family.
    // -----------------------------------------------------------------------
    setMode(opts.show, false);
    if (opts.families) {
        famRows(parseFamilies(opts.families));
        loadAndDraw();
    } else if (opts.example) {
        showExample();
    } else {
        famRows([{ label: "", keys: "" }]);
        status("Finding the start person's family…");
        const token = loadToken;
        startFamily(personId)
            .then((f) => {
                if (!alive || token !== loadToken) return;
                if (!f) throw new Error("Couldn't read the start profile.");
                famRows([
                    { ...f, auto: true },
                    { label: "", keys: "" },
                ]);
                loadAndDraw();
            })
            .catch((e) => {
                if (alive && token === loadToken) status(e.message, true);
            });
    }

    return {
        destroy() {
            alive = false;
            loadToken++;
            root.remove();
        },
    };
}
