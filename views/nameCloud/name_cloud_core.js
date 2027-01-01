/*
Created By: Azure Robinson (Robinson-27225)
*/

// The pure parts of the Name Cloud feature: counting surnames, the shape of the tree, and the word cloud layout.
// Nothing here touches the page, so it can be tested on its own. Sizes are in "logical pixels" on a WIDTH x HEIGHT canvas.

/**
 * The version of the app, shown under the picture and kept in step with the top of CHANGELOG.md. A new feature or choice raises the
 * second number, a fix the third, and a change that stops older links or saved choices working the first.
 */
export const VERSION = "1.1.2";

/** The author's WikiTree ID and profile, and the app's help page on WikiTree, linked under the picture. */
export const AUTHOR_ID = "Robinson-27225";
export const AUTHOR_URL = `https://www.wikitree.com/wiki/${AUTHOR_ID}`;
export const HELP_URL = "https://www.wikitree.com/wiki/Space:Name_Cloud";

export const WIDTH = 1000;
export const HEIGHT = 880;
export const CELL = 2; // the layout grid is CELL logical pixels per cell: fine enough for the smallest names to sit close together
/** How many of a cell the spiral search steps over, so that it covers the shape as quickly whatever the cell size: 1 for cells of 4 pixels. */
const STEP = 4 / CELL;

/** Capital letters are about this tall compared with the font size; the layout reserves a box of this height. */
const CAP_HEIGHT = 0.8;

/** Surname values that stand for "nobody", so they are not drawn. */
const NOT_A_SURNAME = /^(unknown|unk|unknown-?\d*|private|private-?\d*|\?+|-+|n\/?a|none|\(.*\))$/i;

/** The surname a person is counted under: the one they were born with (or the current one when that is missing), in capitals. "" if none. */
export function surnameOf(person) {
    const raw = String((person && (person.LastNameAtBirth || person.LastNameCurrent)) || "")
        .replace(/\s+/g, " ")
        .trim();
    return !raw || NOT_A_SURNAME.test(raw) ? "" : raw.toLocaleUpperCase();
}

/**
 * What the tree is made of. Surnames are one name each. First names and middle names are fields that can hold several
 * names with spaces between ("Mary Ann"), and each of those is counted on its own.
 */
export const NAME_KINDS = [
    {
        id: "surname",
        name: "Surnames",
        noun: "surname",
        nouns: "surnames",
        title: "Surname Cloud",
        file: "surname-cloud",
    },
    {
        id: "first",
        name: "First names",
        noun: "first name",
        nouns: "first names",
        title: "First Name Cloud",
        file: "first-name-cloud",
    },
    {
        id: "middle",
        name: "Middle names",
        noun: "middle name",
        nouns: "middle names",
        title: "Middle Name Cloud",
        file: "middle-name-cloud",
    },
    {
        id: "given",
        name: "First and middle names",
        noun: "given name",
        nouns: "given names",
        title: "Given Name Cloud",
        file: "given-name-cloud",
    },
];

export const kindById = (id) => NAME_KINDS.find((k) => k.id === id) || NAME_KINDS[0];

/** One character that is a name by itself, as many Chinese, Korean and Japanese surnames are, and not an initial. */
const WHOLE_NAME = /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]$/u;
const tooShort = (name) => name.length < 2 && !WHOLE_NAME.test(name);

/** Punctuation round a name that is not part of it: "(Ann)," or "J." */
const EDGE_PUNCTUATION = /^[\s.,;:!?()[\]{}"'\u2018\u2019\u201c\u201d]+|[\s.,;:!?()[\]{}"'\u2018\u2019\u201c\u201d]+$/g;

/**
 * The separate names in a field, in capitals: it is split wherever there is a space, so "Mary Ann" is MARY and ANN, and
 * "Mary-Ann" (no space) stays one name. Initials (a single letter, as in "J." or "J") and values that stand for nobody
 * ("Unknown", "Private") are left out. A name that appears twice in the field is listed once.
 */
export function splitNames(field) {
    const names = [];
    String(field || "")
        .split(/\s+/)
        .forEach((token) => {
            const name = token.replace(EDGE_PUNCTUATION, "");
            if (tooShort(name) || NOT_A_SURNAME.test(name)) return;
            const upper = name.toLocaleUpperCase();
            if (!names.includes(upper)) names.push(upper);
        });
    return names;
}

/**
 * Small words that belong to the name that follows them, in lower case: the prefixes of Dutch, German, French, Italian, Spanish,
 * Portuguese, Irish, Scottish, Arabic, Welsh and other names ("van der Berg", "de la Cruz", "Di Caprio", "Mc Kay", "O Brien",
 * "St John", "ben David"). A word ending in an apostrophe (the O' of "O' Brien") is one too. Such a prefix is kept with the name
 * after it, so that these are not counted as two surnames.
 */
const SURNAME_PARTICLES = new Set(
    (
        "van von vom der den de del della delle dei degli di da das do dos du des la las le les lo los el al ten ter te op in het " +
        "aan bij ap ab af ben bin ibn bat fitz zu zur zum mc mac o \u00f3 n\u00ed nic u\u00ed mhic saint sainte st ste san santa santo"
    ).split(" ")
);
const isParticle = (token) => SURNAME_PARTICLES.has(token.toLowerCase().replace(/\.$/, "")) || /['\u2019]$/.test(token);
/** Words that only join two surnames ("Garcia y Lopez", "Smith and Jones", "Liard dit Brunelle") and are not names. */
const SURNAME_CONNECTORS = new Set(["y", "e", "i", "and", "und", "et", "&", "dit", "dite", "alias"]);

/**
 * The prefixes that can be left off a surname as the member asks (Portuguese "da Silva" is Silva): the linking words, not the ones
 * that are part of the name in speech, so O', Mc, Mac, St, San, Fitz, ap and ben are not among them.
 */
const DROPPABLE_PARTICLES = new Set(
    (
        "van von vom der den de del della delle dei degli di da das do dos du des la las le les lo los el al ten ter te op zu zur zum " +
        "af av aan bij het in"
    ).split(" ")
);
const isDroppable = (token) =>
    DROPPABLE_PARTICLES.has(token.toLowerCase().replace(/\.$/, "")) || /^(d|l|dell|dall)['\u2019]$/i.test(token);
/**
 * A name with a prefix written onto it with no space, as in dellaVadera, diMartino, DiCaprio or D'Angelo, without the prefix: the
 * capital letter after it marks where the name starts. A name with no such capital (Delgado, Dean, Alba) is left as it is.
 */
function withoutGluedPrefix(token) {
    const apostrophe = token.match(/^(?:d|l|dell|dall)['\u2019]/i);
    if (apostrophe) return token.slice(apostrophe[0].length);
    if (token === token.toUpperCase()) return token; // all in capitals (DEAN), so a capital marks nothing
    const prefix = token.match(
        /^(?:della|dello|delle|degli|dei|del|dal|dalla|dell|di|de|da|do|du|van|von|der|den|la|le|el|al)/i
    );
    if (!prefix || token.length === prefix[0].length) return token;
    const next = token[prefix[0].length];
    return next === next.toUpperCase() && next !== next.toLowerCase() ? token.slice(prefix[0].length) : token;
}

/** The choices for splitting surnames: what to do with two surnames in a field, and with prefixes. */
export const DEFAULT_NAME_OPTIONS = Object.freeze({ two: "both", prefixes: "keep" });

/**
 * The separate surnames in a surname field, in capitals. A field can hold two surnames, with a space ("Blanco Chavez") or a hyphen
 * ("Diego-Smith"), and by default each is counted on its own. A prefix is not a surname: it stays with the name after it, so
 * "O'Brien", "van der Berg", "de la Cruz", "Mc Kay" and "St John" are each one surname, and "Smith van der Berg" is SMITH and VAN
 * DER BERG. "dit" ("Liard dit Brunelle") and "y", "and" and "und" only join two surnames. Initials, values that stand for nobody
 * ("Unknown") and a surname that appears twice are left out or listed once.
 *
 * options.two: "both" counts every surname in the field, "first" only the first ("Lubrano dellaVadera" is LUBRANO), and "together"
 * counts the whole field as one surname ("Powys-Lybbe").
 * options.prefixes: "keep" keeps a prefix with its name, and "drop" leaves off the linking words (van, de, da, di and the like, also
 * as written on in diMartino or D'Angelo), so "da Silva" is SILVA. O', Mc, Mac, St and the like are always kept.
 */
export function splitSurnames(field, options = DEFAULT_NAME_OPTIONS) {
    const two = options.two || "both";
    const dropping = options.prefixes === "drop";
    const finish = (name) => {
        const clean = name.replace(EDGE_PUNCTUATION, "");
        if (tooShort(clean) || !/\p{L}/u.test(clean) || NOT_A_SURNAME.test(name) || NOT_A_SURNAME.test(clean))
            return "";
        return clean.toLocaleUpperCase();
    };
    if (two === "together") {
        const whole = finish(
            String(field || "")
                .replace(/\s+/g, " ")
                .trim()
        );
        return whole ? [whole] : [];
    }
    const parts = String(field || "")
        .trim()
        .split(/([\s,;/\-\u2010-\u2015]+)/); // names and what separates them, alternately
    const tokens = [];
    for (let i = 0; i < parts.length; i += 2) {
        if (!parts[i]) continue;
        tokens.push({ text: parts[i], separator: i ? parts[i - 1] : "" });
    }
    const names = [];
    for (let i = 0; i < tokens.length; i++) {
        if (SURNAME_CONNECTORS.has(tokens[i].text.toLowerCase())) continue;
        // a prefix takes the name after it (and, if that is a prefix too, the one after that)
        const group = [tokens[i]];
        while (isParticle(tokens[i].text) && i + 1 < tokens.length) {
            group.push(tokens[i + 1]);
            i++;
        }
        let from = 0;
        if (dropping) {
            // the linking words at the front go, if something is left
            while (from < group.length - 1 && isDroppable(group[from].text)) from++;
        }
        let name = group[from].text;
        for (let g = from + 1; g < group.length; g++) {
            const next = group[g];
            name += /['\u2019]$/.test(group[g - 1].text)
                ? next.text
                : /^[\s,;/]+$/.test(next.separator)
                  ? ` ${next.text}`
                  : next.separator + next.text;
        }
        if (dropping && group.length === 1) {
            const bare = withoutGluedPrefix(name);
            if (bare.length >= 2) name = bare;
        }
        const upper = finish(name);
        if (upper && !names.includes(upper)) names.push(upper);
    }
    return two === "first" ? names.slice(0, 1) : names;
}

/** Whether the API gave only a stand-in for this person, because the profile is private (its name is "Private-123" or its surname is "Private"). */
export const isPrivatePerson = (person) =>
    !!person &&
    (/^private(-\d+)?$/i.test(String(person.Name || "")) || /^private$/i.test(String(person.LastNameAtBirth || "")));

/** With no word from WikiTree, someone with no death date who was born this many years ago or less may be living. */
const MAY_BE_LIVING_YEARS = 110;
/**
 * Whether this person must be left out of a picture or file that can be shared: living, or with a profile that is not public. WikiTree's
 * own IsLiving is used when it is given; otherwise anyone who may be living counts as living. (Privacy 50 is Public and 60 is Open.)
 */
export function isLivingOrPrivate(person, thisYear = new Date().getFullYear()) {
    if (!person || isPrivatePerson(person)) return true;
    const privacy = Number(person.Privacy);
    if (privacy > 0 && privacy < 50) return true;
    const living = person.IsLiving;
    if (living !== undefined && living !== null && living !== "") return living === true || Number(living) === 1;
    const born = Number(String(person.BirthDate || "").slice(0, 4));
    const died = Number(String(person.DeathDate || "").slice(0, 4));
    return !died && born > 0 && thisYear - born <= MAY_BE_LIVING_YEARS;
}

/** The names a person is counted under for this kind of tree, each once: a person with two first names is in both. */
export function namesOf(person, kind = "surname", options = DEFAULT_NAME_OPTIONS) {
    if (!person) return [];
    if (kind === "surname") return splitSurnames(person.LastNameAtBirth || person.LastNameCurrent, options);
    const fields =
        kind === "first"
            ? [person.FirstName]
            : kind === "middle"
              ? [person.MiddleName]
              : [person.FirstName, person.MiddleName];
    const names = [];
    fields.forEach((field) => splitNames(field).forEach((name) => names.includes(name) || names.push(name)));
    return names;
}

/**
 * Group entries ({ person, bio, adopt }) by name, for surnames, first names, middle names or both given names. Returns
 * [{ text, count, entries }], most common first, ties alphabetical. A person counts once for each of their names.
 */
export function groupNames(entries, kind = "surname", options = DEFAULT_NAME_OPTIONS) {
    const groups = new Map();
    (Array.isArray(entries) ? entries : []).forEach((entry) => {
        namesOf(entry && entry.person, kind, options).forEach((text) => {
            if (!groups.has(text)) groups.set(text, []);
            groups.get(text).push(entry);
        });
    });
    return [...groups]
        .map(([text, list]) => ({ text, count: list.length, entries: list }))
        .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
}

/** The same, for surnames. */
export const groupSurnames = (entries) => groupNames(entries, "surname");

/** Count the surnames in a list of people from the API: [{ text, count }], most common first. */
export function countSurnames(people) {
    return groupSurnames((Array.isArray(people) ? people : []).map((person) => ({ person }))).map(
        ({ text, count }) => ({
            text,
            count,
        })
    );
}

/**
 * How far the tree reaches. "Ancestors" goes back by generations; "CC7" is everyone connected within a number of degrees
 * (parents, children, siblings and spouses each one degree). min and max bound the + and - buttons (the API's own limit
 * for degrees is 10).
 */
export const SCOPES = [
    {
        id: "ancestors",
        name: "Ancestors",
        hint: "parents, grandparents and so on back through the generations",
        unit: "generation",
        units: "generations",
        min: 2,
        max: 12,
        start: 5,
    },
    {
        id: "descendants",
        name: "Descendants",
        hint: "children, grandchildren and so on, forward through the generations",
        unit: "generation",
        units: "generations",
        min: 1,
        max: 10,
        start: 4,
    },
    {
        id: "parents",
        name: "A child of two parents",
        hint: "for a child with no profile of their own: this profile is one parent, and you give the other parent's WikiTree ID",
        unit: "generation",
        units: "generations",
        min: 1,
        max: 12,
        start: 5,
    },
    {
        id: "cc7",
        name: "CC7 (everyone nearby)",
        hint: "everyone connected within a number of degrees: parents, children, siblings and spouses each count as one",
        unit: "degree",
        units: "degrees",
        min: 1,
        max: 10,
        start: 7,
    },
    {
        id: "category",
        name: "A category",
        hint: "everyone in a WikiTree category, such as a one-name study, a place or a cemetery",
        group: true,
        what: "category",
        placeholder: "Category name, e.g. Mayflower Passengers",
        unit: "category",
        units: "categories",
        min: 1,
        max: 1,
        start: 1,
    },
    {
        id: "search",
        name: "A WikiTree+ search",
        hint: "everyone a WikiTree+ search finds, such as Surname=Smith Location=Ohio",
        group: true,
        what: "search",
        placeholder: "WikiTree+ query, e.g. Surname=Smith Born=1850..1900",
        unit: "search",
        units: "searches",
        min: 1,
        max: 1,
        start: 1,
    },
];

/** WikiTree asks apps to wait for a click before reading more profiles than this, and for more than one click for a thousand. */
export const READ_FREELY = 100;
export const READ_MANY = 1000;
/**
 * About the most profiles a reach can ask for. Ancestors double with each generation; for the others, whose families differ so much,
 * it is a guess on the safe side. `parents` is how many parents were given for the child with no profile.
 */
export function mostProfiles(scopeId, amount, { side = "both", parents = 2 } = {}) {
    if (scopeId === "ancestors") return side === "both" ? 2 ** (amount + 1) - 2 : 2 ** amount - 1;
    if (scopeId === "parents") return parents * (2 ** amount - 1);
    const guesses = scopeId === "descendants" ? [0, 30, 90, 400, 900] : scopeId === "cc7" ? [0, 30, 150, 500] : [];
    return guesses[amount] ?? 60000;
}

export const scopeById = (id) => SCOPES.find((s) => s.id === id) || SCOPES[0];

/**
 * The WikiTree+ query for a category as a member would type or paste it: "Mayflower Passengers", "Category:Mayflower_Passengers",
 * or "Cemeteries, Cheshire". WikiTree+ wants underscores for spaces, and two underscores for the ", " in a category's name.
 * Returns "" when nothing usable was given.
 */
export function categoryQuery(text) {
    let name = String(text ?? "").trim();
    const address = name.match(/^https?:\/\/[^/]*wikitree\.com\/wiki\/([^?#]*)/i);
    if (address) name = address[1];
    if (address || /%[0-9a-f]{2}/i.test(name)) {
        // an address has commas and accents written as codes (%2C)
        try {
            name = decodeURIComponent(name);
        } catch (e) {
            // not codes after all: use it as it is
        }
    }
    name = name
        .replace(/^Category:/i, "")
        .replace(/[\u0022\u201c\u201d]/g, "")
        .trim()
        .replace(/,[\s_]+/g, "__")
        .replace(/\s+/g, "_");
    return name ? `CategoryFull=${name}` : "";
}

/**
 * The WikiTree+ query for a search as a member would type or paste it: the query itself (`Surname=Smith Born=1850`), or the
 * address of a WikiTree+ search page, whose `Query=` part is taken. Returns "" when nothing usable was given.
 */
export function searchQuery(text) {
    const given = String(text ?? "").trim();
    if (/^https?:\/\//i.test(given)) {
        try {
            return (new URL(given).searchParams.get("Query") || "").trim();
        } catch (e) {
            return "";
        }
    }
    return given;
}

/** The WikiTree+ query for what the member typed in a group scope (a category or a search), or "". */
export const groupQuery = (scopeId, text) => (scopeId === "category" ? categoryQuery(text) : searchQuery(text));

/** WikiTree's `DataStatus.Father` / `DataStatus.Mother` value for a parent who is not the birth parent. */
const NON_BIOLOGICAL = 5;

/** A real profile id: a positive number. Zero, null and negative placeholders (private) are not. */
const realId = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
};

const isNonBiological = (person, field) =>
    Number(person && person.DataStatus && person.DataStatus[field]) === NON_BIOLOGICAL;

/**
 * The links from a person up to their parents: [{ id, adoptive }]. The parent shown on the profile is an adoptive (or
 * step or foster) parent when it is marked non-biological, and then BioFather / BioMother, when present, name the birth
 * parent as well. A shown parent that is not marked non-biological is the birth parent. With `only` set to "father" or "mother",
 * only that parent's links (the shown one and the birth one) are given.
 */
export function parentEdges(person, only = "") {
    if (!person) return [];
    const edges = [];
    [
        ["father", "Father", "BioFather"],
        ["mother", "Mother", "BioMother"],
    ].forEach(([role, shownField, bioField]) => {
        if (only && only !== role) return; // only the father's side, or only the mother's
        const shown = realId(person[shownField]);
        const bio = realId(person[bioField]);
        const shownIsAdoptive = isNonBiological(person, shownField);
        if (bio) edges.push({ id: bio, adoptive: false });
        if (shown && shown !== bio) edges.push({ id: shown, adoptive: shownIsAdoptive });
    });
    return edges;
}

/** A person's own id as a number. */
export const idOf = (person) => realId(person && person.Id);

/**
 * Which of the two kinds of connection reach each person from the root, within `maxSteps` steps. "Biological" means a
 * path of birth links only; "adoptive" means a path with at least one adoptive link in it (after which any link may
 * follow, since the adoptive parent's own parents are the adopted person's family too), that does not come back to the
 * root. Marriages count as neither, so
 * they keep whichever kind the path already was. Returns Map id -> { bio, adopt }.
 *
 * `neighbours(id)` gives [{ id, adoptive }] for the links out of a person.
 */
export function reachFrom(rootId, maxSteps, neighbours) {
    const reach = new Map();
    const seen = new Set([`${rootId}|false`]);
    let frontier = [{ id: rootId, adoptive: false }];
    for (let step = 0; frontier.length; step++) {
        markReach(reach, frontier);
        if (step >= maxSteps) break;
        frontier = nextFrontier(frontier, seen, neighbours, rootId);
    }
    return reach;
}

/** Record in `reach` that these people ({ id, adoptive }) were reached, by a birth path or an adoptive one. */
export function markReach(reach, frontier) {
    frontier.forEach(({ id, adoptive }) => {
        const mark = reach.get(id) || { bio: false, adopt: false };
        if (adoptive) mark.adopt = true;
        else mark.bio = true;
        reach.set(id, mark);
    });
}

/**
 * The people one more step out from `frontier`, skipping any already reached the same way (`seen` remembers them).
 * A path through an adoptive link may not come back to the root: that would lead out along the root's own birth
 * relatives and make them adoptive family too.
 */
export function nextFrontier(frontier, seen, neighbours, rootId) {
    const next = [];
    frontier.forEach(({ id, adoptive }) => {
        neighbours(id).forEach((edge) => {
            const flag = adoptive || edge.adoptive;
            if (flag && edge.id === rootId) return;
            const key = `${edge.id}|${flag}`;
            if (seen.has(key)) return;
            seen.add(key);
            next.push({ id: edge.id, adoptive: flag });
        });
    });
    return next;
}

/**
 * Everyone within `degrees` of the root, from a list of profiles that already holds them all (the API's CC7 answer):
 * a graph of parent, child, sibling and spouse links, searched with reachFrom. Siblings are a link of their own: an
 * adoptive one if either child was adopted by the shared parent. Returns Map id -> { bio, adopt }.
 */
export function reachNearby(people, rootId, degrees) {
    const byId = new Map();
    people.forEach((person) => idOf(person) && byId.set(idOf(person), person));
    const links = new Map();
    const link = (from, to, adoptive) => {
        if (!byId.has(from) || !byId.has(to) || from === to) return;
        if (!links.has(from)) links.set(from, []);
        links.get(from).push({ id: to, adoptive });
    };
    const children = new Map(); // parent id -> [{ id: child id, adoptive }]
    byId.forEach((person, id) => {
        parentEdges(person).forEach((edge) => {
            link(id, edge.id, edge.adoptive);
            link(edge.id, id, edge.adoptive);
            if (!children.has(edge.id)) children.set(edge.id, []);
            children.get(edge.id).push({ id, adoptive: edge.adoptive });
        });
        const spouses = person.Spouses;
        const spouseIds = Array.isArray(spouses)
            ? spouses.map((s) => realId(s && s.Id))
            : Object.entries(spouses || {}).map(([key, value]) => realId((value && value.Id) || key));
        spouseIds.forEach((spouseId) => {
            link(id, spouseId, false);
            link(spouseId, id, false);
        });
    });
    children.forEach((kids) => {
        for (let i = 0; i < kids.length; i++) {
            for (let j = i + 1; j < kids.length; j++) {
                const adoptive = kids[i].adoptive || kids[j].adoptive;
                link(kids[i].id, kids[j].id, adoptive);
                link(kids[j].id, kids[i].id, adoptive);
            }
        }
    });
    return reachFrom(rootId, degrees, (id) => links.get(id) || []);
}

/** Entries ({ person, bio, adopt }) for the people a reach map holds. */
export function entriesFromReach(reach, byId) {
    const entries = [];
    reach.forEach((mark, id) => {
        const person = byId.get(id);
        if (person) entries.push({ person, bio: mark.bio, adopt: mark.adopt });
    });
    return entries;
}

/**
 * Everyone who comes from the root, down through `generations` generations, from a list of profiles that already holds them
 * all (the API's descendants answer). A child is linked to each parent they name; the link is an adoptive one when that parent
 * is marked non-biological for them. Searched with reachFrom, so a child adopted by the root, or by a descendant, is marked as
 * adoptive family. Returns Map id -> { bio, adopt }.
 */
export function reachDescendants(people, rootId, generations) {
    const children = new Map(); // parent id -> [{ id: child id, adoptive }]
    people.forEach((person) => {
        const id = idOf(person);
        if (!id) return;
        parentEdges(person).forEach((edge) => {
            if (!children.has(edge.id)) children.set(edge.id, []);
            children.get(edge.id).push({ id, adoptive: edge.adoptive });
        });
    });
    return reachFrom(rootId, generations, (id) => children.get(id) || []);
}

/**
 * One WikiTree ID (or profile number) from what a member typed or pasted: "Smith-123", "smith-123 ", "Van der Berg-4",
 * or a whole address such as https://www.wikitree.com/wiki/Smith-123?x=1. Returns "" when it is not one.
 */
export function parseWikiTreeId(text) {
    let value = String(text ?? "").trim();
    const inAddress = value.match(/\/wiki\/([^/?#\s]+)/i);
    if (inAddress) {
        try {
            value = decodeURIComponent(inAddress[1]);
        } catch (e) {
            value = inAddress[1];
        }
    }
    value = value.replace(/\s+/g, "_");
    // the first letter is capital in a WikiTree ID; the number after the hyphen is what makes it one
    return /^[^\s/?#]+-\d+$/.test(value) || /^\d+$/.test(value)
        ? value.replace(/^./, (c) => c.toLocaleUpperCase())
        : "";
}

/**
 * Put several lists of entries ({ person, bio, adopt }) together as one, once for each person: someone who is in more than one
 * list (a common ancestor of two parents) is marked with every kind of connection any of the lists gave.
 */
export function mergeEntries(lists) {
    const merged = new Map();
    lists.forEach((list) =>
        (list || []).forEach((entry) => {
            const id = idOf(entry.person);
            const have = id && merged.get(id);
            if (have) {
                have.bio = have.bio || entry.bio;
                have.adopt = have.adopt || entry.adopt;
            } else if (id) merged.set(id, { person: entry.person, bio: !!entry.bio, adopt: !!entry.adopt });
            else merged.set(Symbol("stand-in"), { person: entry.person, bio: !!entry.bio, adopt: !!entry.adopt });
        })
    );
    return [...merged.values()];
}

/** The entries to show for the Biological and Adoptive tick boxes. */
export function chooseByRelation(entries, { biological = true, adoptive = true } = {}) {
    return (entries || []).filter((e) => (biological && e.bio) || (adoptive && e.adopt));
}

/** "adoptive" for someone who is family only through an adoption; "" otherwise. */
export const relationNote = (entry) => (entry && entry.adopt && !entry.bio ? "adoptive" : "");

// ---------------------------------------------------------------------------------------------
// Showing people
// ---------------------------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "1901-08-02" as "2 Aug 1901"; "1901-08-00" as "Aug 1901"; "1901-00-00" as "1901"; nothing known as "". */
export function formatDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match || match[1] === "0000") return "";
    const [, year, month, day] = match;
    const monthName = MONTHS[Number(month) - 1];
    if (!monthName) return year;
    return Number(day) ? `${Number(day)} ${monthName} ${year}` : `${monthName} ${year}`;
}

/** A person's full name: WikiTree's LongName when the API gave it, otherwise built from the parts. */
export function fullName(person) {
    if (!person) return "";
    const long = String(person.LongName || "")
        .replace(/\s+/g, " ")
        .trim();
    if (long) return long;
    const built = [
        person.FirstName || person.RealName,
        person.MiddleName,
        person.LastNameAtBirth || person.LastNameCurrent,
    ]
        .filter(Boolean)
        .join(" ")
        .trim();
    return built || person.Name || "";
}

/** "2 Aug 1901, Caledonia, Missouri": the date and the place, whichever are known. */
export const lifeEvent = (date, place) => [formatDate(date), String(place || "").trim()].filter(Boolean).join(", ");

/** A sort key for a person's list order: birth year, with unknown years last. */
export function birthYear(person) {
    const m = String((person && person.BirthDate) || "").match(/^(\d{4})/);
    return m && m[1] !== "0000" ? Number(m[1]) : 9999;
}

/** A small seeded random number generator, so the same profile gives the same tree until "Shuffle" is pressed. */
export function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A number from a string, for seeding. */
export function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

// ---------------------------------------------------------------------------------------------
// The shape
// ---------------------------------------------------------------------------------------------

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, t) => a + (b - a) * t;

/** A rough crown, like the rounded dome of an oak or a maple: lobes of leaves. buildTree bends, resizes and adds to these so no two trees match. */
const CROWN_TEMPLATE = [
    [500, 265, 220],
    [315, 320, 175],
    [690, 320, 178],
    [190, 415, 138],
    [815, 412, 140],
    [395, 255, 152],
    [610, 245, 152],
    [385, 420, 138],
    [630, 418, 138],
    [500, 410, 148],
    [260, 275, 112],
    [745, 275, 114],
];

/** Points along a cubic Bezier curve. */
function bezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return [
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ];
}

/**
 * A limb as a chain of circles along a curve, thick at the start and tapering to the tip. Circles overlap enough to
 * look like a smooth tapered stroke, and the whole limb is the union of its circles.
 */
/**
 * The four points of a limb's curve from `from` to `to`: it leaves at `leave` degrees above level and comes in at `arrive` degrees
 * above level, both towards the side the tip is on. With the leaving angle lower than the arriving one, the limb bends upward
 * in a single smooth sweep, like a real branch, and never hooks back on itself.
 */
function bend(from, to, leave, arrive) {
    const sign = to[0] >= from[0] ? 1 : -1;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const rad = (degrees) => (degrees * Math.PI) / 180;
    return [
        from,
        [from[0] + sign * Math.cos(rad(leave)) * length * 0.38, from[1] - Math.sin(rad(leave)) * length * 0.38],
        [to[0] - sign * Math.cos(rad(arrive)) * length * 0.32, to[1] + Math.sin(rad(arrive)) * length * 0.32],
        to,
    ];
}

function limb(p0, p1, p2, p3, startRadius, endRadius, taper = 1) {
    const circles = [];
    let t = 0;
    while (t <= 1) {
        const [x, y] = bezier(p0, p1, p2, p3, t);
        const r = lerp(startRadius, endRadius, Math.pow(t, taper));
        circles.push({ x, y, r });
        t += Math.max(0.01, (r * 0.4) / 340);
    }
    const [x, y] = p3;
    circles.push({ x, y, r: endRadius });
    return circles;
}

/** Whether two circles overlap well enough to look like one mass (a fraction `slack` of the smaller one's radius). */
export const touching = (a, b, slack = 0.3) =>
    Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - slack * Math.min(a.r, b.r);

/**
 * Make a set of circles one connected mass: starting from the biggest, the circle nearest to what is joined so far is
 * moved in until it overlaps it, and so on. So no clump of leaves is left floating apart from the rest of the crown.
 */
export function joinUp(circles) {
    if (circles.length < 2) return circles;
    const biggest = circles.reduce((a, b) => (b.r > a.r ? b : a));
    const joined = [biggest];
    let rest = circles.filter((c) => c !== biggest);
    while (rest.length) {
        let best = null;
        rest.forEach((c) =>
            joined.forEach((j) => {
                const gap = Math.hypot(c.x - j.x, c.y - j.y) - (c.r + j.r - 0.4 * Math.min(c.r, j.r));
                if (!best || gap < best.gap) best = { c, j, gap };
            })
        );
        if (best.gap > 0) {
            const distance = Math.hypot(best.c.x - best.j.x, best.c.y - best.j.y) || 1;
            best.c.x += ((best.j.x - best.c.x) * best.gap) / distance;
            best.c.y += ((best.j.y - best.c.y) * best.gap) / distance;
        }
        joined.push(best.c);
        rest = rest.filter((c) => c !== best.c);
    }
    return circles;
}

/**
 * How lopsided a crown is about the vertical line `axis` (where the trunk stands): the difference between the leaf area of
 * its two sides (0 is even, 1 is all on one side), how far the middle of its leaves is from the axis, how far the middle
 * of its width is from the axis, and how much higher the leaves on one side sit than on the other. A real tree is not
 * symmetrical, but it is balanced over its trunk.
 */
export function crownBalance(crown, axis = 500) {
    let left = 0;
    let right = 0;
    let sumX = 0;
    let leftY = 0;
    let rightY = 0;
    let lo = Infinity;
    let hi = -Infinity;
    crown.forEach((c) => {
        const area = c.r * c.r;
        sumX += c.x * area;
        if (c.x < axis) {
            left += area;
            leftY += c.y * area;
        } else {
            right += area;
            rightY += c.y * area;
        }
        lo = Math.min(lo, c.x - c.r);
        hi = Math.max(hi, c.x + c.r);
    });
    const total = left + right || 1;
    return {
        mass: Math.abs(left - right) / total,
        offset: Math.abs(sumX / total - axis),
        reach: Math.abs((lo + hi) / 2 - axis),
        height: Math.abs(leftY / (left || 1) - rightY / (right || 1)),
    };
}

/** One number for how lopsided a crown is (0 is perfect): the measures of crownBalance, each against what would be noticed. */
function lopsidedness(crown, axis) {
    const { mass, offset, reach, height } = crownBalance(crown, axis);
    return mass / 0.06 + offset / 12 + reach / 12 + height / 15;
}

/**
 * Balance a crown over the line `axis`, in place: even out the leaf area of its two sides by growing the lighter side's
 * clumps and shrinking the heavier side's, bring the two sides to the same height, and centre it on the axis. The outline
 * stays uneven, but the tree does not lean or droop to one side. `settle` keeps the clumps in the picture and joined, in
 * place. Each round is judged by how lopsided the crown then is, and the best one is kept.
 */
function balanceCrown(crown, axis, settle) {
    const centre = () => {
        // halfway between the middle of its width and the middle of its leaves, moving every clump the same way
        const lo = Math.min(...crown.map((c) => c.x - c.r));
        const hi = Math.max(...crown.map((c) => c.x + c.r));
        const leaves = crown.reduce((sum, c) => sum + c.r * c.r, 0);
        const middleOfLeaves = crown.reduce((sum, c) => sum + c.x * c.r * c.r, 0) / leaves;
        const slide = axis - ((lo + hi) / 2 + middleOfLeaves) / 2;
        crown.forEach((c) => (c.x += slide));
    };
    let best = { score: lopsidedness(crown, axis), state: crown.map((c) => ({ ...c })) };
    for (let round = 0; round < 12; round++) {
        const areas = [0, 0];
        crown.forEach((c) => (areas[c.x < axis ? 0 : 1] += c.r * c.r));
        const target = (areas[0] + areas[1]) / 2;
        crown.forEach((c) => {
            const grow = Math.sqrt(target / (areas[c.x < axis ? 0 : 1] || 1));
            c.r *= 1 + 0.8 * (grow - 1);
        });

        const heights = [0, 0];
        const weights = [0, 0];
        crown.forEach((c) => {
            const side = c.x < axis ? 0 : 1;
            heights[side] += c.y * c.r * c.r;
            weights[side] += c.r * c.r;
        });
        const gap = heights[0] / (weights[0] || 1) - heights[1] / (weights[1] || 1);
        crown.forEach((c) => (c.y += (c.x < axis ? -gap : gap) * 0.45));

        settle();
        centre();
        const score = lopsidedness(crown, axis);
        if (score < best.score) best = { score, state: crown.map((c) => ({ ...c })) };
        if (score < 1.2) break;
    }
    crown.forEach((c, i) => Object.assign(c, best.state[i]));
}

/** No clump of leaves is smaller than this: small circles on the outline look like stray bubbles, not leaves. */
const MIN_CLUMP = 85;

/** The lowest the leaves come, and the ground the trunk stands on. */
const CROWN_BOTTOM = 650;
export const GROUND = { x: 500, y: 878, rx: 400, ry: 30 };

/**
 * A tree that is different for each seed, like an oak: a broad, rounded crown of leafy lobes of uneven size and tint,
 * all joined into one mass; a short, stout trunk that flares at the
 * base into roots spreading over the ground; and thick limbs forking from the top of the trunk, each running up into a
 * clump of leaves, with a branch off most of them that ends in the leaves too, so nothing hangs loose.
 * Returns { crown: [{ x, y, r, hue, light }], trunk: [{ x, y, r }], spine, tips, axis, seed }, where axis is the line the trunk
 * stands on and the crown is balanced over, spine is the trunk's own
 * circles from the ground up (the limbs and roots follow them in trunk), and tips are the points where limbs and
 * branches end, inside the crown.
 */
export function buildTree(seed = 1) {
    const random = seededRandom((seed >>> 0) ^ 0x9e3779b9);
    const between = (lo, hi) => lo + random() * (hi - lo);

    // ---- the crown, built round the line the trunk stands on
    const axis = 500 + between(-25, 25);
    const lean = between(-1, 1); // a slight tilt, which side is a little lower
    const widthLeft = between(0.95, 1.05);
    const widthRight = between(0.95, 1.05);
    const fit = (c) => {
        const r = clamp(c.r, MIN_CLUMP, 235);
        return { ...c, r, x: clamp(c.x, 8 + r, 992 - r), y: clamp(c.y, 8 + r, CROWN_BOTTOM - r) };
    };
    const body = CROWN_TEMPLATE.map(([x, y, r]) => {
        const spread = x < 500 ? widthLeft : widthRight;
        return fit({
            x: axis + (x - 500) * spread + between(-28, 28),
            y: y + between(-26, 26) + lean * (x - 500) * 0.03,
            r: r * between(0.86, 1.14),
        });
    });
    // now and then a lobe is missing, so the outline is not the same each time
    if (random() < 0.5) body.splice(1 + Math.floor(random() * 6), 1);
    const crown = body.map((c) => ({ ...c, hue: between(100, 140), light: random() })); // each clump its own green
    // joined into one mass and kept inside the picture, so no clump floats apart (in place, so the crown stays the same list)
    const settle = () => {
        for (let pass = 0; pass < 3; pass++) {
            joinUp(crown);
            crown.forEach((c) => Object.assign(c, fit(c)));
        }
    };
    settle();
    // and balanced over the trunk: uneven in outline, but not leaning or drooping to one side
    balanceCrown(crown, axis, settle);
    // drawn from the top down, so lower clumps overlap the ones above them
    crown.sort((a, b) => a.y + a.r - (b.y + b.r));
    // the lobes as they now are, after balancing (the limbs go to these)
    const lobes = crown;

    // the trunk stands under the middle of the crown as it has ended up: halfway between the middle of its width and of its leaves
    const leafArea = crown.reduce((sum, c) => sum + c.r * c.r, 0);
    const middleOfLeaves = crown.reduce((sum, c) => sum + c.x * c.r * c.r, 0) / leafArea;
    const middleOfWidth = (Math.min(...crown.map((c) => c.x - c.r)) + Math.max(...crown.map((c) => c.x + c.r))) / 2;
    const trunkAxis = (middleOfLeaves + middleOfWidth) / 2;

    // ---- the trunk: short, stout, widest at the ground
    const lowest = Math.max(...lobes.map((c) => c.y + c.r));
    const baseX = trunkAxis + between(-14, 14);
    const base = [baseX, 872];
    const fork = [trunkAxis + between(-22, 22) + lean * 6, clamp(lowest - between(30, 100), 470, 610)];
    // the trunk divides inside the leaves; if that point fell in a gap, move it into the nearest clump
    if (!crown.some((c) => Math.hypot(fork[0] - c.x, fork[1] - c.y) < c.r - 10)) {
        const near = crown.reduce((a, b) =>
            Math.hypot(fork[0] - b.x, fork[1] - b.y) - b.r < Math.hypot(fork[0] - a.x, fork[1] - a.y) - a.r ? b : a
        );
        const distance = Math.hypot(fork[0] - near.x, fork[1] - near.y) || 1;
        fork[0] = near.x + ((fork[0] - near.x) / distance) * near.r * 0.5;
        fork[1] = near.y + ((fork[1] - near.y) / distance) * near.r * 0.5;
    }
    const sway = between(10, 32) * (random() < 0.5 ? -1 : 1);
    const rise = base[1] - fork[1];
    const trunk = limb(
        base,
        [baseX + sway, base[1] - rise * 0.35],
        [fork[0] - sway * 0.6, base[1] - rise * 0.7],
        fork,
        between(100, 124),
        between(60, 72),
        0.45 // the radius drops quickly at first: the flare at the foot
    );
    const spine = trunk.slice();

    // roots spreading over the ground, thick where they leave the trunk and thinning as they go
    const rootCount = 4 + Math.floor(random() * 3);
    for (let i = 0; i < rootCount; i++) {
        const side = i % 2 ? 1 : -1;
        // the first two reach well past the foot of the trunk, so they show; the others are shorter
        const footRadius = spine[0].r;
        const reach = footRadius * (i < 2 ? between(1.4, 2.5) : between(1.15, 1.7));
        const start = [baseX + side * between(25, 60), base[1] - between(70, 120)];
        const end = [clamp(baseX + side * reach, 60, 940), 862 + between(-8, 2)];
        trunk.push(
            ...limb(
                start,
                [start[0] + side * between(30, 70), start[1] + between(0, 30)],
                [end[0] - side * between(40, 90), end[1] - between(25, 55)],
                end,
                between(40, 54),
                between(8, 13),
                0.7
            )
        );
    }

    // ---- the central leader, and limbs that leave the trunk at different heights and end in clumps of leaves
    const tips = [];
    const limbs = [];

    // Apical dominance: the main stem does not stop where the limbs begin. It goes on up through the crown, thinning as it goes.
    const crownTop = Math.min(...lobes.map((c) => c.y - c.r));
    const leaderTop = [fork[0] + between(-25, 25), lerp(fork[1], crownTop, between(0.45, 0.62))];
    if (!crown.some((c) => Math.hypot(leaderTop[0] - c.x, leaderTop[1] - c.y) < c.r - 10)) {
        // it must end inside the leaves: move it into the lobe nearest to where it was going
        const near = crown.reduce((a, b) =>
            Math.hypot(leaderTop[0] - b.x, leaderTop[1] - b.y) - b.r <
            Math.hypot(leaderTop[0] - a.x, leaderTop[1] - a.y) - a.r
                ? b
                : a
        );
        leaderTop[0] = near.x;
        leaderTop[1] = near.y;
    }
    const leaderRise = fork[1] - leaderTop[1];
    trunk.push(
        ...limb(
            fork,
            [fork[0] + between(-20, 20), fork[1] - leaderRise * 0.35],
            [leaderTop[0] + between(-20, 20), leaderTop[1] + leaderRise * 0.3],
            leaderTop,
            spine[spine.length - 1].r * 0.85,
            between(10, 15),
            0.9
        )
    );
    tips.push({ x: leaderTop[0], y: leaderTop[1] });

    // Side limbs leave the upper trunk one after another, alternating left and right as leaves do on a twig. The lowest is the
    // longest and runs nearly level, as an oak's heavy lower limbs do (it grows reaction wood on its underside to hold itself
    // up); the ones above are shorter and leave at a steeper angle. Each bends upward as it goes, towards the light, in one smooth
    // curve that never doubles back, and thins towards its tip. A limb keeps to its own side of the tree, so none cross.
    const lower = lobes.filter((c) => c.y + c.r > lowest - 240);
    const limbCount = Math.min(lower.length, random() < 0.4 ? 4 : 3);
    const used = new Set();
    let side = random() < 0.5 ? -1 : 1;
    for (let i = 0; i < limbCount; i++, side = -side) {
        // where it leaves the trunk: the lowest first, each one higher up
        const along = lerp(0.58, 0.97, limbCount === 1 ? 0 : i / (limbCount - 1));
        const start = spine[Math.round(along * (spine.length - 1))];
        // its target: of the clumps on its side, the one that reaches furthest out; none if there is not one (it would cross)
        const onSide = lower
            .filter((c) => !used.has(c) && (c.x - trunkAxis) * side > 0)
            .sort((a, b) => Math.abs(b.x - trunkAxis) - Math.abs(a.x - trunkAxis));
        const target = onSide[0];
        if (!target) continue;
        used.add(target);
        // the tip is well inside the clump, so the limb is hidden in the leaves where it ends
        const tip = [target.x + between(-0.3, 0.3) * target.r, target.y + between(-0.2, 0.3) * target.r];
        const thisLimb = limb(
            ...bend([start.x, start.y], tip, i === 0 ? between(12, 24) : between(32, 52), between(60, 78)),
            Math.min(start.r * 0.62, between(26, 34)),
            between(5, 8),
            between(0.7, 1)
        );
        trunk.push(...thisLimb);
        tips.push({ x: tip[0], y: tip[1] });
        limbs.push({ side, start: { x: start.x, y: start.y }, tip: { x: tip[0], y: tip[1] } });
        // a branch off most limbs, forking away from it on the outer side and growing up into a clump of leaves there
        if (random() < 0.85) {
            const at = thisLimb[Math.floor(thisLimb.length * between(0.45, 0.7))];
            const goals = lobes.filter(
                (c) =>
                    c !== target &&
                    c.y < at.y - 30 &&
                    (c.x - at.x) * side > 0 && // outward: it does not cross back over the limb or the trunk
                    Math.hypot(c.x - at.x, c.y - at.y) < 340
            );
            if (goals.length) {
                const goal = goals[Math.floor(random() * goals.length)];
                const end = [goal.x + between(-0.3, 0.3) * goal.r, goal.y + between(-0.2, 0.3) * goal.r];
                trunk.push(...limb(...bend([at.x, at.y], end, between(30, 48), between(52, 68)), at.r * 0.62, 4, 0.8));
                tips.push({ x: end[0], y: end[1] });
            }
        }
    }
    return { crown, trunk, spine, tips, limbs, leaderTop: { x: leaderTop[0], y: leaderTop[1] }, axis: trunkAxis, seed };
}

/**
 * Lines of bark: ridges running up the trunk, as polylines [[x, y], ...]. Each follows the trunk's spine at a place across
 * its width, wobbling a little, and covers part of its height. Drawn faintly over the trunk, they give it the grain of oak.
 */
export function barkLines(tree) {
    const spine = tree.spine || [];
    if (spine.length < 4) return [];
    const random = seededRandom(((tree.seed || 1) >>> 0) ^ 0x51ed270b);
    const between = (lo, hi) => lo + random() * (hi - lo);
    const lines = [];
    const count = 10 + Math.floor(random() * 6);
    for (let i = 0; i < count; i++) {
        const across = lerp(-0.86, 0.86, (i + random() * 0.7) / count); // -1 is the left edge, 1 the right
        const length = between(0.22, 0.6);
        const from = random() * (1 - length);
        const points = [];
        for (let k = 0; k <= 12; k++) {
            const t = from + (length * k) / 12;
            const c = spine[Math.round(t * (spine.length - 1))];
            points.push([c.x + (across + Math.sin(t * 11 + i * 1.7) * 0.05) * c.r, c.y]);
        }
        lines.push(points);
    }
    return lines;
}

/** Rasterize circles into a mask of grid cells. */
function paintCircles(mask, cols, rows, circles, skip) {
    circles.forEach(({ x, y, r }) => {
        const row0 = Math.max(0, Math.floor((y - r) / CELL));
        const row1 = Math.min(rows - 1, Math.ceil((y + r) / CELL));
        const col0 = Math.max(0, Math.floor((x - r) / CELL));
        const col1 = Math.min(cols - 1, Math.ceil((x + r) / CELL));
        for (let row = row0; row <= row1; row++) {
            for (let col = col0; col <= col1; col++) {
                const dx = (col + 0.5) * CELL - x;
                const dy = (row + 0.5) * CELL - y;
                if (dx * dx + dy * dy <= r * r && !(skip && skip[row * cols + col])) mask[row * cols + col] = 1;
            }
        }
    });
}

const DEFAULT_TREE_SEED = 1;
/** Words stop above this line, where the ground begins. */
const GROUND_TEXT_LIMIT = 856;

/** Which cells of the layout grid are inside the crown, and inside the trunk and limbs (the part the crown does not cover). */
export function buildMasks(tree = buildTree(DEFAULT_TREE_SEED)) {
    const cols = Math.ceil(WIDTH / CELL);
    const rows = Math.ceil(HEIGHT / CELL);
    const crown = new Uint8Array(cols * rows);
    const trunk = new Uint8Array(cols * rows);
    paintCircles(crown, cols, rows, tree.crown);
    paintCircles(trunk, cols, rows, tree.trunk, crown);
    // no words on the strip of ground the trunk stands in
    for (let row = Math.floor(GROUND_TEXT_LIMIT / CELL); row < rows; row++) trunk.fill(0, row * cols, (row + 1) * cols);
    return { cols, rows, crown, trunk };
}

// ---------------------------------------------------------------------------------------------
// The wide banner: the whole area filled with names, for a profile's background
// ---------------------------------------------------------------------------------------------

/** The banner's size when saved at full size, in pixels. WikiTree has no set size; this is wide enough not to repeat on most screens. */
export const BANNER_PIXELS = { width: 2560, height: 300 };
/** The banner's frame in logical pixels: as wide as the tree's, and as tall as the banner's shape. */
export const BANNER_FRAME = {
    x: 0,
    y: 0,
    w: WIDTH,
    h: (WIDTH * BANNER_PIXELS.height) / BANNER_PIXELS.width, // 117.1875: the same shape as 2560 x 300
};
/** The largest and smallest the words are in the banner, in logical pixels (the tree's are bigger, as it is much taller). */
export const BANNER_FONTS = { maxFont: 40, minFont: 12 };
export const DEFAULT_BANNER_BACKGROUND = "#e9f4e1";
export const DEFAULT_BANNER_WORD = "#2e6b2a";

/** The part of the drawing that is shown: the whole frame for a tree or a picture's shape, the banner's frame for a banner. */
export const frameOf = (shape) => (shape && shape.bounds) || { x: 0, y: 0, w: WIDTH, h: HEIGHT };

/**
 * The banner's shape: every cell of its frame is for words, with no trunk. `background` is the colour behind the words;
 * `wordColor` is one colour for every word, or "" for the greens of the oak's canopy.
 */
export function buildBannerShape({ background = DEFAULT_BANNER_BACKGROUND, wordColor = "", clear = null } = {}) {
    const cols = Math.ceil(BANNER_FRAME.w / CELL);
    const rows = Math.ceil(BANNER_FRAME.h / CELL);
    const crown = new Uint8Array(cols * rows).fill(1);
    if (clear) {
        // nothing in the box that the profile's header covers
        for (let row = Math.floor(clear.top / CELL); row < Math.ceil(clear.bottom / CELL) && row < rows; row++)
            for (let col = Math.floor(clear.left / CELL); col < Math.ceil(clear.right / CELL) && col < cols; col++)
                if (row >= 0 && col >= 0) crown[row * cols + col] = 0;
        // and nothing beyond the right edge of the screen, where the picture is cropped and the names would not be seen
        for (let row = 0; row < rows; row++)
            for (let col = Math.ceil(clear.visible / CELL); col < cols; col++) crown[row * cols + col] = 0;
    }
    return {
        kind: "banner",
        look: "outlined", // the canopy's own dark greens
        bounds: BANNER_FRAME,
        masks: { cols, rows, crown, trunk: new Uint8Array(cols * rows) },
        background,
        wordColor,
        clear,
    };
}

/** Screen widths (in pixels) to keep the banner's middle clear for. */
export const BANNER_SCREENS = [1280, 1366, 1440, 1536, 1920, 2560];
export const DEFAULT_BANNER_SCREEN = 1920;

/**
 * Where the header of a profile page covers a background image, from WikiTree's own style sheet and a profile page that has one. The
 * image is laid from the top left of the page at its own size. The header is a white card (with a 3 pixel border) in a section with 60
 * pixels of the image above and below it, and about 148 pixels tall: so it covers from 60 down to about 208 pixels. The card is centred
 * in a column whose width depends on the screen (it is Bootstrap's container less 16 pixels): 1,304 pixels on a screen 1,400 or more
 * wide, 1,124 from 1,200, 944 from 992, 704 from 768. A few pixels of room are kept each side for the border.
 */
export const PROFILE_HEADER = { top: 54, bottom: 216, room: 8 };
export const profileCardWidth = (screenWidth) =>
    screenWidth >= 1400
        ? 1304
        : screenWidth >= 1200
          ? 1124
          : screenWidth >= 992
            ? 944
            : screenWidth >= 768
              ? 704
              : Math.max(200, screenWidth - 32);

/**
 * The box to keep clear in the banner, as { left, right, top, bottom, visible } in the frame's units, so that no name is hidden under the
 * header of a profile page seen on a screen `screenWidth` pixels wide. The names go in the strip above it, the strip below it, and the
 * parts of the band to either side of it, and only as far right as the screen is wide (`visible`), as the rest of the picture is cropped.
 */
export function bannerClearZone(screenWidth = DEFAULT_BANNER_SCREEN) {
    const perUnit = BANNER_PIXELS.width / BANNER_FRAME.w; // image pixels to one unit of the frame
    const card = profileCardWidth(screenWidth);
    return {
        left: Math.max(0, (screenWidth - card) / 2 - PROFILE_HEADER.room) / perUnit,
        right: Math.min(BANNER_PIXELS.width, (screenWidth + card) / 2 + PROFILE_HEADER.room) / perUnit,
        top: PROFILE_HEADER.top / perUnit,
        bottom: PROFILE_HEADER.bottom / perUnit,
        // the picture is cropped at the right edge of the screen, so nothing to the right of that is seen
        visible: Math.min(BANNER_PIXELS.width, screenWidth) / perUnit,
    };
}

/** The middle of a mask, in cells. */
function centroid(mask, cols) {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < mask.length; i++) {
        if (mask[i]) {
            sx += i % cols;
            sy += Math.floor(i / cols);
            n++;
        }
    }
    return n ? { col: sx / n, row: sy / n } : { col: 0, row: 0 };
}

// ---------------------------------------------------------------------------------------------
// The layout
// ---------------------------------------------------------------------------------------------

/** The most surnames laid out, and how many in a row may fail to fit before the rest are given up on. */
export const MAX_WORDS = 1500;
const MAX_MISSES = 15;
/** The rescue pass for names that found no room: it starts no bigger than RESCUE_START, may go as small as RESCUE_MIN_FONT, and gives up after this many in a row. */
const RESCUE_START = 9;
const RESCUE_MIN_FONT = 6;
/** The space left round a name placed in the rescue pass, in cells (a pixel): as close as in a word cloud made in WordArt, so that more of the names fit. */
const RESCUE_GAP = 0.5;
/** Names smaller than this take up their whole box, as there is nothing smaller to go in the gaps of their letters. */
const INK_MIN_FONT = 14;
const MAX_RESCUE_MISSES = 150;

export const MAX_FONT = 118;
export const MIN_FONT = 10;

/**
 * How the picture looks. "Shaded" is the oak with gradients, a shadow under the leaves, bark, and roots in a patch of
 * ground, and words spaced with a little air round them. "Flat two-tone" is the crisp, silhouette style of word art: solid
 * colours, nothing shaded, and words packed tight, with many more small ones filling the gaps. "Outlined" is the cartoon
 * look of clip art: puffy clusters of leaves and a trunk with dark outlines, and the words packed fairly tight. `gapCells` is the gap
 * left round a word (in layout cells), `minFont` the smallest a word may become, `shrink` how much a word that does not
 * fit is made smaller each try, and fillLimit, fillMisses and fillSize how the small repeats that fill the gaps go.
 */
export const LOOKS = [
    {
        id: "shaded",
        name: "Shaded",
        gapCells: 0.8,
        minFont: MIN_FONT,
        shrink: 0.88,
        fillLimit: 700,
        fillMisses: 25,
        fillSize: [MIN_FONT + 3, MIN_FONT + 12],
    },
    {
        id: "flat",
        name: "Flat two-tone",
        gapCells: 0.5,
        minFont: 7,
        shrink: 0.93,
        fillLimit: 2200,
        fillMisses: 80,
        fillSize: [8, 17],
    },
    {
        id: "outlined",
        name: "Outlined",
        gapCells: 0.5,
        minFont: 8,
        shrink: 0.92,
        fillLimit: 1500,
        fillMisses: 55,
        fillSize: [9, 18],
    },
];

export const lookById = (id) => LOOKS.find((l) => l.id === id) || LOOKS[0];

/** A font size for each count: the most common name is MAX_FONT, the least common near MIN_FONT, eased so the middle is not tiny. */
export function fontSizeFor(count, minCount, maxCount, maxFont = MAX_FONT, minFont = 14) {
    if (maxCount <= minCount) return Math.round((maxFont + minFont) / 2);
    const t = (count - minCount) / (maxCount - minCount);
    return Math.round(minFont + (maxFont - minFont) * Math.pow(t, 0.62));
}

/**
 * The angle, in degrees, to turn a word: clockwise is positive, and never past upright, so nothing is upside down. The
 * first few and the biggest words stay (nearly) level to be easy to read; the rest are level, upright, or at any angle.
 */
export function chooseAngle(random, index, size) {
    if (index === 0) return 0;
    if (index < 3 || size >= 80) return (random() - 0.5) * 24;
    const r = random();
    if (r < 0.38) return 0;
    if (r < 0.5) return random() < 0.5 ? -90 : 90;
    return (random() - 0.5) * 150; // anywhere from -75 to 75
}

/**
 * The cells (as [columns across, rows down] from the cell holding the word's middle) that a w x h box turned by `angle`
 * degrees covers, with `pad` added all round. A cell counts when its middle is inside the box.
 */
export function boxOffsets(w, h, angle, pad) {
    const radians = (angle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const halfW = w / 2 + pad;
    const halfH = h / 2 + pad;
    const reach = Math.ceil(Math.hypot(halfW, halfH) / CELL);
    const cells = [];
    for (let dr = -reach; dr <= reach; dr++) {
        for (let dc = -reach; dc <= reach; dc++) {
            const x = dc * CELL;
            const y = dr * CELL;
            // the cell's middle, as seen from the turned box
            if (Math.abs(x * cos + y * sin) <= halfW && Math.abs(-x * sin + y * cos) <= halfH) cells.push([dc, dr]);
        }
    }
    return cells;
}

/** The grid cells a placed word covers (for checking that words stay inside the tree and apart from each other). */
export function wordCells(item) {
    const col = Math.round(item.x / CELL - 0.5);
    const row = Math.round(item.y / CELL - 0.5);
    return boxOffsets(item.w, item.h, item.angle, CELL * 0.5).map(([dc, dr]) => [col + dc, row + dr]);
}

/**
 * Place words inside the tree. Words are tried largest first, each spiralling out from the middle of its part of the tree
 * (the crown or the trunk) until it finds a spot where its turned box is wholly inside that part and clear of every other
 * word. A word that finds no room is made smaller until it fits or reaches the smallest size, then dropped.
 *
 * words:   [{ text, count }], most common first
 * measure: (text, fontSize) => width in logical pixels
 * masks:   from buildMasks(tree), or made from a picture (see name_cloud_image.js)
 * look:    "shaded" or "flat" (see LOOKS): how tightly the words are packed and how small they may become
 * fonts:    { maxFont, minFont } for the biggest and the rarest names, where the shape is not as tall as the tree (the banner)
 * ink:      (text, size, angle, pad) => the cells the letters themselves cover, as boxOffsets gives for a box (see inkOffsets in
 *           name_cloud_draw.js). Where given, a placed name takes up only its letters' room, so smaller names can go in the
 *           middles of its O, D and so on. Without it a name takes up its whole box.
 * Returns [{ text, count, region: "crown" | "trunk", x, y, size, angle, w, h, rank }] where x, y is the middle of the
 * word, angle its turn in degrees, and w, h the size of its box before turning.
 */
export function layoutWords({
    words,
    measure,
    random = Math.random,
    fillGaps = true,
    masks = buildMasks(),
    look = "shaded",
    fonts = {},
    ink = null,
}) {
    const tune = lookById(look);
    const { cols, rows } = masks;
    const regions = {
        crown: { mask: masks.crown, ...centroid(masks.crown, cols), stretchX: 1.5, stretchY: 1 },
        trunk: { mask: masks.trunk, ...centroid(masks.trunk, cols), stretchX: 1.0, stretchY: 1.3 },
    };
    // a shape made from a picture has no trunk: there is nothing to try there
    Object.values(regions).forEach((region) => (region.empty = !region.mask.includes(1)));
    const taken = new Uint8Array(cols * rows);
    const placed = [];
    const reachAcross = Math.hypot(cols, rows) * CELL; // the longest a name can be and still fit, turned to the slant

    /** Whether a word whose middle is the cell (col, row) fits: every cell it covers is in the region and free. */
    const fits = (region, col, row, cover) => {
        const mask = region.mask;
        for (let i = 0; i < cover.length; i++) {
            const c = col + cover[i][0];
            const r = row + cover[i][1];
            if (c < 0 || r < 0 || c >= cols || r >= rows) return false;
            const at = r * cols + c;
            if (!mask[at] || taken[at]) return false;
        }
        return true;
    };

    const occupy = (col, row, cover) => {
        cover.forEach(([dc, dr]) => {
            const c = col + dc;
            const r = row + dr;
            if (c >= 0 && r >= 0 && c < cols && r < rows) taken[r * cols + c] = 1;
        });
    };

    /** Spiral out from the region's middle; returns the cell for the word's middle, or null. */
    const findSpot = (region, cover) => {
        const maxIterations = 9000;
        let theta = random() * Math.PI * 2;
        let r = 0;
        for (let i = 0; i < maxIterations; i++) {
            const col = Math.round(region.col + r * Math.cos(theta) * region.stretchX);
            const row = Math.round(region.row + r * Math.sin(theta) * region.stretchY);
            if (fits(region, col, row, cover)) return { col, row };
            theta += (1.6 * STEP) / Math.max(r, 3 * STEP);
            r += ((3 * STEP) / (Math.PI * 2)) * ((1.6 * STEP) / Math.max(r, 3 * STEP));
            if (r > cols) break;
        }
        return null;
    };

    /**
     * For the small words that fill the gaps: try free cells picked from anywhere in the region. A gap is found wherever it
     * is, and when there are none left this gives up quickly, where spiralling out from the middle would search everything.
     */
    const findSpotInGaps = (region, cover) => {
        const pool = region.pool;
        for (let tries = 0; tries < 160 && pool.length; tries++) {
            const at = Math.floor(random() * pool.length);
            const cell = pool[at];
            if (taken[cell]) {
                pool[at] = pool[pool.length - 1]; // no longer free
                pool.pop();
                continue;
            }
            const col = cell % cols;
            const row = (cell - col) / cols;
            if (fits(region, col, row, cover)) return { col, row };
        }
        return null;
    };

    const place = (
        word,
        size,
        regionName,
        angle,
        rank,
        inGaps = false,
        smallest = tune.minFont,
        gap = tune.gapCells
    ) => {
        const region = regions[regionName];
        if (region.empty) return null;
        let fontSize = size;
        while (fontSize >= smallest) {
            const w = measure(word.text, fontSize);
            if (w > reachAcross) {
                // longer than the shape is across, at any angle: smaller type is the only hope
                fontSize = Math.floor(fontSize * tune.shrink);
                continue;
            }
            const h = fontSize * CAP_HEIGHT;
            const cover = boxOffsets(w, h, angle, CELL * 0.5);
            const spot = inGaps ? findSpotInGaps(region, cover) : findSpot(region, cover);
            if (spot) {
                // a gap of one more cell round the word keeps the next one from touching it
                const inkCells = ink && fontSize >= INK_MIN_FONT ? ink(word.text, fontSize, angle, CELL * gap) : null;
                occupy(spot.col, spot.row, inkCells || boxOffsets(w, h, angle, CELL * gap));
                const item = {
                    text: word.text,
                    count: word.count,
                    region: regionName,
                    x: (spot.col + 0.5) * CELL,
                    y: (spot.row + 0.5) * CELL,
                    size: fontSize,
                    angle,
                    w,
                    h,
                    rank,
                };
                placed.push(item);
                return item;
            }
            fontSize = Math.floor(fontSize * tune.shrink);
        }
        return null;
    };

    if (!words.length) return placed;
    const maxCount = words[0].count;
    const minCount = words[words.length - 1].count;

    // Pass one: every surname once, sized by how common it is. Every fifth name from the fourth on goes in the trunk, so
    // the trunk carries some of the larger names too rather than only the leftovers.
    // A big CC7 can have thousands of surnames, most of them one person each. Only the first MAX_WORDS are tried, and
    // trying stops after a run of names that find no room, since the rarer ones that follow would not fit either.
    let misses = 0;
    for (let index = 0; index < Math.min(words.length, MAX_WORDS) && misses < MAX_MISSES; index++) {
        const word = words[index];
        const size = fontSizeFor(word.count, minCount, maxCount, fonts.maxFont, fonts.minFont);
        const regionName = index >= 3 && index % 5 === 4 ? "trunk" : "crown";
        const angle = chooseAngle(random, index, size);
        // if one part of the tree has no room for it, the other may
        const done =
            place(word, size, regionName, angle, index) ||
            place(word, size, regionName === "crown" ? "trunk" : "crown", angle, index);
        misses = done ? 0 : misses + 1;
    }

    // The cells still free, for the passes below to try (see findSpotInGaps)
    Object.values(regions).forEach((region) => {
        region.pool = [];
        for (let cell = 0; cell < region.mask.length; cell++)
            if (region.mask[cell] && !taken[cell]) region.pool.push(cell);
    });

    // Rescue: pass one gives up after a run of names that find no room, and a name may simply not have fitted where the
    // spiral looked. Every name left over gets a second try in the gaps, at any size down to a very small one, so that a
    // surname is left out only when there is truly no room for it.
    const placedWords = new Set(placed.map((item) => item.text));
    let rescueMisses = 0;
    for (let index = 0; index < Math.min(words.length, MAX_WORDS) && rescueMisses < MAX_RESCUE_MISSES; index++) {
        const word = words[index];
        if (placedWords.has(word.text)) continue;
        const size = Math.min(fontSizeFor(word.count, minCount, maxCount, fonts.maxFont, fonts.minFont), RESCUE_START);
        const regionName = random() < 0.8 ? "crown" : "trunk";
        const angle = chooseAngle(random, 99, size);
        const done =
            place(word, size, regionName, angle, index, true, RESCUE_MIN_FONT, Math.min(RESCUE_GAP, tune.gapCells)) ||
            place(
                word,
                size,
                regionName === "crown" ? "trunk" : "crown",
                angle,
                index,
                true,
                RESCUE_MIN_FONT,
                Math.min(RESCUE_GAP, tune.gapCells)
            );
        rescueMisses = done ? 0 : rescueMisses + 1;
        if (done) placedWords.add(word.text);
    }

    // Pass two: if the member wants the tree filled, repeat the rarer names at small sizes until nothing more fits.
    if (fillGaps) {
        let missed = 0;
        let i = 0;
        const repeatable = Math.min(words.length, Math.max(8, Math.ceil(words.length * 0.6)));
        const limit = tune.fillLimit;
        while (missed < tune.fillMisses && i < limit) {
            // the repeats are the rarer names, the rarest first: the common ones are big already and are not repeated
            const index = words.length - 1 - (i % repeatable);
            const word = words[index];
            const size = Math.round(tune.fillSize[0] + random() * (tune.fillSize[1] - tune.fillSize[0]));
            const regionName = random() < 0.8 ? "crown" : "trunk";
            const angle = chooseAngle(random, 99, size);
            const item = place(word, size, regionName, angle, index, true);
            if (!item) {
                const other = place(word, size, regionName === "crown" ? "trunk" : "crown", angle, index, true);
                missed = other ? 0 : missed + 1;
            } else {
                missed = 0;
            }
            i++;
        }
    }
    return placed;
}

/** The sizes tried (as a share of the usual) when the names are to fill a shape: bigger ones if there is room, smaller if not. */
const FILL_SCALES = [0.25, 0.35, 0.5, 0.7, 1, 1.3, 1.65, 2.05, 2.5];
/** Where to start in FILL_SCALES: the more names there are, the smaller they have to be, so a long list starts smaller. */
const fillStart = (count) => (count > 600 ? 2 : count > 250 ? 3 : 4);

/**
 * layoutWords, but with the names as big as will still let every one of them fit, so that they fill the shape (a photograph,
 * say) and do not huddle in the middle of it, and not so big that the rarer ones are crowded out. A size is tried (the usual
 * one for a short list, smaller for a long one). If every name (or nearly) fits, bigger ones are tried and the biggest that
 * still fits is kept; if not, smaller ones are tried until they do (or, failing that, the size that places the most). Takes
 * what layoutWords takes, but `makeRandom()` in place of `random`: it gives a fresh random function (a seeded one, say) for
 * each try, so that every try is the same layout but for the size.
 */
export function layoutToFill({ makeRandom, fonts = {}, ...rest }) {
    const need = Math.ceil(rest.words.length * 0.97);
    const distinct = (items) => new Set(items.map((item) => item.text)).size;
    const run = (scale) =>
        layoutWords({
            ...rest,
            random: makeRandom(),
            fonts: {
                maxFont: Math.round((fonts.maxFont || MAX_FONT) * scale),
                minFont: Math.max(6, Math.round((fonts.minFont || 14) * scale)),
            },
        });
    const start = fillStart(rest.words.length);
    let best = run(FILL_SCALES[start]);
    let bestCount = distinct(best);
    if (bestCount >= need) {
        for (let at = start + 1; at < FILL_SCALES.length; at++) {
            const items = run(FILL_SCALES[at]);
            if (distinct(items) < need) break; // too big: keep the last size that fitted
            best = items;
        }
        return best;
    }
    for (let at = start - 1; at >= 0; at--) {
        const items = run(FILL_SCALES[at]);
        const count = distinct(items);
        if (count > bestCount) {
            best = items;
            bestCount = count;
        }
        if (count >= need) break;
    }
    return best;
}

// ---------------------------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------------------------

export function hslToHex(h, s, l) {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const channel = (n) => {
        const k = (n + h / 30) % 12;
        const value = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(255 * value)
            .toString(16)
            .padStart(2, "0");
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (!d) return [0, 0, l * 100];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return [h, s * 100, l * 100];
}

export const COLORS = {
    trunkLight: "#f1e4cd",
    trunkDark: "#cdb48f",
    trunkInner: "#6e4a1e", // the limbs as they show through the leaves
    bark: "#5b3a14", // lines of bark
    groundCentre: "#cfdcb6",
    groundEdge: "#cfdcb6",
    crownShadow: "#2f5d34",
    outline: "#27481f", // the outlined look: the line round each puff of leaves
    trunkOutline: "#4a2e1c",
    crownOutlined: ["#d6ecb8", "#bfe09a"], // light and mid green of a puff of leaves
    trunkOutlined: "#e8c3a6",
    crownWordsOutlined: ["#1d5a1a", "#24661f", "#2c7226", "#1a4f18", "#2f7a2a"],
    trunkWordsOutlined: ["#5d3309", "#6b3a0c", "#4a2a08", "#7a4510"],
    crownFlat: "#d4ecd4", // the flat look: one green for the crown and one tan for the trunk
    trunkFlat: "#e9dbc2",
    crownWords: ["#1f8f2b", "#2ba03a", "#3aaa49", "#52b85a", "#1a7a26", "#6cc274"],
    trunkWords: ["#7a4510", "#8b5a1c", "#6b3a0c", "#9a6a2a", "#5d3309"],
};

/**
 * The colours to choose from for the leaves and the words in them. Each moves the greens over to a range of hues (range: [from, to], in
 * degrees: each clump of leaves, and each of the word colours, gets a hue from along it, so autumn runs from red through orange to gold)
 * and makes them more or less vivid (sat, as a share: 0 is grey). The usual greens have no range. Words are kept at least minLight (out of
 * 100) light, since dark orange and gold look brown. The trunk stays brown unless trunkSat is given (grey: 0).
 */
export const PALETTES = [
    { id: "spring", name: "Spring greens (the usual)", range: null, sat: 1 },
    { id: "autumn", name: "Autumn: red, orange and gold", range: [4, 46], sat: 1.45, minLight: 38 },
    { id: "gold", name: "Gold", range: [38, 56], sat: 1.4, minLight: 38 },
    { id: "blossom", name: "Blossom: pinks and reds", range: [318, 352], sat: 1.15, minLight: 36 },
    { id: "blue", name: "Blue", range: [196, 232], sat: 1.1, minLight: 0 },
    { id: "grey", name: "Greys", range: null, sat: 0, trunkSat: 0 },
];
export const paletteById = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];
let palette = PALETTES[0];
const BASE_COLORS = JSON.parse(JSON.stringify(COLORS));
/** The hue `along` (0 to 1) the way through the palette's range, or the green's own hue for the usual greens. */
const paletteHueAt = (along, usual) =>
    palette.range ? palette.range[0] + clamp(along, 0, 1) * (palette.range[1] - palette.range[0]) : usual;
/** A clump of leaves has a hue from 100 to 140 degrees, and takes the place along the range that is its place in that. */
const paletteHue = (hue) => paletteHueAt((hue - 100) / 40, hue);

/** Choose the colours for the leaves and words (the oak, the flat and outlined looks, and the banner's canopy words). */
export function setPalette(id) {
    palette = paletteById(id);
    const turn = (hex, along, { words = false } = {}) => {
        const [h, s, l] = hexToHsl(hex);
        const light = words ? Math.max(l, palette.minLight || 0) : l;
        return hslToHex(paletteHueAt(along, h), clamp(s * palette.sat, 0, 100), light);
    };
    const trunk = (hex) => {
        if (palette.trunkSat === undefined) return hex;
        const [h, s, l] = hexToHsl(hex);
        return hslToHex(h, clamp(s * palette.trunkSat, 0, 100), l);
    };
    Object.keys(BASE_COLORS).forEach((key) => {
        const base = BASE_COLORS[key];
        if (!palette.range && palette.sat === 1 && palette.trunkSat === undefined) {
            COLORS[key] = JSON.parse(JSON.stringify(base)); // the usual colours exactly as they were
            return;
        }
        const isWords = /Words/.test(key);
        if (/^(crown|outline|ground)/.test(key)) {
            // a list of colours is spread along the range; a single colour is from the middle of it
            COLORS[key] = Array.isArray(base)
                ? base.map((hex, i) => turn(hex, base.length > 1 ? i / (base.length - 1) : 0.5, { words: isWords }))
                : turn(base, 0.5);
        } else if (/^(trunk|bark)/.test(key)) {
            COLORS[key] = Array.isArray(base) ? base.map(trunk) : trunk(base);
        } else COLORS[key] = base;
    });
}

/** How strongly a picture used as the shape shows behind the words. */
export const BACKDROP_OPACITY = 0.22;

/** How strongly the bark lines, the shadow under the leaves, and the ground patch show. */
export const BARK_OPACITY = 0.3;
export const CROWN_SHADOW_OPACITY = 0.28;
export const CROWN_SHADOW_OFFSET = [6, 13];
export const GROUND_OPACITY = 0.85;

/** How strongly the limbs show through the leaves. */
export const INNER_BRANCH_OPACITY = 0.2;

/** The two greens of a clump of leaves: lit at its upper left, shadowed towards the lower right. */
export function crownColors(lobe) {
    const lift = lobe.light * 6;
    return {
        lit: hslToHex(paletteHue(lobe.hue), 54 * palette.sat, 94 - lift * 0.5),
        shade: hslToHex(paletteHue(lobe.hue + 6), 48 * palette.sat, 74 - lift),
    };
}

/** Where on a clump the light falls, and how far the shading spreads, as fractions of its radius. */
export const LIGHT = { dx: -0.32, dy: -0.38, spread: 1.2 };

/**
 * The colour of a placed word: one of the greens (or browns on the trunk), made lighter towards the upper left of the tree and
 * darker towards the lower right, the way the clumps are shaded (not in the flat look). A word with its own `color` keeps it.
 */
export function colorFor(item, look = "shaded") {
    // a word in a shape made from a picture has the colour of the picture under it
    if (item.color) return item.color;
    const outlined = look === "outlined";
    const list =
        item.region === "trunk"
            ? outlined
                ? COLORS.trunkWordsOutlined
                : COLORS.trunkWords
            : outlined
              ? COLORS.crownWordsOutlined
              : COLORS.crownWords;
    const picked = list[(item.rank * 7 + item.text.length) % list.length];
    // the flat and outlined looks are plain tones, so the words are not made lighter or darker by where they are
    if (look === "flat" || outlined) return picked;
    const [h, s, l] = hexToHsl(picked);
    const toward = (item.x / WIDTH - 0.5) * 8 + (item.y / HEIGHT - 0.4) * 12; // positive towards the lower right
    return hslToHex(h, s, clamp(l - toward, 16, 58));
}

/**
 * The note about the names that found no room: " 1 rarer surname did not fit: BOSWELL." for a few, and " 30 rarer surnames did
 * not fit." for more than `listed`, where the page offers the whole list (see unseenRows). "" when none were left out.
 */
export function unseenNote(names, noun, nouns, listed = 3) {
    if (!names.length) return "";
    const count = `${names.length.toLocaleString()} rarer ${names.length === 1 ? noun : nouns} did not fit`;
    return names.length > listed ? ` ${count}.` : ` ${count}: ${names.join(", ")}.`;
}

/** The list of names that did not fit, most common first: [{ text, count }], at most `limit`, and how many were left off the end. */
export function unseenRows(words, left, limit = 500) {
    const out = new Set(left);
    const rows = words.filter((w) => out.has(w.text)).map((w) => ({ text: w.text, count: w.count }));
    return { rows: rows.slice(0, limit), more: Math.max(0, rows.length - limit) };
}
