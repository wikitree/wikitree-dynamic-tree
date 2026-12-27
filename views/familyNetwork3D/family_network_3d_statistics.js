/*
 * 3D Family Network: the numbers about the people in the graph: how long they lived, their names, places, birthdays,
 * brothers and sisters, and the records they hold. All of it comes from the profiles already loaded, except how many children
 * there were in each family.
 */

import { displayName, familyOf, yearOf } from "./family_network_3d_data.js";
import { pairKey } from "./family_network_3d_kin.js";
import { isMove, placeOf } from "./family_network_3d_places.js";

// Anything outside these is much more likely to be a wrong date than a record.
const MAX_AGE = 110;
const MAX_MARRIAGE = 85;
const WEDDING_AGES = [12, 90];
const MAX_WAIT = 30; // in years, from a wedding to the first child
const PARENT_AGES = { mother: [12, 55], father: [12, 90] };
const NOT_NAMES =
    /^(unknown|unnamed|unk|infant|baby|child|stillborn|son|daughter|mrs?|miss|nn|n\.?n\.?|private|anonymous)$/i;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const dateParts = (date) => {
    const [, month = 0, day = 0] = String(date || "").split("-");
    return { year: yearOf(date), month: Number(month) || 0, day: Number(day) || 0 };
};

/** Whole years from one date to another, or null if a year isn't known. Unknown months and days are ignored. */
function yearsBetween(from, to) {
    const [a, b] = [dateParts(from), dateParts(to)];
    if (!a.year || !b.year) return null;
    const early = a.month && b.month && (b.month < a.month || (b.month === a.month && a.day && b.day && b.day < a.day));
    return b.year - a.year - (early ? 1 : 0);
}

/** The same with parts of years, or null if a month isn't known. */
function timeBetween(from, to) {
    const [a, b] = [dateParts(from), dateParts(to)];
    if (!a.year || !b.year || !a.month || !b.month) return null;
    return b.year - a.year + (b.month - a.month) / 12 + ((b.day || 15) - (a.day || 15)) / 365;
}

const marriageDate = (s) => s.MarriageDate ?? s.marriage_date;

/** "Mary" for "MARY ANN", or "" for what isn't really a name. */
function firstName({ FirstName, isPrivate }) {
    const name = String((!isPrivate && FirstName) || "")
        .trim()
        .split(/\s+/)[0]
        .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (name.length < 2 || NOT_NAMES.test(name)) return "";
    return name === name.toUpperCase() || name === name.toLowerCase()
        ? name[0].toUpperCase() + name.slice(1).toLowerCase()
        : name;
}

const average = (numbers) => (numbers.length ? numbers.reduce((sum, n) => sum + n, 0) / numbers.length : null);

/** Sorts things into lists by `keyOf`, leaving out those without a key. The longest list comes first. */
function tally(items, keyOf) {
    const lists = new Map();
    for (const item of items) {
        const key = keyOf(item);
        if (key === "" || key === null || key === undefined) continue;
        if (lists.has(key)) lists.get(key).push(item);
        else lists.set(key, [item]);
    }
    return [...lists].sort((a, b) => b[1].length - a[1].length);
}

export class Statistics {
    /**
     * @param {object[]} people the profiles in the graph
     * @param {Kin} kin
     * @param {boolean} wholeFamilies false when only ancestors were looked for, and not their other children
     */
    constructor(people, kin, wholeFamilies = true) {
        this.kin = kin;
        this.wholeFamilies = wholeFamilies;
        this.here = new Set(people);
        this.facts = people.map((person) => this.factsOf(person));
        this.byPerson = new Map(this.facts.map((f) => [f.person, f]));
        const years = this.facts.map((f) => f.born).filter(Boolean);
        this.years = years.length ? [Math.min(...years), Math.max(...years)] : null;
    }

    factsOf(person) {
        const age = yearsBetween(person.BirthDate, person.DeathDate);
        return {
            person,
            born: yearOf(person.BirthDate),
            month: dateParts(person.BirthDate).month,
            age: age !== null && age >= 0 && age <= MAX_AGE ? age : null,
            gender: /^female/i.test(person.Gender || "") ? "female" : /^male/i.test(person.Gender || "") ? "male" : "",
            name: firstName(person),
            children: this.kin.childrenOf(person).filter((p) => this.here.has(p)).length,
            family: familyOf(person),
        };
    }

    /**
     * Everything about those born in these years, or about everyone.
     * @param {?[number, number]} period
     */
    about(period) {
        const facts = period ? this.facts.filter((f) => f.born >= period[0] && f.born <= period[1]) : this.facts;
        const aged = facts.filter((f) => f.age !== null);
        const adults = aged.filter((f) => f.age >= 20);
        const averageAge = (list) => average(list.map((f) => f.age));
        const of = (gender, list = facts) => list.filter((f) => f.gender === gender);
        const people = (list) => list.map((f) => f.person);
        return {
            people: people(facts),
            women: people(of("female")),
            men: people(of("male")),
            facts,
            lives: {
                known: aged.length,
                average: averageAge(aged),
                women: averageAge(of("female", aged)),
                men: averageAge(of("male", aged)),
                adults: averageAge(adults),
                // Of those whose ages are known, who reached each of these.
                reached: [1, 5, 20, 40, 60, 80, 90, 100].map((age) => ({
                    age,
                    people: people(aged.filter((f) => f.age >= age)),
                })),
            },
            names: Object.fromEntries(
                ["female", "male"].map((gender) => [
                    gender,
                    tally(of(gender), (f) => f.name).map(([name, list]) => ({ name, people: people(list) })),
                ])
            ),
            months: MONTHS.map((name, i) => ({ name, people: people(facts.filter((f) => f.month === i + 1)) })),
            moves: this.moves(facts, "country"),
            generations: this.longestLine(facts),
            twins: this.twins(facts),
            records: this.records(facts),
        };
    }

    /** Who died somewhere else than where they were born. */
    moves(facts, detail) {
        const moved = [];
        for (const { person } of facts) {
            if (!person.BirthLocation || !person.DeathLocation) continue;
            const from = placeOf(person, detail);
            const to = placeOf({ BirthLocation: person.DeathLocation }, detail);
            if (isMove(from, to, detail)) moved.push({ person, from, to });
        }
        const routes = tally(moved, ({ from, to }) => `${from} → ${to}`);
        return {
            people: moved.map((m) => m.person),
            routes: routes.map(([name, list]) => ({ name, ...list[0], people: list.map((m) => m.person) })),
        };
    }

    /**
     * The families that these people were born into, by how many children there were.
     * @param {object[]} facts
     * @param {Map<string, number>} familySizes as NetworkData.countFamilies counts them
     */
    siblings(facts, familySizes) {
        const families = tally(facts, (f) => f.family);
        const sizes = tally(families, ([family]) => familySizes.get(family)).sort((a, b) => a[0] - b[0]);
        return {
            families: families.length,
            average: average(families.map(([family]) => familySizes.get(family))),
            sizes: sizes.map(([size, list]) => ({
                size,
                families: list.length,
                people: list.flatMap(([, members]) => members.map((f) => f.person)),
            })),
            without: facts.filter((f) => !f.family).length,
        };
    }

    /**
     * How old these people were when they first married.
     * @returns {{ages: {person, year, age, gender}[], gap: ?number, again: object[]}} `gap` is how much older husbands were
     *   than their wives, on average, and `again` are those who married more than once
     */
    weddings(facts) {
        const ages = [];
        const gaps = new Map(); // by couple
        const byId = new Map(this.facts.map((f) => [Number(f.person.Id), f]));
        for (const { person, gender } of facts) {
            const spouses = Object.values(person.Spouses || {});
            // "Before 1750" is often only a guess from the birth of a child.
            const dates = spouses
                .filter((s) => !/^(before|after)$/i.test(s.DataStatus?.MarriageDate || ""))
                .map(marriageDate)
                .filter(yearOf);
            const first = dates.sort()[0];
            const age = first ? yearsBetween(person.BirthDate, first) : null;
            if (age !== null && age >= WEDDING_AGES[0] && age <= WEDDING_AGES[1]) {
                ages.push({ person, year: yearOf(first), age, gender });
            }
            for (const s of spouses) {
                const spouse = byId.get(Number(s.Id));
                if (!spouse || !gender || !spouse.gender || spouse.gender === gender) continue;
                const [wife, husband] = gender === "female" ? [person, spouse.person] : [spouse.person, person];
                const gap = timeBetween(husband.BirthDate, wife.BirthDate);
                if (gap !== null && Math.abs(gap) < MAX_WAIT * 2) gaps.set(pairKey(wife, husband), gap);
            }
        }
        const again = facts.filter(({ person }) => Object.values(person.Spouses || {}).length > 1);
        return { ages, gap: average([...gaps.values()]), again: again.map((f) => f.person) };
    }

    /**
     * How old these people were when their first child was born.
     * @param {(person: object) => ?object} firstChildOf as in NetworkData
     * @returns {{ages: {person, year, age, gender}[], wait: ?number}} `wait` is how long after the wedding of its parents the
     *   child was born, on average
     */
    firstChildren(facts, firstChildOf) {
        const ages = [];
        const waits = new Map(); // by child
        for (const { person, gender } of facts) {
            const child = gender && firstChildOf(person);
            if (!child) continue;
            const [from, to] = PARENT_AGES[gender === "female" ? "mother" : "father"];
            const age = yearsBetween(person.BirthDate, child.BirthDate);
            if (age !== null && age >= from && age <= to) {
                ages.push({ person, year: yearOf(child.BirthDate), age, gender });
            }
            const other = Number(gender === "female" ? child.Father : child.Mother);
            const wedding = Object.values(person.Spouses || {}).find((s) => Number(s.Id) === other);
            const wait = wedding ? timeBetween(marriageDate(wedding), child.BirthDate) : null;
            if (wait !== null && wait >= 0 && wait <= MAX_WAIT) waits.set(Number(child.Id), wait);
        }
        return { ages, wait: average([...waits.values()]) };
    }

    /** The longest line from parent to child among these people, from the top. */
    longestLine(facts) {
        const wanted = new Set(facts.map((f) => f.person));
        const best = new Map(); // person => {length, next}
        const visiting = new Set(); // someone can't be their own ancestor, but profiles can say so
        for (const start of wanted) {
            const stack = [start];
            while (stack.length) {
                const person = stack.at(-1);
                if (best.has(person)) {
                    stack.pop();
                    continue;
                }
                const children = this.kin.childrenOf(person).filter((c) => wanted.has(c));
                const waiting = visiting.has(person) ? [] : children.filter((c) => !best.has(c) && !visiting.has(c));
                visiting.add(person);
                if (waiting.length) {
                    stack.push(...waiting);
                    continue;
                }
                let line = { length: 1, next: null };
                for (const child of children) {
                    const { length = 0 } = best.get(child) || {};
                    if (length >= line.length) line = { length: length + 1, next: child };
                }
                best.set(person, line);
                stack.pop();
            }
        }
        let top = null;
        for (const [person, { length }] of best) if (!top || length > best.get(top).length) top = person;
        const line = [];
        for (let person = top; person; person = best.get(person).next) line.push(person);
        return line;
    }

    /** Children of the same parents born on the same day. */
    twins(facts) {
        const dated = facts.filter(({ person, family }) => family && dateParts(person.BirthDate).day);
        return tally(dated, ({ person, family }) => `${family} ${person.BirthDate}`)
            .filter(([, list]) => list.length > 1)
            .map(([, list]) => list.map((f) => f.person));
    }

    /** @returns {{title: string, value: string, people: object[]}[]} the first of the people is the holder */
    records(facts) {
        const records = [];
        const best = (list, valueOf) => {
            let winner = null;
            for (const item of list) {
                const value = valueOf(item);
                if (value !== null && (!winner || value > winner.value)) winner = { item, value };
            }
            return winner;
        };
        const add = (title, winner, text, people = ({ person }) => [person]) => {
            if (winner) records.push({ title, value: text(winner.value), people: people(winner.item) });
        };
        const years = (n) => (n === 1 ? "1 year" : `${n} years`);
        add(
            "Earliest birth",
            best(facts, (f) => (f.born ? -f.born : null)),
            (n) => `in ${-n}`
        );
        add(
            "Longest life",
            best(facts, (f) => f.age),
            years
        );
        add(
            "Most children here",
            best(facts, (f) => (this.wholeFamilies && f.children > 1 ? f.children : null)),
            (n) => `${n} children`,
            ({ person }) => [person, ...this.kin.childrenOf(person)]
        );
        add(
            "Most descendants here",
            this.mostDescendants(facts),
            (n) => n.toLocaleString("en"),
            (person) => [person, ...this.kin.descendantsOf(person).keys()]
        );
        add(
            "Longest marriage",
            best(this.marriages(facts), (m) => m.years),
            years,
            (m) => m.couple
        );
        for (const role of ["mother", "father"]) {
            const [from, to] = PARENT_AGES[role];
            const births = facts.flatMap(({ person }) =>
                this.kin
                    .parentsOf(person, true)
                    .filter((p) => this.byPerson.get(p)?.gender === (role === "mother" ? "female" : "male"))
                    .map((parent) => ({ parent, person, age: yearsBetween(parent.BirthDate, person.BirthDate) }))
            );
            add(
                `Oldest ${role} at a birth`,
                best(births, ({ age }) => (age >= from && age <= to ? age : null)),
                (n) => `aged ${n}`,
                ({ parent, person }) => [parent, person]
            );
        }
        return records;
    }

    mostDescendants(facts) {
        const wanted = new Set(facts.map((f) => f.person));
        let winner = null;
        for (const { person, children } of facts) {
            // Someone's parents have more descendants than they have.
            if (!children || this.kin.parentsOf(person).some((p) => wanted.has(p))) continue;
            const value = this.kin.descendantsOf(person).size - 1;
            if (value > 1 && (!winner || value > winner.value)) winner = { item: person, value };
        }
        return winner;
    }

    /** The marriages of these people whose length is known. */
    marriages(facts) {
        const byId = new Map(this.facts.map((f) => [Number(f.person.Id), f.person]));
        const found = new Map();
        for (const { person } of facts) {
            for (const s of Object.values(person.Spouses || {})) {
                const spouse = byId.get(Number(s.Id));
                if (!spouse || found.has(pairKey(person, spouse))) continue;
                const ends = [s.MarriageEndDate ?? s.marriage_end_date, person.DeathDate, spouse.DeathDate];
                const lengths = ends.map((end) => yearsBetween(marriageDate(s), end));
                // Until the first of the two died: so both dates of death are needed, unless it ended before.
                if (lengths[0] === null && lengths.slice(1).includes(null)) continue;
                const years = Math.min(...lengths.filter((n) => n !== null));
                if (years >= 1 && years <= MAX_MARRIAGE)
                    found.set(pairKey(person, spouse), { couple: [person, spouse], years });
            }
        }
        return [...found.values()];
    }

    /**
     * What to say while the history plays, by year: the first person, the first to be born in each country, and the
     * holders of the records.
     * @param {?object} start the person the search started from
     * @returns {{person: object, year: number, text: string}[]} in order
     */
    milestones(start) {
        const events = [];
        const dated = this.facts.filter((f) => f.born && f.person.BirthLocation && !f.person.isPrivate);
        dated.sort((a, b) => a.born - b.born);
        for (const [country, list] of tally(dated, (f) => placeOf(f.person, "country"))) {
            if (list.length < 2 && dated.length > 100) continue; // just one of many people
            const [{ person, born }] = list;
            events.push({ person, year: born, text: `${displayName(person)} is the first here born in ${country}` });
        }
        for (const { title, value, people } of this.records(this.facts)) {
            const [person] = people;
            const born = yearOf(person.BirthDate);
            if (!born || /^(Earliest|Longest marriage|Oldest)/.test(title)) continue;
            const text = { "Longest life": `will live for ${value}`, "Most children here": `will have ${value}` }[
                title
            ];
            events.push({
                person,
                year: born,
                text: `${displayName(person)} is born, and ${text || `will have ${value} descendants here`}`,
            });
        }
        if (start && yearOf(start.BirthDate)) {
            events.push({ person: start, year: yearOf(start.BirthDate), text: `${displayName(start)} is born` });
        }
        // One thing about each person is enough.
        const told = new Set();
        const fresh = ({ person }) => !told.has(person) && told.add(person);
        return events.filter(fresh).sort((a, b) => a.year - b.year);
    }
}
