/*
 * Allied Families, Report mode: every marriage that joins two families, with each spouse's line from their founders,
 * in-laws who married into two families, and cousin marriages. Can be copied as WikiTree markup for a free-space page
 * or a biography.
 */

import { name } from "./allied_families_model.js";
import { esc, lineFrom, pairMatrix, years } from "./allied_families_util.js";

function andList(xs) {
    return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
}

/** The report as a list of blocks, written out by html() or wiki(). */
function blocks(M) {
    const person = (id) => M.people.get(id) || M.anyone(id) || { first: "", last: "", wt: "", est: {} };
    const fam = (i) => M.fams[i].label;
    const famOf = (id) => {
        const p = M.people.get(id);
        return p.inlaw ? "married in" : fam(p.band);
    };
    const out = [];
    const cross = M.marriages.map((m, i) => [m, i]).filter(([m]) => m.kind === "cross");
    const ys = cross.map(([m]) => m.y);
    out.push({
        t: "p",
        parts: [
            `${andList(M.fams.map((f) => f.label))}: ${cross.length} marriage${cross.length === 1 ? "" : "s"} between the families` +
                (ys.length ? `, ${Math.min(...ys)} to ${Math.max(...ys)}.` : "."),
        ],
    });

    // How many between each pair.
    const cells = pairMatrix(M);
    const pairs = [];
    for (let i = 0; i < M.fams.length; i++)
        for (let j = i + 1; j < M.fams.length; j++) {
            const l = cells[i][j];
            if (!l.length) continue;
            const y = l.map((k) => M.marriages[k].y);
            const span = Math.min(...y) === Math.max(...y) ? `${y[0]}` : `${Math.min(...y)}–${Math.max(...y)}`;
            pairs.push([`${fam(i)} and ${fam(j)}: ${l.length} (${span})`]);
        }
    if (pairs.length) out.push({ t: "h", text: "Between each pair of families" }, { t: "ul", items: pairs });

    out.push({ t: "h", text: "Marriages between the families" });
    if (!cross.length) out.push({ t: "p", parts: ["None found."] });
    for (const [m] of cross) {
        const a = M.people.get(m.a),
            b = M.people.get(m.b);
        out.push({
            t: "join",
            year: `${m.est ? "about " : ""}${m.y}`,
            a: m.a,
            b: m.b,
            famA: famOf(m.a),
            famB: famOf(m.b),
            rel: m.rel ? `${m.rel.text}, both descended from ${andList(m.rel.via.map((v) => name(person(v))))}` : "",
            lines: [
                [fam(a.band), lineFrom(M, m.a, a.band)],
                [fam(b.band), lineFrom(M, m.b, b.band)],
            ],
        });
    }

    // In-laws who married into two families.
    const by = new Map();
    M.marriages.forEach((m) => {
        for (const [x, y] of [
            [m.a, m.b],
            [m.b, m.a],
        ])
            if (M.people.get(x).inlaw) (by.get(x) || by.set(x, []).get(x)).push([y, m]);
    });
    const bridges = [...by].filter(([, l]) => new Set(l.map(([y]) => M.people.get(y).band)).size > 1);
    if (bridges.length) {
        out.push({ t: "h", text: "In-laws who married into two families" });
        out.push({
            t: "ul",
            items: bridges.map(([id, l]) => [
                { id },
                " married ",
                ...l.flatMap(([y, m], k) => [
                    ...(k ? [k === l.length - 1 ? " and " : ", "] : []),
                    { id: y },
                    ` (${fam(M.people.get(y).band)}, ${m.est ? "about " : ""}${m.y})`,
                ]),
            ]),
        });
    }

    const cousins = M.marriages.filter((m) => m.kind === "same" && m.rel);
    if (cousins.length) {
        out.push({ t: "h", text: "Cousin marriages within one family" });
        out.push({
            t: "ul",
            items: cousins.map((m) => [
                `${m.est ? "about " : ""}${m.y}: `,
                { id: m.a },
                " and ",
                { id: m.b },
                ` (${fam(M.people.get(m.a).band)}), ${m.rel.text}, both descended from `,
                ...m.rel.via.flatMap((v, k) => [...(k ? [" and "] : []), { id: v }]),
            ]),
        });
    }
    return { out, person };
}

/** The report as HTML. */
function html(M) {
    const { out, person } = blocks(M);
    const who = (id) => {
        const p = person(id);
        const n = `${esc(name(p))}${years(p) ? ` <span class="af-small">(${years(p)})</span>` : ""}`;
        return p.wt
            ? `<a href="https://www.wikitree.com/wiki/${encodeURIComponent(p.wt)}" target="_blank" rel="noopener">${n}</a>`
            : n;
    };
    const part = (x) => (typeof x === "string" ? esc(x) : who(x.id));
    return out
        .map((b) => {
            if (b.t === "h") return `<h3>${esc(b.text)}</h3>`;
            if (b.t === "p") return `<p>${b.parts.map(part).join("")}</p>`;
            if (b.t === "ul") return `<ul>${b.items.map((it) => `<li>${it.map(part).join("")}</li>`).join("")}</ul>`;
            return (
                `<div class="af-join"><p><b>${esc(b.year)}</b>: ${who(b.a)} (${esc(b.famA)}) married ${who(b.b)} (${esc(b.famB)})` +
                (b.rel ? `. They were ${esc(b.rel)}.` : ".") +
                `</p><ul>${b.lines
                    .filter(([, l]) => l.length > 1)
                    .map(([f, l]) => `<li><span class="af-small">${esc(f)} line:</span> ${l.map(who).join(" → ")}</li>`)
                    .join("")}</ul></div>`
            );
        })
        .join("");
}

/** The report as WikiTree markup. */
export function wikiText(M) {
    const { out, person } = blocks(M);
    const who = (id) => {
        const p = person(id);
        const y = years(p) ? ` (${years(p)})` : "";
        return p.wt ? `[[${p.wt}|${name(p)}]]${y}` : `${name(p)}${y}`;
    };
    const part = (x) => (typeof x === "string" ? x : who(x.id));
    const lines = ["== Allied Families ==", ""];
    for (const b of out) {
        if (b.t === "h") lines.push("", `=== ${b.text} ===`);
        else if (b.t === "p") lines.push(b.parts.map(part).join(""));
        else if (b.t === "ul") for (const it of b.items) lines.push("* " + it.map(part).join(""));
        else {
            lines.push(
                `* '''${b.year}''': ${who(b.a)} (${b.famA}) married ${who(b.b)} (${b.famB})` + (b.rel ? `. They were ${b.rel}.` : ".")
            );
            for (const [f, l] of b.lines) if (l.length > 1) lines.push(`** ${f} line: ${l.map(who).join(" → ")}`);
        }
    }
    lines.push("", `''Made with the Allied Families view of the WikiTree Dynamic Tree.''`);
    return lines.join("\n");
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
    }
}

export function renderReport(el, M) {
    el.innerHTML =
        `<div class="af-report">` +
        `<div class="af-row af-reportbar"><button type="button" class="af-copywiki">Copy for WikiTree</button>` +
        `<span class="af-small af-copied" role="status"></span></div>` +
        html(M) +
        `</div>`;
    el.querySelector(".af-copywiki").addEventListener("click", async () => {
        const ok = await copyText(wikiText(M));
        el.querySelector(".af-copied").textContent = ok
            ? "Copied as WikiTree markup. Paste it into a free-space page or a biography."
            : "Couldn't copy. Your browser may have blocked it.";
    });
}
