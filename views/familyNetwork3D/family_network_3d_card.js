/*
 * 3D Family Network: the card with the details of the person chosen. It follows the WikiTree style guide
 * (https://www.wikitree.com/css/guide/): the avatar, gender background and button classes are WikiTree's own.
 */

import { dateText, displayName, parentsOf } from "./family_network_3d_data.js";

const WIKITREE = "https://www.wikitree.com";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_WORDS = { guess: "about", before: "before", after: "after" }; // for WikiTree's date statuses
const RESEARCH_STATUSES = {
    10: "Unfinished",
    20: "Help Requested",
    30: "Sources to Review",
    40: "Silver Standard",
    50: "Gold Standard Candidate",
    60: "Gold Standard",
};
// The headings of the sources, in the languages of WikiTree, and the others that end a biography.
const SOURCES =
    /^(sources?|references?|références|footnotes|endnotes|citations|bibliograph|quellen|einzelnachweise|bronnen|voetnoten|fonti|fuentes|referencias|fontes|referências|källor|kilder|lähteet|źródła)/i;
const AFTER_BIO = /^((research )?notes?$|see also|acknowledge?ments?)/i;
const MAX_BIO = 1500; // letters
const NUMBERS_AT_ONCE = 500; // someone can be an ancestor many thousands of times over
const MAX_RELATIVES = 8; // of each kind
const MAX_CATEGORIES = 6;
const MAX_TESTS = 5;
// The numbers a test has at the companies and sites where it can be compared, by their names in the API.
const KITS = {
    gedmatch: "GEDmatch",
    ftdna: "Family Tree DNA",
    mitoydna: "mitoYDNA",
    yourDNAportal: "YourDNAportal",
};
const MAX_STICKERS = 4; // those after these are shown by a button, like the categories

/** Makes an element. Everything that comes from WikiTree is added as text, never as HTML. */
function make(tag, className, ...content) {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...content);
    return element;
}

function makeLink(href, className, ...content) {
    return Object.assign(make("a", className, ...content), { href, target: "_blank", rel: "noopener" });
}

export function makeButton(className, text, title, onClick) {
    const button = Object.assign(make("button", className, text), { type: "button", title });
    button.addEventListener("click", onClick);
    return button;
}

const wikiPage = (name) => `${WIKITREE}/wiki/${encodeURIComponent(name)}`;

/** "1835-11-30" as "30 Nov 1835", with "about", "before" or "after" if its status says so. */
function niceDate(date, status) {
    const [year, month, day] = dateText(date).split("-");
    if (!year) return "";
    return [DATE_WORDS[status], day && Number(day), month && MONTHS[month - 1], year].filter(Boolean).join(" ");
}

/** "1835–1910", with a gap for what isn't known. */
export function lifespan({ BirthDate, DeathDate }) {
    const [born, died] = [BirthDate, DeathDate].map((date) => dateText(date).slice(0, 4));
    return born || died ? `${born}–${died}` : "";
}

/** The age at death, or "" unless both dates are complete and certain. */
function age({ BirthDate, DeathDate }, status) {
    const [born, died] = [BirthDate, DeathDate].map((date) => dateText(date).split("-").map(Number));
    if (born.length < 3 || died.length < 3 || DATE_WORDS[status.BirthDate] || DATE_WORDS[status.DeathDate]) return "";
    const hadBirthday = died[1] > born[1] || (died[1] === born[1] && died[2] >= born[2]);
    const years = died[0] - born[0] - (hadBirthday ? 0 : 1);
    return years > 0 ? `aged ${years}` : "";
}

/** What to say about a parent and child: whether it's by blood, and how sure that is. */
function parentNote(child, parent) {
    const parents = parentsOf(child);
    const found = parents.find((p) => p.id === parent.Id);
    if (!found) return "";
    if (!found.biological) return "Non-biological";
    const notes = [
        parents.some((p) => !p.biological) && "Biological",
        found.status === 10 && "Uncertain",
        found.status === 30 && "Confirmed with DNA",
    ];
    return notes.filter(Boolean).join(", ");
}

/** WikiTree's names for the genders, in the classes for backgrounds and avatars. */
export function genderOf({ Gender }) {
    if (Gender === "Male") return { background: "male", avatar: "m", icon: "male" };
    if (Gender === "Female") return { background: "female", avatar: "f", icon: "female" };
    return { background: "no-gender", avatar: "u", icon: "no-gender" };
}

const textOf = (element) => element.textContent.replace(/\s+/g, " ").trim();

/** The full form of an address in someone's biography, or "" if it isn't a web address. */
function webAddress(address) {
    try {
        const url = new URL(address, WIKITREE);
        return /^https?:$/.test(url.protocol) ? url.href : "";
    } catch {
        return "";
    }
}

/** The same, but only if it leads to WikiTree: the pictures and links of stickers go nowhere else. */
function wikiTreeUrl(address) {
    const url = webAddress(address);
    return url.startsWith(`${WIKITREE}/`) ? url : "";
}

/** The items of a list and of the lists inside it, each without the lists inside itself. */
function listItems(list) {
    return [...list.querySelectorAll("li, dt, dd")].map((item) => {
        const own = item.cloneNode(true);
        for (const inner of own.querySelectorAll("ul, ol, dl")) inner.remove();
        return own;
    });
}

/** The text of an element in pieces, some of them links. Only web addresses are kept, so a link can't run anything. */
function piecesOf(element) {
    const pieces = [];
    const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) pieces.push({ text: node.data.replace(/\s+/g, " "), link: "" });
        else if (node.nodeName !== "A") node.childNodes.forEach(walk);
        else if (!node.getAttribute("href")?.startsWith("#")) {
            pieces.push({ text: textOf(node), link: webAddress(node.getAttribute("href")) });
        }
    };
    walk(element);
    if (pieces.length) pieces[0].text = pieces[0].text.replace(/^[\s↑]+/, ""); // the arrow of a footnote
    return pieces.filter((piece) => piece.text);
}

/** The footnotes, wherever they are, and what is listed or written under the headings of the sources. */
function readSources(body) {
    const sources = [];
    let level = 0; // of the heading of the sources, while inside them
    for (const element of body.children) {
        if (/^H[1-6]$/.test(element.tagName)) {
            const own = Number(element.tagName[1]);
            if (SOURCES.test(textOf(element))) level = level || own;
            else if (own <= level) level = 0;
            continue;
        }
        const lists = level ? [element] : element.matches("ol.references") ? [element] : [];
        const found = lists.flatMap(listItems);
        // "See also:" and the like only introduce a list.
        if (level && element.matches("p, blockquote, pre") && !/:$/.test(textOf(element))) found.push(element);
        for (const item of found) {
            const pieces = piecesOf(item);
            if (pieces.some((piece) => piece.text.trim())) sources.push(pieces);
        }
    }
    return sources;
}

/**
 * Takes what the card shows out of the HTML of a biography, as plain text and addresses.
 * @returns {{statement: string, paragraphs: {text: string, isHeading: ?boolean}[], stickers: {text: string, picture: string, link: string}[],
 *   sources: {text: string, link: string}[][]}}
 */
export function readBiography(html) {
    // A document made this way runs no scripts and loads no pictures.
    const { body } = new DOMParser().parseFromString(html || "", "text/html");
    for (const extra of body.querySelectorAll("#toc, sup, script, style")) extra.remove();
    for (const lineBreak of body.querySelectorAll("br")) lineBreak.replaceWith("\n");

    const stickers = [];
    for (const box of body.querySelectorAll("body > div")) {
        const picture = box.querySelector("img");
        const isProject = box.classList.contains("projectbox");
        // Stickers have no class of their own: they are small boxes on the right with a small picture.
        const isSticker =
            /float:\s*right/.test(box.getAttribute("style") || "") && picture?.getAttribute("width") <= 75;
        if (!picture || !(isProject || isSticker)) continue;
        // The first line of a project's box says what it's about; the others are how to join it.
        const lines = box.textContent.trim().split("\n");
        const text = isProject ? lines.map((line) => line.trim()).find((line) => line.length > 3) || "" : textOf(box);
        if (!text || text.length > 250) continue;
        stickers.push({
            text: text.replace(/\s+/g, " "),
            picture: wikiTreeUrl(picture.getAttribute("src")),
            link: wikiTreeUrl(picture.closest("a")?.getAttribute("href") || ""),
        });
    }

    // Everything from the biography's heading (or, without one, the top) to the sources, whatever other headings there are.
    const start = body.querySelector("h2#Biography");
    const paragraphs = [];
    let statement = "";
    let length = 0;
    let heading = "";
    const add = (text) => {
        if (!text || length >= MAX_BIO) return;
        if (heading) paragraphs.push({ text: heading, isHeading: true });
        heading = "";
        const cut = length + text.length > MAX_BIO;
        paragraphs.push({ text: cut ? `${text.slice(0, MAX_BIO - length).replace(/\s+\S*$/, "")}…` : text });
        length += text.length;
    };
    for (let next = start ? start.nextElementSibling : body.firstElementChild; next; next = next.nextElementSibling) {
        if (/^H[1-6]$/.test(next.tagName)) {
            heading = textOf(next);
            if (SOURCES.test(heading) || AFTER_BIO.test(heading)) break;
        }
        // A notability statement: a sentence or two on what the person is known for.
        if (!statement && next.matches("div.row")) statement = textOf(next);
        if (next.matches("p, blockquote, pre")) add(textOf(next));
        if (next.matches("ul, ol, dl")) {
            for (const item of listItems(next)) add(textOf(item));
        }
    }
    return { statement, paragraphs, stickers, sources: readSources(body) };
}

/** On a phone, only the head of the card is shown until this button is pressed. It stays open for the next person. */
function moreOfCard(card) {
    const button = makeButton("fn3d-card-more-btn", "", "Show or hide the rest of the card", () => {
        card.classList.toggle("fn3d-card-open");
        show();
    });
    const show = () => {
        const on = card.classList.contains("fn3d-card-open");
        button.textContent = on ? "Less ▾" : "More ▴";
        button.ariaExpanded = String(on);
    };
    show();
    return button;
}

/**
 * Fills the card. The details arrive later, from their own request; what is known already is shown at once.
 * @param {HTMLElement} card
 * @param {object} profile
 * @param {object} family the parents, siblings, spouses and children in the graph: [{index, profile}]
 * @param {{group: ?{label: string, colour: string}, numbers: ?{numbers: string[], total: number}, relationship: string,
 *   degrees: string, photosOnly: boolean}} facts
 * @param {NetworkData} data
 * @param {{close: () => void, centre: () => void, go: (index: number) => void, connect: () => void,
 *   showTest: (test: object) => Promise<void>}} actions
 * @returns {(photosOnly: boolean) => void} to change whether a picture that isn't a photo is left out
 */
export function fillCard(card, profile, family, { group, numbers, relationship, degrees, photosOnly }, data, actions) {
    const gender = genderOf(profile);
    const avatar = make("figure", `person--avatar avatar--75 person--${gender.avatar}`);
    let picture = null; // once it's known
    const showPicture = async () => {
        const isPhoto = picture?.url && photosOnly && (await data.isPhoto(profile, picture).catch(() => false));
        // The switch may have been changed while WikiTree was asked.
        const isShown = picture?.url && (isPhoto || !photosOnly);
        const url = isShown ? encodeURI(picture.url) : `/images/icons/${gender.icon}.gif`;
        avatar.style.backgroundImage = `url("${WIKITREE}${url}")`;
    };
    showPicture();
    const nickname = make("div", "fn3d-card-nickname");
    const years = make("div", "fn3d-card-years");
    const research = make("span", "");
    const showHead = ({ Nicknames, ResearchStatus, DataStatus }) => {
        nickname.textContent = Nicknames ? `“${Nicknames}”` : "";
        years.textContent = [lifespan(profile), age(profile, DataStatus || {})].filter(Boolean).join(", ");
        const status = RESEARCH_STATUSES[ResearchStatus];
        const badge =
            status && makeLink(wikiPage("Help:Research_Status"), `fn3d-status fn3d-status-${ResearchStatus}`, status);
        if (badge) badge.title = "Research Status";
        research.replaceChildren(...(badge ? [badge] : []));
    };
    showHead(profile);
    const close = makeButton("fn3d-card-close", "×", "Close", actions.close);
    close.ariaLabel = "Close";
    const head = make(
        "div",
        `fn3d-card-head background--gender-${gender.background}`,
        avatar,
        make(
            "div",
            "",
            make("h3", "", displayName(profile)),
            nickname,
            years,
            make("div", "", profile.Name && makeLink(wikiPage(profile.Name), "", profile.Name), " ", research),
            relationship && make("div", "fn3d-card-relationship", relationship),
            degrees && make("div", "fn3d-card-relationship", degrees)
        ),
        close
    );

    const events = make("dl", "");
    const showEvents = (status) => {
        events.replaceChildren();
        for (const [label, field] of [
            ["Born", "Birth"],
            ["Died", "Death"],
        ]) {
            const date = niceDate(profile[`${field}Date`], status[`${field}Date`]);
            const place = profile[`${field}Location`];
            if (!date && !place) continue;
            const lines = [date && make("div", "fn3d-date", date), place && make("div", "", place)].filter(Boolean);
            events.append(make("dt", "", label), make("dd", "", ...lines));
        }
    };
    showEvents(profile.DataStatus || {});

    const relatives = make("dl", "");
    for (const [one, many, people] of [
        ["Parent", "Parents", family.parents],
        ["Sibling", "Siblings", family.siblings],
        ["Spouse", "Spouses", family.spouses],
        ["Child", "Children", family.children],
    ]) {
        if (!people.length) continue;
        const buttons = people.map((person) => {
            const button = makeButton(
                `fn3d-relative background--gender-${genderOf(person.profile).background}`,
                displayName(person.profile),
                `Go to ${person.profile.Name}`,
                () => actions.go(person.index)
            );
            button.append(" ", make("span", "fn3d-date", lifespan(person.profile)));
            if (many !== "Spouses") {
                const note =
                    (many === "Parents" && parentNote(profile, person.profile)) ||
                    (many === "Children" && parentNote(person.profile, profile));
                return note ? make("div", "", button, make("div", "fn3d-note", note)) : button;
            }
            const marriage = Object.values(profile.Spouses || {}).find((s) => Number(s.Id) === person.profile.Id);
            const facts = [niceDate(marriage?.MarriageDate), marriage?.MarriageLocation].filter(Boolean).join(", ");
            return make("div", "", button, facts && make("div", "fn3d-note", `Married ${facts}`));
        });
        relatives.append(
            make("dt", "", people.length === 1 ? one : many),
            make("dd", "fn3d-relatives", ...firstOf(buttons, MAX_RELATIVES))
        );
    }
    if (numbers) {
        relatives.append(
            make("dt", "", numbers.numbers.length > 1 ? "Numbers" : "Number"),
            numberList(profile, numbers, data)
        );
    }
    if (group) {
        const dot = make("b", "fn3d-dot");
        dot.style.background = group.colour;
        relatives.append(make("dt", "", "Group"), make("dd", "", dot, " ", group.label));
    }

    if (profile.isPrivate) {
        const why =
            "WikiTree doesn't say who this is, because their profile, or one of their children's, is private. They are here because they link other people.";
        card.replaceChildren(head, moreOfCard(card), make("div", "fn3d-card-body", make("p", "", why), relatives));
        return;
    }

    const more = make("div", "fn3d-card-more", make("p", "fn3d-card-loading", "Loading the biography…"));
    const buttons = make(
        "div",
        "fn3d-card-actions",
        makeButton("btn btn-utility", "center", "Bring this person to the middle of the graph", actions.centre),
        makeButton(
            "btn btn-utility",
            "connect to…",
            "Show how someone else is connected to this person",
            actions.connect
        ),
        make("span", "fn3d-card-open", "new tab:"),
        ...[
            ["relatives", "CC7", "Open the CC7 of this person in a new tab"],
            ["ancestors", "ancestors", "Open the ancestors of this person in a new tab"],
            ["descendants", "descendants", "Open the descendants of this person in a new tab"],
        ].map(([show, text, title]) => {
            const extra = show === "relatives" ? "" : `&show=${show}`;
            const link = makeLink(`#name=${encodeURIComponent(profile.Name)}&view=familynetwork3d${extra}`, "", text);
            link.title = title;
            return link;
        })
    );
    card.replaceChildren(
        head,
        moreOfCard(card),
        make("div", "fn3d-card-body", events, relatives, more, dnaTests(profile, data, actions)),
        buttons
    );

    data.detailsOf(profile).then(
        (found) => {
            const all = { ...profile, ...found };
            showHead(all);
            showEvents(all.DataStatus || {});
            picture = found.PhotoData;
            showPicture();
            const { statement, paragraphs, stickers, sources } = readBiography(found.bioHTML);
            more.replaceChildren(
                ...biography(statement, paragraphs, sources),
                ...section("Stickers", "fn3d-card-stickers", stickers.map(sticker), MAX_STICKERS),
                ...section("Categories", "fn3d-card-categories", (found.Categories || []).map(category), MAX_CATEGORIES)
            );
        },
        () => more.replaceChildren(make("p", "fn3d-card-loading", "The biography couldn't be loaded."))
    );
    return (on) => {
        photosOnly = on;
        showPicture();
    };
}

/** One DNA test: its haplogroups, what was tested, who took it, and its numbers elsewhere. */
function dnaTest(test, isOwn, showTest) {
    const markers = Number(test.markers); // "0" if there are none
    const facts = [
        test.haplo && `Y haplogroup ${test.haplo}`,
        markers > 0 && `${markers} Y markers`,
        test.haplom && `mt haplogroup ${test.haplom}`,
        test.mttype && `mt test: ${test.mttype}`,
    ].filter(Boolean);
    const kits = Object.entries(KITS)
        .filter(([field]) => test[field])
        .map(([field, name]) => make("span", "", `${name} `, make("b", "", test[field])));
    const taker = test.taker || {};
    const button = makeButton(
        "btn btn-utility",
        "show in graph",
        "Pick out everyone connected to this test",
        async () => {
            button.disabled = true;
            await showTest(test).catch(() => (button.textContent = "not available"));
            button.disabled = false;
        }
    );
    const who = taker.Name ? makeLink(wikiPage(taker.Name), "", taker.Name) : "someone private";
    return make(
        "div",
        "fn3d-test",
        make("b", "", test.dna_name || "DNA test"),
        isOwn ? "" : make("div", "", "Taken by ", who),
        facts.length ? make("div", "", facts.join(", ")) : "",
        kits.length ? make("div", "fn3d-kits", ...kits) : "",
        taker.Name ? button : ""
    );
}

/** The DNA tests connected to someone, only asked for when the button is pressed. */
function dnaTests(profile, data, { showTest }) {
    const box = make("div", "fn3d-tests");
    const show = (tests) => {
        if (!tests.length)
            return [make("p", "fn3d-card-loading", "No DNA tests are connected to this person on WikiTree.")];
        const isOwn = (test) => Number(test.taker?.Id) === profile.Id;
        const own = tests.filter(isOwn);
        const others = tests.filter((test) => !isOwn(test));
        return [
            ...(own.length
                ? [make("h5", "", "Taken by this person"), ...own.map((t) => dnaTest(t, true, showTest))]
                : []),
            ...(others.length ? [make("h5", "", "Taken by relatives")] : []),
            ...firstOf(
                others.map((t) => dnaTest(t, false, showTest)),
                MAX_TESTS
            ),
        ];
    };
    const button = makeButton(
        "btn btn-utility",
        "show DNA tests",
        "Look up the DNA tests connected to this person",
        async () => {
            box.replaceChildren(make("p", "fn3d-card-loading", "Looking for DNA tests…"));
            try {
                box.replaceChildren(...show(await data.dnaTestsOf(profile)));
            } catch {
                box.replaceChildren(make("p", "fn3d-card-loading", "The DNA tests couldn't be loaded."), button);
            }
        }
    );
    box.append(button);
    return make("div", "", make("h4", "", "DNA"), box);
}

function biography(statement, paragraphs, sources) {
    const parts = [make("h4", "", "Biography")];
    const buttons = make("div", "fn3d-bio-buttons");
    if (statement) parts.push(make("p", "fn3d-statement", statement));
    if (paragraphs.length) {
        const box = make(
            "div",
            "fn3d-bio-text fn3d-short",
            ...paragraphs.map(({ text, isHeading }) => make("p", isHeading ? "fn3d-bio-heading" : "", text))
        );
        parts.push(box);
        // Roughly what fits in the lines shown at first.
        if (paragraphs.map((p) => p.text).join(" ").length > 220 || paragraphs.length > 3) {
            const toggle = makeButton("btn btn-utility", "more", "Show more or less of the biography", () => {
                toggle.textContent = box.classList.toggle("fn3d-short") ? "more" : "less";
            });
            buttons.append(toggle);
        }
    } else if (!statement) parts.push(make("p", "fn3d-card-loading", "No biography text to show."));
    parts.push(buttons);
    if (sources.length) {
        const items = sources.map((pieces) =>
            make("li", "", ...pieces.map(({ text, link }) => (link ? makeLink(link, "", text) : text)))
        );
        const list = make("ol", "fn3d-sources", ...items);
        list.hidden = true;
        const toggle = makeButton("btn btn-utility", `sources (${sources.length})`, "Show or hide the sources", () => {
            list.hidden = !list.hidden;
            toggle.ariaExpanded = String(!list.hidden);
        });
        toggle.ariaExpanded = "false";
        buttons.append(toggle);
        parts.push(list);
    }
    return parts;
}

function sticker({ text, picture, link }) {
    const image = Object.assign(make("img", ""), { src: picture, alt: "" });
    return make("div", "fn3d-sticker", link ? makeLink(link, "", image) : image, make("span", "", text));
}

function category(name) {
    return makeLink(wikiPage(`Category:${name}`), "", name.replaceAll("_", " "));
}

/** Someone's numbers: the first few, and a button that shows more of them. */
function numberList(profile, { numbers, total }, data) {
    const list = make("dd", "fn3d-date");
    const show = (shown) => {
        const others = total - shown.length;
        list.replaceChildren(shown.join(", "));
        if (others <= 0) return;
        const title = others > NUMBERS_AT_ONCE ? `Show the next ${NUMBERS_AT_ONCE}` : "Show them all";
        const button = makeButton("btn btn-utility", `${others.toLocaleString("en")} more`, title, () =>
            show(data.numbersOf(profile, Math.min(total, shown.length + NUMBERS_AT_ONCE)))
        );
        list.append(" and ", button);
    };
    show(numbers);
    return list;
}

/** The first few of the items, and a button that shows the rest in its place. */
function firstOf(items, most) {
    const rest = items.slice(most);
    if (!rest.length) return items;
    const button = makeButton("btn btn-utility", `${rest.length} more`, "Show them all", () =>
        button.replaceWith(...rest)
    );
    return [...items.slice(0, most), button];
}

/** A heading and a list. */
function section(title, className, items, most) {
    return items.length ? [make("h4", "", title), make("div", className, ...firstOf(items, most))] : [];
}
