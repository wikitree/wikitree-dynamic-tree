/*
 * Allied Families: small helpers shared by the modes (Timeline, Matrix, Streams, Connections, Report).
 */

import { INLAW, name } from "./allied_families_model.js";

export const esc = (s) =>
    String(s ?? "").replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );

/** "1 person", "2 people": a number and the word for it. */
export const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** A person's colour: their family's, or grey for an in-law. */
export const colorOf = (M, p) => (p.inlaw ? INLAW : M.fams[p.band]?.color || INLAW);

/** Born–died, with "c." and "?" for estimates. */
export function years(p) {
    if (!p || !p.b) return "";
    return `${p.est?.b ? "c." : ""}${p.b}–${p.est?.d ? (p.living ? "" : "?") : p.d ?? ""}`;
}

/** The two families a marriage joins, smaller index first; null for a marriage within one family. */
export function pairOf(M, m) {
    const a = M.people.get(m.a).band,
        b = M.people.get(m.b).band;
    if (m.kind !== "cross" || a === b) return null;
    return a < b ? [a, b] : [b, a];
}

/**
 * Marriages between each pair of families (cross marriages), and cousin marriages within each (on the diagonal).
 * upTo: leave out marriages after this year.
 */
export function pairMatrix(M, upTo = Infinity) {
    const n = M.fams.length;
    const cells = Array.from({ length: n }, () => Array.from({ length: n }, () => []));
    M.marriages.forEach((m, i) => {
        if (m.y > upTo) return;
        const pr = pairOf(M, m);
        if (pr) {
            cells[pr[0]][pr[1]].push(i);
            cells[pr[1]][pr[0]].push(i);
        } else if (m.kind === "same" && m.rel) cells[M.people.get(m.a).band][M.people.get(m.a).band].push(i);
    });
    return cells;
}

/** The marriages a matrix cell stands for. */
export function cellMarriages(M, [i, j]) {
    return pairMatrix(M)[i][j];
}

/**
 * A person's line of descent from the founders of a family: founder first, the person last.
 * Goes up through the parent who descends from that family (the father if both do).
 */
export function lineFrom(M, id, band) {
    const bit = 1 << band;
    const out = [];
    const seen = new Set();
    let cur = id;
    while (cur && !seen.has(cur)) {
        seen.add(cur);
        out.unshift(cur);
        if (M.founder.get(cur) === band) break;
        const p = M.anyone(cur);
        if (!p) break;
        cur = [p.f, p.m].find((x) => x && M.memb(x) & bit) || 0;
    }
    return out;
}

/** "Josiah Wedgwood (1730–1795)". */
export const nameYears = (M, id) => {
    const p = M.people.get(id) || M.anyone(id);
    return p ? `${name(p)}${years(p) ? " (" + years(p) + ")" : ""}` : "";
};

/**
 * d3-zoom's wheel step, capped: a trackpad pinch sends many small steps, but a mouse wheel with Ctrl or Cmd sends big
 * ones, and without a cap each notch would zoom four times over.
 */
export const wheelDelta = (e) => {
    const d = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (e.ctrlKey ? 10 : 1);
    return Math.max(-0.5, Math.min(0.5, d));
};
