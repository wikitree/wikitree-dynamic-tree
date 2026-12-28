/*
 * 3D Family Network: who is related to whom, among the people loaded: ancestors and descendants, their numbers, the
 * paths between two people, what their relationship is called, and how DNA is passed on.
 */

const MAX_NUMBERS = 6; // someone can be an ancestor many times over: this many of their numbers are kept

export const pairKey = (a, b) => (a.Id < b.Id ? `${a.Id}|${b.Id}` : `${b.Id}|${a.Id}`);

const isMale = (p) => /^male/i.test(p.Gender || "");
const isFemale = (p) => /^female/i.test(p.Gender || "");

const times = (n) => (n === 1 ? "" : `${n}× `);
const ordinal = (n) => {
    const ending = n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
    return `${n}${ending}`;
};
const REMOVED = ["", " once removed", " twice removed"];

/** The word for a man, a woman or someone whose gender isn't given. */
function word(person, male, female, other) {
    return isMale(person) ? male : isFemale(person) ? female : other;
}

export class Kin {
    /**
     * @param {Iterable<object>} people the profiles
     * @param {Iterable<{source: object, target: object, type: string, nonBiological: boolean}>} links
     */
    constructor(people, links) {
        this.people = [...people];
        this.parentLinks = new Map(); // profile => [{parent, biological}]
        this.childLinks = new Map(); // profile => [{child, biological}]
        this.spouses = new Map(); // profile => [profile]
        this.siblings = new Map(); // only those whose parents aren't here
        const add = (map, key, value) => (map.has(key) ? map.get(key).push(value) : map.set(key, [value]));
        for (const { source, target, type, nonBiological } of links) {
            if (type === "parent") {
                add(this.parentLinks, target, { parent: source, biological: !nonBiological });
                add(this.childLinks, source, { child: target, biological: !nonBiological });
            } else if (type === "spouse" || type === "sibling") {
                const map = type === "spouse" ? this.spouses : this.siblings;
                add(map, source, target);
                add(map, target, source);
            }
        }
    }

    parentsOf(person, onlyBiological = false) {
        const links = this.parentLinks.get(person) || [];
        return links.filter((l) => l.biological || !onlyBiological).map((l) => l.parent);
    }

    childrenOf(person, onlyBiological = false) {
        const links = this.childLinks.get(person) || [];
        return links.filter((l) => l.biological || !onlyBiological).map((l) => l.child);
    }

    /** Everyone reached from these people by going on to `next(person)` again and again, with how many steps away they are. */
    reach(from, next) {
        const steps = new Map(from.map((person) => [person, 0]));
        for (const [person, count] of steps) {
            for (const other of next(person)) if (!steps.has(other)) steps.set(other, count + 1);
        }
        return steps;
    }

    ancestorsOf(person) {
        return this.reach([person], (p) => this.parentsOf(p));
    }

    descendantsOf(person) {
        return this.reach([person], (p) => this.childrenOf(p));
    }

    /**
     * Numbers everyone who can be reached from the first person, with a number for each way of getting to them.
     * @param {object} root
     * @param {bigint | string} first the number of the first person
     * @param {(person: object, number: bigint | string) => [object, bigint | string][]} next the people one step on
     * @param {number} [most] how many numbers to keep for each person
     * @returns {Map<object, {numbers: string[], total: number}>} the lowest numbers, and how many there are in all
     */
    numberFrom(root, first, next, most = MAX_NUMBERS) {
        const found = new Map();
        const cameFrom = new Map(); // person => the people one step back
        const queue = [[root, first]];
        for (const [person, number, before] of queue) {
            if (!found.has(person)) {
                found.set(person, { numbers: [], total: 0 });
                cameFrom.set(person, new Set());
            }
            if (before) cameFrom.get(person).add(before);
            const { numbers } = found.get(person);
            if (numbers.length >= most) continue;
            numbers.push(String(number));
            for (const [other, itsNumber] of next(person, number)) queue.push([other, itsNumber, person]);
        }
        // There can be far too many ways to follow them all, but they add up from one person to the next.
        const counted = new Set();
        const count = (person) => {
            const entry = found.get(person);
            if (counted.has(person)) return entry.total;
            counted.add(person); // first, in case a mistake on WikiTree makes someone their own ancestor
            let total = person === root ? 1 : 0;
            for (const before of cameFrom.get(person)) total += count(before);
            entry.total = Math.max(total, entry.numbers.length);
            return entry.total;
        };
        for (const person of found.keys()) count(person);
        return found;
    }

    /** Ahnentafel numbers: the first person is 1, a father has twice his child's number, and a mother one more than that. */
    ahnentafel(root) {
        return this.numberFrom(root, 1n, (person, number) => this.numberedParents(person, number));
    }

    numberedParents(person, number) {
        return this.parentsOf(person).flatMap((parent) => {
            if (parent.Id === Number(person.Father)) return [[parent, number * 2n]];
            if (parent.Id === Number(person.Mother)) return [[parent, number * 2n + 1n]];
            return [];
        });
    }

    /**
     * d'Aboville numbers, as in the Descendants app: the first person is 0, their children 1, 2 and 3 in order of birth,
     * and the children of 2 are 2.1, 2.2 and so on.
     */
    dAboville(root) {
        return this.numberFrom(root, "0", (person, number) => this.numberedChildren(person, number));
    }

    numberedChildren(person, number) {
        const born = (p) => (/^0000|^$/.test(p.BirthDate || "") ? String(p.year || "9999") : p.BirthDate);
        return this.childrenOf(person)
            .sort((a, b) => born(a).localeCompare(born(b)))
            .map((child, i) => [child, number === "0" ? `${i + 1}` : `${number}.${i + 1}`]);
    }

    /**
     * The lowest numbers of one person, for when those kept for everyone aren't enough.
     * @param {object} root the first person
     * @param {object} person
     * @param {boolean} up whether they are an ancestor of the first person, not a descendant
     * @param {number} most how many to find at most
     * @returns {string[]}
     */
    numbersOf(root, person, up, most) {
        // Only the lines that lead to the person are followed.
        const lines = up ? this.linesBetween(person, root) : this.linesBetween(root, person);
        const next = (p, number) =>
            (up ? this.numberedParents(p, number) : this.numberedChildren(p, number)).filter(([other]) =>
                lines.has(other)
            );
        return this.numberFrom(root, up ? 1n : "0", next, most).get(person)?.numbers || [];
    }

    /**
     * Every way from the first person to each of their ancestors, or descendants, the shortest first.
     * @param {object} root
     * @param {boolean} up whether to go to the ancestors
     * @param {number} most how many to find at most
     * @returns {{number: bigint | string, people: object[]}[]} the people of each go from the first person to the last
     */
    paths(root, up, most) {
        const found = [{ number: up ? 1n : "0", people: [root] }];
        for (const { number, people } of found) {
            const last = people[people.length - 1];
            for (const [other, itsNumber] of up
                ? this.numberedParents(last, number)
                : this.numberedChildren(last, number)) {
                if (found.length > most) break;
                // A mistake on WikiTree can make someone their own ancestor.
                if (!people.includes(other)) found.push({ number: itsNumber, people: [...people, other] });
            }
        }
        return found.slice(1); // without the first person alone
    }

    /** Everyone on any line of descent from an ancestor to a descendant, both included; empty if there is none. */
    linesBetween(ancestor, descendant) {
        const up = this.ancestorsOf(descendant);
        if (!up.has(ancestor)) return new Set();
        const down = this.reach([ancestor], (p) => this.childrenOf(p).filter((child) => up.has(child)));
        return new Set(down.keys());
    }

    /** The people who link two others, both included, in the fewest steps; null if nothing links them here. */
    shortestPath(from, to) {
        const cameFrom = new Map([[from, null]]);
        for (const [person] of cameFrom) {
            if (person === to) break;
            const parents = this.parentsOf(person);
            const next = [
                ...parents,
                ...this.childrenOf(person),
                ...(this.siblings.get(person) || []),
                // As on WikiTree, a brother or sister is one step away.
                ...parents.flatMap((parent) => this.childrenOf(parent)),
                ...(this.spouses.get(person) || []),
            ];
            for (const other of next) if (!cameFrom.has(other)) cameFrom.set(other, person);
        }
        if (!cameFrom.has(to)) return null;
        const path = [];
        for (let person = to; person; person = cameFrom.get(person)) path.unshift(person);
        return path;
    }

    /**
     * What the second person is to the first, for two who are next to each other in a path.
     * @returns {{name: string, direction: string}} the direction is "up" to a parent, "down" to a child, or else "across"
     */
    stepBetween(from, to) {
        if (this.parentsOf(from).includes(to)) return { name: word(to, "father", "mother", "parent"), direction: "up" };
        if (this.childrenOf(from).includes(to))
            return { name: word(to, "son", "daughter", "child"), direction: "down" };
        const isSpouse = this.spouses.get(from)?.includes(to);
        const name = isSpouse ? word(to, "husband", "wife", "spouse") : word(to, "brother", "sister", "sibling");
        return { name, direction: "across" };
    }

    /** A path with the parents that brothers and sisters in it share, so that it can be drawn without a gap. */
    withSharedParents(path) {
        const people = new Set(path);
        const pairs = new Set();
        for (let i = 1; i < path.length; i++) {
            const [a, b] = [path[i - 1], path[i]];
            const isDirect =
                this.parentsOf(a).includes(b) ||
                this.childrenOf(a).includes(b) ||
                [this.spouses, this.siblings].some((map) => map.get(a)?.includes(b));
            if (isDirect) {
                pairs.add(pairKey(a, b));
                continue;
            }
            for (const parent of this.parentsOf(a).filter((p) => this.parentsOf(b).includes(p))) {
                people.add(parent);
                pairs.add(pairKey(a, parent)).add(pairKey(b, parent));
            }
        }
        return { people, pairs };
    }

    /**
     * How two people are related by descent.
     * @returns {?{name: string, common: object[], people: Set<object>}} what the second is to the first, their nearest
     *   common ancestors, and everyone on the lines down from those; null if they have no common ancestor here
     */
    relationship(from, to) {
        const [ups, others] = [this.ancestorsOf(from), this.ancestorsOf(to)];
        let common = [];
        let fewest = Infinity;
        for (const [person, up] of ups) {
            if (!others.has(person)) continue;
            const steps = up + others.get(person);
            if (steps < fewest) [common, fewest] = [[], steps];
            if (steps === fewest) common.push(person);
        }
        if (!common.length) return null;
        // The same distance can be made up in different ways: only those like the first are named together.
        const [up, down] = [ups.get(common[0]), others.get(common[0])];
        common = common.filter((p) => ups.get(p) === up);
        const people = new Set(common.flatMap((p) => [...this.linesBetween(p, from), ...this.linesBetween(p, to)]));
        return { name: this.relationName(to, up, down, this.isHalf(from, to, common[0], up, down)), common, people };
    }

    /** Whether the two lines go down from only one shared parent, although both parents are known on both sides. */
    isHalf(from, to, ancestor, up, down) {
        if (!up || !down) return false;
        const top = (person) => this.childrenOf(ancestor).find((child) => this.linesBetween(child, person).size > 0);
        const [a, b] = [top(from), top(to)].map((child) => child && new Set(this.parentsOf(child, true)));
        return a?.size === 2 && b?.size === 2 && [...a].filter((p) => b.has(p)).length === 1;
    }

    /** What someone is called who is `down` generations below an ancestor whom the other person is `up` below. */
    relationName(person, up, down, isHalf) {
        const half = isHalf ? "half-" : "";
        const grand = (n) => (n > 1 ? `${times(n - 1)}great-grand` : "grand");
        if (!up && !down) return "same person";
        if (!down) {
            const parent = word(person, "father", "mother", "parent");
            return up === 1 ? parent : `${grand(up - 1)}${parent}`;
        }
        if (!up) {
            const child = word(person, "son", "daughter", "child");
            return down === 1 ? child : `${grand(down - 1)}${child}`;
        }
        if (up === 1 && down === 1) return half + word(person, "brother", "sister", "sibling");
        if (down === 1) {
            const uncle = word(person, "uncle", "aunt", "uncle or aunt");
            return up === 2 ? half + uncle : `${half}${times(up - 2)}great-${uncle}`;
        }
        if (up === 1) {
            const nephew = word(person, "nephew", "niece", "nephew or niece");
            return down === 2 ? half + nephew : `${half}${times(down - 2)}great-${nephew}`;
        }
        const degree = Math.min(up, down) - 1;
        const removed = Math.abs(up - down);
        return `${half}${ordinal(degree)} cousin${REMOVED[removed] ?? ` ${removed} times removed`}`;
    }

    /**
     * Who carries the same Y chromosome as someone, going by the tree: up from father to father, then down from father to
     * son. A woman has none, so her father's is followed.
     * @returns {{people: Set<object>, start: object|null}}
     */
    yLine(person) {
        const start = isMale(person) ? person : this.parentsOf(person, true).find(isMale);
        if (!start) return { people: new Set(), start: null };
        const up = this.reach([start], (p) => this.parentsOf(p, true).filter(isMale));
        const down = this.reach([...up.keys()], (p) => (isMale(p) ? this.childrenOf(p, true).filter(isMale) : []));
        return { people: new Set(down.keys()), start };
    }

    /** Who has the same mitochondrial DNA: up from mother to mother, then down to all the children of women. */
    mtLine(person) {
        const up = this.reach([person], (p) => this.parentsOf(p, true).filter(isFemale));
        // Only the women pass it on, and the first person may be a man.
        const down = this.reach([...up.keys()], (p) => (isFemale(p) ? this.childrenOf(p, true) : []));
        return { people: new Set(down.keys()), start: person };
    }

    /**
     * Who may share DNA of the X chromosome. A man has his only one from his mother; a father passes his to his daughters
     * alone.
     */
    xLine(person) {
        const up = this.reach([person], (p) => this.parentsOf(p, true).filter((q) => isFemale(q) || !isMale(p)));
        const down = this.reach([...up.keys()], (p) =>
            this.childrenOf(p, true).filter((c) => !isMale(p) || !isMale(c))
        );
        return { people: new Set(down.keys()), ancestors: new Set(up.keys()), start: person };
    }

    /**
     * The share of their autosomal DNA that relatives have in common with someone on average: a half for a parent, an
     * eighth for a first cousin.
     * @returns {Map<object, number>} only those who share some
     */
    sharedDna(person) {
        // Everyone who has an ancestor in common with the person; the others share nothing.
        const up = this.reach([person], (p) => this.parentsOf(p, true));
        const related = this.reach([...up.keys()], (p) => this.childrenOf(p, true));
        // Parents have to come before their children.
        const order = new Map();
        const place = (start) => {
            const stack = [[start, false]];
            const open = new Set();
            while (stack.length) {
                const [p, done] = stack.pop();
                if (order.has(p)) continue;
                if (done) order.set(p, order.size);
                else if (!open.has(p)) {
                    open.add(p);
                    stack.push([p, true], ...this.parentsOf(p, true).map((q) => [q, false]));
                }
            }
        };
        for (const p of related.keys()) place(p);

        // The coefficient of kinship: the chance that a piece of DNA from each is the same by descent.
        const known = new Map();
        const kinship = (a, b) => {
            if (!related.has(a) || !related.has(b)) return 0;
            const [first, last] = order.get(a) <= order.get(b) ? [a, b] : [b, a];
            // The younger is replaced by their parents until the two meet.
            const key = `${first.Id}|${last.Id}`;
            if (known.has(key)) return known.get(key);
            known.set(key, 0); // in case of a loop in the data
            const parents = this.parentsOf(last, true).slice(0, 2);
            const value =
                first === last
                    ? (1 + (parents.length === 2 ? kinship(...parents) : 0)) / 2
                    : parents.reduce((sum, parent) => sum + kinship(first, parent), 0) / 2;
            known.set(key, value);
            return value;
        };
        const shares = new Map();
        for (const p of [...related.keys()].sort((a, b) => order.get(a) - order.get(b))) {
            const share = p === person ? 1 : Math.min(kinship(person, p) * 2, 1);
            if (share > 0) shares.set(p, share);
        }
        return shares;
    }
}
