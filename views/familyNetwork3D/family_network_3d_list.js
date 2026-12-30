/*
 * 3D Family Network: the list of the people in the graph, beside it. Clicking a name picks out that person. It's also a way to
 * reach them without a mouse, and all that there is where the graph can't be drawn.
 */

import { makeButton } from "./family_network_3d_card.js";
import { yearOf } from "./family_network_3d_data.js";
import { count, make } from "./family_network_3d_dom.js";

const ROWS_AT_ONCE = 200; // more are added when the end comes near, as there can be thousands
const NEAR_END = 600; // in pixels

const compare = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: "base", numeric: true });

/** Like an index: "Clemens, Samuel Langhorne". */
function indexName(p) {
    if (p.isPrivate) return "Private person";
    const first = [p.FirstName || p.RealName, p.MiddleName].filter(Boolean).join(" ");
    return [p.LastNameAtBirth, first].filter(Boolean).join(", ") || p.Name;
}

export class PeopleList {
    /**
     * @param {HTMLElement} box
     * @param {object} view
     * @param {(profile: object) => void} view.onChoose
     */
    constructor(box, { onChoose }) {
        this.box = box;
        this.onChoose = onChoose;
        this.sortedBy = "name";
        this.backwards = false;
        this.people = [];
        this.chosen = null;
        this.scroller = box.querySelector(".fn3d-people-rows");
        this.scroller.addEventListener("scroll", () => {
            const { scrollTop, clientHeight, scrollHeight } = this.scroller;
            if (scrollTop + clientHeight > scrollHeight - NEAR_END) this.addRows();
        });
        this.scroller.addEventListener("click", (event) => {
            const { sort } = event.target.dataset;
            if (sort) this.sortBy(sort);
            const row = event.target.closest("tbody tr");
            if (row) this.onChoose(this.rows[row.rowIndex - 1].person);
        });
        // Up and down go through the list here, not through the family.
        this.scroller.addEventListener("keydown", (event) => {
            const row = event.target.closest("tbody tr");
            const next = { ArrowUp: row?.previousElementSibling, ArrowDown: row?.nextElementSibling }[event.key];
            if (!row || !/^Arrow/.test(event.key)) return;
            event.preventDefault();
            next?.querySelector("button").focus();
        });
    }

    /**
     * @param {object[]} people
     * @param {NetworkData} data
     */
    setPeople(people, data) {
        const numbered = data.numbers.size > 0;
        const byDegree = data.show === "relatives" && people.some((person) => data.steps.has(person.Id));
        this.columns = [
            ["name", "Name"],
            numbered && ["number", "No."],
            byDegree && ["number", "Degrees"],
            ["born", "Born"],
            ["died", "Died"],
            ["place", "Birthplace"],
        ].filter(Boolean);
        this.people = people.map((person) => ({
            person,
            name: indexName(person),
            number: numbered ? (data.numbers.get(person)?.numbers[0] ?? "") : (data.steps.get(person.Id) ?? ""),
            born: yearOf(person.BirthDate) || "",
            died: yearOf(person.DeathDate) || "",
            place: person.BirthLocation || "",
        }));
        if (!this.columns.some(([key]) => key === this.sortedBy)) this.sortedBy = "name";
        this.chosen = null;
        if (!this.box.hidden) this.draw();
    }

    show(on) {
        this.box.hidden = !on;
        if (on) this.draw();
    }

    sortBy(key) {
        this.backwards = key === this.sortedBy && !this.backwards;
        this.sortedBy = key;
        this.draw();
        this.scroller.querySelector(`[data-sort="${key}"]`).focus();
    }

    draw() {
        const { sortedBy: key, backwards } = this;
        this.rows = [...this.people].sort((a, b) => {
            // Those without a name or a date come last, either way.
            const lacking = (row) => row[key] === "" || (key === "name" && Boolean(row.person.isPrivate));
            if (lacking(a) !== lacking(b)) return lacking(a) ? 1 : -1;
            return (backwards ? -1 : 1) * compare(a[key], b[key]) || compare(a.name, b.name);
        });
        this.box.querySelector(".fn3d-people-count").textContent = count(this.rows.length, "person", "people");
        const heads = this.columns.map(([column, text]) => {
            const isSorted = column === key;
            const button = makeButton("", isSorted ? `${text} ${backwards ? "▾" : "▴"}` : text, `Sort by ${text}`);
            button.dataset.sort = column;
            const head = make("th", "", button);
            head.scope = "col";
            if (isSorted) head.ariaSort = backwards ? "descending" : "ascending";
            return head;
        });
        this.body = make("tbody", "");
        this.scroller.replaceChildren(make("table", "", make("thead", "", make("tr", "", ...heads)), this.body));
        this.scroller.scrollTop = 0;
        this.addRows();
        this.choose(this.chosen);
    }

    addRows(end = this.body.rows.length + ROWS_AT_ONCE) {
        const rows = this.rows.slice(this.body.rows.length, end).map((row) => {
            const cells = this.columns.map(([column]) => {
                if (column !== "name") {
                    const cell = make("td", `fn3d-people-${column}`, String(row[column]));
                    if (column === "place") cell.title = row.place; // it's cut off if it's long
                    return cell;
                }
                const button = makeButton("", row.name, row.person.Name ? `Show ${row.person.Name}` : "Show them");
                return make("td", "", button);
            });
            return make("tr", "", ...cells);
        });
        this.body.append(...rows);
    }

    /** Marks the person chosen in the graph, and scrolls to them. */
    choose(profile) {
        this.chosen = profile;
        if (this.box.hidden || !this.body) return;
        this.body.querySelector(".fn3d-current")?.classList.remove("fn3d-current");
        const index = profile ? this.rows.findIndex((row) => row.person === profile) : -1;
        if (index < 0) return;
        if (index >= this.body.rows.length) this.addRows(index + ROWS_AT_ONCE);
        const row = this.body.rows[index];
        row.classList.add("fn3d-current");
        // Only the list, not the whole page.
        const { top, bottom } = row.getBoundingClientRect();
        const view = this.scroller.getBoundingClientRect();
        const head = this.scroller.querySelector("thead").offsetHeight;
        if (top < view.top + head || bottom > view.bottom)
            this.scroller.scrollTop += top - view.top - this.scroller.clientHeight / 2;
    }
}
