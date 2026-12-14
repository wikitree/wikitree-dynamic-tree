/*
 * Allied Families, Matrix mode: family against family. Each cell is the number of marriages between the two families,
 * shaded by count; the diagonal is cousin marriages within one family. Click a cell to list its couples.
 */

import { esc, pairMatrix } from "./allied_families_util.js";

/** A colour between white and c, t from 0 to 1. */
function tint(c, t) {
    const n = parseInt(c.slice(1), 16);
    const mix = (v) => Math.round(255 + (v - 255) * t);
    return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

export function renderMatrix(el, M, ctx) {
    const cells = pairMatrix(M);
    const n = M.fams.length;
    const max = Math.max(1, ...cells.flatMap((r, i) => r.filter((_, j) => j !== i).map((c) => c.length)));
    const sel = ctx.sel?.cell;
    const yearsOf = (list) => {
        if (!list.length) return "";
        const ys = list.map((i) => M.marriages[i].y);
        const a = Math.min(...ys),
            b = Math.max(...ys);
        return a === b ? String(a) : `${a}–${b}`;
    };
    const head = M.fams
        .map((f) => `<th scope="col"><span class="af-dot" style="background:${f.color}"></span>${esc(f.label)}</th>`)
        .join("");
    const rows = M.fams
        .map((f, i) => {
            const tds = [];
            for (let j = 0; j < n; j++) {
                const list = cells[i][j];
                const isSel = sel && ((sel[0] === i && sel[1] === j) || (sel[0] === j && sel[1] === i));
                const diag = i === j;
                const bg = diag
                    ? list.length
                        ? tint(f.color, 0.18)
                        : "transparent"
                    : list.length
                      ? tint(M.fams[Math.min(i, j)].color, 0.15 + (0.65 * list.length) / max)
                      : "transparent";
                const dark = !diag && list.length / max > 0.6;
                const what = diag ? "cousin marriage" : "marriage";
                const title = diag
                    ? `${f.label}: ${list.length} ${what}${list.length === 1 ? "" : "s"} within the family`
                    : `${f.label} and ${M.fams[j].label}: ${list.length} ${what}${list.length === 1 ? "" : "s"}`;
                tds.push(
                    `<td class="af-cell${diag ? " af-diag" : ""}${isSel ? " af-on" : ""}${list.length ? "" : " af-empty"}" data-cell="${i},${j}" style="background:${bg};${dark ? "color:#fff" : ""}" title="${esc(title)}"${list.length ? ' tabindex="0" role="button"' : ""}>` +
                        (list.length ? `<b>${list.length}</b><span>${yearsOf(list)}</span>` : diag ? "" : "·") +
                        `</td>`
                );
            }
            return `<tr><th scope="row"><span class="af-dot" style="background:${f.color}"></span>${esc(f.label)}</th>${tds.join("")}</tr>`;
        })
        .join("");
    const total = cells.reduce((s, r, i) => s + r.slice(i + 1).reduce((t, c) => t + c.length, 0), 0);
    el.innerHTML =
        `<div class="af-matrix">` +
        `<table><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>` +
        `<p class="af-small">${total} marriage${total === 1 ? "" : "s"} between the families. Each cell shows how many, and the years of the first and last. ` +
        `The diagonal counts cousin marriages within one family. Click a cell to list the couples.</p></div>`;

    const pick = (td) => {
        if (!td || td.classList.contains("af-empty")) return;
        const [i, j] = td.dataset.cell.split(",").map(Number);
        ctx.select({ cell: [i, j] });
    };
    el.querySelector("table").addEventListener("click", (e) => pick(e.target.closest("td[data-cell]")));
    el.querySelector("table").addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick(e.target.closest("td[data-cell]"));
        }
    });
}
