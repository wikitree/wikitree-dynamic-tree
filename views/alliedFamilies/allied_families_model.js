/*
 * Allied Families: reading WikiTree API data, and the model (who belongs to which family, estimated dates, marriages,
 * relationships) and the layout (one band per family, people packed into rows by lifespan).
 */

export const APP_ID = "AlliedFamilies";
export const FIELDS =
    "Id,Name,FirstName,RealName,MiddleName,LastNameAtBirth,LastNameCurrent,Gender,BirthDate,DeathDate," +
    "BirthDateDecade,DeathDateDecade,Father,Mother,Spouses,IsLiving";
export const PALETTE = ["#c8423b", "#2b6cb0", "#d68a1a", "#2f8f4e", "#7a4fb5", "#c2417f", "#16808a", "#8a5a2b"];
export const INLAW = "#8b8f98";
export const ROW = 20,
    BAR = 13,
    HEAD = 26,
    AXIS = 28,
    PAD = 16;

// ---------------------------------------------------------------------------
// Reading WikiTree API data
// ---------------------------------------------------------------------------
const yr = (s) => {
    const r = /^(\d{4})/.exec(String(s ?? ""));
    const y = r ? +r[1] : 0;
    return y > 0 ? y : null;
};
const decade = (s) => {
    const r = /^(\d{3})0s/.exec(String(s ?? ""));
    return r ? +r[1] * 10 + 5 : null;
};

function fromApi(p) {
    const sp = [];
    const S = p.Spouses;
    if (S && typeof S === "object") {
        for (const [k, v] of Object.entries(S)) {
            const id = +(v && (v.Id ?? v.id)) || (Array.isArray(S) ? 0 : +k);
            if (!id || (v && v.do_not_display == 1)) continue;
            sp.push({ id, year: yr(v && (v.marriage_date ?? v.MarriageDate)) });
        }
    }
    const est = {};
    let b = yr(p.BirthDate),
        d = yr(p.DeathDate);
    if (!b && decade(p.BirthDateDecade)) {
        b = decade(p.BirthDateDecade);
        est.b = 1;
    }
    if (!d && decade(p.DeathDateDecade)) {
        d = decade(p.DeathDateDecade);
        est.d = 1;
    }
    return {
        id: +p.Id,
        wt: p.Name || "",
        first: [p.RealName || p.FirstName, p.MiddleName].filter(Boolean).join(" "),
        last: p.LastNameAtBirth || "",
        lastCur: p.LastNameCurrent || "",
        g: p.Gender === "Female" ? "F" : p.Gender === "Male" ? "M" : "",
        b,
        d,
        f: +p.Father || 0,
        m: +p.Mother || 0,
        sp,
        living: p.IsLiving == 1,
        est,
    };
}

function addPerson(map, q) {
    const old = map.get(q.id);
    if (!old) {
        map.set(q.id, q);
        return;
    }
    for (const k of ["wt", "first", "last", "lastCur", "g", "b", "d", "f", "m"]) if (!old[k] && q[k]) old[k] = q[k];
    for (const s of q.sp) {
        const e = old.sp.find((x) => x.id === s.id);
        if (!e) old.sp.push(s);
        else if (!e.year && s.year) e.year = s.year;
    }
}

/** Collect people from one getPeople response (or an array of them). keyIds gets each asked-for key's profile number. */
export function ingest(map, json, keyIds) {
    const list = Array.isArray(json) ? json : [json];
    for (const r of list) {
        if (!r || typeof r !== "object") continue;
        if (r.resultByKey && keyIds)
            for (const [k, v] of Object.entries(r.resultByKey)) if (v && v.Id) keyIds.set(k.toLowerCase(), +v.Id);
        if (r.people)
            for (const p of Object.values(r.people)) if (p && p.Id && p.Name !== undefined) addPerson(map, fromApi(p));
    }
}

export function api(params) {
    return WikiTreeAPI.postToAPI({ appId: APP_ID, ...params });
}

/**
 * getPeople for many keys with an ancestors or descendants option: 100 keys a call, 1000 profiles a page.
 * Returns false if isCurrent() says the load is no longer wanted.
 */
export async function fetchPaged(keys, options, map, keyIds, isCurrent, progress) {
    for (let i = 0; i < keys.length; i += 100) {
        const batch = keys.slice(i, i + 100).join(",");
        for (let start = 0; ; start += 1000) {
            progress?.();
            const before = map.size;
            const j = await api({ action: "getPeople", keys: batch, fields: FIELDS, ...options, limit: 1000, start });
            if (!isCurrent()) return false;
            ingest(map, j, keyIds);
            const got = Object.keys((j[0] || {}).people || {}).length;
            if (got < 1000 || map.size === before) break;
        }
    }
    return true;
}

/**
 * Fetch the founders' descendants (paged 1000 at a time), then the spouses who married in.
 * isCurrent() says whether this load is still wanted; when it is not, the load stops and returns null.
 */
export async function loadFromWikiTree(fams, gens, status, isCurrent) {
    const map = new Map(),
        keyIds = new Map();
    const keys = [...new Set(fams.flatMap((f) => f.keys))];
    if (!keys.length) throw new Error("Add at least one WikiTree ID.");
    const ok = await fetchPaged(keys, { descendants: gens }, map, keyIds, isCurrent, () =>
        status(`Loading descendants from WikiTree… ${map.size} ${map.size === 1 ? "person" : "people"} so far`)
    );
    if (!ok) return null;
    // Spouses who married in are not descendants, so fetch them separately.
    const missing = new Set();
    for (const p of map.values()) for (const s of p.sp) if (!map.has(s.id)) missing.add(s.id);
    const ids = [...missing];
    for (let i = 0; i < ids.length; i += 500) {
        status(`Loading spouses… ${i} of ${ids.length}`);
        const j = await api({ action: "getPeople", keys: ids.slice(i, i + 500).join(","), fields: FIELDS });
        if (!isCurrent()) return null;
        ingest(map, j, keyIds);
    }
    return { map, keyIds };
}

/** The first family for a start person: their birth surname, and them with their spouse if they had exactly one. */
/**
 * A founding couple from one person (a WikiTree ID or profile number): the person, and their spouse if they had just
 * one. The family name is the husband's birth surname: the person's own if he is a man, or her husband's.
 * Returns { label, keys, spouses }, where spouses lists every spouse (for choosing one when there are several), each
 * with the family name the couple would have; or null if the profile can't be read.
 */
export async function startFamily(key) {
    const j = await api({
        action: "getPeople",
        keys: String(key),
        fields: "Id,Name,FirstName,RealName,MiddleName,LastNameAtBirth,LastNameCurrent,Gender,BirthDate,DeathDate,BirthDateDecade,DeathDateDecade,Spouses",
        nuclear: 1,
    });
    const r = j[0] || {};
    const people = r.people || {};
    const id = +(r.resultByKey?.[key]?.Id || Object.values(r.resultByKey || {})[0]?.Id || (/^\d+$/.test(String(key)) ? key : 0));
    const p = people[id] || Object.values(people).find((x) => +x.Id === id);
    if (!p) return null;
    const me = fromApi(p);
    const surname = (q) => q.last || q.wt.replace(/-\d+$/, "");
    const spouses = me.sp
        .map((s) => people[s.id])
        .filter(Boolean)
        .map(fromApi)
        .map((s) => ({ ...s, label: surname(me.g !== "M" && s.g === "M" ? s : me) }));
    const one = spouses.length === 1 ? spouses[0] : null;
    return {
        label: one ? one.label : surname(me),
        keys: [me.wt, ...(one ? [one.wt] : [])].join(", "),
        spouses,
    };
}

/** Turn each family's keys (WikiTree IDs or profile numbers) into profile numbers found in P. */
export function resolveIds(fams, P, keyIds) {
    const byName = new Map();
    for (const p of P.values()) if (p.wt) byName.set(p.wt.toLowerCase(), p.id);
    for (const f of fams)
        f.ids = f.keys
            .map((k) => keyIds?.get(k.toLowerCase()) || byName.get(k.toLowerCase()) || (/^\d+$/.test(k) ? +k : 0))
            .filter((id) => P.has(id));
    const bad = fams.filter((f) => !f.ids.length).map((f) => f.label);
    if (bad.length) throw new Error("No profiles found for " + bad.join(", ") + ". Check the WikiTree IDs.");
}

// ---------------------------------------------------------------------------
// Model: who belongs to which family, estimated dates, relationships
// ---------------------------------------------------------------------------
export function build(P, fams, opts) {
    // Make spouse lists two-way.
    for (const p of P.values())
        for (const s of p.sp) {
            const o = P.get(s.id);
            if (o && !o.sp.some((x) => x.id === p.id)) o.sp.push({ id: p.id, year: s.year });
        }
    const founder = new Map();
    fams.forEach((f, i) =>
        f.ids.forEach((id) => {
            if (!founder.has(id)) founder.set(id, i);
        })
    );

    // A bit mask of the founding families each person descends from.
    const memo = new Map();
    const memb = (id) => {
        if (!id || !P.has(id)) return 0;
        if (memo.has(id)) return memo.get(id);
        memo.set(id, 0);
        const p = P.get(id);
        let m = founder.has(id) ? 1 << founder.get(id) : 0;
        m |= memb(p.f) | memb(p.m);
        memo.set(id, m);
        return m;
    };
    // The band a person sits in: their father's family, or their mother's if the father isn't a descendant.
    const prim = new Map();
    const primary = (id) => {
        if (prim.has(id)) return prim.get(id);
        prim.set(id, -1);
        const p = P.get(id);
        let r = -1;
        if (founder.has(id)) r = founder.get(id);
        else if (memb(p.f)) r = primary(p.f);
        else if (memb(p.m)) r = primary(p.m);
        prim.set(id, r);
        return r;
    };

    const people = new Map();
    for (const p of P.values()) {
        const m = memb(p.id);
        if (m) people.set(p.id, { ...p, est: { ...p.est }, fam: m, band: primary(p.id), inlaw: false });
    }
    // In-laws: not descended from a founder, but married to someone who is.
    for (const p of P.values()) {
        if (people.has(p.id)) continue;
        const sps = p.sp
            .filter((s) => people.has(s.id))
            .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
        if (sps.length) people.set(p.id, { ...p, est: { ...p.est }, fam: 0, band: people.get(sps[0].id).band, inlaw: true });
    }

    // Fill in missing birth years from relatives, marked as estimates.
    const kids = new Map();
    for (const p of people.values())
        for (const par of [p.f, p.m]) if (people.has(par)) (kids.get(par) || kids.set(par, []).get(par)).push(p.id);
    for (let pass = 0; pass < 4; pass++) {
        for (const p of people.values()) {
            if (p.b) continue;
            const c = (kids.get(p.id) || []).map((i) => people.get(i).b).filter(Boolean);
            const par = [p.f, p.m].map((i) => people.get(i)?.b).filter(Boolean);
            const sp = p.sp.map((s) => people.get(s.id)?.b).filter(Boolean);
            const my = p.sp.map((s) => s.year).filter(Boolean);
            let g = null;
            if (c.length) g = Math.min(...c) - 28;
            else if (sp.length) g = Math.min(...sp);
            else if (my.length) g = Math.min(...my) - 24;
            else if (par.length) g = Math.max(...par) + 28;
            if (g) {
                p.b = g;
                p.est.b = 1;
            }
        }
    }

    const years = [...people.values()].map((p) => p.b).filter(Boolean);
    if (!years.length) throw new Error("None of these people have a birth or death date to place them on the timeline.");
    const start = opts.from || Math.floor((Math.min(...years) - 5) / 10) * 10;
    const end = opts.to || Math.max(...years) + 10;
    const thisYear = new Date().getFullYear();
    let hidden = 0;
    for (const [id, p] of people) {
        if (!p.b || p.b > end || p.b < start - 100) {
            people.delete(id);
            hidden++;
            continue;
        }
        if (!p.d) {
            p.d = Math.min(p.b + (p.living ? thisYear - p.b : 70), thisYear);
            p.est.d = 1;
        }
    }
    if (!people.size) throw new Error(`No one in these families was born between ${start} and ${end}.`);
    for (const [id, k] of kids) kids.set(id, k.filter((i) => people.has(i)));

    // Ancestor distances, for spotting cousin marriages.
    const anc = new Map();
    const ancestors = (id) => {
        if (anc.has(id)) return anc.get(id);
        const out = new Map();
        anc.set(id, out);
        const p = people.get(id) || P.get(id);
        if (!p) return out;
        for (const par of [p.f, p.m]) {
            if (!par || !P.has(par)) continue;
            if (!out.has(par)) out.set(par, 1);
            for (const [a, d] of ancestors(par)) if (!out.has(a) || out.get(a) > d + 1) out.set(a, d + 1);
        }
        return out;
    };
    const anyone = (id) => people.get(id) || P.get(id);

    // Marriages
    const marriages = [];
    const seen = new Set();
    for (const p of people.values())
        for (const s of p.sp) {
            const q = people.get(s.id);
            if (!q) continue;
            const key = p.id < q.id ? p.id + "-" + q.id : q.id + "-" + p.id;
            if (seen.has(key)) continue;
            seen.add(key);
            let y = s.year,
                est = false;
            if (!y) {
                const ck = (kids.get(p.id) || [])
                    .filter((c) => [people.get(c).f, people.get(c).m].includes(q.id))
                    .map((c) => people.get(c).b);
                y = ck.length ? Math.min(...ck) - 1 : Math.max(p.b, q.b) + 24;
                est = true;
            }
            const [a, b] = p.g === "F" && q.g !== "F" ? [q, p] : [p, q];
            let kind = "same";
            if (!a.inlaw && !b.inlaw && a.band !== b.band) kind = "cross";
            else if (a.band !== b.band) kind = "bridge";
            marriages.push({ a: a.id, b: b.id, y, est, kind, rel: relation(a.id, b.id, ancestors, anyone) });
        }
    marriages.sort((x, y) => x.y - y.y);
    return { people, kids, marriages, start, end, hidden, fams, ancestors, anyone, memb, founder };
}

function ordinal(n) {
    return ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"][n] || n + "th";
}

/** How two people were related, by their nearest common ancestors; null if they were not. */
function relation(a, b, ancestors, anyone) {
    const A = ancestors(a),
        B = ancestors(b);
    let best = Infinity,
        hits = [];
    for (const [x, da] of A)
        if (B.has(x)) {
            const t = da + B.get(x);
            if (t < best) {
                best = t;
                hits = [[x, da, B.get(x)]];
            } else if (t === best) hits.push([x, da, B.get(x)]);
        }
    if (!hits.length) return null;
    // Count common-ancestor couples, so cousins through two couples read as "double".
    const groups = [];
    const married = (h, g) => g.some((x) => anyone(h[0])?.sp.some((s) => s.id === x[0]));
    for (const h of hits) {
        const g = groups.find((g) => married(h, g));
        if (g) g.push(h);
        else groups.push([h]);
    }
    const [, ga, gb] = hits[0];
    const lo = Math.min(ga, gb),
        diff = Math.abs(ga - gb);
    let text;
    if (lo === 1 && diff === 0) text = "siblings";
    else if (lo === 1)
        text =
            (diff > 2 ? "great-".repeat(diff - 2) + "grand-" : diff === 2 ? "grand-" : "") +
            "aunt or uncle and niece or nephew";
    else
        text =
            ordinal(lo - 1) +
            " cousins" +
            (diff ? ", " + (diff === 1 ? "once" : diff === 2 ? "twice" : diff + " times") + " removed" : "");
    if (groups.length > 1 && lo > 1) text = "double " + text;
    return { text, via: hits.map((h) => h[0]) };
}

// ---------------------------------------------------------------------------
// Layout: one band per family, people packed into rows by lifespan
// ---------------------------------------------------------------------------
export function name(p) {
    return [p.first, p.last].filter(Boolean).join(" ") || p.wt || "Private";
}
export function label(p) {
    return `${name(p)} ${p.est.b ? "c." : ""}${p.b}–${p.est.d ? (p.living ? "" : "?") : p.d}`;
}

/**
 * fixedRows: the rows from an earlier layout (a Map of id to row), kept while a zoom is in progress so people don't jump
 * between rows; null to pack the rows afresh for this zoom.
 */
export function layout(M, ppy, fixedRows = null) {
    const X = (y) => PAD + (y - M.start) * ppy;
    const width = X(M.end) + PAD + 200;
    const bands = M.fams.map(() => ({ rows: [], h: 0, top: 0 }));
    const row = new Map();
    const occ = (band, r, x0, x1) => (bands[band].rows[r] || []).some(([a, b]) => x0 < b && x1 > a);
    const place = (p, from) => {
        const x0 = X(Math.max(p.b, M.start)) - 3;
        const x1 = Math.max(X(Math.min(p.d, M.end)), x0 + label(p).length * 6 + 10) + 6;
        let r = Math.max(0, from);
        while (occ(p.band, r, x0, x1)) r++;
        (bands[p.band].rows[r] ||= []).push([x0, x1]);
        row.set(p.id, r);
    };
    // A person, then the in-laws they married just below them, then their children below those.
    const visit = (p, from) => {
        if (row.has(p.id)) return;
        place(p, from);
        const r = row.get(p.id);
        const sps = p.sp
            .map((s) => ({ q: M.people.get(s.id), y: s.year ?? 9999 }))
            .filter(
                (x) =>
                    x.q &&
                    x.q.band === p.band &&
                    !row.has(x.q.id) &&
                    (x.q.inlaw || ![x.q.f, x.q.m].some((i) => M.people.get(i)?.band === p.band))
            )
            .sort((a, b) => a.y - b.y);
        for (const { q } of sps) place(q, r + 1);
        const ch = (M.kids.get(p.id) || [])
            .map((i) => M.people.get(i))
            .filter((c) => c.band === p.band && !row.has(c.id))
            .sort((a, b) => a.b - b.b);
        for (const c of ch) visit(c, r + 1);
    };
    const all = [...M.people.values()].sort((a, b) => a.b - b.b);
    if (fixedRows && all.every((p) => fixedRows.has(p.id)))
        for (const p of all) {
            const r = fixedRows.get(p.id);
            (bands[p.band].rows[r] ||= []).push([0, 0]);
            row.set(p.id, r);
        }
    for (let i = 0; i < bands.length; i++) {
        for (const p of all) {
            if (p.band !== i || row.has(p.id) || p.inlaw) continue;
            const parentHere = [p.f, p.m].some((x) => M.people.get(x)?.band === i);
            if (!parentHere) visit(p, 0);
        }
        for (const p of all) if (p.band === i && !row.has(p.id)) visit(p, 0);
    }
    let y = AXIS;
    for (const b of bands) {
        b.top = y;
        b.h = HEAD + Math.max(1, b.rows.length) * ROW + 10;
        y += b.h;
    }
    const Y = (id) => {
        const p = M.people.get(id);
        return bands[p.band].top + HEAD + row.get(id) * ROW + ROW / 2;
    };
    return { X, Y, width, height: y + 10, bands, row };
}
