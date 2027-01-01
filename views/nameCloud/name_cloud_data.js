/*
Created By: Azure Robinson (Robinson-27225)
*/

import {
    entriesFromReach,
    idOf,
    isLivingOrPrivate,
    isPrivatePerson,
    markReach,
    mergeEntries,
    nextFrontier,
    parentEdges,
    reachDescendants,
    reachNearby,
} from "./name_cloud_core.js";

// WikiTreeAPI is the global from WikiTreeAPI.js; its calls are tagged TA-namecloud in the API log
export const APP_ID = "namecloud";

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
    "IsLiving",
    "Privacy",
];
/** What is needed to tell birth parents from adoptive ones. */
const PARENT_FIELDS = ["Father", "Mother", "BioFather", "BioMother", "DataStatus"];

/** At most this many ids go in one getPeople request. */
const KEYS_PER_REQUEST = 200;
/** CC7 is fetched a page of 1,000 at a time; this many pages (60,000 people) is the most that is read. */
export const MAX_CC_PAGES = 60;

/** How many requests are made at once when there are more profiles than one request holds. */
const REQUESTS_AT_ONCE = 3;

/** A reading that failed, with words for the member. `link` is a page that says more, { href, text }. */
export class ReadError extends Error {
    constructor(message, link = null) {
        super(message);
        this.name = "ReadError";
        this.link = link;
    }
}
/** Thrown to end a reading that is no longer wanted: the member chose something else, or left the app. */
export class Stopped extends Error {}
const always = () => true;
const checkWanted = (wanted) => {
    if (!wanted()) throw new Stopped("no longer wanted");
};

const MORE_TO_COME = "Maximum number of profiles"; // how the API's status starts when there is another page
const isMore = (status) => String(status || "").startsWith(MORE_TO_COME);
/** What the API says about a single profile it cannot give, which is not a failure of the whole request. */
const ABOUT_A_PROFILE = /illegal|invalid|not found|no such|does not exist|permission|private/i;

/**
 * Stop with a message if the API's status says the request failed. It is a string: empty (or 0) when all is well. `strict` is for a
 * later page of a long answer, where anything but "all is well" or "more to come" means that people are missing.
 */
function checkStatus(status, people, strict = false) {
    if (!status || isMore(status)) return;
    const text = String(status);
    if (/limit exceeded|too many|rate limit/i.test(text)) {
        throw new ReadError(
            "WikiTree is limiting requests just now, so not everyone could be read. Wait a minute, then try again."
        );
    }
    const nobody = !Object.keys(people || {}).length;
    if (strict || (nobody && !ABOUT_A_PROFILE.test(text))) {
        throw new ReadError(`WikiTree could not finish the reading (it said: ${text}).`);
    }
}

/** Profiles by id or WikiTree ID, as an array. getPeople answers with an object keyed by id. Big lists are asked for in several requests at once. */
async function peopleByKeys(keys, fields, onBatch = () => {}, wanted = always) {
    const batches = [];
    for (let i = 0; i < keys.length; i += KEYS_PER_REQUEST) batches.push(keys.slice(i, i + KEYS_PER_REQUEST));
    const found = [];
    let next = 0;
    const worker = async () => {
        while (next < batches.length) {
            const batch = batches[next++];
            checkWanted(wanted);
            const [status, , people] = await WikiTreeAPI.getPeople(APP_ID, batch, fields);
            checkStatus(status, people);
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
 * Returns { entries: [{ person, bio, adopt }], rootId, hidden, unread }, where hidden is how many profiles could not be read
 * (private, or not given to the viewer, who may need to log in to the Apps) and unread the ids of those whose ids are known.
 */
export async function fetchAncestors(key, generations, onProgress = () => {}, side = "both", wanted = always) {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS];
    const [root] = await peopleByKeys([key], fields, undefined, wanted);
    if (!root || !idOf(root)) return { entries: [], hidden: 0, unread: new Set() };
    const rootId = idOf(root);
    const byId = new Map([[rootId, root]]);
    const reach = new Map();
    const seen = new Set([`${rootId}|false`]);
    let frontier = [{ id: rootId, adoptive: false }];
    const unread = new Set(); // asked for, and not given (or only a stand-in for a private profile); each is asked for once
    let unnamed = 0; // parents the API only says are there, with a negative number in place of an id
    const countUnnamed = (person) => {
        if (!(side === "mother" && idOf(person) === rootId) && Number(person.Father) < 0) unnamed++;
        if (!(side === "father" && idOf(person) === rootId) && Number(person.Mother) < 0) unnamed++;
    };
    // for the father's side or the mother's, only that parent of the person is followed, and everyone beyond them
    const counted = new Set();
    const edgesOf = (id) => parentEdges(byId.get(id), id === rootId && side !== "both" ? side : "");
    for (let generation = 0; frontier.length; generation++) {
        markReach(reach, frontier);
        // (the count so far, and which generation is being read, of how many)
        onProgress(byId.size, Math.min(generation + 1, generations), generations);
        if (generation >= generations) break;
        // fetch this generation's parents together, then step out to them
        const ask = new Set();
        new Set(frontier.map(({ id }) => id)).forEach((id) => {
            if (!byId.has(id)) return;
            if (!counted.has(id)) countUnnamed(byId.get(id));
            counted.add(id);
            edgesOf(id).forEach((e) => !byId.has(e.id) && !unread.has(e.id) && ask.add(e.id));
        });
        if (ask.size) {
            const people = await peopleByKeys([...ask], fields, undefined, wanted);
            people.forEach((person) => idOf(person) && byId.set(idOf(person), person));
            ask.forEach((id) => (!byId.has(id) || isPrivatePerson(byId.get(id))) && unread.add(id));
        }
        frontier = nextFrontier(frontier, seen, edgesOf, rootId);
    }
    return { entries: entriesFromReach(reach, byId), rootId, hidden: unread.size + unnamed, unread };
}

/** Stand-ins for private people get ids from here up, far above any real profile's number. */
const STAND_IN_BASE = 1e12;
/**
 * In a list of relatives the API gives a private person as a stand-in: a negative Id and hardly anything else, with the same negative
 * number wherever a relative in that answer names them. Give each a positive id of its own, so the family can be followed through
 * them. The numbers start again with each answer (`page`), so they mean nothing from one page to another.
 */
function nameStandIns(person, page) {
    const fix = (value) => (Number(value) < 0 ? STAND_IN_BASE + page * 1e6 - Number(value) : value);
    const fixed = { ...person };
    ["Id", ...PARENT_FIELDS.slice(0, 4)].forEach((field) => field in fixed && (fixed[field] = fix(fixed[field])));
    if (Array.isArray(fixed.Spouses)) fixed.Spouses = fixed.Spouses.map((s) => (s ? { ...s, Id: fix(s.Id) } : s));
    else if (fixed.Spouses && typeof fixed.Spouses === "object") {
        fixed.Spouses = Object.fromEntries(
            Object.entries(fixed.Spouses).map(([id, s]) => [fix(id), s && s.Id ? { ...s, Id: fix(s.Id) } : s])
        );
    }
    if (Number(person.Id) < 0) fixed.standIn = true;
    return fixed;
}

/**
 * The entries and the count of private people for relatives read with readRelatives. Stand-ins are never entries. WikiTree does not give
 * the marriages of living people, and a private person can be on another page from the relatives who name them, so a relative can arrive
 * with no link to the rest. The API says they are family, so they are kept, marked `unsorted`: they show whichever of Biological and
 * Adoptive is ticked.
 */
function relativesFound(people, byId, reach) {
    const standIns = people.filter((person) => person.standIn).length;
    const entries = entriesFromReach(reach, byId).filter((entry) => !entry.person.standIn);
    if (people.some((person) => person.standIn || isLivingOrPrivate(person))) {
        people.forEach((person) => {
            if (!person.standIn && !reach.has(idOf(person))) {
                entries.push({ person, bio: true, adopt: true, unsorted: true });
            }
        });
    }
    return { entries, hidden: standIns + people.filter((p) => !p.standIn && isPrivatePerson(p)).length };
}

/**
 * The profiles the API relates to `key` (everyone within some degrees, or the descendants), read a page at a time. `relation` is
 * the API's own choice, { nuclear: 7 } or { descendants: 4 }. Returns { people, truncated }, the root among them when the API gave it.
 */
async function readRelatives(key, fields, relation, onProgress, wanted) {
    const byId = new Map();
    let truncated = false;
    for (let page = 0, more = true; more; page++) {
        if (page >= MAX_CC_PAGES) {
            truncated = true;
            break;
        }
        checkWanted(wanted);
        const [status, , found] = await WikiTreeAPI.getPeople(APP_ID, key, fields, {
            ...relation,
            start: page * 1000,
            limit: 1000,
        });
        checkStatus(status, found, page > 0);
        const batch = Object.values(found || {}).map((person) => nameStandIns(person, page));
        batch.forEach((person) => idOf(person) && byId.set(idOf(person), person));
        if (wanted()) onProgress(byId.size);
        more = batch.length > 0 && isMore(status);
    }
    const people = [...byId.values()];
    let root = people.find((p) => p.Name === key || String(p.Id) === String(key));
    if (!root) {
        // the root is not in every answer
        [root] = await peopleByKeys([key], fields, undefined, wanted);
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
export async function fetchNearby(key, degrees, onProgress = () => {}, wanted = always) {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS, "Spouses"];
    const { people, byId, root, truncated } = await readRelatives(
        key,
        fields,
        { nuclear: degrees },
        onProgress,
        wanted
    );
    if (!root) return { entries: [], truncated };
    const reach = reachNearby(people, idOf(root), degrees);
    return { ...relativesFound(people, byId, reach), truncated, rootId: idOf(root) };
}

/**
 * The profile and everyone who comes from them, down `generations` generations. Read a page at a time like a CC7, because a big
 * family is many profiles. Each person is marked biological or adoptive by the path down to them (see reachDescendants).
 * Returns { entries: [{ person, bio, adopt }], truncated, rootId, hidden }.
 */
export async function fetchDescendants(key, generations, onProgress = () => {}, wanted = always) {
    const fields = [...PERSON_FIELDS, ...PARENT_FIELDS];
    const { people, byId, root, truncated } = await readRelatives(
        key,
        fields,
        { descendants: generations },
        onProgress,
        wanted
    );
    if (!root) return { entries: [], truncated };
    const reach = reachDescendants(people, idOf(root), generations);
    return { ...relativesFound(people, byId, reach), truncated, rootId: idOf(root) };
}

/**
 * The ancestors of a child who has no profile, from the profiles of their parents. `parents` is { first: [ids], second: [ids],
 * secondKind } : the ids of the first couple (the starting profile and the other parent), optionally the ids of a second couple,
 * and whether that second couple are the child's "adoptive" or "birth" parents (the first couple are then the other kind).
 * `generations` counts from the child, so the parents are generation 1 and their own ancestors fill the rest.
 * Returns { entries, rootId: 0, hidden, missing, roots }, where `missing` lists the ids that no profile was found for and `roots`
 * the parents' profiles in the order given. Every adoptive parent and everyone beyond them is marked adoptive.
 */
export async function fetchChildOf(parents, generations, onProgress = () => {}, wanted = always) {
    // the first couple are the adoptive parents only when there is a second couple, who are the birth parents
    const firstKind = parents.secondKind === "birth" && (parents.second || []).length ? "adoptive" : "birth";
    const secondKind = firstKind === "birth" ? "adoptive" : "birth";
    const asked = [
        ...(parents.first || []).map((key) => ({ key, kind: firstKind })),
        ...(parents.second || []).map((key) => ({ key, kind: secondKind })),
    ];
    const lists = [];
    const roots = [];
    const missing = [];
    const unread = new Set(); // the two families can share a profile that could not be read
    let unnamed = 0;
    let done = 0;
    for (const { key, kind } of asked) {
        // a parent is generation 1, so their ancestors are read for one generation fewer
        const found = await fetchAncestors(
            key,
            generations - 1,
            (count, generation, total) => onProgress(done + count, generation, total),
            "both",
            wanted
        );
        if (!found.entries.length) {
            missing.push(key);
            continue;
        }
        done += found.entries.length;
        found.unread.forEach((id) => unread.add(id));
        unnamed += found.hidden - found.unread.size;
        const root = found.entries.find((e) => idOf(e.person) === found.rootId);
        if (root) roots.push(root.person);
        // an adoptive parent's whole family is adoptive family; a birth parent's family keeps the kinds it has
        lists.push(
            kind === "adoptive"
                ? found.entries.map((e) => ({ person: e.person, bio: false, adopt: true }))
                : found.entries
        );
    }
    return { entries: mergeEntries(lists), rootId: 0, hidden: unread.size + unnamed, missing, roots };
}

/** WikiTree+ answers a search with the numbers of the profiles found; this is the most that are read for a category or search. */
export const MAX_GROUP_PROFILES = 5000;
// WikiTree+ reads the app ID from the file name in the address
const WT_PLUS_SEARCH = `https://plus.wikitree.com/function/WTWebProfileSearch/${APP_ID}.json`;

const PLUS_LINK = Object.freeze({ href: "https://plus.wikitree.com/", text: "Open WikiTree+" });

/** The search WikiTree+ is now answering. It handles one request at a time, so the next waits for it. */
let plusBusy = Promise.resolve();
/** WikiTree+'s answer to a search, or a ReadError that says what went wrong there. */
function askWikiTreePlus(query, wanted) {
    const ask = async () => {
        checkWanted(wanted);
        const url = `${WT_PLUS_SEARCH}?Query=${encodeURIComponent(query)}&MaxProfiles=${MAX_GROUP_PROFILES}&PageSize=-1&Format=JSON`;
        let response;
        try {
            response = await fetch(url, { headers: { Accept: "application/json" } });
        } catch (error) {
            throw new ReadError(
                "WikiTree+ could not be reached. If this goes on, its own page may say why (it can block a network).",
                PLUS_LINK
            );
        }
        if (response.status === 429) {
            // a block, not a busy server: its own page tells the member how to have it lifted
            throw new ReadError(
                "WikiTree+ is blocking requests from your network. Trying again will not help: its own page says how to be unblocked.",
                PLUS_LINK
            );
        }
        if (!response.ok) {
            // 500 is most often a search that it cannot read; the others are WikiTree+ itself
            if (response.status <= 500) {
                throw new ReadError(
                    `WikiTree+ could not answer that search (${response.status}). Check how it is written.`
                );
            }
            throw new ReadError(
                `WikiTree+ could not be reached (${response.status}). Try again in a little while.`,
                PLUS_LINK
            );
        }
        let answer;
        try {
            answer = ((await response.json()) || {}).response || {};
        } catch (error) {
            throw new ReadError("WikiTree+ gave an answer that could not be read.", PLUS_LINK);
        }
        if (answer.error) throw new ReadError(`WikiTree+ could not do that search. It said: ${answer.error}`);
        return answer;
    };
    const turn = plusBusy.then(ask);
    plusBusy = turn.catch(() => {});
    return turn;
}

/**
 * Everyone a WikiTree+ query finds (a category, or a search), then each one's profile. WikiTree+ is asked for the profiles'
 * numbers and WikiTree for the people, so what is shown is as current as the API. None of them is "biological" or "adoptive",
 * so each counts as both and the tick boxes make no difference. Returns { entries, truncated, found, limit, hidden }, where
 * `truncated` is true when the query found more than `limit` profiles, and `hidden` is how many could not be read.
 */
export async function fetchGroup(query, onProgress = () => {}, wanted = always) {
    const answer = await askWikiTreePlus(query, wanted);
    const ids = (answer.profiles || []).slice(0, MAX_GROUP_PROFILES);
    const found = Number(answer.found) || ids.length;
    const byId = new Map();
    // the people are asked for in batches, a few at a time, and the count so far is told as each comes back
    const people = await peopleByKeys(ids, PERSON_FIELDS, (count) => wanted() && onProgress(count), wanted);
    people.forEach((person) => idOf(person) && byId.set(idOf(person), person));
    const entries = [...byId.values()].map((person) => ({ person, bio: true, adopt: true, unsorted: true }));
    const hidden = ids.length - [...byId.values()].filter((person) => !isPrivatePerson(person)).length;
    return { entries, truncated: found > ids.length, found, limit: MAX_GROUP_PROFILES, hidden };
}

/**
 * Fetch the people for a scope ("ancestors", "descendants", "parents", "cc7", "category" or "search") and an amount (generations
 * or degrees, or the query). `parents` goes with the "parents" scope (see fetchChildOf). `wanted()` is asked
 * before each request: once it says no, the reading ends with Stopped.
 */
export function fetchScope(scope, key, amount, onProgress, { side = "both", parents = null, wanted } = {}) {
    if (scope === "category" || scope === "search") return fetchGroup(amount, onProgress, wanted);
    if (scope === "cc7") return fetchNearby(key, amount, onProgress, wanted);
    if (scope === "descendants") return fetchDescendants(key, amount, onProgress, wanted);
    if (scope === "parents") {
        return fetchChildOf(
            { ...(parents || {}), first: [key, ...((parents && parents.first) || [])] },
            amount,
            onProgress,
            wanted
        );
    }
    return fetchAncestors(key, amount, onProgress, side, wanted);
}
