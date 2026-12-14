/*
 * Allied Families, Connections mode: only the lines that join. For each marriage between two families, the line of
 * descent from each spouse's founders down to the couple, by generation, with everyone else left out. Related couples
 * also get their lines up to their common ancestors.
 *
 * Laid out with d3-dag (loaded from a CDN the first time this mode is opened): each couple is a small node between the
 * spouses and their children, so spouses sit together and lines cross as little as possible. If d3-dag can't be loaded,
 * a simpler layout of rows by generation is used. Drag to move; pinch, or Ctrl/Cmd and the wheel, to zoom.
 */

import { name } from "./allied_families_model.js";
import { cellMarriages, colorOf, esc, lineFrom, wheelDelta, years } from "./allied_families_util.js";

const D3_DAG = "https://cdn.jsdelivr.net/npm/d3-dag@2.0.0/+esm";
const W = 156,
    H = 40,
    GAP = 14,
    ROWGAP = 54,
    PAD = 20,
    COUPLE = 44; // the gap between spouses who sit side by side, room for the year

let dagModule = null;
/** d3-dag, or null if it can't be loaded. */
function loadDag() {
    return (dagModule ||= import(D3_DAG).catch(() => null));
}

/** The marriages to show: the chosen one, the chosen cell's, or every join. */
function chosen(M, sel) {
    if (sel?.m !== undefined) return [sel.m];
    if (sel?.cell) return cellMarriages(M, sel.cell);
    return M.marriages.map((m, i) => (m.kind !== "same" ? i : -1)).filter((i) => i >= 0);
}

/** id, its parent, its grandparent... up to target, through parents that lead there. */
function pathUp(M, id, target) {
    const out = [id];
    let cur = id;
    for (let n = 0; cur !== target && n < 40; n++) {
        const p = M.anyone(cur);
        if (!p) break;
        const next = [p.f, p.m].find((x) => x && (x === target || M.ancestors(x).has(target)));
        if (!next) break;
        out.push(next);
        cur = next;
    }
    return out;
}

/** Everyone on the lines of descent to these marriages. */
function whoToShow(M, list) {
    const keep = new Set();
    const add = (id) => {
        if (M.people.has(id)) keep.add(id);
    };
    for (const i of list) {
        const m = M.marriages[i];
        for (const id of [m.a, m.b]) {
            const p = M.people.get(id);
            add(id);
            if (p.inlaw) continue;
            for (let band = 0; band < M.fams.length; band++) {
                if (!(p.fam & (1 << band)) || (band !== p.band && m.kind !== "same")) continue;
                lineFrom(M, id, band).forEach(add);
                M.fams[band].ids.forEach(add);
            }
        }
        if (m.rel) for (const v of m.rel.via) for (const id of [m.a, m.b]) pathUp(M, id, v).forEach(add);
    }
    return keep;
}

const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** A person's box, x and y its top left corner. */
function personBox(M, id, x, y, sel) {
    const p = M.people.get(id);
    const col = colorOf(M, p);
    const extra = [];
    for (let i = 0; i < M.fams.length; i++) if (p.fam & (1 << i) && i !== p.band) extra.push(i);
    let g = `<g class="af-p${sel?.p === id ? " af-sel" : ""}" data-id="${id}">`;
    g += `<rect class="af-bar" x="${x}" y="${y}" width="${W}" height="${H}" rx="5" fill="#fff"/>`;
    g += `<rect class="af-bar" x="${x}" y="${y}" width="${W}" height="${H}" rx="5" fill="${col}" fill-opacity=".13" stroke="${col}" stroke-opacity=".8"${p.est.b ? ' stroke-dasharray="3 2"' : ""}/>`;
    g += `<rect x="${x}" y="${y}" width="4" height="${H}" fill="${col}"/>`;
    extra.forEach((i, k) => (g += `<rect x="${x + 4 + k * 4}" y="${y}" width="4" height="${H}" fill="${M.fams[i].color}"/>`));
    const tx = x + 8 + extra.length * 4;
    g += `<text class="af-cname" x="${tx}" y="${y + 16}">${esc(cut(name(p), 24))}</text>`;
    g += `<text class="af-cyears" x="${tx}" y="${y + 31}">${esc(years(p))}${p.inlaw ? " · married in" : ""}</text>`;
    return g + "</g>";
}

/**
 * The d3-dag layout. Nodes are people ("p" + id) and couples ("u" + the parents' ids): a person leads to their couple
 * node, and a couple node to their children, so each family reads top to bottom.
 */
function dagLayout(dag, M, list, keep, sel) {
    const nodes = new Map();
    const node = (id, data) => nodes.get(id) || nodes.set(id, { id, parentIds: [], ...data }).get(id);
    for (const id of keep) node("p" + id, { person: id });
    const unionOf = (ids) => {
        const s = [...ids].sort((a, b) => a - b);
        const u = node("u" + s.join("-"), { union: s });
        for (const id of s) if (!u.parentIds.includes("p" + id)) u.parentIds.push("p" + id);
        return u;
    };
    // Marriages between people shown (joins, founders, the parents on each line).
    const unionMarriage = new Map();
    M.marriages.forEach((m, i) => {
        if (keep.has(m.a) && keep.has(m.b)) unionMarriage.set(unionOf([m.a, m.b]).id, i);
    });
    // Children: under their parents' couple node (or the one parent shown).
    for (const id of keep) {
        const p = M.people.get(id);
        const pars = [p.f, p.m].filter((x) => keep.has(x));
        if (pars.length) node("p" + id, {}).parentIds.push(unionOf(pars).id);
    }

    const data = [...nodes.values()];
    const graph = dag.graphStratify()(data);
    const big = data.length > 260;
    let layout = dag
        .sugiyama()
        .nodeSize((n) => (n.data.union ? [14, 14] : [W, H]))
        .gap([16, 26]);
    if (big) layout = layout.decross(dag.decrossDfs()).coord(dag.coordGreedy());
    const { width, height } = layout(graph);

    const shown = new Set(list);
    const out = [],
        defs = [],
        top = [];
    const line = (pts) => "M" + pts.map(([x, y]) => `${x + PAD} ${y + PAD}`).join("L");
    let g = 0;
    for (const link of graph.links()) {
        const s = link.source.data,
            t = link.target.data;
        const pts = link.points;
        if (s.person) {
            // A spouse to their couple node.
            const mi = unionMarriage.get(t.id);
            const m = mi !== undefined ? M.marriages[mi] : null;
            const join = m && m.kind !== "same";
            const col = colorOf(M, M.people.get(s.person));
            const w = join ? (shown.has(mi) ? 4 : 2.6) : 1.6;
            out.push(
                `<path d="${line(pts)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-opacity="${join ? 1 : 0.7}"${m?.est ? ' stroke-dasharray="5 3"' : ""}/>`
            );
        } else {
            // A couple node to a child.
            const col = colorOf(M, M.people.get(t.person));
            const id = `af-dg${g++}`;
            const [x1, y1] = pts[0],
                [x2, y2] = pts[pts.length - 1];
            const pars = s.union.map((x) => colorOf(M, M.people.get(x)));
            defs.push(
                `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1 + PAD}" y1="${y1 + PAD}" x2="${x2 + PAD}" y2="${y2 + PAD + 0.01}"><stop offset="0" stop-color="${pars.length > 1 && pars[0] !== pars[1] ? pars.find((c) => c !== col) || col : col}"/><stop offset="1" stop-color="${col}"/></linearGradient>`
            );
            out.push(`<path d="${line(pts)}" fill="none" stroke="url(#${id})" stroke-width="1.6" stroke-opacity=".75"/>`);
        }
    }
    for (const n of graph.nodes()) {
        const d = n.data;
        const x = n.x + PAD,
            y = n.y + PAD;
        if (d.person) {
            top.push(personBox(M, d.person, x - W / 2, y - H / 2, sel));
            continue;
        }
        const mi = unionMarriage.get(d.id);
        if (mi === undefined) {
            out.push(`<circle cx="${x}" cy="${y}" r="2.5" fill="#8b8f98"/>`);
            continue;
        }
        const m = M.marriages[mi];
        const join = m.kind !== "same";
        const [ca, cb] = d.union.map((id) => colorOf(M, M.people.get(id)));
        const r = join ? (shown.has(mi) ? 8 : 6) : 4;
        let k = `<g class="af-m" data-m="${mi}"><circle cx="${x}" cy="${y}" r="${r + 6}" fill="transparent"/>`;
        k += `<path d="M${x} ${y - r}A${r} ${r} 0 0 0 ${x} ${y + r}Z" fill="${ca}"/><path d="M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}Z" fill="${cb}"/>`;
        k += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width="1.5"/>`;
        if (m.rel)
            k += `<path d="M${x + r + 9} ${y - 5}L${x + r + 14} ${y}L${x + r + 9} ${y + 5}L${x + r + 4} ${y}Z" fill="#fff" stroke="#15171c" stroke-width="1.3"/>`;
        if (join || m.rel)
            k += `<text class="af-myear" x="${x + r + (m.rel ? 17 : 4)}" y="${y + 4}">${m.est ? "c." : ""}${m.y}</text>`;
        top.push(k + "</g>");
    }
    return {
        width: width + PAD * 2,
        height: height + PAD * 2,
        body: `<defs>${defs.join("")}</defs>${out.join("")}${top.join("")}`,
        dag: true,
    };
}

/** The simple layout, used when d3-dag can't be loaded: rows by generation, each person under their parents. */
function simpleLayout(M, list, keep, sel) {
    // Generations: founders and others with no parent shown are 0, a child is one below its lowest parent, an in-law
    // sits beside their spouse.
    const gen = new Map();
    const genOf = (id) => {
        if (gen.has(id)) return gen.get(id);
        gen.set(id, 0);
        const p = M.people.get(id);
        const pars = [p.f, p.m].filter((x) => keep.has(x));
        let g = pars.length ? 1 + Math.max(...pars.map(genOf)) : 0;
        if (p.inlaw) {
            const s = p.sp.find((x) => keep.has(x.id) && !M.people.get(x.id).inlaw);
            if (s) g = genOf(s.id);
        }
        gen.set(id, g);
        return g;
    };
    const ids = [...keep].sort((a, b) => M.people.get(a).inlaw - M.people.get(b).inlaw);
    ids.forEach(genOf);
    const rows = [];
    for (const id of ids) (rows[gen.get(id)] ||= []).push(id);

    // Spouses who should sit side by side.
    const pairs = new Map();
    for (const i of list) {
        const m = M.marriages[i];
        if (keep.has(m.a) && keep.has(m.b)) {
            pairs.set(m.a, m.b);
            pairs.set(m.b, m.a);
        }
    }
    for (const f of M.fams) {
        const fs = f.ids.filter((x) => keep.has(x));
        if (fs.length === 2 && !pairs.has(fs[0]) && !pairs.has(fs[1])) {
            pairs.set(fs[0], fs[1]);
            pairs.set(fs[1], fs[0]);
        }
    }

    // Place each row: under the parents, then pushed right so nothing overlaps.
    const X = new Map();
    const step = W + GAP;
    const beside = new Set(); // "a,b" for spouses placed next to each other
    rows.forEach((row, g) => {
        if (!row) return;
        const want = new Map();
        let seq = 0;
        for (const id of row) {
            const p = M.people.get(id);
            const pars = [p.f, p.m].filter((x) => X.has(x));
            if (pars.length) want.set(id, pars.reduce((s, x) => s + X.get(x), 0) / pars.length);
            else if (g === 0) want.set(id, p.band * 1000 + seq++);
        }
        for (const id of row)
            if (!want.has(id)) {
                const s = pairs.get(id);
                want.set(id, s && want.has(s) ? want.get(s) + 0.5 : Infinity);
            }
        let order = [...row].sort(
            (a, b) =>
                want.get(a) - want.get(b) ||
                M.people.get(a).band - M.people.get(b).band ||
                M.people.get(a).b - M.people.get(b).b
        );
        // Spouses side by side, the one placed first on the left.
        const done = new Set();
        const out = [];
        for (const id of order) {
            if (done.has(id)) continue;
            out.push(id);
            done.add(id);
            const s = pairs.get(id);
            if (s && !done.has(s) && row.includes(s)) {
                out.push(s);
                done.add(s);
            }
        }
        order = out;
        let x = -Infinity,
            lastBand = null,
            prev = null;
        for (const id of order) {
            const band = M.people.get(id).band;
            const couple = prev !== null && pairs.get(id) === prev;
            if (couple) beside.add(prev + "," + id).add(id + "," + prev);
            const extra = couple ? COUPLE - GAP : g === 0 && lastBand !== null && band !== lastBand ? GAP * 3 : 0;
            let w = want.get(id);
            if (g === 0 || !isFinite(w)) w = -Infinity;
            x = Math.max(w, x + step + extra);
            if (!isFinite(x)) x = 0;
            X.set(id, x);
            lastBand = band;
            prev = id;
        }
    });
    const minX = Math.min(...X.values());
    for (const [id, x] of X) X.set(id, x - minX + PAD);
    const width = Math.max(...X.values()) + W + PAD;
    const height = PAD * 2 + rows.length * (H + ROWGAP) - ROWGAP + 16;
    const Y = (id) => PAD + 16 + gen.get(id) * (H + ROWGAP);

    const out = [],
        defs = [];
    // Parent lines.
    for (const id of keep) {
        const p = M.people.get(id);
        const pars = [p.f, p.m].filter((x) => keep.has(x));
        if (!pars.length) continue;
        const top = Y(id),
            cx = X.get(id) + W / 2,
            mid = top - ROWGAP / 2;
        const col = colorOf(M, p);
        const together = pars.length === 2 && beside.has(pars[0] + "," + pars[1]);
        const froms = together
            ? [[(X.get(pars[0]) + X.get(pars[1])) / 2 + W / 2, Y(pars[0]) + H / 2]]
            : pars.map((q) => [X.get(q) + W / 2, Y(q) + H]);
        for (const [fx, fy] of froms)
            out.push(
                `<path d="M${fx} ${fy}V${mid}H${cx}V${top}" fill="none" stroke="${col}" stroke-opacity=".6" stroke-width="1.4"/>`
            );
    }
    // Marriages between people shown.
    const shown = new Set(list);
    M.marriages.forEach((m, i) => {
        if (!keep.has(m.a) || !keep.has(m.b)) return;
        const [l, r] = X.get(m.a) <= X.get(m.b) ? [m.a, m.b] : [m.b, m.a];
        const join = m.kind !== "same";
        const ca = colorOf(M, M.people.get(l)),
            cb = colorOf(M, M.people.get(r));
        const sameRow = gen.get(l) === gen.get(r);
        const x1 = X.get(l) + W,
            y1 = Y(l) + H / 2,
            x2 = sameRow ? X.get(r) : X.get(r) + W / 2,
            y2 = sameRow ? Y(r) + H / 2 : Y(r) + (gen.get(r) > gen.get(l) ? 0 : H);
        const d = sameRow ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}C${x1 + 60} ${y1} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;
        defs.push(
            `<linearGradient id="af-xg${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>`
        );
        const w = join ? (shown.has(i) ? 4 : 2.5) : 1.6;
        out.push(
            `<g class="af-m" data-m="${i}"><path d="${d}" fill="none" stroke="transparent" stroke-width="12"/>` +
                `<path d="${d}" fill="none" stroke="url(#af-xg${i})" stroke-width="${w}"${m.est ? ' stroke-dasharray="5 3"' : ""}/>`
        );
        const mx = sameRow ? (x1 + x2) / 2 : x1 + 30,
            my = sameRow ? y1 : y1 + (y2 - y1) * 0.25;
        if (join || sameRow)
            out.push(
                `<text class="af-myear" x="${mx}" y="${my - 6}" text-anchor="middle">${m.est ? "c." : ""}${m.y}</text>`
            );
        if (m.rel)
            out.push(
                `<path d="M${mx} ${my - 5}L${mx + 5} ${my}L${mx} ${my + 5}L${mx - 5} ${my}Z" fill="#fff" stroke="#15171c" stroke-width="1.4"/>`
            );
        out.push("</g>");
    });
    // People.
    for (const id of keep) out.push(personBox(M, id, X.get(id), Y(id), sel));
    return { width, height, body: `<defs>${defs.join("")}</defs>${out.join("")}` };

}

export function renderConnections(el, M, ctx) {
    const list = chosen(M, ctx.filter);
    const joins = M.marriages.filter((m) => m.kind !== "same").length;
    const filtered = ctx.filter?.m !== undefined || ctx.filter?.cell;
    if (!list.length) {
        el.innerHTML = `<p class="af-small">${
            M.fams.length < 2
                ? "Add another family above, then press Go, to see the lines that join them."
                : "No marriages between these families were found."
        }</p>`;
        return;
    }
    const keep = whoToShow(M, list);
    const what = ctx.filter?.m !== undefined ? "this marriage" : `${list.length} marriage${list.length === 1 ? "" : "s"}`;
    el.innerHTML =
        `<div class="af-connnote"><span class="af-small">The lines of descent for ${what}${filtered ? "" : " that join the families"}. ` +
        (filtered ? "" : "Click a join in the side panel, a couple, or a cell in the Matrix, to show just that one. ") +
        `Drag to move; pinch, or hold Ctrl (⌘ on a Mac) and scroll, to zoom.</span>` +
        (filtered ? `<button type="button" class="af-showall">${joins === 1 ? "Show the marriage that joins the families" : `Show all ${joins} marriages that join the families`}</button>` : "") +
        `<span class="af-zoombtns"><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="fit">Fit</button></span></div>` +
        `<div class="af-scroll"><p class="af-small af-laying">Laying out the chart…</p></div>`;
    el.querySelector(".af-showall")?.addEventListener("click", () => ctx.select(null));

    const renderId = ctx.renderId;
    loadDag().then((dag) => {
        if (ctx.renderId !== renderId || !el.isConnected) return;
        let res = null;
        if (dag)
            try {
                res = dagLayout(dag, M, list, keep, ctx.sel);
            } catch (e) {
                console.warn("Allied Families: d3-dag layout failed, using the simple layout.", e);
            }
        mount(el, res || simpleLayout(M, list, keep, ctx.sel), ctx, JSON.stringify(ctx.filter ?? null));
    });
}

/** Put the chart in the page, with d3-zoom for moving and zooming. key: which chart this is, to keep the view. */
function mount(el, res, ctx, key) {
    const box = el.querySelector(".af-scroll");
    box.innerHTML = `<svg class="af-chart af-conn" xmlns="http://www.w3.org/2000/svg"><g class="af-pan">${res.body}</g></svg>`;
    const svg = box.querySelector("svg");
    const pan = svg.querySelector(".af-pan");
    svg.addEventListener("click", (e) => {
        const g = e.target.closest(".af-p,.af-m");
        if (g) ctx.select(g.dataset.id ? { p: +g.dataset.id } : { m: +g.dataset.m });
    });
    svg.addEventListener("mousemove", (e) => ctx.tipFor(e));
    svg.addEventListener("mouseleave", () => ctx.hideTip());

    const d3 = window.d3;
    const cw = box.clientWidth,
        ch = box.clientHeight;
    const fitK = Math.max(0.15, Math.min(1, (cw - 20) / res.width, (ch - 20) / res.height));
    if (!d3?.zoom) {
        // No d3: let the box scroll instead.
        svg.setAttribute("width", res.width);
        svg.setAttribute("height", res.height);
        box.classList.add("af-scrollable");
        return;
    }
    // Fit: the whole chart if that is readable, otherwise as much as fits at 60%, from the top left.
    const fit = () => {
        const k = Math.max(fitK, 0.6);
        return d3.zoomIdentity.translate(Math.max(10, (cw - res.width * k) / 2), 16).scale(k);
    };
    const m = 200;
    const zoom = d3
        .zoom()
        .scaleExtent([0.1, 3])
        .wheelDelta(wheelDelta)
        .translateExtent([
            [-m, -m],
            [res.width + m, res.height + m],
        ])
        .clickDistance(4)
        .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
        .on("zoom", (e) => {
            pan.setAttribute("transform", e.transform);
            ctx.connView = { key, t: e.transform };
        });
    const sel = d3.select(svg);
    sel.call(zoom).on("dblclick.zoom", null);
    sel.call(zoom.transform, ctx.connView?.key === key ? ctx.connView.t : fit());
    ctx.wheelPan?.(svg, (dx, dy) => {
        const before = d3.zoomTransform(svg);
        zoom.translateBy(sel, dx / before.k, dy / before.k);
        const after = d3.zoomTransform(svg);
        return after.x !== before.x || after.y !== before.y;
    });
    el.querySelector(".af-zoombtns").onclick = (e) => {
        const z = e.target.closest("button")?.dataset.z;
        if (z === "in") sel.transition().duration(250).call(zoom.scaleBy, 1.4);
        else if (z === "out") sel.transition().duration(250).call(zoom.scaleBy, 1 / 1.4);
        else if (z === "fit") sel.transition().duration(400).call(zoom.transform, fit());
    };
}

