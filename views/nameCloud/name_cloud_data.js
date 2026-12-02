/*
Created By: Azure Robinson (Robinson-27225)
*/

import {
    entriesFromReach,
    idOf,
    isPrivatePerson,
    markReach,
    mergeEntries,
    nextFrontier,
    parentEdges,
    reachDescendants,
    reachNearby,
} from "./name_cloud_core.js";

// WikiTreeAPI is the global from WikiTreeAPI.js; its calls are tagged TA-nameCloud in the API log
const APP_ID = "nameCloud";

/** What the lists and cards show about each person. */
const PERSON_FIELDS = [
    "Id",
    "Name",
    "LongName",
    "FirstName",
    "MiddleName",
    "RealName",
    "LastNameAtBirth",
    "LastNameCurrent",
    "BirthDate",
    "DeathDate",
    "BirthLocation",
    "DeathLocation",
];
/** What is needed to tell birth parents from adoptive ones. */
const PARENT_FIELDS = ["Father", "Mother", "BioFather", "BioMother", "DataStatus"];

/** At most this many ids go in one getPeople request. */
const KEYS_PER_REQUEST = 200;
/** CC7 is fetched a page of 1,000 at a time; this many pages (60,000 people) is the most that is read. */
export const MAX_CC_PAGES = 60;

/** How many requests are made at once when there are more profiles than one request holds. */
const REQUESTS_AT_ONCE = 3;

/** Profiles by id or WikiTree ID, as an array. getPeople answers with an object keyed by id. Big lists are asked for in several requests at once. */
async function peopleByKeys(keys, fields, onBatch = () => {}) {
    const batches = [];
    for (let i = 0; i < keys.length; i += KEYS_PER_REQUEST) batches.push(keys.slice(i, i + KEYS_PER_REQUEST));
    const found = [];
    let next = 0;
    const worker = async () => {
        while (next < batches.length) {
            const batch = batches[next++];
            const [, , people] = await WikiTreeAPI.getPeople(APP_ID, batch, fields);
            found.push(...Object.values(people || {}));
            onBatch(found.length);
        }
    };
    await Promise.all(Array.from({ length: Math.min(REQUESTS_AT_ONCE, batches.length) }, worker));
    return found;
}

/**
 * The profile's ancestors, a generation at a time. Both kinds of parent are followed: the parents shown on the profile
 * (adoptive ones when marked so) and the birth parents named beside them. Every person comes back marked with how they are
 * connected (see reachFrom), so the page can show biological, adoptive or both without asking again.
 * `side` is "both" (the usual), "father" or "mother", for one side of the person's family only.
 * Returns { entries: [{ person, bio, adopt }], rootId, hidden }, where hidden is how many profiles could not be read (private, or
 * not given to the viewer, who may need to log in to the Apps).
 */
export async function fetchAncestors(key, generations, onProgress = () => {}, side = "both") {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS];
    const [root] = await peopleByKeys([key], fields);
    if (!root) return { entries: [], hidden: 0 };
    const rootId = idOf(root);
    const byId = new Map([[rootId, root]]);
    const reach = new Map();
    const seen = new Set([`${rootId}|false`]);
    let frontier = [{ id: rootId, adoptive: false }];
    let hidden = 0;
    // for the father's side or the mother's, only that parent of the person is followed, and everyone beyond them
    const edgesOf = (id) => parentEdges(byId.get(id), id === rootId && side !== "both" ? side : "");
    for (let generation = 0; frontier.length; generation++) {
        markReach(reach, frontier);
        // (the count so far, and which generation is being read, of how many)
        onProgress(byId.size, Math.min(generation + 1, generations), generations);
        if (generation >= generations) break;
        // fetch this generation's parents together, then step out to them
        const wanted = new Set();
        frontier.forEach(({ id }) => edgesOf(id).forEach((e) => !byId.has(e.id) && wanted.add(e.id)));
        if (wanted.size) {
            const people = await peopleByKeys([...wanted], fields);
            people.forEach((person) => idOf(person) && byId.set(idOf(person), person));
            // those asked for that did not come back, or came back as a stand-in for a private profile
            hidden += wanted.size - people.filter((person) => idOf(person) && !isPrivatePerson(person)).length;
        }
        frontier = nextFrontier(frontier, seen, edgesOf, rootId);
    }
    return { entries: entriesFromReach(reach, byId), rootId, hidden };
}

/**
 * The profiles the API relates to `key` (everyone within some degrees, or the descendants), read a page at a time. `relation` is
 * the API's own choice, { nuclear: 7 } or { descendants: 4 }. Returns { people, truncated }, the root among them when the API gave it.
 */
async function readRelatives(key, fields, relation, onProgress) {
    const byId = new Map();
    let truncated = false;
    for (let page = 0, more = true; more; page++) {
        if (page >= MAX_CC_PAGES) {
            truncated = true;
            break;
        }
        const [status, , found] = await WikiTreeAPI.getPeople(APP_ID, key, fields, {
            ...relation,
            start: page * 1000,
            limit: 1000,
        });
        const batch = Object.values(found || {});
        batch.forEach((person) => idOf(person) && byId.set(idOf(person), person));
        onProgress(byId.size);
        more = batch.length > 0 && typeof status === "string" && status.startsWith("Maximum number of profiles");
    }
    const people = [...byId.values()];
    let root = people.find((p) => p.Name === key || String(p.Id) === String(key));
    if (!root) {
        // the root is not in every answer
        [root] = await peopleByKeys([key], fields);
        if (root && idOf(root)) {
            byId.set(idOf(root), root);
            people.push(root);
        }
    }
    return { people, byId, root, truncated };
}

/**
 * Everyone within `degrees` of the profile (its CC7 when degrees is 7), read a page at a time, with what is needed to tell
 * birth links from adoptive ones. `onProgress(count)` is told how many people have been read so far, because a big CC7 takes
 * a while. Returns { entries: [{ person, bio, adopt }], truncated, rootId }.
 */
export async function fetchNearby(key, degrees, onProgress = () => {}) {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS, "Spouses"];
    const { people, byId, root, truncated } = await readRelatives(key, fields, { nuclear: degrees }, onProgress);
    if (!root) return { entries: [], truncated };
    const reach = reachNearby(people, idOf(root), degrees);
    return {
        entries: entriesFromReach(reach, byId),
        truncated,
        rootId: idOf(root),
        hidden: people.filter(isPrivatePerson).length,
    };
}

/**
 * The profile and everyone who comes from them, down `generations` generations. Read a page at a time like a CC7, because a big
 * family is many profiles. Each person is marked biological or adoptive by the path down to them (see reachDescendants).
 * Returns { entries: [{ person, bio, adopt }], truncated, rootId, hidden }.
 */
export async function fetchDescendants(key, generations, onProgress = () => {}) {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS];
    const { people, byId, root, truncated } = await readRelatives(
        key,
        fields,
        { descendants: generations },
        onProgress
    );
    if (!root) return { entries: [], truncated };
    const reach = reachDescendants(people, idOf(root), generations);
    return {
        entries: entriesFromReach(reach, byId),
        truncated,
        rootId: idOf(root),
        hidden: people.filter(isPrivatePerson).length,
    };
}

/**
 * The ancestors of a child who has no profile, from the profiles of their parents. `parents` is { first: [ids], second: [ids],
 * secondKind } : the ids of the first couple (the starting profile and the other parent), optionally the ids of a second couple,
 * and whether that second couple are the child's "adoptive" or "birth" parents (the first couple are then the other kind).
 * `generations` counts from the child, so the parents are generation 1 and their own ancestors fill the rest.
 * Returns { entries, rootId: 0, hidden, missing, roots }, where `missing` lists the ids that no profile was found for and `roots`
 * the parents' profiles in the order given. Every adoptive parent and everyone beyond them is marked adoptive.
 */
export async function fetchChildOf(parents, generations, onProgress = () => {}) {
    const firstKind = parents.secondKind === "birth" ? "adoptive" : "birth";
    const secondKind = firstKind === "birth" ? "adoptive" : "birth";
    const asked = [
        ...(parents.first || []).map((key) => ({ key, kind: firstKind })),
        ...(parents.second || []).map((key) => ({ key, kind: secondKind })),
    ];
    const lists = [];
    const roots = [];
    const missing = [];
    let hidden = 0;
    let done = 0;
    for (const { key, kind } of asked) {
        // a parent is generation 1, so their ancestors are read for one generation fewer
        const found = await fetchAncestors(
            key,
            generations - 1,
            (count, generation, total) => onProgress(done + count, generation, total),
            "both"
        );
        if (!found.entries.length) {
            missing.push(key);
            continue;
        }
        done += found.entries.length;
        hidden += found.hidden || 0;
        const root = found.entries.find((e) => idOf(e.person) === found.rootId);
        if (root) roots.push(root.person);
        // an adoptive parent's whole family is adoptive family; a birth parent's family keeps the kinds it has
        lists.push(
            kind === "adoptive"
                ? found.entries.map((e) => ({ person: e.person, bio: false, adopt: true }))
                : found.entries
        );
    }
    return { entries: mergeEntries(lists), rootId: 0, hidden, missing, roots };
}

/** WikiTree+ answers a search with the numbers of the profiles found; this is the most that are read for a category or search. */
export const MAX_GROUP_PROFILES = 5000;
const WT_PLUS_SEARCH = "https://plus.wikitree.com/function/WTWebProfileSearch/Profiles.json";

/**
 * Everyone a WikiTree+ query finds (a category, or a search), then each one's profile. WikiTree+ is asked for the profiles'
 * numbers and WikiTree for the people, so what is shown is as current as the API. None of them is "biological" or "adoptive",
 * so each counts as both and the tick boxes make no difference. Returns { entries, truncated, found, limit, hidden }, where
 * `truncated` is true when the query found more than `limit` profiles, and `hidden` is how many could not be read.
 */
export async function fetchGroup(query, onProgress = () => {}) {
    const url = `${WT_PLUS_SEARCH}?Query=${encodeURIComponent(query)}&MaxProfiles=${MAX_GROUP_PROFILES}&PageSize=-1&Format=JSON`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`WikiTree+ answered ${response.status}`);
    const answer = ((await response.json()) || {}).response || {};
    const ids = (answer.profiles || []).slice(0, MAX_GROUP_PROFILES);
    const found = Number(answer.found) || ids.length;
    const byId = new Map();
    // the people are asked for in batches, a few at a time, and the count so far is told as each comes back
    const people = await peopleByKeys(ids, PERSON_FIELDS, (count) => onProgress(count));
    people.forEach((person) => idOf(person) && byId.set(idOf(person), person));
    const entries = [...byId.values()].map((person) => ({ person, bio: true, adopt: true }));
    const hidden = ids.length - [...byId.values()].filter((person) => !isPrivatePerson(person)).length;
    return { entries, truncated: found > ids.length, found, limit: MAX_GROUP_PROFILES, hidden };
}

/**
 * Fetch the people for a scope ("ancestors", "descendants", "parents", "cc7", "category" or "search") and an amount (generations
 * or degrees, or the query). `parents` goes with the "parents" scope (see fetchChildOf).
 */
export function fetchScope(scope, key, amount, onProgress, { side = "both", parents = null } = {}) {
    if (scope === "category" || scope === "search") return fetchGroup(amount, onProgress);
    if (scope === "cc7") return fetchNearby(key, amount, onProgress);
    if (scope === "descendants") return fetchDescendants(key, amount, onProgress);
    if (scope === "parents") {
        return fetchChildOf(
            { ...(parents || {}), first: [key, ...((parents && parents.first) || [])] },
            amount,
            onProgress
        );
    }
    return fetchAncestors(key, amount, onProgress, side);
}
