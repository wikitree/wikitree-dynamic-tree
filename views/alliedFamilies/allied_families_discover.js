/*
 * Allied Families, Discover: suggest families to add. The in-laws in the chart are grouped by birth surname; for each
 * surname that married in more than once, their ancestors are read and the nearest couple they all (or most) descend
 * from is offered as the founders of a new family.
 */

import { fetchPaged, name } from "./allied_families_model.js";
import { years } from "./allied_families_util.js";

const DEPTH = 5; // generations of ancestors to read for each in-law
const MAX_SURNAMES = 12;
const MAX_PEOPLE = 80;

const surnameKey = (s) => String(s || "").trim().toLowerCase();
const usable = (s) => s && !/^(unknown|private|anonymous|\?+)$/i.test(s.trim());

/**
 * M: the drawn model. P: every profile read (a Map). fromWikiTree: read ancestors from the API (otherwise use P only).
 * Returns [{ surname, members, marriages, families, founders, shared }], most marriages first, or null if cancelled.
 */
export async function discover(M, P, fromWikiTree, status, isCurrent) {
    const groups = new Map();
    for (const p of M.people.values()) {
        if (!p.inlaw || !usable(p.last)) continue;
        const k = surnameKey(p.last);
        (groups.get(k) || groups.set(k, { surname: p.last.trim(), members: [] }).get(k)).members.push(p.id);
    }
    let list = [...groups.values()].filter((g) => g.members.length > 1);
    list.sort((a, b) => b.members.length - a.members.length || a.surname.localeCompare(b.surname));
    const singles = groups.size - list.length;
    list = list.slice(0, MAX_SURNAMES);

    // The ancestors of these in-laws.
    const A = new Map(P);
    if (fromWikiTree && list.length) {
        const ids = list.flatMap((g) => g.members).slice(0, MAX_PEOPLE);
        const ok = await fetchPaged(ids.map(String), { ancestors: DEPTH }, A, null, isCurrent, () =>
            status(`Reading the ancestors of ${ids.length} in-laws…`)
        );
        if (!ok) return null;
    }

    // Distances up from one person (0 for the person).
    const up = (id) => {
        const d = new Map([[id, 0]]);
        const queue = [id];
        while (queue.length) {
            const x = queue.shift();
            const p = A.get(x);
            if (!p || d.get(x) >= DEPTH) continue;
            for (const par of [p.f, p.m])
                if (par && !d.has(par)) {
                    d.set(par, d.get(x) + 1);
                    queue.push(par);
                }
        }
        return d;
    };

    const out = [];
    for (const g of list) {
        const count = new Map(),
            dist = new Map();
        for (const id of g.members)
            for (const [a, d] of up(id)) {
                count.set(a, (count.get(a) || 0) + 1);
                dist.set(a, Math.max(dist.get(a) ?? 0, d));
            }
        const best = Math.max(0, ...count.values());
        let founders = [];
        if (best > 1) {
            const cands = [...count].filter(([, c]) => c === best).map(([a]) => a);
            const sameName = (a) => surnameKey(A.get(a)?.last) === surnameKey(g.surname);
            cands.sort((a, b) => sameName(b) - sameName(a) || dist.get(a) - dist.get(b) || (A.get(b)?.b || 0) - (A.get(a)?.b || 0));
            const first = cands[0];
            // Their partner: the other parent of a child of theirs, if they are also shared.
            const partner = cands.find(
                (x) => x !== first && [...A.values()].some((c) => (c.f === first && c.m === x) || (c.m === first && c.f === x))
            );
            founders = [first, partner].filter(Boolean).map((id) => {
                const p = A.get(id);
                return { id, key: p.wt || String(id), text: `${name(p)}${years(p) ? " (" + years(p) + ")" : ""}` };
            });
        }
        const marriages = M.marriages.filter((m) => g.members.includes(m.a) || g.members.includes(m.b));
        const families = [
            ...new Set(
                marriages.map((m) => M.fams[M.people.get(g.members.includes(m.a) ? m.b : m.a).band]?.label).filter(Boolean)
            ),
        ];
        out.push({
            surname: g.surname,
            members: g.members,
            marriages,
            families,
            founders,
            shared: best,
        });
    }
    out.singles = singles;
    return out;
}
