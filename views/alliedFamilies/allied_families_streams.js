/*
 * Allied Families, Streams mode: a Sankey diagram (d3-sankey) of the families flowing down the generations. Each
 * column is a generation; each family is a stream, as wide as the number of parent-to-child links it carries. Where a
 * child has a parent from another family, part of that family's stream flows into the child's: that is where the
 * families join. People who married in come in as grey streams.
 */

import { INLAW, name } from "./allied_families_model.js";
import { esc } from "./allied_families_util.js";

const D3_SANKEY = "https://cdn.jsdelivr.net/npm/d3-sankey@0.12.3/+esm";
let sankeyModule = null;
/** d3-sankey: the copy the Dynamic Tree page loads, or one from the CDN. */
function loadSankey() {
    if (window.d3?.sankey) return Promise.resolve(window.d3);
    return (sankeyModule ||= import(D3_SANKEY).catch(() => null));
}

/** Generation numbers. Founders are placed by birth year (30 years a generation) so families from different eras line up; a child is one below their lower parent. */
function generations(M) {
    const members = [...M.people.values()].filter((p) => !p.inlaw);
    const founders = members.filter((p) => M.founder.has(p.id));
    const first = Math.min(...(founders.length ? founders : members).map((p) => p.b));
    const gen = new Map();
    const genOf = (id) => {
        if (gen.has(id)) return gen.get(id);
        gen.set(id, 0);
        const p = M.people.get(id);
        const pars = [p.f, p.m].filter((x) => M.people.has(x) && !M.people.get(x).inlaw);
        const g = pars.length ? 1 + Math.max(...pars.map(genOf)) : Math.max(0, Math.round((p.b - first) / 30));
        gen.set(id, g);
        return g;
    };
    members.forEach((p) => genOf(p.id));
    // An in-law sits in their (first) spouse's generation.
    for (const p of M.people.values()) {
        if (!p.inlaw) continue;
        const s = p.sp.find((x) => gen.has(x.id));
        if (s) gen.set(p.id, gen.get(s.id));
    }
    return gen;
}

export function renderStreams(el, M, ctx) {
    el.innerHTML = `<div class="af-streams"><p class="af-small af-laying">Laying out the streams…</p></div>`;
    const renderId = ctx.renderId;
    loadSankey().then((lib) => {
        if (ctx.renderId !== renderId || !el.isConnected) return;
        if (!lib?.sankey || !window.d3) {
            el.innerHTML = '<p class="af-small">The streams need the d3-sankey library, which did not load.</p>';
            return;
        }
        draw(el, M, ctx, lib);
    });
}

function draw(el, M, ctx, lib) {
    const d3 = window.d3;
    const gen = generations(M);
    const nodeKey = (p) => (p.inlaw ? "in" : p.band) + ":" + gen.get(p.id);
    const nodes = new Map(),
        links = new Map();
    const nodeFor = (p) => {
        const k = nodeKey(p);
        if (!nodes.has(k))
            nodes.set(k, {
                id: k,
                band: p.inlaw ? -1 : p.band,
                gen: gen.get(p.id),
                people: new Set(),
            });
        return nodes.get(k);
    };
    for (const c of M.people.values()) {
        if (c.inlaw || !gen.has(c.id)) continue;
        for (const pid of [c.f, c.m]) {
            const p = M.people.get(pid);
            if (!p || !gen.has(p.id) || gen.get(p.id) >= gen.get(c.id)) continue;
            const s = nodeFor(p),
                t = nodeFor(c);
            s.people.add(p.id);
            t.people.add(c.id);
            const k = s.id + ">" + t.id;
            if (!links.has(k)) links.set(k, { source: s.id, target: t.id, value: 0, kids: new Set() });
            const l = links.get(k);
            l.value++;
            l.kids.add(c.id);
        }
    }
    if (!links.size) {
        el.innerHTML = '<p class="af-small">There are no parents and children in these families to draw as streams.</p>';
        return;
    }
    const cols = Math.max(...[...nodes.values()].map((n) => n.gen)) + 1;
    const width = Math.max(760, cols * 150),
        height = Math.max(420, Math.min(900, 90 + nodes.size * 14));
    const top = 34;
    const order = (n) => (n.band < 0 ? 99 : n.band);
    const layout = lib
        .sankey()
        .nodeId((n) => n.id)
        .nodeAlign((n) => n.gen)
        .nodeSort((a, b) => order(a) - order(b))
        .nodeWidth(14)
        .nodePadding(10)
        .extent([
            [10, top],
            [width - 110, height - 10],
        ]);
    const graph = layout({
        nodes: [...nodes.values()].map((n) => ({ ...n })),
        links: [...links.values()].map((l) => ({ ...l })),
    });
    const color = (n) => (n.band < 0 ? INLAW : M.fams[n.band].color);
    const label = (n) => (n.band < 0 ? "Married in" : M.fams[n.band].label);
    const profileLink = (p) =>
        p.wt
            ? `<a href="https://www.wikitree.com/wiki/${encodeURIComponent(p.wt)}" target="_blank" rel="noopener">${esc(
                  name(p)
              )}</a>`
            : esc(name(p));
    const peopleList = (ids) =>
        [...ids]
            .map((id) => M.people.get(id))
            .filter(Boolean)
            .sort((a, b) => (a.b || 9999) - (b.b || 9999) || name(a).localeCompare(name(b)))
            .map((p) => `<li>${profileLink(p)}${p.b ? ` (${p.b})` : ""}</li>`)
            .join("");

    // Column headings: when each generation was born.
    const byCol = new Map();
    for (const n of graph.nodes) {
        const c = byCol.get(n.x0) || byCol.set(n.x0, []).get(n.x0);
        for (const id of n.people) if (!M.people.get(id).inlaw) c.push(M.people.get(id).b);
    }
    const heads = [...byCol]
        .filter(([, bs]) => bs.length)
        .map(([x, bs]) => {
            bs.sort((a, b) => a - b);
            const lo = bs[Math.floor(bs.length * 0.1)],
                hi = bs[Math.floor(bs.length * 0.9)];
            return `<text class="af-colhead" x="${x}" y="16">${lo === hi ? lo : `${lo}–${hi}`}</text>`;
        });

    el.innerHTML =
        `<div class="af-streams">` +
        `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="The families flowing down the generations">${heads.join("")}<g class="af-links"></g><g class="af-nodes"></g></svg>` +
        `<p class="af-small">Each column is a generation (the years are when most of it was born). Each family is a stream, as wide as its parent-and-child links. ` +
        `Where a child has a parent from another family, that family's colour flows into the child's family: that's where the families join. ` +
        `Grey streams are people who married in. Hover a stream or a block for the numbers and the people.</p></div>`;
    const svg = d3.select(el.querySelector("svg"));

    const path = lib.sankeyLinkHorizontal();
    const linkSel = svg
        .select(".af-links")
        .selectAll("path")
        .data(graph.links)
        .join("path")
        .attr("class", "af-stream")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", (l) => color(l.source))
        .attr("stroke-opacity", (l) => (l.source.band !== l.target.band ? 0.62 : 0.32))
        .attr("stroke-width", (l) => Math.max(1, l.width));
    const nodeSel = svg
        .select(".af-nodes")
        .selectAll("g")
        .data(graph.nodes)
        .join("g")
        .attr("class", "af-snode");
    nodeSel
        .append("rect")
        .attr("x", (n) => n.x0)
        .attr("y", (n) => n.y0)
        .attr("width", (n) => n.x1 - n.x0)
        .attr("height", (n) => Math.max(1, n.y1 - n.y0))
        .attr("rx", 3)
        .attr("fill", color);
    nodeSel
        .filter((n) => n.y1 - n.y0 > 9)
        .append("text")
        .attr("class", "af-snodelabel")
        .attr("x", (n) => n.x1 + 5)
        .attr("y", (n) => (n.y0 + n.y1) / 2)
        .attr("dy", ".35em")
        .style("fill", color)
        .text((n) => `${label(n)} ${n.people.size}`);

    // The first time: the streams flow in from left to right.
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduce && ctx.streamsGrownFor !== M) {
        ctx.streamsGrownFor = M;
        const minX = d3.min(graph.nodes, (n) => n.x0),
            maxX = d3.max(graph.nodes, (n) => n.x0) || 1;
        const delay = (x) => 120 + ((x - minX) / Math.max(1, maxX - minX)) * 1600;
        linkSel.each(function () {
            const len = this.getTotalLength();
            this.setAttribute("stroke-dasharray", `${len} ${len}`);
            this.setAttribute("stroke-dashoffset", len);
        });
        linkSel
            .transition()
            .delay((l) => delay(l.source.x0))
            .duration(700)
            .ease(d3.easeCubicOut)
            .attr("stroke-dashoffset", 0)
            .on("end", function () {
                this.removeAttribute("stroke-dasharray");
            });
        nodeSel.attr("opacity", 0).transition().delay((n) => delay(n.x0) - 100).duration(400).attr("opacity", 1);
    }

    // Hover: light up a stream, or everything through a block.
    const kidsText = (l) => {
        const n = l.kids.size;
        const tgt = label(l.target),
            src = l.source.band < 0 ? "a parent who married in" : `a parent from the ${label(l.source)} family`;
        return (
            `<b>${n}</b> ${esc(tgt)} ${n === 1 ? "child" : "children"} with ${esc(src)}` +
            `<ol>${peopleList(l.kids)}</ol>`
        );
    };
    const focus = (on) => {
        linkSel.classed("af-faded", on ? (l) => !on(l) : false);
    };
    linkSel
        .on("mousemove", (e, l) => {
            focus((x) => x === l);
            ctx.showTip(e, kidsText(l));
        })
        .on("mouseleave", () => {
            focus(null);
            ctx.hideTip();
        });
    nodeSel
        .on("mousemove", (e, n) => {
            focus((l) => l.source === n || l.target === n);
            const span = [...n.people].map((id) => M.people.get(id).b);
            ctx.showTip(
                e,
                `<b>${esc(label(n))}</b>: ${n.people.size} ${n.people.size === 1 ? "person" : "people"}, born ${Math.min(...span)}–${Math.max(...span)}` +
                    `<ol>${peopleList(n.people)}</ol>`
            );
        })
        .on("mouseleave", () => {
            focus(null);
            ctx.hideTip();
        });
}
