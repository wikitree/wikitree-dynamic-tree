/*
 * 3D Family Network: loading the profiles, finding the links between them and sorting them into connected groups.
 */

import { Kin, pairKey } from "./family_network_3d_kin.js";

export const APP_ID = "FamilyNetwork3D";
// WikiTree+ finds the people of a place or a surname in one request. Its rules (Help:WikiTree_Plus_API): make few, large
// requests, never two at once.
const WT_PLUS_SEARCH = `https://plus.wikitree.com/function/WTWebProfileSearch/${APP_ID}.json`;
export const MAX_PEOPLE = 8000; // a search that finds more people than this is not loaded at all, to spare the server
const KEYS_PER_REQUEST = 1000; // the most that getPeople takes
const KEYS_WITH_BIOS = 500; // with the biographies, more than this at once takes too long
const FEWEST_KEYS = 125; // if WikiTree doesn't answer, it is asked for half as many at a time, down to this
const PAUSE = 2000; // in milliseconds, before it is asked again
const IMAGES_PER_REQUEST = 100;
const REQUESTS_AT_ONCE = 3; // to WikiTree, not WikiTree+
const NUCLEAR_LIMIT = 1000; // the most relatives getPeople returns at once
const PARENTS_PER_REQUEST = 100; // the most that getPeople takes when it looks for relatives
const PRIVATE_GENERATIONS = 5; // how far up to look for private people: hardly anyone further back is private
const MOST_JOINED = 30; // the most groups of a CC7 to look for a connection to: each takes a request
const MAX_PAGES = 20; // of the numbers of relatives, of whom the nearest MAX_PEOPLE are loaded
// Up to this many generations, the relatives usually fit in one request, with all their details. That isn't used for the
// degrees, since the answer doesn't say who someone's parents are if it leaves them out: see findLeftOut.
const FEW_GENERATIONS = { ancestors: 6, descendants: 4 };
const MANY_PEOPLE = 2000; // the biographies of more people than this take too long: they are left out
const RELATIVES = { relatives: "nuclear", ancestors: "ancestors", descendants: "descendants" }; // for getPeople

const PROFILE_FIELDS = [
    "Id",
    "Name",
    "FirstName",
    "MiddleName",
    "RealName",
    "LastNameAtBirth",
    "LastNameCurrent",
    "LastNameOther",
    "BirthDate",
    "BirthLocation",
    "DeathDate",
    "DeathLocation",
    "Father",
    "Mother",
    "BioFather",
    "BioMother",
    "DataStatus",
    "ResearchStatus",
    "Nicknames",
    "Gender",
    "Spouses",
    "PhotoData",
].join(",");

/** WikiTree IDs are written with spaces or underscores, and with or without a capital. */
export function normaliseId(id) {
    const s = String(id || "")
        .trim()
        .replace(/\s+/g, "_")
        .normalize("NFC");
    return s.charAt(0).toUpperCase() + s.slice(1);
}

export function displayName(p) {
    if (p.isPrivate) return "Private person";
    const first = p.FirstName || p.RealName || "";
    return [first, p.MiddleName, surnames(p)].filter(Boolean).join(" ") || p.Name;
}

/** As WikiTree writes them: "(Jones) Smith" for someone born Jones and now called Smith, else just "Jones". */
export function surnames({ LastNameAtBirth, LastNameCurrent }) {
    const [birth, current] = [LastNameAtBirth, LastNameCurrent].map((name) => String(name || "").trim());
    if (birth && current && birth.toLowerCase() !== current.toLowerCase()) return `(${birth}) ${current}`;
    return birth || current;
}

/**
 * Someone's parents. WikiTree's Father and Mother can be marked as non-biological, as after an adoption. The biological
 * parents, if they are known, are then in BioFather and BioMother. Private ones have negative numbers.
 * @returns {{id: number, biological: boolean, status: number}[]} status: 10 uncertain, 20 confident, 30 confirmed by DNA
 */
export function parentsOf(person) {
    const parents = [];
    for (const field of ["Father", "Mother"]) {
        const [id, bioId] = [person[field], person[`Bio${field}`]].map((value) => Number(value) || 0);
        const [status, bioStatus] = [field, `Bio${field}`].map((name) => Number(person.DataStatus?.[name]) || 0);
        const hasOther = bioId !== 0 && bioId !== id;
        if (id) parents.push({ id, biological: status !== 5 && !hasOther, status });
        if (hasOther) parents.push({ id: bioId, biological: true, status: bioStatus });
    }
    return parents;
}

/**
 * Which parents nobody has added to WikiTree yet: "father", "mother", "both" or "". WikiTree gives 0 for those, but null
 * for parents hidden for privacy, who aren't missing. A biological parent counts as well as any other.
 */
export function missingParents(person) {
    const [father, mother] = ["Father", "Mother"].map(
        (field) => String(person[field]) === "0" && !Number(person[`Bio${field}`])
    );
    return father && mother ? "both" : father ? "father" : mother ? "mother" : "";
}

/** A WikiTree date without its unknown parts: "1742-00-00" is "1742", and "0000-00-00" is empty. */
export function dateText(date) {
    return String(date || "")
        .replace(/^0000.*/, "")
        .replace(/(-00)+$/, "");
}

export function yearOf(date) {
    return Number(String(date || "").slice(0, 4)) || 0;
}

/**
 * Who someone's parents are, the same for every child of these two; or "" if neither is known. If only one is known, it's
 * the family of that one. Private parents have numbers that change from one answer to the next, so they don't count.
 */
export function familyOf({ Father, Mother }) {
    return [Father, Mother].filter((id) => Number(id) > 0).join("|");
}

/** Whoever of these was born first, leaving out those without a year of birth; or null. */
function firstBornOf(children) {
    let first = null;
    for (const child of children) {
        if (child && yearOf(child.BirthDate) && !(first?.BirthDate <= child.BirthDate)) first = child;
    }
    return first;
}

const PRIVATE_ID = -1e9; // far from the small negative numbers that WikiTree gives to private people

/** Something to tell the person using the app, rather than a fault. */
export class SearchError extends Error {}

/** WikiTree didn't answer, or only with an error page. */
class BusyError extends SearchError {
    constructor(cause) {
        super(
            navigator.onLine
                ? "WikiTree didn't answer, even when asked again. It may be busy: please try again in a few minutes, or choose a smaller search."
                : "You seem to be offline.",
            { cause }
        );
        console.warn("WikiTree didn't answer.", cause);
    }
}

/** Waits a little, or until the search is cancelled. */
const pause = (signal) =>
    new Promise((resolve) => {
        setTimeout(resolve, PAUSE);
        signal?.addEventListener("abort", resolve, { once: true });
    });

/**
 * "18", "17-19", "17, 18", "18th", "1700s" or "1650-1820" as century numbers, sorted.
 * As in WikiTree+, the 18th century is 1700 to 1799.
 */
export function parseCenturies(text) {
    const centuries = new Set();
    const ranges = String(text || "")
        .toLowerCase()
        .replace(/\s*(?:-|–|—|\bto\b)\s*/g, "-")
        .split(/[\s,;]+/)
        .filter(Boolean);
    for (const range of ranges) {
        const ends = range.split("-").map((end) => {
            const [, digits, suffix] = end.match(/^(\d{1,4})(st|nd|rd|th|s)?$/) || [];
            const number = Number(digits);
            const isYear = number >= 100;
            return { century: isYear ? Math.floor(number / 100) + 1 : number, isYear, number, suffix };
        });
        const first = ends[0].century;
        const end = ends[ends.length - 1];
        // 1700-1800 is only the 18th century.
        const upToHundred = end.isYear && !end.suffix && end.number % 100 === 0 && end.century > first;
        const last = end.century - (upToHundred ? 1 : 0);
        if (ends.length > 2 || !(first >= 1 && last >= first && last <= 21)) {
            throw new SearchError(`“${range}” isn't a century. Type centuries like 18, 17-19 or 1700s.`);
        }
        for (let century = first; century <= last; century++) centuries.add(century);
    }
    return [...centuries].sort((a, b) => a - b);
}

/** A WikiTree+ query for the people who match all of these that are given, in any of the centuries. */
function wtPlusQuery({ place, surname, category }, centuries) {
    const terms = (fields, text) => {
        const value = text.replaceAll('"', " ").trim();
        return value ? fields.map((field) => `${field}="${value}"`) : [""];
    };
    const surnames = terms(["LastNameAtBirth", "CurrentLastName", "LastNameOther"], surname);
    const places = terms(["BirthLocation", "DeathLocation"], place);
    // WikiTree+ has no parentheses, so every combination is written out.
    // WikiTree+ only recognises the names of categories as WikiTree stores them: with underscores and a capital.
    const name = category
        .replace(/^\s*category\s*:/i, "")
        .trim()
        .replace(/[\s_]+/g, "_");
    const [inCategory] = terms(["CategoryFull"], name.charAt(0).toUpperCase() + name.slice(1));
    const times = centuries.length ? centuries.map((century) => `${century}Cen`) : [""];
    return times
        .flatMap((t) => surnames.flatMap((s) => places.map((p) => [inCategory, t, s, p].filter(Boolean).join(" "))))
        .join(" OR ");
}

const FILE_FORMAT = "3D Family Network";

export class NetworkData {
    /**
     * Reads a file made by toFile.
     * @returns {{data: NetworkData, search: object, shownGroups: string[]}}
     */
    static fromFile(text) {
        let file = null;
        try {
            file = JSON.parse(text);
        } catch {
            // Not JSON at all: the same message as for another app's file.
        }
        if (file?.format !== FILE_FORMAT || !Array.isArray(file.people)) {
            throw new Error("That isn't a file saved by the 3D Family Network.");
        }
        const data = new NetworkData();
        data.addPeople(file.people);
        for (const { searched, ...person } of file.privatePeople || []) {
            data.people.set(person.Id, Object.assign(person, { Name: "", isPrivate: true }));
            data.privateCount = Math.max(data.privateCount, PRIVATE_ID - person.Id);
            if (searched) data.searched.add(person);
        }
        data.truncated = Boolean(file.truncated);
        data.dataDate = String(file.dataDate || "");
        data.savedDate = String(file.saved || "").slice(0, 10);
        data.show = RELATIVES[file.search?.show] ? file.search.show : "relatives";
        data.withoutBios = Boolean(file.withoutBios);
        for (const [one, other, type] of file.extraLinks || []) {
            const [source, target] = [one, other].map((id) => data.people.get(Number(id)));
            if (source && target) data.extraLinks.push({ source, target, type });
        }
        for (const [id, steps] of file.steps || []) data.steps.set(Number(id), Number(steps));
        for (const id of file.searched || []) if (data.byName.has(id)) data.searched.add(data.byName.get(id));
        data.build();
        const shownGroups = (file.shownGroups || []).filter((name) => data.groups.has(name));
        return { data, search: file.search || {}, shownGroups };
    }

    /** Everything needed to show the results again without asking WikiTree. */
    toFile(search, shownGroups) {
        return JSON.stringify({
            format: FILE_FORMAT,
            saved: new Date().toISOString(),
            search,
            shownGroups,
            truncated: this.truncated,
            dataDate: this.dataDate,
            withoutBios: this.withoutBios,
            extraLinks: this.extraLinks.map((l) => [l.source.Id, l.target.Id, l.type]),
            searched: [...this.searched].filter((p) => !p.isPrivate).map((p) => normaliseId(p.Name)),
            steps: [...this.steps].filter(([id]) => this.people.has(id)),
            privatePeople: [...this.people.values()]
                .filter((p) => p.isPrivate)
                .map((p) => ({
                    Id: p.Id,
                    Gender: p.Gender,
                    Father: p.Father,
                    Mother: p.Mother,
                    privateAs: p.privateAs,
                    searched: this.searched.has(p) || undefined,
                })),
            // What build() adds is left out, since it's worked out again.
            people: [...this.people.values()]
                .filter((p) => !p.isPrivate)
                .map(({ group, year, yearEstimated, ...profile }) => profile),
        });
    }

    /**
     * @param {(message: string) => void} onStatus told how the loading is going
     * @param {AbortSignal} signal aborts the loading
     */
    constructor(onStatus, signal) {
        this.onStatus = onStatus;
        this.signal = signal;
        this.people = new Map(); // Id => profile
        this.byName = new Map(); // normalised WikiTree ID => profile
        this.links = new Map(); // "Id|Id" => {source, target, type}
        this.groups = new Map(); // WikiTree ID of the group's first person => [profile]
        this.searched = new Set(); // the profiles whose IDs were asked for
        this.familySizes = new Map(); // familyOf => how many children there are on WikiTree, once they have been counted
        this.firstBorn = new Map(); // Id => someone's first child, or null, if WikiTree had to be asked
        this.extraLinks = []; // {source, target, type}, for steps of a connection that nothing else shows
        this.steps = new Map(); // Id => how many degrees or generations away someone is, if that is known
        this.completeTo = 0; // everyone who is up to this many steps away has been loaded
        this.shownTo = 0; // and everyone who is here: fewer than that if a smaller search is shown
        this.privateCount = 0;
        this.details = new Map(); // profile => a promise of more about them
        this.photoChecks = new Map(); // profile => a promise of whether their picture is a photo
        this.show = "relatives"; // or "ancestors" or "descendants" of the people searched for
        this.withoutBios = false;
        this.truncated = false;
        this.dataDate = ""; // how old the WikiTree+ data is, if it was used
        this.savedDate = ""; // when the file was saved, if this came from one
    }

    /** Asks WikiTree, and asks again after a pause if it doesn't answer. Throws a BusyError if it still doesn't. */
    async request(params, signal = this.signal, tries = 2) {
        let data;
        try {
            data = await WikiTreeAPI.postToAPI({ appId: APP_ID, ...params }, signal);
        } catch (error) {
            // An error page from the server lacks what lets the browser read it, so that is a TypeError here, as when offline.
            const isBusy =
                error instanceof TypeError || error instanceof SyntaxError || /Status: 5\d\d/.test(error.message);
            if (!isBusy || signal?.aborted) throw error;
            if (tries <= 1) throw new BusyError(error);
            await pause(signal);
            return this.request(params, signal, tries - 1);
        }
        const result = data?.[0];
        if (!result) throw new Error("Unexpected answer from WikiTree.");
        if (
            typeof result.status === "string" &&
            result.status &&
            !["people", "path", "dnaTests", "connections"].some((key) => result[key])
        ) {
            throw new Error(result.status);
        }
        return result;
    }

    /**
     * More about one person, for their card: only asked for when they are chosen, and only once.
     * @returns {Promise<object>}
     */
    detailsOf(profile) {
        if (!this.details.has(profile)) {
            const asked = this.request({
                action: "getPeople",
                keys: profile.Id,
                // Some are in PROFILE_FIELDS too, but not in files saved before they were.
                fields: "Id,Nicknames,PhotoData,DataStatus,ResearchStatus,Categories,Bio",
                bioFormat: "html",
            }).then((result) => result.people?.[profile.Id] || {});
            asked.catch(() => this.details.delete(profile)); // so that it's tried again next time
            this.details.set(profile, asked);
        }
        return this.details.get(profile);
    }

    /**
     * Whether someone's profile picture is marked as a photo on WikiTree, and not as a source: only asked for once.
     * @param {object} profile
     * @param {object} picture their PhotoData
     * @returns {Promise<boolean>}
     */
    isPhoto(profile, picture = profile.PhotoData) {
        if (!this.photoChecks.has(profile)) {
            const asked = this.askIfPhoto(profile.Name, picture);
            asked.catch(() => this.photoChecks.delete(profile)); // so that it can be tried again
            this.photoChecks.set(profile, asked);
        }
        return this.photoChecks.get(profile);
    }

    async askIfPhoto(key, picture) {
        const file = picture?.path?.split("/").pop();
        if (!file) return false;
        // The profile doesn't say what its picture is, but the list of all its images does.
        for (let start = 0; ; start += IMAGES_PER_REQUEST) {
            const { photos = [] } = await this.request({ action: "getPhotos", key, limit: IMAGES_PER_REQUEST, start });
            const image = photos.find((photo) => photo.ImageName === file);
            if (image) return image.Type === "photo";
            if (photos.length < IMAGES_PER_REQUEST) return false;
        }
    }

    /**
     * Counts the children in the families these people were born into, whether they are in the graph or not, and keeps the
     * numbers in familySizes. Those counted already aren't asked for again.
     * @param {object[]} people
     * @param {(done: number, all: number) => void} onProgress
     * @param {AbortSignal} signal
     */
    async countFamilies(people, onProgress, signal) {
        const families = new Map(); // familyOf => the numbers of the children
        for (const family of people.map(familyOf)) {
            if (family && !this.familySizes.has(family)) families.set(family, new Set());
        }
        // Those in the graph count even if WikiTree doesn't give their parents' children. Private people have another number
        // in every answer, so they would count twice.
        for (const person of this.people.values()) {
            if (!person.isPrivate) families.get(familyOf(person))?.add(Number(person.Id));
        }
        // All the children of a couple are children of one of them.
        const byParent = new Map();
        for (const family of families.keys()) {
            const parent = family.split("|")[0];
            byParent.set(parent, [...(byParent.get(parent) || []), family]);
        }
        await this.askForChildren(
            [...byParent.keys()],
            "Id,Father,Mother",
            (child) => families.get(familyOf(child))?.add(Number(child.Id)),
            (parents) => {
                for (const family of parents.flatMap((parent) => byParent.get(parent))) {
                    this.familySizes.set(family, families.get(family).size || 1);
                }
            },
            onProgress,
            signal
        );
    }

    /** Those with children here who may have others who aren't here, so that nobody can tell yet which was the first. */
    withUnknownChildren(people) {
        return people.filter(
            (p) =>
                !p.isPrivate &&
                !this.firstBorn.has(p.Id) &&
                // The children of those nearer than the furthest have all been loaded.
                !(this.show !== "ancestors" && this.steps.get(p.Id) < this.shownTo) &&
                this.kin.childrenOf(p, true).length
        );
    }

    /** Asks WikiTree for the children of those people, and keeps the first of each in firstBorn. */
    async findFirstChildren(people, onProgress, signal) {
        const wanted = new Map(this.withUnknownChildren(people).map((p) => [p.Id, null]));
        await this.askForChildren(
            [...wanted.keys()],
            "Id,Father,Mother,BioFather,BioMother,BirthDate,DataStatus",
            (child) => {
                for (const { id, biological } of parentsOf(child)) {
                    if (biological && wanted.has(id)) wanted.set(id, firstBornOf([wanted.get(id), child]));
                }
            },
            (parents) => parents.forEach((id) => this.firstBorn.set(id, wanted.get(id))),
            onProgress,
            signal
        );
    }

    /** The first of someone's own children whose year of birth is known, here or not; or null. */
    firstChildOf(person) {
        return firstBornOf([this.firstBorn.get(person.Id), ...this.kin.childrenOf(person, true)]);
    }

    /**
     * Asks WikiTree for all the children of these people.
     * @param {(number|string)[]} parents their numbers
     * @param {string} fields
     * @param {(person: object) => void} onPerson told of each child, and of the parents too
     * @param {(parents: (number|string)[]) => void} onDone told whose children have all been given
     */
    async askForChildren(parents, fields, onPerson, onDone, onProgress, signal) {
        const batches = [];
        for (let i = 0; i < parents.length; i += PARENTS_PER_REQUEST) {
            batches.push(parents.slice(i, i + PARENTS_PER_REQUEST));
        }
        let done = 0;
        await this.atOnce(batches, async (keys) => {
            let more = true;
            for (let page = 0; more && page < MAX_PAGES; page++) {
                const result = await this.request(
                    {
                        action: "getPeople",
                        keys: keys.join(","),
                        fields,
                        descendants: 1,
                        limit: NUCLEAR_LIMIT,
                        start: page * NUCLEAR_LIMIT,
                    },
                    signal
                );
                const found = Object.values(result.people || {});
                found.forEach(onPerson);
                more = found.length > 0 && /^Maximum number/i.test(result.status || "");
            }
            onDone(keys);
            done += keys.length;
            onProgress(done, parents.length);
        });
    }

    addPeople(profiles) {
        for (const profile of profiles) {
            // Private profiles come without a Name: nothing to show.
            if (!profile?.Name || !(Number(profile.Id) > 0) || this.people.has(Number(profile.Id))) continue;
            profile.Id = Number(profile.Id);
            this.people.set(profile.Id, profile);
            this.byName.set(normaliseId(profile.Name), profile);
        }
    }

    /**
     * Everyone born or who died at a place, with a surname (at birth or later), and in a category: whichever of these
     * are given. If centuries are given too, only the people born or who died in them.
     */
    async loadSearch(search) {
        const centuries = parseCenturies(search.centuries);
        this.onStatus("Searching WikiTree+…");
        const query = new URLSearchParams({ Query: wtPlusQuery(search, centuries), MaxProfiles: MAX_PEOPLE });
        const response = await fetch(`${WT_PLUS_SEARCH}?${query}`, { signal: this.signal });
        if (response.status === 429) {
            throw new Error("WikiTree+ is blocking your network. Open https://plus.wikitree.com to see what to do.");
        }
        if (!response.ok) throw new Error(`WikiTree+ answered with error ${response.status}.`);
        const { response: result, debug } = await response.json();
        if (result?.error) throw new Error(result.error);
        if (result?.more) {
            // Only the numbers of the people have been fetched so far, which is no trouble. Their profiles would be.
            const total = Number(result.searchLog?.match(/(?:Result|Cached): (\d+)\s*$/)?.[1]) || 0;
            const count = total > MAX_PEOPLE ? total : `more than ${MAX_PEOPLE.toLocaleString("en")}`;
            const narrower = [
                !search.place && "a place",
                !search.surname && "a surname",
                !centuries.length && "a century",
            ];
            const advice = narrower.filter(Boolean).join(" or ");
            throw new SearchError(
                `That search finds ${count.toLocaleString("en")} people, which is too many to load. ` +
                    `Please ${advice ? `add ${advice}` : "choose a smaller place or fewer centuries"} and go again.`
            );
        }
        if (!result?.profiles?.length) {
            const advice = search.category
                ? " Choose the category from the list that appears as you type, since its name has to be exact. " +
                  "A category that only contains other categories has nobody in it."
                : "";
            throw new SearchError(`Nobody was found.${advice}`);
        }
        this.dataDate = debug?.dataDate || "";
        await this.loadPeople(result.profiles);
    }

    /**
     * The people listed and their relatives.
     * @param {string[]} ids
     * @param {number} degrees how many degrees in every direction (3 is the CC3), or how many generations
     * @param {"relatives"|"ancestors"|"descendants"} show
     * @param {boolean} spouses whether to add the husbands and wives of descendants
     */
    async loadIds(ids, degrees, show = "relatives", spouses = false) {
        this.show = show;
        // Asking for many relatives with all their details is slow, so then only their numbers are asked for first.
        const inOneGo = degrees <= FEW_GENERATIONS[show];
        const found = this.steps;
        const answers = []; // those with private people
        const load = async (page, steps = degrees) => {
            const result = await this.request({
                action: "getPeople",
                keys: ids.join(","),
                // Private people can only be told apart by their families. There are none among someone's relatives.
                fields: inOneGo
                    ? `${PROFILE_FIELDS},Bio,Meta`
                    : show === "relatives"
                    ? "Id,Meta"
                    : "Id,Meta,Father,Mother",
                [RELATIVES[show]]: steps,
                limit: NUCLEAR_LIMIT,
                start: page * NUCLEAR_LIMIT,
            });
            const people = Object.values(result.people || {});
            // Private people have negative numbers.
            for (const { Id, Meta } of people) if (Number(Id) > 0) found.set(Number(Id), Number(Meta?.Degrees ?? 0));
            if (people.some(({ Id }) => Number(Id) < 0)) answers.push(result);
            // WikiTree sometimes leaves out the very people asked for, and gives only their numbers.
            for (const { Id } of Object.values(result.resultByKey || {})) if (Number(Id) > 0) found.set(Number(Id), 0);
            if (inOneGo) this.addPeople(people);
            // A page can hold fewer people than its limit when there are more to come; the status tells.
            return /^Maximum number/i.test(result.status || "") && people.length > 0;
        };
        this.onStatus(`Finding ${show}…`);
        // See loadSmaller. The first pages are asked for together, to save time.
        const smaller = show === "relatives" ? Array.from({ length: degrees - 1 }, (_, i) => degrees - 1 - i) : [];
        const unfinished = []; // the smaller searches with more pages
        let more = false;
        await this.atOnce([degrees, ...smaller], async (steps) => {
            const another = await load(0, steps);
            if (steps === degrees) more = another;
            else if (another) unfinished.push(steps);
        });
        for (let page = 1; more && page < MAX_PAGES; page += REQUESTS_AT_ONCE) {
            this.onStatus(`Finding ${show}… ${found.size.toLocaleString("en")} so far`);
            const pages = Array.from({ length: Math.min(REQUESTS_AT_ONCE, MAX_PAGES - page) }, (_, i) => page + i);
            more = (await Promise.all(pages.map((page) => load(page)))).every(Boolean);
        }
        await this.loadSmaller(unfinished, load);
        const nearest = [...found.keys()].sort((a, b) => found.get(a) - found.get(b)).slice(0, MAX_PEOPLE);
        this.truncated = more || nearest.length < found.size;
        this.completeTo = more ? -1 : this.truncated ? found.get(nearest.at(-1)) - 1 : degrees;
        this.shownTo = this.completeTo;
        const missing = nearest.filter((id) => !this.people.has(id));
        if (missing.length) await this.loadPeople(missing);
        if (show === "relatives") {
            await this.addPrivateAncestors();
            await this.findLeftOut();
        }
        const privateIds = new Map(answers.flatMap((answer) => [...this.addPrivatePeople(answer)]));
        if (show === "descendants" && spouses) {
            const partners = this.partners();
            if (partners.length) await this.loadPeople(partners);
        }
        for (const id of ids) {
            const person = this.byName.get(id) || privateIds.get(id);
            if (person) this.searched.add(person);
        }
        this.dropSparePrivatePeople();
        if (show === "relatives" && ids.length === 1) await this.joinGroups();
    }

    /**
     * Everyone in a CC7 is connected to the person searched for, but often through private people whom WikiTree leaves out.
     * It does say how two people are connected, private people included, so that is asked about the nearest person of each
     * group that is still separate.
     */
    async joinGroups() {
        const [root] = this.searched;
        if (!root?.Name) return;
        this.build();
        const isApart = (p) => p !== root && (!p.group || p.group !== root.group);
        const alone = [...this.people.values()].filter((p) => !p.group && p !== root).map((p) => [p]);
        const apart = [...this.groups.values(), ...alone].filter(([first]) => isApart(first)).slice(0, MOST_JOINED);
        const steps = (p) => (p.isPrivate ? Infinity : this.steps.get(p.Id) ?? Infinity);
        const nearest = apart.map((group) => group.reduce((a, b) => (steps(b) < steps(a) ? b : a)));
        const paths = new Map();
        let done = 0;
        const report = () => this.onStatus(`Joining the groups: ${done} of ${nearest.length}…`);
        if (nearest.length) report();
        await this.atOnce(nearest, async (person) => {
            try {
                paths.set(person, await this.askConnection([root.Name, person.Name], 0));
            } catch (error) {
                if (this.signal?.aborted) throw error;
                console.warn(`No connection to ${person.Name}: ${error.message}`); // the group stays separate
            }
            done++;
            report();
        });
        for (const person of nearest) {
            // One of the other paths may have joined them already.
            if (!paths.has(person) || !isApart(person)) continue;
            const path = await this.addSteps(paths.get(person));
            path.forEach((p, i) => this.steps.set(p.Id, Math.min(i, this.steps.get(p.Id) ?? Infinity)));
        }
        // The parents who join brothers and sisters aren't in the paths.
        for (const child of this.people.values()) {
            for (const id of [child.Father, child.Mother].map(Number)) {
                if (this.people.has(id) && !this.steps.has(id)) this.steps.set(id, this.steps.get(child.Id) + 1);
            }
        }
    }

    /**
     * WikiTree leaves people out of someone's relatives, even those with open profiles, when an unlisted child of theirs is
     * among the relatives too. If the child is a degree further away, a search for fewer degrees still has the parent. Those
     * searches are small, since each degree has far more people than the one before. This loads the rest of their pages.
     * @param {number[]} sizes the numbers of degrees
     * @param {(page: number, steps: number) => Promise<boolean>} load adds a page of people, and tells if there are more
     */
    async loadSmaller(sizes, load) {
        const each = [...this.steps.values()];
        const wanted = sizes.filter((steps) => each.filter((n) => n <= steps).length <= MAX_PEOPLE);
        await this.atOnce(wanted, async (steps) => {
            for (let page = 1; page < MAX_PAGES && (await load(page, steps)); page++);
        });
    }

    /** Does something with each item, for a few of them at a time. If one fails, no more are begun. */
    async atOnce(items, work) {
        const waiting = [...items];
        const worker = async () => {
            while (waiting.length) {
                try {
                    await work(waiting.shift());
                } catch (error) {
                    waiting.length = 0;
                    throw error;
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(REQUESTS_AT_ONCE, items.length) }, worker));
    }

    /**
     * WikiTree leaves the private people out of someone's relatives, which cuts them off from the rest of their family. But
     * among someone's ancestors it does give them, without names, so those with private parents are linked through these.
     */
    async addPrivateAncestors() {
        const hasPrivateParent = (p) => Number(p.Father) < 0 || Number(p.Mother) < 0;
        const nearest = [...this.people.values()].sort((a, b) => this.steps.get(a.Id) - this.steps.get(b.Id));
        const children = nearest.filter(hasPrivateParent);
        const generations = Math.min(this.completeTo, PRIVATE_GENERATIONS);
        if (!children.length || generations < 1) return;
        this.onStatus("Finding the links through private people…");
        // All in one request, since the numbers of private people only mean something within one answer. The nearest of the
        // others are there for realParents.
        const asked = [...children, ...nearest.filter((p) => !hasPrivateParent(p))].slice(0, PARENTS_PER_REQUEST);
        let result;
        try {
            result = await this.request({
                action: "getPeople",
                keys: asked.map((p) => p.Id).join(","),
                fields: "Id,Father,Mother,Meta",
                ancestors: generations,
                limit: NUCLEAR_LIMIT,
            });
        } catch (error) {
            if (error instanceof BusyError) return; // the rest can be shown without them
            throw error;
        }
        const answer = this.realParents(Object.values(result.people || {}));
        // The answer counts from the nearest of those asked for, not from the person searched for.
        const steps = new Map(asked.map((p) => [p.Id, this.steps.get(p.Id)]));
        const queue = [...steps.keys()];
        for (const id of queue) {
            const { Father, Mother } = answer.get(id) || {};
            for (const parent of [Father, Mother]) {
                if (!answer.has(parent) || steps.get(parent) <= steps.get(id) + 1) continue;
                steps.set(parent, steps.get(id) + 1);
                queue.push(parent);
            }
        }
        for (const child of children) {
            const { Father, Mother } = answer.get(child.Id) || {};
            if (Father > 0) child.Father = Father;
            if (Mother > 0) child.Mother = Mother;
        }
        const people = [...answer.values()]
            .filter(({ Id }) => Id > 0 || steps.get(Id) <= this.completeTo)
            .map((p) => ({ ...p, Meta: { Degrees: steps.get(p.Id) } }));
        this.addPrivatePeople({ people });
    }

    /**
     * Someone whose own profile is open is given as private when a child of theirs is private. They are the same person as
     * the parent whom another child's profile names, so they get their real number, and aren't shown twice.
     * @param {object[]} profiles an answer with private people
     * @returns {Map<number, {Id: number, Father: number, Mother: number}>} by their numbers
     */
    realParents(profiles) {
        const real = new Map(); // the number in this answer => the real one
        for (const profile of profiles) {
            const known = this.people.get(Number(profile.Id));
            if (!known) continue;
            for (const field of ["Father", "Mother"]) {
                if (Number(profile[field]) < 0 && Number(known[field]) > 0)
                    real.set(Number(profile[field]), Number(known[field]));
            }
        }
        const number = (id) => real.get(Number(id)) ?? Number(id);
        return new Map(
            profiles.map((p) => [number(p.Id), { Id: number(p.Id), Father: number(p.Father), Mother: number(p.Mother) }])
        );
    }

    /**
     * Others who were left out are found as the parents, husbands and wives of those who weren't: their own profiles do say
     * who these are. They are at most one degree further away.
     */
    async findLeftOut() {
        const added = new Set();
        for (;;) {
            const leftOut = new Map(); // and how far away they are, or those added who turn out to be nearer than that
            for (const person of this.people.values()) {
                const steps = this.steps.get(person.Id) + 1;
                if (!(steps <= this.completeTo)) continue;
                const { Father, Mother, BioFather, BioMother, Spouses } = person;
                const spouses = Object.values(Spouses || {}).map((s) => s.Id);
                for (const id of [Father, Mother, BioFather, BioMother, ...spouses].map(Number)) {
                    const known = leftOut.get(id) ?? (added.has(id) ? this.steps.get(id) : Infinity);
                    if (id > 0 && (added.has(id) || !this.steps.has(id)) && steps < known) leftOut.set(id, steps);
                }
            }
            if (!leftOut.size || this.people.size + leftOut.size > MAX_PEOPLE) return;
            for (const [id, steps] of leftOut) this.steps.set(id, steps);
            const missing = [...leftOut.keys()].filter((id) => !added.has(id));
            for (const id of missing) added.add(id);
            if (missing.length) await this.loadPeople(missing);
        }
    }

    /** The numbers of the husbands and wives of the descendants here, and of the other parents of their children. */
    partners() {
        const partners = new Set();
        for (const p of this.people.values()) {
            for (const s of Object.values(p.Spouses || {})) partners.add(Number(s.Id));
            // The other parent of a child may not be entered as a spouse. The first person's own parents aren't wanted.
            if (![p.Father, p.Mother].some((id) => this.people.has(Number(id)))) continue;
            for (const id of [p.Father, p.Mother]) partners.add(Number(id));
        }
        return [...partners].filter((id) => id > 0 && !this.people.has(id));
    }

    /**
     * The same people without those who are further away, so that a smaller search needn't ask WikiTree again.
     * @param {number} steps how many degrees or generations, up to completeTo
     * @param {boolean} spouses as for loadIds
     */
    within(steps, spouses) {
        const { onStatus, signal, show, withoutBios, privateCount, familySizes, firstBorn, details, completeTo } = this;
        const data = new NetworkData(onStatus, signal);
        Object.assign(data, { show, withoutBios, privateCount, familySizes, firstBorn, details, completeTo });
        Object.assign(data, { photoChecks: this.photoChecks, steps: this.steps, shownTo: steps });
        const add = (person) => {
            data.people.set(person.Id, person);
            if (!person.isPrivate) data.byName.set(normaliseId(person.Name), person);
        };
        for (const [id, person] of this.people) if (this.steps.get(id) <= steps) add(person);
        if (show === "descendants" && spouses) {
            for (const id of data.partners()) if (this.people.has(id)) add(this.people.get(id));
        }
        data.extraLinks = this.extraLinks.filter((l) => [l.source, l.target].every((p) => data.people.has(p.Id)));
        data.searched = new Set(this.searched);
        data.dropSparePrivatePeople();
        return data;
    }

    /**
     * Adds the private people of an answer, without names, joined to their parents and children.
     * @returns {Map<string, object>} those who were asked for, by their WikiTree IDs
     */
    addPrivatePeople({ people, resultByKey }) {
        const all = Object.values(people || {});
        const asked = new Map();
        for (const [key, { Id }] of Object.entries(resultByKey || {})) {
            if (Number(Id) < 0) asked.set(Number(Id), normaliseId(key));
        }
        const found = new Map(); // by their numbers in this answer
        for (const profile of all) {
            const id = Number(profile.Id);
            if (!(id < 0)) continue;
            const person = this.privatePerson(profile, all, asked);
            found.set(id, person);
            this.steps.set(person.Id, Number(profile.Meta?.Degrees ?? 0));
        }
        for (const profile of all) {
            const person = found.get(Number(profile.Id)) || this.people.get(Number(profile.Id));
            if (!person) continue;
            for (const field of ["Father", "Mother"]) {
                const id = Number(profile[field]);
                if (found.has(id)) person[field] = found.get(id).Id;
                else if (person.isPrivate && id > 0) person[field] = id;
            }
        }
        return new Map([...asked].filter(([id]) => found.has(id)).map(([id, key]) => [key, found.get(id)]));
    }

    /**
     * Private people are only of use where they join others. So all of a person's private ancestors stay, but of the private
     * relatives or descendants, only those whose family wouldn't be linked without them.
     */
    dropSparePrivatePeople() {
        const queue = [...this.people.values()].filter((p) => p.isPrivate);
        if (this.show === "ancestors" || !queue.length) return;
        this.build();
        const near = new Map([...this.people.values()].map((p) => [p, new Set()]));
        for (const { source, target, type } of this.links.values()) {
            if (type === "bio") continue;
            near.get(source).add(target);
            near.get(target).add(source);
        }
        // Without one of them, another may no longer be of use either, and joins the queue again.
        for (const person of queue) {
            if (!this.people.has(person.Id) || this.searched.has(person)) continue;
            const family = [...near.get(person)];
            if (!family.every((a, i) => family.slice(i + 1).every((b) => near.get(a).has(b)))) continue;
            this.people.delete(person.Id);
            for (const other of family) {
                near.get(other).delete(person);
                if (other.isPrivate) queue.push(other);
            }
        }
    }

    /** Loads the profiles with these numbers, a few requests at a time. */
    async loadPeople(ids) {
        // Never some with and some without.
        this.withoutBios ||= ids.length > MANY_PEOPLE;
        let size = this.withoutBios ? KEYS_PER_REQUEST : KEYS_WITH_BIOS;
        const batches = [];
        for (let i = 0; i < ids.length; i += size) batches.push(ids.slice(i, i + size));
        const fields = this.withoutBios ? PROFILE_FIELDS : `${PROFILE_FIELDS},Bio`;
        let done = 0;
        const report = () =>
            this.onStatus(`Loading profiles: ${done.toLocaleString("en")} of ${ids.length.toLocaleString("en")}…`);
        report();
        const load = async (keys) => {
            if (keys.length > size) {
                const half = Math.ceil(keys.length / 2);
                await load(keys.slice(0, half));
                await load(keys.slice(half));
                return;
            }
            const params = { action: "getPeople", keys: keys.join(","), fields, limit: keys.length };
            try {
                const result = await this.request(params, this.signal, 1);
                this.addPeople(Object.values(result.people || {}));
                done += keys.length;
                report();
            } catch (error) {
                if (!(error instanceof BusyError) || keys.length <= FEWEST_KEYS) throw error;
                // The rest will be asked for in smaller numbers too.
                size = Math.min(size, Math.max(Math.ceil(keys.length / 2), FEWEST_KEYS));
                this.onStatus("WikiTree didn't answer. Asking again, for fewer profiles at a time…");
                await pause(this.signal);
                await load(keys);
            }
        };
        await this.atOnce(batches, load);
    }

    /**
     * Asks WikiTree how two people are connected, and adds everyone between them.
     * @param {string[]} ids of the two
     * @param {number} relation as in getConnections: 0 is the shortest way
     * @param {number} fewerThan only a way with fewer people than this is wanted
     * @returns {Promise<?object[]>} the profiles from the first to the second; null, with nothing added, if it isn't shorter
     */
    async loadConnection(ids, relation, fewerThan = Infinity) {
        const before = new Set(this.people.keys());
        try {
            return await this.addConnection(ids, relation, fewerThan);
        } catch (error) {
            // Nothing half done stays behind.
            for (const [id, person] of this.people) {
                if (before.has(id)) continue;
                this.people.delete(id);
                this.byName.delete(normaliseId(person.Name));
            }
            throw error;
        }
    }

    async addConnection(ids, relation, fewerThan) {
        this.onStatus("Looking for a connection on WikiTree…");
        const steps = await this.askConnection(ids, relation);
        return steps.length >= fewerThan ? null : this.addSteps(steps);
    }

    /** @returns {Promise<object[]>} the profiles from the first to the second, as WikiTree gives them */
    async askConnection(ids, relation) {
        const result = await this.request({
            action: "getConnections",
            keys: ids.join(","),
            relation,
            fields: "Id,Name,Father,Mother",
        });
        const steps = result.path || [];
        if (!steps.length) {
            const wrong = /invalid key #(\d)/i.exec(result.status || "");
            throw new SearchError(
                wrong
                    ? `WikiTree has no profile ${ids[wrong[1] - 1]}.`
                    : "WikiTree found no connection like that between them."
            );
        }
        return steps;
    }

    /** Adds everyone in an answer of askConnection, with the links between them. */
    async addSteps(steps) {
        const load = async (wanted) => {
            const missing = [...new Set(wanted.map(Number))].filter((id) => id > 0 && !this.people.has(id));
            if (missing.length) await this.loadPeople(missing);
        };
        await load(steps.map((step) => step.Id));
        const path = steps.map((step) => this.people.get(Number(step.Id)) || this.privatePerson(step, steps));
        path.forEach((person, i) => {
            if (!person.isPrivate) return;
            for (const field of ["Father", "Mother"]) if (steps[i][field] > 0) person[field] ??= Number(steps[i][field]);
        });
        // Brothers and sisters are joined by their parents, who aren't in the path.
        const parents = [];
        const isSibling = (step) => /sibling|brother|sister/i.test(step.pathType || "");
        steps.forEach((step, i) => {
            if (!i || !isSibling(step)) return;
            for (const field of ["Father", "Mother"]) {
                const id = Number(path[i][field]);
                if (id > 0 && id === Number(path[i - 1][field])) parents.push(id);
            }
        });
        await load(parents);

        this.build();
        steps.forEach((step, i) => {
            if (!i) return;
            const [from, to] = [path[i - 1], path[i]];
            const { pairs } = this.kin.withSharedParents([from, to]);
            if (pairs.size) return;
            // Something hidden for privacy: only WikiTree's word for this step is known.
            const type = step.pathType || "";
            if (/parent|father|mother/i.test(type)) this.extraLinks.push({ source: to, target: from, type: "parent" });
            else if (/child|son|daughter/i.test(type))
                this.extraLinks.push({ source: from, target: to, type: "parent" });
            else this.extraLinks.push({ source: from, target: to, type: isSibling(step) ? "sibling" : "spouse" });
        });
        this.build();
        return path;
    }

    /**
     * Stands for someone whose profile is private. WikiTree gives them -1, -2 and so on, starting again in every answer, so
     * those numbers mean nothing outside it, and they get one here that nobody else has. What is known is whose father or
     * mother they are: that gives their gender, and tells whether they are here already.
     * @param {object} step the profile as WikiTree gives it
     * @param {object[]} steps everyone in the same answer
     * @param {Map<number, string>} asked the WikiTree IDs of those who were asked for
     */
    privatePerson(step, steps, asked = new Map()) {
        const childOf = (id, field) => steps.find((s) => Number(s[field]) === Number(id));
        const describe = (id) => {
            if (Number(id) > 0) return String(id);
            if (asked.has(Number(id))) return asked.get(Number(id));
            const field = ["Father", "Mother"].find((name) => childOf(id, name));
            const child = field && describe(childOf(id, field).Id);
            return child ? `${field} of ${child}` : "";
        };
        const privateAs = describe(step.Id);
        const here = [...this.people.values()];
        const known = privateAs && here.find((p) => p.privateAs === privateAs);
        if (known) return known;
        // They may be here under their own name: see realParents.
        const field = ["Father", "Mother"].find((name) => childOf(step.Id, name));
        const childAs = field && describe(childOf(step.Id, field).Id);
        const child = childAs && (this.people.get(Number(childAs)) || here.find((p) => p.privateAs === childAs));
        const parent = child && this.people.get(Number(child[field]));
        if (parent) return parent;
        this.privateCount++;
        const Gender = privateAs.startsWith("Father of") ? "Male" : privateAs.startsWith("Mother of") ? "Female" : "";
        const person = { Id: PRIVATE_ID - this.privateCount, Name: "", isPrivate: true, privateAs, Gender };
        this.people.set(person.Id, person);
        return person;
    }

    /** The DNA tests connected to someone, each with the person who took it. */
    async dnaTestsOf(profile) {
        const result = await this.request({ action: "getConnectedDNATestsByProfile", key: profile.Name });
        return result.dnaTests || [];
    }

    /** The WikiTree IDs of everyone connected to one test of someone. */
    async connectedByTest(takerName, testId) {
        const result = await this.request({
            action: "getConnectedProfilesByDNATest",
            key: takerName,
            dna_id: testId,
        });
        return (result.connections || []).map((c) => Number(c.Id));
    }

    /** Works out the links, the groups and the years, once everyone is loaded; and again if more people are added. */
    build() {
        this.links.clear();
        for (const person of this.people.values()) person.group = undefined;
        for (const person of this.people.values()) {
            const parents = parentsOf(person);
            for (const { id, biological, status } of parents) {
                const parent = this.people.get(id);
                if (parent)
                    this.addLink(parent, person, "parent", { nonBiological: !biological, byDna: status === 30 });
            }
            // The two parents belong together, and so do the two biological ones.
            const couples = [[person.Father, person.Mother], parents.filter((p) => p.biological).map((p) => p.id)];
            for (const couple of couples) {
                const [one, other] = couple.map((id) => this.people.get(Number(id)));
                if (one && other) this.addLink(one, other, "spouse");
            }
            for (const s of Object.values(person.Spouses || {})) {
                const spouse = this.people.get(Number(s.Id));
                if (spouse) this.addLink(person, spouse, "spouse");
            }
        }
        for (const { source, target, type } of this.extraLinks) this.addLink(source, target, type);
        this.kin = new Kin(this.people.values(), this.links.values());
        this.buildGroups();
        this.addBiographyLinks();
        this.computeYears();
        this.addNumbers();
    }

    /** One link per pair: the first one found is kept, so a biography link never hides a family one. */
    addLink(a, b, type, { nonBiological = false, byDna = false } = {}) {
        if (a === b) return;
        const key = pairKey(a, b);
        if (!this.links.has(key)) this.links.set(key, { source: a, target: b, type, nonBiological, byDna });
    }

    /** Ahnentafel numbers for ancestors, and d'Aboville numbers for descendants, from the first person searched for. */
    addNumbers() {
        this.numbers = new Map(); // profile => {numbers, total}
        this.root = this.searched.values().next().value || null;
        if (!this.root) return;
        if (this.show === "ancestors") this.numbers = this.kin.ahnentafel(this.root);
        if (this.show === "descendants") this.numbers = this.kin.dAboville(this.root);
    }

    /** The lowest numbers of a person, as many as `most`: only a few are kept in `numbers`. */
    numbersOf(person, most) {
        return this.kin.numbersOf(this.root, person, this.show === "ancestors", most);
    }

    /** Groups of people connected by family links (biography links don't join groups). */
    buildGroups() {
        const neighbours = new Map();
        const join = (a, b) => {
            if (!neighbours.has(a)) neighbours.set(a, []);
            neighbours.get(a).push(b);
        };
        for (const { source, target } of this.links.values()) {
            join(source, target);
            join(target, source);
        }
        const found = [];
        for (const first of this.people.values()) {
            if (first.group || !neighbours.has(first)) continue;
            const members = [first];
            const name = first.Name || String(first.Id); // private people have no name
            first.group = name;
            for (let i = 0; i < members.length; i++) {
                for (const next of neighbours.get(members[i])) {
                    if (next.group) continue;
                    next.group = name;
                    members.push(next);
                }
            }
            found.push([name, members]);
        }
        this.groups = new Map(found.sort((a, b) => b[1].length - a[1].length));
    }

    /**
     * What to call each group (the person searched for, or else the commonest surname, how many others there are, and
     * the years), and its earliest person, if anyone in it has a date.
     * @returns {Map<string, {label: string, size: number, earliest: ?object, year: number}>} by the WikiTree ID of the
     *   group's first person
     */
    groupInfo() {
        const info = new Map();
        const labels = new Map();
        const uses = new Map();
        for (const [name, members] of this.groups) {
            const label = this.groupLabel(members);
            labels.set(name, label);
            uses.set(label, (uses.get(label) || 0) + 1);
        }
        for (const [name, members] of this.groups) {
            const label = labels.get(name);
            let earliest = null;
            let year = Infinity;
            for (const p of members) {
                const own = yearOf(p.BirthDate) || yearOf(p.DeathDate);
                if (own && own < year) {
                    earliest = p;
                    year = own;
                }
            }
            info.set(name, {
                label: uses.get(label) > 1 ? `${label} (${name})` : label,
                size: members.length,
                earliest,
                year,
            });
        }
        return info;
    }

    groupLabel(members) {
        const searched = members.filter((p) => this.searched.has(p));
        if (searched.length) {
            const others = searched.length > 1 ? ` + ${searched.length - 1} more` : "";
            return `${displayName(searched[0])} (${searched[0].Name || searched[0].privateAs})${others}`;
        }
        const surnames = new Map();
        let from = Infinity;
        let to = 0;
        for (const p of members) {
            const surname = p.LastNameAtBirth || p.LastNameCurrent;
            if (surname) surnames.set(surname, (surnames.get(surname) || 0) + 1);
            for (const year of [yearOf(p.BirthDate), yearOf(p.DeathDate)].filter(Boolean)) {
                from = Math.min(from, year);
                to = Math.max(to, year);
            }
        }
        const [surname] = [...surnames].sort((a, b) => b[1] - a[1])[0] || [members[0].Name];
        const others = surnames.size - 1;
        const names = others > 0 ? `${surname} and ${others} other ${others === 1 ? "surname" : "surnames"}` : surname;
        if (!to) return names;
        return `${names}, ${from === to ? from : `${from}–${to}`}`;
    }

    /** [[Smith-12]] or [[Smith-12|John Smith]] in a biography, if that person was loaded too. */
    addBiographyLinks() {
        const pattern = /\[\[\s*([^[\]|#]+?-\d+)\s*(?:\|[^\]]*)?\]\]/g;
        for (const person of this.people.values()) {
            for (const match of String(person.bio || "").matchAll(pattern)) {
                const target = this.byName.get(normaliseId(match[1]));
                if (target) this.addLink(person, target, "bio");
            }
        }
    }

    /** Birth year; else 30 years before death; else estimated from the nearest relatives. */
    computeYears() {
        for (const p of this.people.values()) {
            p.year = yearOf(p.BirthDate) || (yearOf(p.DeathDate) ? yearOf(p.DeathDate) - 30 : 0);
            p.yearEstimated = !yearOf(p.BirthDate);
        }
        const family = [...this.links.values()].filter((l) => l.type !== "bio");
        for (let changed = true; changed; ) {
            changed = false;
            for (const { source, target, type } of family) {
                const gap = type === "parent" ? 30 : 0;
                if (!source.year && target.year) source.year = target.year - gap;
                else if (!target.year && source.year) target.year = source.year + gap;
                else continue;
                changed = true;
            }
        }
    }

    /**
     * The people and links to draw for some groups. With `bioLinks`, that includes the biography links, and the people
     * outside the groups at the other end of them.
     */
    graphOf(groupNames, bioLinks) {
        const wanted = new Set(groupNames);
        const people = new Set([...wanted].flatMap((name) => this.groups.get(name)));
        const links = [...this.links.values()].filter(
            (l) => (bioLinks || l.type !== "bio") && (wanted.has(l.source.group) || wanted.has(l.target.group))
        );
        for (const { source, target } of links) people.add(source).add(target);

        const years = [...people].map((p) => p.year).filter(Boolean);
        const middle = years.length ? years.sort((a, b) => a - b)[years.length >> 1] : 1800;
        const index = new Map();
        const nodes = [...people].map((profile, i) => {
            index.set(profile, i);
            return { profile, year: profile.year || middle };
        });
        return {
            groupCount: wanted.size,
            nodes,
            links: links.map((l) => ({ ...l, source: index.get(l.source), target: index.get(l.target) })),
        };
    }
}
