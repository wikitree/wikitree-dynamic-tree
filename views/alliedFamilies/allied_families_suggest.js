/*
 * Allied Families: suggestions while typing a family's name or WikiTree IDs.
 *
 * The people come from the signed-in user's watchlist and ancestors, and the start person's ancestors. They are read
 * in the background and kept in IndexedDB, so on the next visit they are there at once; a copy more than a day old
 * is read again in the background.
 */

import { api, fetchPaged, ingest } from "./allied_families_model.js";
import { esc, years } from "./allied_families_util.js";

const DB = "AlliedFamilies",
    STORE = "lists";
const FRESH = 24 * 3600 * 1000; // read the lists again once a day
const WATCH_FIELDS =
    "Id,Name,FirstName,RealName,MiddleName,LastNameAtBirth,LastNameCurrent,Gender,BirthDate,DeathDate,BirthDateDecade,DeathDateDecade";
const WATCH_PAGE = 1000,
    WATCH_MAX = 50000;

// ---------------------------------------------------------------------------
// IndexedDB: one record per list, { when, people }.
// ---------------------------------------------------------------------------
let dbPromise = null;
function db() {
    return (dbPromise ||= new Promise((resolve) => {
        try {
            const r = indexedDB.open(DB, 1);
            r.onupgradeneeded = () => r.result.createObjectStore(STORE);
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => resolve(null);
        } catch {
            resolve(null); // private browsing, or no IndexedDB
        }
    }));
}
async function cacheGet(key) {
    const d = await db();
    if (!d) return null;
    return new Promise((resolve) => {
        try {
            const r = d.transaction(STORE).objectStore(STORE).get(key);
            r.onsuccess = () => resolve(r.result || null);
            r.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}
async function cachePut(key, value) {
    const d = await db();
    if (!d) return;
    try {
        d.transaction(STORE, "readwrite").objectStore(STORE).put(value, key);
    } catch {
        // full or unavailable: the suggestions still work for this visit
    }
}

// ---------------------------------------------------------------------------
// Reading the lists from WikiTree
// ---------------------------------------------------------------------------
const slim = (p) => ({ id: p.id, wt: p.wt, first: p.first, last: p.last, lastCur: p.lastCur, g: p.g, b: p.b, d: p.d, est: p.est });

async function readWatchlist(isAlive) {
    const map = new Map();
    for (let offset = 0; offset < WATCH_MAX; offset += WATCH_PAGE) {
        const j = await api({ action: "getWatchlist", getPerson: 1, getSpace: 0, fields: WATCH_FIELDS, limit: WATCH_PAGE, offset });
        if (!isAlive()) return null;
        const r = Array.isArray(j) ? j[0] : j;
        const raw = r?.watchlist;
        if (!Array.isArray(raw) && !(raw && typeof raw === "object")) {
            // Not signed in, or an error: say so in the console, and don't keep an empty list.
            console.warn("Allied Families: getWatchlist gave no watchlist", r);
            throw new Error(r?.status || "No watchlist in the response");
        }
        // Each item should be a profile; allow for one wrapped in a "person" or "profile" key.
        const list = Object.values(raw).map((it) => (it && !it.Id && (it.person || it.profile)) || it);
        ingest(map, { people: Object.fromEntries(list.filter((p) => p && p.Id).map((p) => [p.Id, p])) });
        if (list.length < WATCH_PAGE) break;
    }
    return [...map.values()].map(slim);
}

async function readAncestors(key, isAlive) {
    const map = new Map();
    const ok = await fetchPaged([key], { ancestors: 10 }, map, null, isAlive);
    return ok ? [...map.values()].map(slim) : null;
}

// ---------------------------------------------------------------------------
// The index
// ---------------------------------------------------------------------------
const norm = (s) =>
    String(s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();

/**
 * Start reading the lists. userName is the signed-in user's WikiTree ID (or null); startKey is the start person.
 * onChange is called whenever a list arrives. Returns { search(text), summary(), refresh() }.
 */
export function peopleIndex({ userName, startKey, isAlive, onChange }) {
    const lists = []; // { key, tag, rank, label, when, people, loading, failed }
    if (userName) {
        lists.push({ key: "anc:" + userName.toLowerCase(), tag: "your ancestor", rank: 0, label: "your ancestors", read: () => readAncestors(userName, isAlive) });
        lists.push({ key: "watch:" + userName.toLowerCase(), tag: "watchlist", rank: 2, label: "your watchlist", read: () => readWatchlist(isAlive) });
    }
    if (startKey && String(startKey).toLowerCase() !== String(userName || "").toLowerCase())
        lists.push({ key: "anc:" + String(startKey).toLowerCase(), tag: "start person's ancestor", rank: 1, label: "the start person's ancestors", read: () => readAncestors(startKey, isAlive) });

    let entries = [];
    function rebuild() {
        const byId = new Map();
        for (const l of lists)
            for (const p of l.people || []) {
                const e = byId.get(p.id);
                if (e) {
                    if (l.rank < e.rank) Object.assign(e, { rank: l.rank, tag: l.tag });
                    continue;
                }
                byId.set(p.id, {
                    ...p,
                    rank: l.rank,
                    tag: l.tag,
                    key: norm(p.wt),
                    lastN: norm(p.last),
                    words: norm([p.first, p.last, p.lastCur].join(" ")).split(/[\s-]+/).filter(Boolean),
                });
            }
        entries = [...byId.values()];
        onChange?.();
    }

    async function load(l, force) {
        if (!force) {
            const c = await cacheGet(l.key);
            if (!isAlive()) return;
            if (c) {
                Object.assign(l, { people: c.people, when: c.when });
                rebuild();
                // An empty list may have been a failed read: try again rather than wait a day.
                if (c.people?.length && Date.now() - c.when < FRESH) return;
            }
        }
        l.loading = true;
        onChange?.();
        try {
            const people = await l.read();
            if (!people || !isAlive()) return;
            Object.assign(l, { people, when: Date.now(), failed: false });
            if (people.length) cachePut(l.key, { when: l.when, people });
        } catch (e) {
            console.warn(`Allied Families: couldn't read ${l.label}`, e);
            l.failed = true; // not signed in, or offline: keep what we had
        } finally {
            l.loading = false;
            if (isAlive()) rebuild();
        }
    }
    const loadAll = (force) => lists.reduce((p, l) => p.then(() => load(l, force)), Promise.resolve());
    loadAll(false);

    return {
        /** Up to n people matching the text: a WikiTree ID, or the start of names ("jos wedg"). */
        search(text, n = 8) {
            const q = norm(text).trim();
            if (q.length < 2) return [];
            const words = q.split(/[\s,]+/).filter(Boolean);
            const out = [];
            for (const e of entries) {
                let s;
                if (e.key === q) s = 0;
                else if (e.key.startsWith(q)) s = 1;
                else if (words.every((w) => e.words.some((x) => x.startsWith(w))))
                    s = words.some((w) => e.lastN.startsWith(w)) ? 2 : 3;
                else continue;
                out.push([s, e]);
            }
            out.sort((a, b) => a[0] - b[0] || a[1].rank - b[1].rank || (a[1].b || 9999) - (b[1].b || 9999));
            return out.slice(0, n).map((x) => x[1]);
        },
        /** "Suggestions from your ancestors (512) and your watchlist (1,204)", or "" when there is nothing. */
        summary() {
            const have = lists.filter((l) => l.people?.length);
            const loading = lists.some((l) => l.loading);
            const failed = lists.filter((l) => l.failed && !l.people?.length).map((l) => l.label);
            const missed = failed.length ? ` Couldn't read ${failed.join(" or ")}.` : "";
            if (!have.length) return loading ? "Reading your ancestors and watchlist for suggestions…" : missed.trim();
            const parts = have.map((l) => `${l.label} (${l.people.length.toLocaleString()})`);
            const list = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts.at(-1) : parts[0];
            return `Type a name or ID for suggestions from ${list}.${loading ? " Updating…" : missed}`;
        },
        refresh: () => loadAll(true),
        get size() {
            return entries.length;
        },
    };
}

/** One suggestion's text for the list. */
export function suggestionHtml(e) {
    const y = years(e);
    return (
        `<span class="af-acname">${esc([e.first, e.last].filter(Boolean).join(" ") || e.wt)}</span>` +
        (y ? ` <span class="af-acyears">${esc(y)}</span>` : "") +
        ` <span class="af-acid">${esc(e.wt)}</span>` +
        (e.tag ? ` <span class="af-actag">${esc(e.tag)}</span>` : "")
    );
}

/** The signed-in user's WikiTree ID, from the Apps login cookie, or null. */
export function signedInUser() {
    try {
        return (typeof WikiTreeAPI !== "undefined" && WikiTreeAPI.cookie?.("WikiTreeAPI_userName")) || null;
    } catch {
        return null;
    }
}
