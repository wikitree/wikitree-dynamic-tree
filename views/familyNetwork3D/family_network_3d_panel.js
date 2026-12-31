/*
 * 3D Family Network: the box of statistics, whose topics send people into the shapes of family_network_3d_shapes.js, and the
 * player for the history of the family and for its moves across the map.
 */

import { displayName } from "./family_network_3d_data.js";
import { count, make } from "./family_network_3d_dom.js";
import { firstToMove, journeysOf } from "./family_network_3d_journeys.js";
import { placeColours } from "./family_network_3d_picks.js";
import { FEMALE, GOLD, MALE, OTHER, shapeFor } from "./family_network_3d_shapes.js";
import { Statistics } from "./family_network_3d_statistics.js";
import { TOPICS } from "./family_network_3d_template.js";

const MAX_BARS = 50; // in the chart of births
const TOP_NAMES = 8; // for each gender, as in the shape
const TOP_ROUTES = 8;
const REGIONS = "regions"; // in an address: the places, by county or state
const AGE_GROUPS = [0, 20, 25, 30, 35, 40]; // where each starts, for weddings and first children
const MAX_CHAINED = 60; // someone's descendants are only all fitted in the view if there aren't too many
const EVENT_TIME = 2200; // in milliseconds: how long an event is shown, at least
const EVENT_LASTS = 4; // in seconds of the history: after that, it is no longer news
const SPEEDS = [1, 2, 0.5];
const SVG = "http://www.w3.org/2000/svg";

const whole = (n) => Math.round(n).toLocaleString("en");
const decimal = (n) => n.toFixed(1);
const lessMovement = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function draw(tag, attributes) {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
}

export class StatisticsPanel {
    /**
     * @param {HTMLElement} root the view
     * @param {object} view
     * @param {() => ?NetworkScene} view.scene
     * @param {() => object} view.data
     * @param {() => void} view.onOpen called before it opens, to close what is in its place
     * @param {() => void} view.onChange called when another topic, or other years, are shown, and when it closes
     */
    constructor(root, { scene, data, onOpen, onChange }) {
        this.box = root.querySelector(".fn3d-statistics");
        this.player = root.querySelector(".fn3d-player");
        this.button = root.querySelector(".fn3d-statistics-btn");
        this.sceneNow = scene;
        this.dataNow = data;
        this.onOpen = onOpen;
        this.onChange = onChange;
        this.detail = "country";
        this.shownNumbers = new Map(); // by the title of the tile: to count on from there
        this.reset();
        this.addEvents();
    }

    $(selector) {
        return this.box.querySelector(selector);
    }

    get isOpen() {
        return !this.box.hidden || !this.player.hidden;
    }

    /** Forgets the people: there are others now, or none. */
    reset() {
        this.close();
        this.topic = "overview";
        this.period = null;
        this.statistics = null;
        this.shownNumbers.clear();
    }

    addEvents() {
        this.button.addEventListener("click", () => (this.isOpen ? this.close() : this.open()));
        this.$(".fn3d-statistics-close").addEventListener("click", () => this.close());
        this.$(".fn3d-topics").addEventListener("click", (event) => {
            const { topic } = event.target.dataset;
            if (topic) this.showTopic(topic);
        });
        this.$(".fn3d-play-history").addEventListener("click", () => this.play());
        this.$(".fn3d-play-moves").addEventListener("click", () => this.playMoves());
        const period = this.$(".fn3d-period");
        period.addEventListener("submit", (event) => event.preventDefault());
        period.addEventListener("change", () => {
            const [from, to] = ["from", "to"].map((name) => Number(period.elements[name].value));
            this.setPeriod([from || this.statistics.years[0], to || this.statistics.years[1]]);
        });
        this.$(".fn3d-everyone").addEventListener("click", () => this.setPeriod(null));
        this.addBrush();

        const { player } = this;
        const slider = player.querySelector("input");
        player.querySelector(".fn3d-player-play").addEventListener("click", () => {
            const { motion } = this.sceneNow();
            motion.playHistory(!motion.history.playing);
        });
        slider.addEventListener("input", () => {
            const { motion } = this.sceneNow();
            motion.history.playing = false;
            this.eventShown = 0; // what happened in the year chosen is shown at once
            motion.goToYear(Number(slider.value));
        });
        player.querySelector(".fn3d-player-speed").addEventListener("click", () => {
            const { history } = this.sceneNow().motion;
            history.speed = SPEEDS[(SPEEDS.indexOf(history.speed) + 1) % SPEEDS.length];
            this.showSpeed(history.speed);
        });
        player.querySelector(".fn3d-player-close").addEventListener("click", () => this.stopPlaying());
    }

    /** What is shown, for the address of the page. */
    get state() {
        if (!this.isOpen) return {};
        if (!this.player.hidden) return { play: this.playing };
        const topic = this.topic === "places" && this.detail === "region" ? REGIONS : this.topic;
        return { statistics: topic, born: this.period?.join("-") };
    }

    /** Opens the box, or starts playing, as an address says. Returns false if that isn't possible. */
    openAt({ statistics, born, play }) {
        if (["history", "moves"].includes(play) && this.sceneNow()) {
            this.open();
            if (play === "history") this.play();
            else this.playMoves(); // if nobody moved, the box stays open and says so
            return true;
        }
        const topic = statistics === REGIONS ? "places" : statistics;
        if (!Object.hasOwn(TOPICS, topic) || !this.sceneNow()) return false;
        this.topic = topic;
        if (topic === "places") this.detail = statistics === REGIONS ? "region" : "country";
        const [, from, to] = String(born || "").match(/^(\d{1,4})-(\d{1,4})$/) || [];
        this.period = from ? [Number(from), Number(to)].sort((a, b) => a - b) : null;
        this.open();
        return true;
    }

    open() {
        if (!this.sceneNow()) return;
        this.onOpen();
        this.box.hidden = false;
        this.button.setAttribute("aria-pressed", true);
        this.refresh();
    }

    /** Closes the box and the player, and sends everyone back to their places in the family. */
    close() {
        if (!this.isOpen) return;
        this.stopCounting();
        this.preparing = null;
        const scene = this.sceneNow();
        this.box.hidden = true;
        this.player.hidden = true;
        this.button.setAttribute("aria-pressed", false);
        this.picked = null;
        this.topic = "overview";
        this.onChange();
        if (!scene) return;
        scene.covered = { left: 0, top: 0 };
        scene.spotlight(-1);
        scene.shapeColours = null;
        scene.motion.stopHistory();
        scene.motion.arrange(null);
        scene.refresh();
        if (scene.selected < 0) scene.resetView(); // the whole width is free again
    }

    /** From the history to the statistics, and from there to the family alone. */
    back() {
        if (this.player.hidden) this.close();
        else this.stopPlaying();
    }

    /** Works everything out again, for the people who are in the graph now. */
    refresh() {
        const scene = this.sceneNow();
        if (!this.isOpen) return;
        this.stopCounting();
        this.preparing = null;
        this.player.hidden = true; // if a history was playing, it was that of others
        this.box.hidden = false;
        this.picked = null;
        if (!scene) {
            this.close();
            return;
        }
        this.people = scene.nodes.map((node) => node.profile);
        this.statistics = new Statistics(this.people, this.dataNow().kin, this.dataNow().show !== "ancestors");
        const { years } = this.statistics;
        if (this.period && (!years || this.period[0] > years[1] || this.period[1] < years[0])) this.period = null;
        if (this.period) this.period = this.withinYears(this.period);
        this.$(".fn3d-births-box").hidden = !years;
        this.showTopic(this.topic);
    }

    /** What to pick out in the graph: what was clicked here, or else those born in the years chosen. */
    pick(profile) {
        if (this.box.hidden) return null;
        const { picked } = this;
        if (profile) return picked?.people.has(profile) && picked.people.size > 1 ? picked : null;
        if (picked) return picked;
        // In a shape, those born in other years aren't there at all.
        if (!this.period || this.topic !== "overview") return null;
        return this.pickOf(this.numbers.people);
    }

    pickOf(people, link = () => true) {
        const wanted = new Set(people);
        return { people: wanted, link: (l, a, b) => wanted.has(a) && wanted.has(b) && link(l, a, b) };
    }

    /** Picks out these people, or if they were picked out already, nobody. */
    toggle(button, people, { link, go = false } = {}) {
        const on = button.getAttribute("aria-pressed") !== "true";
        for (const other of this.box.querySelectorAll(".fn3d-numbers [aria-pressed]")) other.ariaPressed = "false";
        button.ariaPressed = String(on);
        this.picked = on ? this.pickOf(people, link) : null;
        const scene = this.sceneNow();
        const index = on && go ? scene.indexOf(people[0]) : -1;
        if (index >= 0) {
            scene.select(index, people.length < 2 || people.length > MAX_CHAINED);
        } else if (scene.selected >= 0) {
            scene.select(-1);
        }
        scene.refresh();
        if (on && this.topic === "overview" && people.length > 1 && people.length <= MAX_CHAINED) {
            scene.glideToPeople(new Set(people), this.corner());
        }
    }

    /** How much of the corner of the graph the box takes, in pixels. */
    corner() {
        const { offsetLeft, offsetWidth, offsetTop, offsetHeight } = this.box;
        return { width: offsetLeft + offsetWidth, height: offsetTop + offsetHeight };
    }

    showTopic(topic) {
        this.topic = topic;
        this.countingFailed = false;
        for (const tab of this.box.querySelectorAll("[data-topic]")) {
            tab.setAttribute("aria-selected", tab.dataset.topic === topic);
        }
        this.$(".fn3d-numbers").scrollTop = 0;
        this.update();
    }

    /** These years of birth, as far as anyone was born in them; or null if that is everyone. */
    withinYears(period) {
        const { years } = this.statistics;
        const [from, to] = [Math.min(...period), Math.max(...period)].map((y) =>
            Math.min(Math.max(y, years[0]), years[1])
        );
        return from === years[0] && to === years[1] ? null : [from, to];
    }

    /** @param {?[number, number]} period the years of birth, or null for everyone */
    setPeriod(period) {
        this.period = period && this.withinYears(period);
        this.update();
    }

    update() {
        const scene = this.sceneNow();
        this.picked = null;
        this.numbers = this.statistics.about(this.period);
        this.waiting = false;
        this.onChange();
        this.say("");
        if (this.statistics.years) this.drawBirths();
        const show = {
            overview: () => this.overview(),
            lives: () => this.lives(),
            weddings: () => this.weddings(),
            parents: () => this.parents(),
            names: () => this.names(),
            places: () => this.places(),
            months: () => this.months(),
            siblings: () => this.siblings(),
        };
        this.$(".fn3d-numbers").replaceChildren(...show[this.topic]().filter(Boolean));
        scene.covered = scene.coverOf(this.corner());
        if (scene.selected >= 0) scene.select(-1);
        if (this.waiting) {
            scene.refresh(); // everyone stays where they are until WikiTree has answered
            return;
        }
        const shape = this.topic === "overview" ? null : shapeFor(this.topic, this.numbers, scene.dotSize * 2.5);
        scene.shapeColours = shape?.colours || null;
        const moved = shape || scene.motion.shape;
        scene.motion.arrange(shape);
        scene.refresh();
        if (!moved) scene.resetView(); // to make room for the box
    }

    // ---- What is in the box

    /**
     * A big number, counting up to its new value.
     * @param {?object[]} people who to pick out when it's clicked
     */
    tile(title, value, text, note = "", people = null, options = {}) {
        const number = make("b", "");
        const content = [number, make("span", "", title), make("small", "", note)];
        const tile = make(people?.length ? "button" : "div", "fn3d-tile", ...content);
        const before = this.shownNumbers.get(title) || 0;
        this.shownNumbers.set(title, value);
        if (value === null) number.textContent = "–";
        else this.countUp(number, before, value, text);
        if (people?.length) {
            tile.type = "button";
            tile.ariaPressed = "false";
            tile.title = "Pick them out in the graph";
            tile.addEventListener("click", () => this.toggle(tile, people, options));
        }
        return tile;
    }

    countUp(element, from, to, text) {
        const start = performance.now();
        const step = () => {
            const done = lessMovement() ? 1 : Math.min((performance.now() - start) / 900, 1);
            element.textContent = text(from + (to - from) * (1 - (1 - done) ** 3));
            if (done < 1 && this.box.contains(element)) requestAnimationFrame(step);
        };
        element.textContent = text(from);
        requestAnimationFrame(step);
    }

    /**
     * Bars with their names and numbers. Clicking one picks out its people.
     * @param {{name: string, people: object[], colour: ?string, value: ?number, text: ?string}[]} rows
     */
    bars(rows, colour = GOLD) {
        const most = Math.max(1, ...rows.map((r) => r.value ?? r.people.length));
        const list = make("div", "fn3d-bars");
        for (const { name, people, colour: own, value = people.length, text = value.toLocaleString("en") } of rows) {
            const fill = make("i", "");
            fill.style.width = `${(value / most) * 100}%`;
            fill.style.background = own || colour;
            const row = make(
                "button",
                "fn3d-bar",
                make("span", "", name),
                make("span", "fn3d-bar-track", fill),
                make("b", "", text)
            );
            row.type = "button";
            row.title = `${name}: ${text}`;
            row.disabled = !people.length;
            row.ariaPressed = "false";
            row.addEventListener("click", () => this.toggle(row, people));
            list.append(row);
        }
        return list;
    }

    overview() {
        const { people, women, men, facts, lives, moves, generations, twins, records } = this.numbers;
        const share = (part) => (people.length ? `${Math.round((part.length / people.length) * 100)}%` : "");
        const next = new Map(generations.slice(1).map((child, i) => [generations[i], child]));
        const onLine = (l, a, b) => l.type === "parent" && (next.get(a) === b || next.get(b) === a);
        const [first, last] = d3.extent(facts.map((f) => f.born).filter(Boolean));
        // An ancestor's brothers and sisters aren't looked for, so neither twins nor whole families are here.
        const onlyLine = this.dataNow().show === "ancestors";
        const tiles = [
            this.tile("people", people.length, whole, this.period ? "born in these years" : "in the graph"),
            this.tile("women", women.length, whole, share(women), women),
            this.tile("men", men.length, whole, share(men), men),
            this.tile("years of life", lives.average, decimal, "on average"),
            this.tile("generations", generations.length, whole, "in the longest line", generations, { link: onLine }),
            this.tile("changed country", moves.people.length, whole, "between birth and death", moves.people),
            onlyLine || this.tile("sets of twins", twins.length, whole, "or more, by birthday", twins.flat()),
            onlyLine ||
                this.tile(
                    "years",
                    first ? last - first : null,
                    whole,
                    first ? `of births, ${first}–${last}` : "of births"
                ),
        ];
        const list = make("div", "fn3d-records");
        for (const { title, value, people: holders } of records) {
            const record = make(
                "button",
                "fn3d-record",
                make("span", "", title),
                make("b", "", displayName(holders[0])),
                make("em", "", value)
            );
            record.type = "button";
            record.ariaPressed = "false";
            record.addEventListener("click", () => this.toggle(record, holders, { go: true }));
            list.append(record);
        }
        return [
            make("div", "fn3d-tiles", ...tiles.filter((t) => t !== true)),
            records.length && make("h4", "", "Record holders"),
            records.length && list,
            make(
                "p",
                "fn3d-small",
                "Impossible ages, such as a life of more than 110 years, are taken for wrong dates and left out."
            ),
        ];
    }

    lives() {
        const { known, average, women, men, adults, reached } = this.numbers.lives;
        if (!known) return [make("p", "", "Nobody here has both a date of birth and a date of death.")];
        const percent = (n) => `${Math.round((n / known) * 100)}%`;
        return [
            make(
                "div",
                "fn3d-tiles",
                this.tile("years of life", average, decimal, "on average"),
                this.tile("years for women", women, decimal, "on average"),
                this.tile("years for men", men, decimal, "on average"),
                this.tile("years for adults", adults, decimal, "who reached 20")
            ),
            make("h4", "", "How many reached…"),
            this.bars(
                reached.map(({ age, people }) => ({
                    name: age === 1 ? "1 year" : `${age} years`,
                    people,
                    text: percent(people.length),
                }))
            ),
            make(
                "p",
                "fn3d-small",
                `Of the ${count(known, "person", "people")} whose dates of birth and death are known. In the graph, ` +
                    "everyone stands at the year they were born and the age they reached. The gold line is the average."
            ),
        ];
    }

    /** How many women and men were in each group of ages, as shares. */
    ageBars(ages, titles) {
        return ["female", "male"].flatMap((gender, i) => {
            const known = ages.filter((a) => a.gender === gender);
            if (!known.length) return [];
            const rows = AGE_GROUPS.map((from, n) => {
                const next = AGE_GROUPS[n + 1] ?? Infinity;
                const people = known.filter((a) => a.age >= from && a.age < next).map((a) => a.person);
                return {
                    name: !from ? `under ${next}` : next === Infinity ? `${from} or more` : `${from} to ${next - 1}`,
                    people,
                    text: `${Math.round((people.length / known.length) * 100)}%`,
                };
            });
            return [make("h4", "", `${titles[i]}: ${whole(known.length)}`), this.bars(rows, [FEMALE, MALE][i])];
        });
    }

    averageAge(ages, gender) {
        return d3.mean(ages.filter((a) => a.gender === gender).map((a) => a.age)) ?? null;
    }

    weddings() {
        const weddings = this.statistics.weddings(this.numbers.facts);
        this.numbers.weddings = weddings;
        const { ages, gap, again } = weddings;
        if (!ages.length) return [make("p", "", "Nobody here has both a date of birth and a date of marriage.")];
        return [
            make(
                "div",
                "fn3d-tiles",
                this.tile("for women", this.averageAge(ages, "female"), decimal, "years old, on average"),
                this.tile("for men", this.averageAge(ages, "male"), decimal, "years old, on average"),
                this.tile(
                    "years older",
                    gap === null ? null : Math.abs(gap),
                    decimal,
                    gap < 0 ? "wives than husbands" : "husbands than wives"
                ),
                this.tile("married again", again.length, whole, "at least once", again)
            ),
            ...this.ageBars(ages, ["Women", "Men"]),
            make(
                "p",
                "fn3d-small",
                `The first marriage whose date is known, for ${count(
                    ages.length,
                    "person",
                    "people"
                )}. In the graph, ` +
                    "everyone stands at the year they married and the age they were. The pink line is the average for women, " +
                    "and the blue line for men."
            ),
        ];
    }

    parents() {
        const data = this.dataNow();
        if (data.withUnknownChildren(this.numbers.people).length) {
            return this.waitFor({
                topic: "parents",
                doing: "Looking for everyone's first child on WikiTree…",
                failed: "WikiTree didn't say who the children of these people were.",
                ask: (onProgress, signal) => data.findFirstChildren(this.people, onProgress, signal),
            });
        }
        const firstChildren = this.statistics.firstChildren(this.numbers.facts, (p) => data.firstChildOf(p));
        this.numbers.firstChildren = firstChildren;
        const { ages, wait } = firstChildren;
        if (!ages.length) return [make("p", "", "Nobody here has a date of birth and a child with one.")];
        return [
            make(
                "div",
                "fn3d-tiles",
                this.tile("for mothers", this.averageAge(ages, "female"), decimal, "years old, on average"),
                this.tile("for fathers", this.averageAge(ages, "male"), decimal, "years old, on average"),
                this.tile("years married", wait, decimal, "before the first child"),
                this.tile("parents", ages.length, whole, "whose ages are known")
            ),
            ...this.ageBars(ages, ["Mothers", "Fathers"]),
            make(
                "p",
                "fn3d-small",
                "The first child on WikiTree whose date of birth is known, whether they are in the graph or not. In the graph, " +
                    "everyone stands at the year that child was born and the age they were. The pink line is the average for " +
                    "mothers, and the blue line for fathers. Those with no children here are left out."
            ),
        ];
    }

    names() {
        const { female, male } = this.numbers.names;
        if (!female.length && !male.length) return [make("p", "", "Nobody here has a first name.")];
        return [
            female.length && make("h4", "", `Women: ${count(female.length, "different name", "different names")}`),
            this.bars(female.slice(0, TOP_NAMES), FEMALE),
            male.length && make("h4", "", `Men: ${count(male.length, "different name", "different names")}`),
            this.bars(male.slice(0, TOP_NAMES), MALE),
            make("p", "fn3d-small", "Only the first of someone's first names counts."),
        ];
    }

    places() {
        const { detail } = this;
        const { colours, key } = placeColours(this.people, detail); // the same colours, whichever years are chosen
        const here = new Set(this.numbers.people);
        const byColour = new Map(key.map(({ colour }) => [colour, []]));
        for (const [person, colour] of colours) if (here.has(person)) byColour.get(colour).push(person);
        const places = key.map((place) => ({ ...place, people: byColour.get(place.colour) }));
        const moves = this.statistics.moves(this.numbers.facts, detail);
        Object.assign(this.numbers, { places, moves });

        const choice = make("div", "fn3d-choice");
        for (const [value, text] of [
            ["country", "Countries"],
            ["region", "Counties, states"],
        ]) {
            const button = make("button", "btn btn-secondary btn-sm", text);
            button.type = "button";
            button.setAttribute("aria-pressed", value === detail);
            button.addEventListener("click", () => {
                this.detail = value;
                this.update();
            });
            choice.append(button);
        }
        if (!places.length) return [make("p", "", "Nobody here has a place of birth or death.")];
        return [
            choice,
            this.bars(places),
            make("h4", "", `${count(moves.people.length, "person", "people")} moved`),
            this.bars(moves.routes.slice(0, TOP_ROUTES)),
            make(
                "p",
                "fn3d-small",
                "Where people were born or, if that isn't known, died. Those who died somewhere else than where they were " +
                    "born moved, and each spark is one of them on the way."
            ),
        ];
    }

    months() {
        const { months } = this.numbers;
        const known = months.reduce((sum, m) => sum + m.people.length, 0);
        return [
            this.bars(months),
            make(
                "p",
                "fn3d-small",
                `The months of birth of the ${count(known, "person", "people")} for whom they are known.`
            ),
        ];
    }

    siblings() {
        const { facts } = this.numbers;
        const { familySizes } = this.dataNow();
        if (facts.some(({ family }) => family && !familySizes.has(family))) {
            return this.waitFor({
                topic: "siblings",
                doing: "Counting everyone's brothers and sisters on WikiTree…",
                failed: "WikiTree didn't say how many children there were in these families.",
                ask: (onProgress, signal) => this.dataNow().countFamilies(this.people, onProgress, signal),
            });
        }
        const siblings = this.statistics.siblings(facts, familySizes);
        this.numbers.siblings = siblings;
        if (!siblings.families) return [make("p", "", "Nobody here has parents on WikiTree.")];
        const without = siblings.without
            ? ` ${count(siblings.without, "person", "people")} whose parents aren't known can't be shown.`
            : "";
        return [
            make(
                "div",
                "fn3d-tiles",
                this.tile("children", siblings.average, decimal, "per family, on average"),
                this.tile("families", siblings.families, whole, "that they were born into")
            ),
            this.bars(
                siblings.sizes.map(({ size, families, people }) => ({
                    name: count(size, "child", "children"),
                    people,
                    value: families,
                    text: count(families, "family", "families"),
                }))
            ),
            make(
                "p",
                "fn3d-small",
                "In the graph, people stand with those from families as big as theirs. All the children of the same two parents " +
                    "on WikiTree count, whether they are in the graph or not. Half-brothers and half-sisters are of another " +
                    `family.${without}`
            ),
        ];
    }

    /**
     * What to show in a topic for which WikiTree has to be asked something first: how that is going, or that it failed.
     * @param {object} question
     * @param {string} question.topic shown again once there is an answer, if it's still open
     * @param {string} question.doing
     * @param {string} question.failed
     * @param {(onProgress: function, signal: AbortSignal) => Promise<void>} question.ask
     */
    waitFor(question) {
        this.waiting = true;
        if (this.countingFailed) {
            const again = make("button", "btn btn-secondary btn-sm", "Try again");
            again.type = "button";
            again.addEventListener("click", () => this.showTopic(question.topic));
            return [make("p", "", question.failed), again];
        }
        if (this.counting?.topic !== question.topic) this.askWikiTree(question);
        const progress = make("p", "fn3d-counting", this.countingText);
        progress.setAttribute("role", "status");
        return [progress];
    }

    async askWikiTree({ topic, doing, ask }) {
        this.stopCounting(); // one question at a time
        const counting = (this.counting = Object.assign(new AbortController(), { topic }));
        const current = () => this.counting === counting;
        this.countingText = doing;
        const onProgress = (done, all) => {
            if (!current()) return;
            this.countingText = `${doing} ${Math.round((done / all) * 100)}%`;
            const line = this.topic === topic && this.$(".fn3d-counting");
            if (line) line.textContent = this.countingText;
        };
        let failed = false;
        try {
            await ask(onProgress, counting.signal);
        } catch (error) {
            if (!current()) return;
            console.error(error);
            failed = true;
        }
        if (!current()) return;
        this.counting = null;
        if (this.topic !== topic || this.box.hidden) return; // it's asked again if the topic is opened again
        this.countingFailed = failed;
        this.update();
    }

    stopCounting() {
        this.counting?.abort();
        this.counting = null;
    }

    // ---- The chart of births, where years can be chosen

    drawBirths() {
        const chart = this.$(".fn3d-births");
        const { years, facts } = this.statistics;
        const step = [10, 20, 25, 50, 100].find((s) => (years[1] - years[0]) / s < MAX_BARS) || 200;
        const from = Math.floor(years[0] / step) * step;
        const bins = Array.from({ length: Math.floor((years[1] - from) / step) + 1 }, () => [0, 0, 0]);
        for (const { born, gender } of facts) {
            if (born) bins[Math.floor((born - from) / step)][gender === "female" ? 0 : gender === "male" ? 1 : 2]++;
        }
        const most = Math.max(...bins.map((b) => d3.sum(b)));
        this.births = { from, step, bins };
        const [wide, tall] = [100, 40]; // the units of the drawing, which is stretched to fit
        const width = wide / bins.length;
        const parts = bins.flatMap((bin, i) => {
            const year = from + i * step;
            const on = !this.period || (year + step > this.period[0] && year <= this.period[1]);
            let y = tall;
            return bin.map((n, kind) => {
                const height = (n / most) * tall;
                y -= height;
                return draw("rect", {
                    x: i * width + width * 0.08,
                    y,
                    width: width * 0.84,
                    height,
                    fill: [FEMALE, MALE, OTHER][kind],
                    opacity: on ? 1 : 0.22,
                });
            });
        });
        chart.replaceChildren(...parts);
        const [first, last] = this.period || years;
        const { elements } = this.$(".fn3d-period");
        for (const [name, value] of [
            ["from", first],
            ["to", last],
        ]) {
            Object.assign(elements[name], { value, min: years[0], max: years[1] });
        }
        this.$(".fn3d-everyone").classList.toggle("fn3d-off", !this.period);
        this.$(".fn3d-births-text").textContent = "Drag across to choose years";
    }

    /** Dragging across the chart chooses the years. A click chooses one bar, or everyone again. */
    addBrush() {
        const chart = this.$(".fn3d-births");
        const barAt = (event) => {
            const { left, width } = chart.getBoundingClientRect();
            const { bins } = this.births;
            return Math.min(Math.max(Math.floor(((event.clientX - left) / width) * bins.length), 0), bins.length - 1);
        };
        const yearsOf = (a, b) => {
            const { from, step } = this.births;
            return [from + Math.min(a, b) * step, from + (Math.max(a, b) + 1) * step - 1];
        };
        let start = null;
        chart.addEventListener("pointerdown", (event) => {
            start = barAt(event);
            chart.setPointerCapture(event.pointerId);
        });
        chart.addEventListener("pointermove", (event) => {
            const bar = barAt(event);
            const { bins } = this.births;
            const [from, to] = yearsOf(start ?? bar, bar);
            const [low, high] = [start ?? bar, bar].sort((a, b) => a - b);
            const born = d3.sum(bins.slice(low, high + 1).flat());
            this.$(".fn3d-births-text").textContent = `${from}–${to}: ${born.toLocaleString("en")} born`;
            if (start === null) return;
            chart.querySelectorAll("rect").forEach((rect, i) => {
                const own = Math.floor(i / 3);
                rect.setAttribute("opacity", own >= low && own <= high ? 1 : 0.22);
            });
        });
        chart.addEventListener("pointerup", (event) => {
            if (start === null) return;
            const [from, to] = yearsOf(start, barAt(event));
            const { period } = this;
            start = null;
            const again = period && from <= period[0] && to >= period[1];
            this.setPeriod(again ? null : [from, to]);
        });
        chart.addEventListener("pointercancel", () => {
            start = null;
            this.drawBirths();
        });
        chart.addEventListener("pointerleave", () => {
            if (start === null) this.$(".fn3d-births-text").textContent = "Drag across to choose years";
        });
    }

    // ---- The history

    play() {
        this.startPlayer("history", this.statistics.milestones(this.dataNow().root));
        const scene = this.sceneNow();
        scene.motion.startHistory((state) => this.showYear(state));
        this.showPlayer();
    }

    /** Shows where people were on a map, through the years, and how they moved. */
    async playMoves() {
        const scene = this.sceneNow();
        const unit = scene.dotSize * 2.5;
        const journeys = journeysOf(scene.nodes, scene.links, scene.motion.lives(), unit);
        const { towers, moves, missing, map } = journeys;
        if (!moves.length) {
            const [only] = towers;
            this.say(
                !only
                    ? "WikiTree has no places for these people that can be found on a map."
                    : towers.length > 1
                    ? "As far as is known, nobody here moved from one county or state to another."
                    : `As far as is known, everyone here stayed in the same place: ${only.name}.`
            );
            return;
        }
        this.say("Drawing the map…");
        const preparing = (this.preparing = {});
        const canvas = await map.draw();
        // Something else may have been chosen by now.
        if (this.preparing !== preparing || this.sceneNow() !== scene) return;
        this.preparing = null;
        this.say("");
        journeys.ground = { canvas, width: map.width, height: map.height };
        const events = firstToMove(journeys).map(({ person, year, place }) => {
            const { profile } = scene.nodes[person];
            return {
                person: profile,
                year: Math.round(year),
                text: `${displayName(profile)} is the first here to move to ${place}`,
            };
        });
        this.startPlayer("moves", events);
        this.player.classList.add("fn3d-on-map");
        this.moves = { years: moves.map((m) => m.year), missing };
        scene.shapeColours = new Map(
            scene.nodes
                .map(({ profile }, i) => [profile, towers[journeys.stays[i][0]?.tower]?.colour])
                .filter(([, colour]) => colour)
        );
        scene.motion.startJourneys(journeys, unit, (state) => this.showYear(state));
        this.showPlayer();
    }

    /** A line under the buttons for playing. */
    say(text) {
        const line = this.$(".fn3d-play-text");
        line.textContent = text;
        line.hidden = !text;
    }

    /**
     * The player instead of the box, with nothing in it yet.
     * @param {string} playing "history" or "moves"
     * @param {object[]} events what to say on the way
     */
    startPlayer(playing, events) {
        const scene = this.sceneNow();
        this.preparing = null;
        this.playing = playing;
        this.box.hidden = true;
        this.picked = null;
        this.period = null;
        this.topic = "overview";
        this.player.hidden = false;
        this.player.classList.remove("fn3d-on-map");
        this.onChange();
        scene.shapeColours = null;
        this.moves = null;
        this.living = null;
        this.events = events;
        this.eventShown = 0;
        this.event = null;
        this.player.querySelector(".fn3d-player-event").textContent = "";
        this.showSpeed(1);
    }

    showPlayer() {
        const scene = this.sceneNow();
        const { player } = this;
        this.drawLiving();
        const top = player.querySelector(".fn3d-player-top").offsetHeight + 8;
        const bottom = player.querySelector(".fn3d-player-bar").offsetHeight + 10;
        const height = scene.height * scene.magnified;
        scene.covered = { left: 0, top: top / height, bottom: bottom / height };
        scene.refresh();
        scene.resetView();
        player.querySelector(".fn3d-player-play").focus({ preventScroll: true });
    }

    /** How many people were living in each year, behind the slider. */
    drawLiving() {
        const { from, to, lives } = this.sceneNow().motion.history;
        const change = new Array(Math.ceil(to - from) + 2).fill(0);
        for (const { start, end } of lives) {
            change[Math.max(Math.round(start - from), 0)]++;
            change[Math.min(Math.round(end - from) + 1, change.length - 1)]--;
        }
        let living = 0;
        this.living = change.map((n) => (living += n));
        const most = Math.max(...this.living, 1);
        const last = Math.max(Math.round(to - from), 1);
        const line = this.living.slice(0, last + 1).map((n, i) => `${(i / last) * 100},${40 - (n / most) * 38}`);
        const area = draw("polygon", { points: `0,40 ${line.join(" ")} 100,40`, fill: GOLD, opacity: 0.55 });
        this.player.querySelector("svg").replaceChildren(area);
        const slider = this.player.querySelector("input");
        Object.assign(slider, { min: Math.floor(from), max: Math.ceil(to), step: 1 });
        this.showYear(this.sceneNow().motion.history);
    }

    showYear({ year, playing }) {
        if (!this.living) return;
        const { player } = this;
        const { history } = this.sceneNow().motion;
        const now = Math.floor(year);
        const born = history.lives.filter((l) => l.start <= year).length;
        const living = this.living[Math.min(Math.max(now - Math.floor(history.from), 0), this.living.length - 1)];
        player.querySelector(".fn3d-player-year").textContent = now;
        const parts = [`${whole(living)} living`, `${whole(born)} born so far`];
        if (this.moves) {
            const { years, missing } = this.moves;
            const moved = years.filter((y) => y <= year).length;
            parts[1] = `${count(moved, "move", "moves")} so far`;
            if (missing) parts.push(`${whole(missing)} without a known place`);
        }
        player.querySelector(".fn3d-player-counts").textContent = parts.join(" · ");
        player.querySelector("input").value = now;
        const button = player.querySelector(".fn3d-player-play");
        const text = playing ? "❚❚" : year >= history.to ? "↻" : "▶";
        if (button.textContent !== text) {
            button.textContent = text;
            button.title = button.ariaLabel = playing ? "Pause" : year >= history.to ? "Play again" : "Play";
        }
        this.showEvent(year);
    }

    /** What happened lately, long enough to be read, with the name of the person picked out in the graph. */
    showEvent(year) {
        const time = this.sceneNow().now();
        if (time - this.eventShown < EVENT_TIME) return;
        const { motion } = this.sceneNow();
        const now = motion.timeOf(year);
        const event =
            this.events.filter((e) => e.year <= year && now - motion.timeOf(e.year) < EVENT_LASTS).at(-1) || null;
        if (event === this.event) return;
        this.event = event;
        this.eventShown = event ? time : 0;
        const line = this.player.querySelector(".fn3d-player-event");
        line.replaceChildren(...(event ? [make("span", "", make("b", "", String(event.year)), ` ${event.text}`)] : []));
        const scene = this.sceneNow();
        scene.spotlight(event ? scene.indexOf(event.person) : -1);
    }

    showSpeed(speed) {
        this.player.querySelector(".fn3d-player-speed").textContent = `${speed === 0.5 ? "½" : speed}×`;
    }

    /** Back to the statistics. */
    stopPlaying() {
        const scene = this.sceneNow();
        this.player.hidden = true;
        this.living = null;
        this.moves = null;
        scene.spotlight(-1);
        scene.motion.stopHistory();
        this.box.hidden = false;
        this.showTopic("overview");
    }
}
