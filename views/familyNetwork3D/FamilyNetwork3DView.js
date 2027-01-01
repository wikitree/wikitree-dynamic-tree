/*
 * 3D Family Network
 *
 * Loads the relatives, ancestors or descendants of someone, the people between two others, or those of a place, a surname or a
 * category; sorts them into groups connected by family links; and draws them in 3D, with time as the vertical axis.
 *
 * Based on WT3DTree ("WikiTree One Place Network"), written by Pierre Frappé to study the families of
 * Wambrechies.
 */

import { ADDRESS_PARAMS, openedWithGo, showInAddress, watchAddress } from "./family_network_3d_address.js";
import { fillCard, genderOf, lifespan, makeButton } from "./family_network_3d_card.js";
import { suggestCategories } from "./family_network_3d_categories.js";
import {
    APP_ID,
    NetworkData,
    SearchError,
    displayName,
    missingParents,
    normaliseId,
} from "./family_network_3d_data.js";
import { count, make } from "./family_network_3d_dom.js";
import { exportData, exportPaths, toJson, toWikitable, downloadSheet } from "./family_network_3d_export.js";
import { PeopleList } from "./family_network_3d_list.js";
import { StatisticsPanel } from "./family_network_3d_panel.js";
import { dnaPick, linesPick, pathPick, placeColours } from "./family_network_3d_picks.js";
import { canMakeVideo, record, recordLive, takePicture } from "./family_network_3d_record.js";
import { BRICK_WALLS, NetworkScene, loadThree } from "./family_network_3d_scene.js";
import { MOST, USUAL, distance, keepSetting, loadSettings, settingsIn } from "./family_network_3d_settings.js";
import { RELATIONS, template } from "./family_network_3d_template.js";

const MENTIONS_AT_FIRST = 5; // of those whose biographies mention someone who isn't here
const RELATIVE_MODES = ["relatives", "ancestors", "descendants"];
const NUMBERED = { ancestors: ["ancestor", "ancestors"], descendants: ["descendant", "descendants"] }; // who have numbers
// For the dots when several groups are shown: chosen to stay as distinct as possible for colour-blind people too. They
// aren't repeated, since two groups of the same colour would look like one.
const GROUP_COLOURS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const OTHER_COLOUR = "#8a8a8a";
const CHART_MARGIN = 16; // in pixels, as is the next: the space above and under the graph
const MIN_CHART_HEIGHT = 420;
const KEY_SETTING = "familyNetwork3D_key"; // in the local storage: whether the key was left shown or hidden
const PHONE = "(max-width: 600px)"; // as in the style sheet
const TOAST_TIME = 2500; // in milliseconds
const NO_3D =
    "The graph can't be drawn, because 3D pictures (WebGL) aren't available in this browser. Turning on hardware acceleration in " +
    "its settings, or using another browser, may help. The people are in the list; Save and Export work as usual.";
const MAX_IDS = 100; // the most getPeople accepts when it looks for relatives

/** How much of the top of the window a bar that stays there covers, if the page has one. */
function topBar() {
    let bottom = 0;
    for (const x of [innerWidth / 4, innerWidth / 2, (innerWidth * 3) / 4]) {
        for (let element = document.elementFromPoint(x, 1); element; element = element.parentElement) {
            if (/fixed|sticky/.test(getComputedStyle(element).position)) {
                bottom = Math.max(bottom, element.getBoundingClientRect().bottom);
                break;
            }
        }
    }
    return Math.min(bottom, innerHeight / 3);
}

/** Lower case, without accents or punctuation, as a list of words. */
function words(text) {
    return String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
}

const idList = (text) => text.split(",").map(normaliseId).filter(Boolean);

watchAddress();

window.FamilyNetwork3DView = class FamilyNetwork3DView extends View {
    meta() {
        return {
            title: "3D Family Network",
            description:
                "CC7 relatives, ancestors, descendants, connections, or the people of a place, a surname or a category, drawn in 3D " +
                "with time as the vertical axis.",
            docs: "",
            params: ADDRESS_PARAMS,
        };
    }

    async init(container_selector, person_id, params = {}) {
        const container = document.querySelector(container_selector);
        const withGo = openedWithGo();
        // The person chosen at the top of the page.
        const name = window.wtViewRegistry?.getCurrentWtId() || String(person_id);
        // The registry empties the container and calls init again, without close, when GO is pressed for the same view.
        // Then only the person changes: the tab and the settings stay as they are.
        if (this.root && withGo) {
            container.append(this.root);
            this.changePerson(name);
            await this.search(this.readForm());
            return;
        }
        this.close();
        container.innerHTML = template(USUAL, MOST);
        this.root = container.querySelector(".fn3d");
        const link = withGo ? {} : params;
        this.settings = { ...loadSettings(), ...settingsIn(link) };
        const { groups, statistics, born, play } = link;
        this.linked = { groups, statistics, born, play }; // to be shown once there are people
        this.addressed = {}; // the search in the address of the page
        this.dna = null; // {kind, person}, or {kind: "test", people, text}
        this.connection = null; // the people from one to the other, once they are known
        this.statistics = new StatisticsPanel(this.root, {
            scene: () => this.scene,
            data: () => this.data,
            onOpen: () => {
                this.showConnect(false);
                this.showDna(null);
            },
            onChange: () => this.showAddress(),
        });
        this.list = new PeopleList(this.$(".fn3d-people"), { onChoose: (profile) => this.chooseFromList(profile) });
        this.addEvents();
        this.showSettings();

        this.writeForm({ ids: name, ...link }, !withGo && !params.ids);
        await this.search(this.readForm());
    }

    /** Puts the person chosen at the top of the page in the tab that is open, or in the first one if it has no IDs. */
    changePerson(name) {
        if (this.mode === "matches") this.setMode("relatives");
        const { ids, from } = this.$(".fn3d-search").elements;
        const box = this.mode === "connection" ? from : ids;
        // The others in the list stay if it starts with this person already.
        if (idList(box.value)[0] !== normaliseId(name)) box.value = name;
    }

    /** Sets everything that is kept between visits. The choice of DNA waits for the people: see showResults. */
    showSettings() {
        const { ancestors, descendants, spouses, walls, repeats, photos, places } = this.settings;
        const { elements } = this.$(".fn3d-search");
        elements.ancestors.value = ancestors;
        elements.descendants.value = descendants;
        elements.spouses.checked = spouses;
        this.showWalls(walls);
        this.showRepeats(repeats);
        this.showPhotosOnly(photos);
        this.$(".fn3d-places").value = places;
        this.showPlaces();
    }

    keep(name, value) {
        this.settings = { ...this.settings, [name]: value };
        keepSetting(name, value);
    }

    /**
     * Fills in the boxes from a search. An address leaves out the usual numbers, so they count for more there than those kept.
     * @param {object} search as readForm gives it, or from an address or a file
     * @param {boolean} preferWords whether a place, a surname or a category counts for more than the IDs
     */
    writeForm(search, preferWords = !search.ids) {
        const { elements } = this.$(".fn3d-search");
        const text = (value) => String(value ?? "").trim();
        const byWords =
            search.show === "matches" || (preferWords && [search.place, search.surname, search.category].some(text));
        const show = search.show === "connection" || RELATIVE_MODES.includes(search.show) ? search.show : "relatives";
        const mode = byWords ? "matches" : show;
        for (const key of ["place", "surname", "centuries", "category"])
            elements[key].value = byWords ? text(search[key]) : "";
        const [from = "", to = ""] = text(search.ids).split(",");
        elements.ids.value = byWords ? "" : mode === "connection" ? from.trim() : text(search.ids);
        elements.from.value = byWords ? "" : from.trim();
        elements.to.value = mode === "connection" ? to.trim() : "";
        elements.degrees.value = distance("degrees", search.degrees);
        if (mode === "ancestors" || mode === "descendants") elements[mode].value = distance(mode, search.generations);
        if (mode === "descendants") elements.spouses.checked = text(search.spouses) !== "0";
        elements.relation.value = RELATIONS[search.relation] ? search.relation : 0;
        this.setMode(mode);
    }

    /** What to search for, going by the boxes of the tab that is open. */
    readForm() {
        const { elements } = this.$(".fn3d-search");
        const text = (key) => elements[key].value.trim();
        const { mode } = this;
        if (mode === "matches") {
            return Object.fromEntries(["place", "surname", "centuries", "category"].map((key) => [key, text(key)]));
        }
        if (mode === "connection") {
            const ids = ["from", "to"].map((key) => normaliseId(text(key)));
            return { show: mode, ids: ids.join(","), relation: Number(elements.relation.value) };
        }
        const ids = idList(text("ids")).join(",");
        if (mode === "relatives") return { show: mode, ids, degrees: Number(elements.degrees.value) };
        const search = { show: mode, ids, generations: Number(elements[mode].value) };
        if (mode === "descendants" && !elements.spouses.checked) search.spouses = "0";
        return search;
    }

    /** Opens one of the tabs above the boxes. */
    setMode(mode) {
        this.mode = mode;
        for (const tab of this.root.querySelectorAll("[data-mode]"))
            tab.ariaSelected = String(tab.dataset.mode === mode);
        for (const field of this.root.querySelectorAll("[data-modes]")) {
            field.hidden = !field.dataset.modes.split(" ").includes(mode);
        }
    }

    /** Puts the first person of a search in the box at the top of the page. */
    showPerson({ ids }) {
        const [first] = idList(ids || "");
        const box = document.querySelector("#wt-id-text");
        if (first && box) box.value = first;
    }

    /**
     * Puts the tab that is open with its settings, and what is shown in the graph, in the address.
     * @param {object} search from readForm; the one that is there already if only the graph has changed
     */
    showAddress(search = this.addressed) {
        this.addressed = search;
        const name = window.wtViewRegistry?.getCurrentWtId();
        if (!this.root || !name) return;
        const { place, surname, category } = search;
        // Until there are people, what a link or the settings kept ask for is still to come.
        const waiting = !this.data;
        const dna = waiting ? this.settings.dna : this.dna?.kind;
        const shown = {
            show: search.show || (place || surname || category ? "" : "matches"),
            ids: search.ids?.replace(/^,|,$/g, ""),
            walls: this.$(".fn3d-walls").checked ? "1" : "",
            repeats: NUMBERED[search.show] && this.repeatsShown ? "1" : "",
            photos: this.$(".fn3d-photos").checked ? "1" : "",
            places: this.$(".fn3d-places").value,
            dna: dna === "test" ? "" : dna,
            ...(waiting || this.linked ? this.linked : this.statistics.state),
            groups: waiting ? this.linked?.groups : this.groupsForAddress(search),
        };
        const generations = USUAL[search.show];
        showInAddress(name, { ...search, ...shown }, { show: "relatives", degrees: USUAL.degrees, generations });
    }

    /** The group that is shown at first: that of the first ID asked for, or else the biggest one. */
    firstGroup(data) {
        return data.root?.group || data.groups.keys().next().value;
    }

    /**
     * The groups shown, for the address: "all", "none" or the ID of someone in each; nothing if it's only the usual one.
     * @param {object} search what is in the address with them; the groups mean nothing for another search than their own
     */
    groupsForAddress(search) {
        const { data, shownGroups } = this;
        if (JSON.stringify(search) !== JSON.stringify(this.searchedFor) || data.groups.size < 2) return "";
        if (!shownGroups.size) return "none";
        if (shownGroups.size === data.groups.size) return "all";
        if (shownGroups.size === 1 && shownGroups.has(this.firstGroup(data))) return "";
        // Private people can't be looked up by their ID, so somebody else has to stand for the group.
        const ids = [...shownGroups].map((name) => data.groups.get(name)?.find((p) => p.Name && !p.isPrivate)?.Name);
        return ids.filter(Boolean).join(",");
    }

    /** The groups to show at first: those that a link asks for, as far as they are here, or else the usual one. */
    groupsToShow(data) {
        const asked = this.linked?.groups;
        if (asked === "all") return [...data.groups.keys()];
        if (asked === "none") return [];
        const found = idList(asked || "").map((id) => data.byName.get(id)?.group);
        const names = [...new Set(found.filter(Boolean))];
        return names.length ? names : [this.firstGroup(data)].filter(Boolean);
    }

    close() {
        this.loading?.abort();
        this.loading = null;
        this.connecting?.abort();
        this.connecting = null;
        this.recording?.abort();
        this.recording = null;
        this.live = null;
        clearTimeout(this.drawTimer);
        clearTimeout(this.toastTimer);
        this.scene?.destroy();
        this.scene = null;
        this.data = null;
        this.loaded = null; // {search, data}: the last search for relatives, and everyone it found
        this.root = null;
        $(document).off(".fn3d");
        $(window).off("resize.fn3d");
    }

    $(selector) {
        return this.root.querySelector(selector);
    }

    addEvents() {
        const help = $(this.$(".fn3d-help"));
        help.draggable({ cancel: "button" });
        this.$(".fn3d-help-btn").addEventListener("click", () => {
            // Back to its own place, in case it was dragged out of reach.
            if (help.is(":hidden")) help.css({ top: "", left: "" });
            help.slideToggle();
        });
        this.$(".fn3d-help-close").addEventListener("click", () => help.slideUp());
        help.on("dblclick", () => help.slideUp());
        $(document).on("keyup.fn3d", (event) => {
            if (event.key !== "Escape") return;
            if (this.recording && !this.live) {
                this.recording.abort();
                return;
            }
            help.slideUp();
            this.showMenu(false);
            if (!this.$(".fn3d-recorder").hidden && !this.live) {
                this.showRecord(false);
                return;
            }
            if (this.scene?.selected >= 0) this.scene.select(-1);
            else if (this.$(".fn3d-found").hasChildNodes()) this.clearFind();
            else {
                this.showConnect(false);
                this.statistics.back();
            }
        });

        $(document).on("keydown.fn3d", (event) => this.walk(event));
        $(window).on("resize.fn3d", () => this.fitChart());

        const form = this.$(".fn3d-search");
        suggestCategories(form.elements.category, this.$(".fn3d-suggestions"), APP_ID, () => {});
        this.$(".fn3d-modes").addEventListener("click", (event) => {
            const { mode } = event.target.dataset;
            if (!mode || mode === this.mode) return;
            const { ids, from } = form.elements;
            // The person goes along to the other tab.
            if (mode === "connection") from.value = idList(ids.value)[0] || from.value;
            else if (this.mode === "connection") ids.value = from.value || ids.value;
            this.setMode(mode);
            this.showAddress(this.readForm());
        });
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            this.search(this.readForm());
        });
        form.addEventListener("change", ({ target }) => {
            if (target.name === "ancestors" || target.name === "descendants")
                this.keep(target.name, Number(target.value));
            else if (target.name === "spouses") this.keep("spouses", target.checked);
        });
        // Fewer degrees or generations of what has been loaded can be shown at once.
        form.addEventListener("change", (event) => {
            if (!["degrees", "ancestors", "descendants", "spouses", "relation"].includes(event.target.name)) return;
            const search = this.readForm();
            if (!this.loading && this.isLoaded(search)) this.showLoaded(search);
            else this.showAddress(search);
        });
        this.$(".fn3d-clear").addEventListener("click", () => this.clear());
        this.$(".fn3d-save").addEventListener("click", () => this.save());
        const file = this.$(".fn3d-file");
        this.$(".fn3d-load").addEventListener("click", () => file.click());
        file.addEventListener("change", () => {
            if (file.files[0]) this.loadFile(file.files[0]);
            file.value = ""; // so that the same file can be chosen again
        });
        this.$(".fn3d-export-btn").addEventListener("click", () => this.showMenu(this.$(".fn3d-menu").hidden));
        this.$(".fn3d-menu").addEventListener("click", (event) => {
            if (!event.target.dataset.export) return;
            this.showMenu(false);
            this.export(event.target.dataset.export);
        });
        $(document).on("click.fn3d", (event) => {
            if (!event.target.closest?.(".fn3d-export")) this.showMenu(false);
        });
        this.$(".fn3d-copy-link").addEventListener("click", () => this.copyLink());
        this.$(".fn3d-cancel").addEventListener("click", () => this.loading?.abort());
        this.$(".fn3d-options-btn").addEventListener("click", () => {
            this.showOptions(!this.$(".fn3d-picks").classList.contains("fn3d-open"));
        });
        // On a phone, what a button opens would be under the options.
        this.$(".fn3d-picks").addEventListener("click", (event) => {
            if (event.target.closest("button")) this.showOptions(false);
        });
        this.$(".fn3d-people-btn").addEventListener("click", () => this.showList(this.$(".fn3d-people").hidden));
        this.$(".fn3d-people-close").addEventListener("click", () => {
            this.showList(false);
            this.$(".fn3d-people-btn").focus();
        });
        this.$(".fn3d-groups").addEventListener("click", (event) => {
            if (event.target.matches("button")) this.drawGroups([event.target.parentElement.dataset.group]);
        });
        this.$(".fn3d-groups").addEventListener("change", (event) => {
            this.toggleGroup(event.target.parentElement.dataset.group, event.target.checked);
        });
        this.$(".fn3d-sort").addEventListener("change", () => this.sortGroups());
        this.$(".fn3d-bio").addEventListener("change", () => this.drawGroups(this.shownGroups));
        this.$(".fn3d-show-all").addEventListener("click", () => this.drawGroups(this.data.groups.keys()));
        this.$(".fn3d-groups-btn").addEventListener("click", () => this.showGroupList(this.$(".fn3d-results").hidden));
        const find = this.$(".fn3d-find");
        find.addEventListener("submit", (event) => {
            event.preventDefault();
            this.find(find.querySelector("input").value.trim());
        });
        // Emptied with its own ×.
        find.querySelector("input").addEventListener("search", (event) => event.target.value || this.find(""));
        this.$(".fn3d-zoom").addEventListener("click", (event) => {
            const zoom = event.target.closest("button")?.dataset.zoom;
            if (!zoom || !this.scene) return; // or it's the button for the full screen
            if (zoom === "reset") this.scene.resetView();
            else this.scene.zoom(Number(zoom));
        });
        this.$(".fn3d-walls").addEventListener("change", (event) => {
            this.keep("walls", event.target.checked);
            this.showWalls(event.target.checked);
            this.showAddress();
        });
        this.$(".fn3d-repeats").addEventListener("change", (event) => {
            this.keep("repeats", event.target.checked);
            this.showRepeats(event.target.checked);
            this.showAddress();
        });
        this.$(".fn3d-photos").addEventListener("change", (event) => {
            this.keep("photos", event.target.checked);
            this.showPhotosOnly(event.target.checked);
            this.showAddress();
        });
        this.$(".fn3d-places").addEventListener("change", (event) => {
            this.keep("places", event.target.value);
            this.showPlaces();
            this.showAddress();
        });
        this.$(".fn3d-dna").addEventListener("change", (event) => {
            const kind = event.target.value;
            this.keep("dna", kind);
            this.showDna(kind ? { kind, person: this.data?.root } : null);
        });
        this.$(".fn3d-key-btn").addEventListener("click", () => {
            const on = this.$(".fn3d-key").hidden;
            this.showKey(on);
            localStorage.setItem(KEY_SETTING, on ? "shown" : "hidden");
        });
        const setting = localStorage.getItem(KEY_SETTING);
        this.showKey(setting ? setting === "shown" : !matchMedia(PHONE).matches);
        this.addConnectEvents();
        this.addRecordEvents();
        const chart = this.$(".fn3d-chart");
        this.$(".fn3d-fullscreen").addEventListener("click", () => {
            const change = document.fullscreenElement ? document.exitFullscreen() : chart.requestFullscreen();
            change.catch((error) => this.setStatus(`Full screen isn't possible here: ${error.message}`));
        });
        chart.addEventListener("fullscreenchange", () => {
            const on = document.fullscreenElement === chart;
            chart.querySelector(".fn3d-fullscreen").textContent = on ? "Leave full screen" : "Full screen";
        });
    }

    setStatus(message) {
        this.$(".fn3d-status").textContent = message;
    }

    /** Empties everything except the settings that are kept, and stops a search that is still running. */
    clear() {
        this.loading?.abort();
        this.loading = null;
        this.loaded = null;
        this.clearResults();
        for (const form of this.root.querySelectorAll("form")) form.reset();
        this.$(".fn3d-sort").value = "size";
        this.$(".fn3d-bio").checked = true;
        this.showSettings();
        this.showLoading(false);
        this.setStatus("");
        this.linked = null;
        this.showAddress(this.readForm());
        this.$("[data-modes]:not([hidden]) input").focus();
    }

    /** What the colours mean, which covers part of the graph. What was found stays in view without it. */
    showKey(on) {
        this.$(".fn3d-key").hidden = !on;
        const button = this.$(".fn3d-key-btn");
        button.textContent = on ? "Key ▾" : "Key ▴";
        button.title = on ? "Hide the key" : "Show what the colours mean";
        button.ariaExpanded = String(on);
    }

    showMenu(on) {
        this.$(".fn3d-menu").hidden = !on;
        this.$(".fn3d-export-btn").ariaExpanded = String(on);
    }

    showLoading(on) {
        this.$(".fn3d-cancel").classList.toggle("fn3d-off", !on);
        this.$(".fn3d-loading").hidden = !on;
    }

    /** @param {object} search from readForm */
    async search(search) {
        this.loading?.abort();
        this.loading = null;
        this.showLoading(false);
        const { show, place, surname, category } = search;
        const ids = idList(search.ids || "");
        const problem =
            show === "connection"
                ? (ids.length !== 2 && "Type the WikiTree IDs of two people.") ||
                  (ids[0] === ids[1] && "Those are the same person.")
                : show
                ? (!ids.length && "Type a WikiTree ID first.") ||
                  (ids.length > MAX_IDS && `Please list at most ${MAX_IDS} IDs.`)
                : !place && !surname && !category && "Type a place, a surname or a category first.";
        if (problem) {
            this.setStatus(problem);
            return;
        }

        this.showPerson(search);
        this.loaded = null;
        this.clearResults();
        this.showAddress(search); // without the groups of the people who were here before
        const loading = (this.loading = new AbortController());
        const current = () => this.loading === loading;
        this.showLoading(true);
        const data = new NetworkData((message) => current() && this.setStatus(message), loading.signal);
        try {
            let path = null;
            if (show === "connection") {
                path = await data.loadConnection(ids, search.relation);
                data.searched.add(path[0]).add(path.at(-1));
                data.addNumbers();
            } else {
                if (show) await data.loadIds(ids, search.degrees || search.generations, show, search.spouses !== "0");
                else await data.loadSearch(search);
                if (!current() || loading.signal.aborted) return;
                data.build();
            }
            if (!current()) return;
            this.searchedFor = search;
            if (RELATIVE_MODES.includes(show)) this.loaded = { search, data };
            this.connection = path;
            await this.showResults(data, this.groupsToShow(data));
        } catch (error) {
            // A newer search, or another view, has taken over.
            if (!current()) return;
            this.setStatus(this.explain(error, loading));
        } finally {
            if (current()) {
                this.loading = null;
                this.showLoading(false);
            }
        }
    }

    /** Whether everyone in this search has been loaded already, by a search that went at least as far. */
    isLoaded({ show, ids, degrees, generations, spouses }) {
        if (!this.loaded) return false;
        const { search, data } = this.loaded;
        const enough = spouses === "0" || search.spouses !== "0";
        return show === search.show && ids === search.ids && enough && (degrees || generations) <= data.completeTo;
    }

    /** Shows the people of a search from those who have been loaded. */
    async showLoaded(search) {
        const top = window.scrollY;
        this.showAddress(search);
        const { data: all } = this.loaded;
        const data = all.within(search.degrees || search.generations, search.spouses !== "0");
        this.clearResults();
        data.build();
        this.searchedFor = search;
        this.connection = null;
        await this.showResults(data, this.groupsToShow(data), false);
        if (this.data !== data) return;
        this.setStatus(
            `${this.$(".fn3d-status").textContent} These people were already loaded: press Go to ask WikiTree again.`
        );
        window.scrollTo(window.scrollX, top); // the page was shorter for a moment
    }

    /** What to say when something couldn't be loaded. */
    explain(error, loading) {
        if (loading.signal.aborted) return "Cancelled.";
        if (error instanceof SearchError) return error.message;
        console.error(error);
        return `Something went wrong: ${error.message}`;
    }

    async showResults(data, groupNames, scroll = true) {
        this.data = data;
        this.showGroups();
        // Without any groups ticked, there is still a line that says what to do.
        if (groupNames.length || data.groups.size) await this.drawGroups(groupNames);
        const { linked } = this;
        if (this.data === data) this.linked = null;
        if (this.connection) this.showConnection();
        else if ((linked?.statistics || linked?.play) && this.data === data && this.statistics.openAt(linked));
        else if (this.settings.dna && this.scene && this.data === data)
            // Statistics and Connect turn it off, but only until the next search.
            this.showDna({ kind: this.settings.dna, person: data.root });
        if (this.data === data) this.showAddress();
        if (scroll) this.scrollToChart();
    }

    /** "3D_Family_Network_Wambrechies_2026-12-23_10-15-00", for the files. */
    fileName() {
        const { show, ids, degrees, generations, place, surname, centuries, category } = this.searchedFor;
        const search = ids
            ? [ids.split(",").slice(0, 3).join("_"), degrees ? `CC${degrees}` : `${show}${generations || ""}`]
            : [category, place, surname, centuries];
        const now = new Date();
        const local = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
        return ["3D_Family_Network", ...search, local.replace("T", "_").replaceAll(":", "-")]
            .filter(Boolean)
            .join("_")
            .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "_");
    }

    download(text, name) {
        saveAs(new Blob([text], { type: "application/json" }), name);
    }

    save() {
        this.download(this.data.toFile(this.searchedFor, [...this.shownGroups]), `${this.fileName()}.json`);
    }

    async loadFile(file) {
        let loaded;
        try {
            loaded = NetworkData.fromFile(await file.text());
        } catch (error) {
            // What is on the screen stays there.
            if (this.root) this.setStatus(`${file.name}: ${error.message}`);
            return;
        }
        if (!this.root) return;
        this.clear();
        const { data, search, shownGroups } = loaded;
        this.writeForm(search);
        this.searchedFor = search;
        this.showPerson(search);
        this.showAddress(search);
        if (search.show === "connection") {
            const [from, to] = idList(search.ids || "").map((id) => data.byName.get(id));
            this.connection = from && to ? data.kin.shortestPath(from, to) : null;
        }
        await this.showResults(data, shownGroups);
    }

    async export(format) {
        const message = this.$(".fn3d-exported");
        if (format === "picture") {
            this.savePicture();
            return;
        }
        const everyone = this.$(".fn3d-export select").value === "all";
        const groupNames = everyone ? null : this.shownGroups;
        const exported = exportData(this.data, this.groupInfo, groupNames);
        const who = count(exported.people.length, "person", "people");
        if (!exported.people.length) {
            message.textContent = "No groups are shown. Tick a group, or choose “everyone found”.";
        } else if (format === "wikitable") {
            try {
                await navigator.clipboard.writeText(toWikitable(exported));
                message.textContent = `Wikitable of ${who} copied. Paste it into a WikiTree page.`;
            } catch (error) {
                message.textContent = `The wikitable couldn't be copied: ${error.message}`;
            }
        } else if (format === "json") {
            // Not the name of a saved file, which is JSON too, but which only Load can use.
            this.download(toJson(exported, this.searchedFor), `${this.fileName()}_export.json`);
            message.textContent = `${who} exported.`;
        } else {
            message.textContent = "Making the spreadsheet…"; // the page can't change again until it's done
            const { data } = this;
            await new Promise((resolve) => setTimeout(resolve, 50));
            if (this.data !== data) return;
            const paths = exportPaths(data, groupNames);
            downloadSheet(exported, paths, `${this.fileName()}.xlsx`);
            const all = !paths || paths.rows.length === paths.total ? "" : ` of ${paths.total.toLocaleString("en")}`;
            const lines = paths ? `, with ${paths.rows.length.toLocaleString("en")}${all} paths` : "";
            message.textContent = `${who} exported${lines}.`;
        }
    }

    /** What the pictures are called: who was searched for, and how. */
    pictureTitle() {
        const { show, ids, degrees, generations, place, surname, centuries, category } = this.searchedFor;
        if (!ids) return [category, surname, place, centuries].filter(Boolean).join(", ");
        const names = idList(ids).map((id) => {
            const person = this.data.byName.get(id);
            return person && !person.isPrivate ? displayName(person) : id;
        });
        const who = names.length > 3 ? `${names[0]} and ${names.length - 1} others` : names.join(" and ");
        if (show === "connection") return `Connection: ${who}`;
        if (show === "relatives") return `${who}: CC${degrees}`;
        return `${who}: ${count(generations, "generation", "generations")} of ${show}`;
    }

    async savePicture() {
        const message = this.$(".fn3d-exported");
        const { scene } = this;
        if (!scene || this.recording) {
            message.textContent = scene ? "A recording is being made." : "There is no graph to make a picture of.";
            return;
        }
        message.textContent = "Making the picture…";
        const name = `${this.fileName()}.png`;
        this.recording = new AbortController(); // so that nothing else is recorded meanwhile
        const { recording } = this;
        this.setBusy(true);
        try {
            const { blob, missing } = await takePicture(scene, this.$(".fn3d-stage"), this.pictureTitle());
            if (this.recording !== recording || recording.signal.aborted) return;
            saveAs(blob, name);
            message.textContent = `Picture saved.${this.withoutPhotos(missing)}`;
        } catch (error) {
            console.error(error);
            if (this.recording === recording) message.textContent = `The picture couldn't be made: ${error.message}`;
        } finally {
            if (this.recording === recording) {
                this.recording = null;
                this.setBusy(false);
            }
        }
    }

    withoutPhotos(missing) {
        return missing ? ` ${count(missing, "photo", "photos")} couldn't be included.` : "";
    }

    async copyLink() {
        const message = this.$(".fn3d-exported");
        try {
            await navigator.clipboard.writeText(location.href);
            message.textContent = "Link copied.";
        } catch (error) {
            message.textContent = `The link couldn't be copied. Copy it from the address bar instead. (${error.message})`;
        }
    }

    clearResults() {
        this.stopRecording();
        this.showRecord(false);
        this.$(".fn3d-save").disabled = true;
        this.$(".fn3d-export-btn").disabled = true;
        this.showMenu(false);
        this.$(".fn3d-exported").textContent = "";
        clearTimeout(this.drawTimer);
        this.showConnect(false);
        this.showDna(null);
        this.statistics.reset();
        this.scene?.destroy();
        this.scene = null;
        this.data = null;
        this.list.setPeople([], { numbers: new Map(), steps: new Map() });
        this.$(".fn3d-chart").hidden = true;
        this.$(".fn3d-card").hidden = true;
        this.$(".fn3d-found").textContent = "";
    }

    showGroups() {
        const { people, links, groups, truncated, withoutBios, dataDate, savedDate } = this.data;
        const alone = [...people.values()].filter((p) => !p.group).length;
        let message = `${count(people.size, "person", "people")}, ${count(links.size, "link", "links")}`;
        if (groups.size !== 1) message += `, ${groups.size.toLocaleString("en")} connected groups`;
        if (alone) message += `; ${count(alone, "person isn't", "people aren't")} connected to anyone else here`;
        message += ".";
        const hidden = [...people.values()].filter((p) => p.isPrivate).length;
        if (hidden) message += ` ${count(hidden, "of them is", "of them are")} private, and shown without a name.`;
        if (!groups.size) {
            message +=
                " There is nothing to draw. If they are private, log in with the Apps Login button to see those you have access to.";
        }
        if (groups.size && this.isSplit(groups.size + alone)) {
            message +=
                " The separate parts are probably joined through private people, whom WikiTree leaves out. If you aren't logged in, use the Apps Login button, then press Go again, to include those you have access to.";
        }
        if (truncated) message += " There were too many people to load them all, so these are the nearest.";
        if (withoutBios)
            message += " The links from biographies are left out, as they aren't loaded when there are so many people.";
        if (dataDate) message += ` Profiles added since ${dataDate} may be missing.`;
        if (savedDate) message += ` Loaded from a file saved on ${savedDate}.`;
        this.setStatus(message);

        // Nothing to choose from, and nothing to look for, if everyone is in one group.
        const oneGroup = groups.size === 1 && !alone;
        this.groupInfo = this.data.groupInfo();
        this.groupColours = new Map(); // of the groups shown
        this.shownGroups = new Set();
        const list = this.$(".fn3d-groups");
        list.replaceChildren();
        for (const [name, { label, size, earliest, year }] of this.groupInfo) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = label;
            button.title = earliest ? `Earliest: ${displayName(earliest)} (${earliest.Name}), ${year}` : "No dates";
            const tick = document.createElement("input");
            tick.type = "checkbox";
            tick.ariaLabel = `Show ${label}`;
            const dot = document.createElement("b");
            dot.className = "fn3d-dot";
            dot.classList.add("fn3d-off");
            const total = document.createElement("small");
            total.textContent = size.toLocaleString("en");
            total.title = `${size} people`;
            const group = document.createElement("span");
            group.className = "fn3d-group";
            group.dataset.group = name;
            group.append(tick, dot, button, total);
            list.append(group);
        }
        this.sortGroups();
        this.$(".fn3d-groups-btn").hidden = groups.size < 2;
        this.$(".fn3d-groups-btn").textContent = `Groups (${groups.size.toLocaleString("en")})`;
        this.showGroupList(groups.size > 1);
        this.$(".fn3d-save").disabled = !people.size;
        this.$(".fn3d-export-btn").disabled = !people.size;
        const who = this.$(".fn3d-export select");
        who.disabled = oneGroup;
        who.value = groups.size && !oneGroup ? "shown" : "all";
    }

    /**
     * Whether a CC7 is in more pieces than it should be. Everyone in it is connected to someone who was searched for, so there
     * should be no more pieces than IDs. WikiTree counts the degrees through private people, but doesn't say who they are.
     */
    isSplit(pieces) {
        const { show, ids } = this.searchedFor || {};
        return show === "relatives" && pieces > idList(ids || "").length;
    }

    showGroupList(on) {
        this.$(".fn3d-results").hidden = !on;
        this.$(".fn3d-groups-btn").setAttribute("aria-pressed", on);
    }

    sortGroups() {
        const byName = (a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base", numeric: true });
        const bySize = (a, b) => b.size - a.size;
        const orders = {
            size: (a, b) => bySize(a, b) || byName(a, b),
            name: byName,
            // Groups without dates have an infinite year, so they come last.
            earliest: (a, b) => (a.year === b.year ? bySize(a, b) : a.year - b.year),
        };
        const order = orders[this.$(".fn3d-sort").value];
        const list = this.$(".fn3d-groups");
        const info = (group) => this.groupInfo.get(group.dataset.group);
        list.append(...[...list.children].sort((a, b) => order(info(a), info(b))));
        list.scrollTop = 0;
    }

    /** Shows only these groups, and ticks them in the list. */
    async drawGroups(names) {
        clearTimeout(this.drawTimer);
        this.shownGroups = new Set(names);
        for (const group of this.root.querySelectorAll(".fn3d-group")) {
            const shown = this.shownGroups.has(group.dataset.group);
            group.classList.toggle("fn3d-current", shown);
            group.querySelector("input").checked = shown;
        }
        this.colourGroups();
        this.showAddress();
        const data = this.data;
        const lib = await loadThree();
        // Something else may have been asked for while three.js was loading.
        if (!this.root || this.data !== data) return;
        this.stopRecording();
        this.scene?.destroy();
        this.scene = null;
        this.$(".fn3d-card").hidden = true;
        this.$(".fn3d-found").textContent = "";
        this.$(".fn3d-chart").hidden = !data.groups.size;
        const empty = this.$(".fn3d-empty");
        empty.hidden = this.shownGroups.size > 0;
        empty.textContent = "Tick a group, or click its name, to see it here.";
        if (!this.shownGroups.size) {
            this.list.setPeople([], data);
            return;
        }
        this.$(".fn3d-loading").hidden = true; // it would be measured as well
        this.fitChart();
        const several = this.shownGroups.size > 1;
        const colourOf = several ? (profile) => this.groupColours.get(profile.group) || OTHER_COLOUR : null;
        const graph = data.graphOf(this.shownGroups, this.$(".fn3d-bio").checked);
        this.$(".fn3d-non-biological").hidden = !graph.links.some((l) => l.nonBiological);
        this.$(".fn3d-bio-key").hidden = ![...data.links.values()].some((l) => l.type === "bio");
        this.list.setPeople(
            graph.nodes.map((node) => node.profile),
            data
        );
        try {
            this.scene = new NetworkScene(lib, this.$(".fn3d-graph"), graph, colourOf, {
                onSelect: (profile, family) => this.showCard(profile, family),
                overlayFor: (profile) => this.pickFor(profile),
                isPhoto: (profile) => data.isPhoto(profile),
                numbers: data.numbers,
                start: data.root,
            });
        } catch (error) {
            if (!/WebGL/i.test(error.message)) throw error;
            console.error(error);
            this.$(".fn3d-graph").replaceChildren();
            empty.textContent = NO_3D;
            empty.hidden = false;
            this.showRecord(false);
            this.showList(!matchMedia(PHONE).matches); // there, it would cover the message
        }
        this.$(".fn3d-chart").classList.toggle("fn3d-no-3d", !this.scene);
        if (!this.scene) return;
        this.showPlaces();
        if (this.wallsShown) this.showWalls(true);
        this.showRepeats(this.repeatsShown);
        this.showPhotosOnly(this.$(".fn3d-photos").checked);
        this.scene.refresh();
        this.statistics.refresh();
    }

    /** What to pick out in the graph when this person, or nobody, is chosen; null for their close family. */
    pickFor(profile) {
        const { data, dna, connection } = this;
        if (connection) return pathPick(data.kin, connection);
        if (dna?.kind === "test")
            return { people: dna.people, link: (_, a, b) => dna.people.has(a) && dna.people.has(b) };
        if (dna) {
            if (profile && !profile.isPrivate) dna.person = profile;
            const { pick, text } = dnaPick(data, dna.kind, dna.person);
            this.$(".fn3d-dna-key").textContent = text;
            return pick;
        }
        return this.statistics.pick(profile) || (profile && linesPick(data, profile));
    }

    /** @param {?{kind: string, person: ?object}} dna see DNA_KINDS; or null for nothing */
    showDna(dna) {
        this.dna = dna;
        this.showAddress();
        const select = this.$(".fn3d-dna");
        select.value = dna && dna.kind !== "test" ? dna.kind : "";
        select.classList.toggle("fn3d-on", Boolean(dna));
        this.$(".fn3d-dna-key").textContent = dna?.text || "";
        if (!dna) {
            this.scene?.refresh();
            return;
        }
        this.showConnect(false);
        this.statistics.close();
        if (this.scene?.selected >= 0) dna.person = this.scene.nodes[this.scene.selected].profile;
        this.scene?.refresh();
    }

    /** Clouds of colour for the countries or regions, if they are asked for. */
    showPlaces() {
        const select = this.$(".fn3d-places");
        const key = this.$(".fn3d-places-key");
        select.classList.toggle("fn3d-on", Boolean(select.value));
        key.replaceChildren();
        if (!this.scene) return;
        if (!select.value) {
            this.scene.showClouds(null);
            return;
        }
        const people = this.scene.nodes.map((node) => node.profile);
        const { colours, key: places } = placeColours(people, select.value);
        this.scene.showClouds(colours);
        for (const { name, colour, count: total } of places) {
            const cloud = make("b", "fn3d-cloud");
            cloud.style.background = colour;
            key.append(make("span", "", cloud, ` ${name}: ${total.toLocaleString("en")}`));
        }
        if (!places.length) key.append("Nobody here has a place of birth or death.");
    }

    addConnectEvents() {
        const form = this.$(".fn3d-connect form");
        this.$(".fn3d-connect-btn").addEventListener("click", () => {
            const { hidden } = this.$(".fn3d-connect");
            if (hidden) this.startConnection();
            else this.showConnect(false);
        });
        this.$(".fn3d-connect-close").addEventListener("click", () => this.showConnect(false));
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            this.connect();
        });
        form.addEventListener("reset", () => {
            this.connecting?.abort();
            this.connection = null;
            this.$(".fn3d-connection").replaceChildren();
            this.scene?.select(-1);
            this.scene?.refresh();
        });
    }

    /** Opens the box for connecting two people, with the person chosen as the first of them. */
    startConnection() {
        const chosen = this.scene?.nodes[this.scene.selected]?.profile;
        this.showConnect(true);
        this.scene?.select(-1);
        this.$(".fn3d-connect form").elements.one.value = chosen?.Name || "";
    }

    showConnect(on) {
        const box = this.$(".fn3d-connect");
        const wasOpen = !box.hidden;
        if (on) {
            this.showDna(null);
            this.statistics.close();
        }
        box.hidden = !on;
        this.$(".fn3d-connect-btn").setAttribute("aria-pressed", on);
        if (!on && wasOpen) box.querySelector("form").reset(); // and that takes the connection out of the graph
    }

    /** Someone was clicked while the box for connecting two people is open. */
    chooseForConnection(profile) {
        const { one, other } = this.$(".fn3d-connect form").elements;
        if (!profile.Name || this.connection || (one.value && other.value)) return;
        if (!one.value) one.value = profile.Name;
        else if (normaliseId(one.value) !== normaliseId(profile.Name)) {
            other.value = profile.Name;
            this.connect();
        }
    }

    /**
     * Shows how the two people in the box are connected: at once from the people here, if they can be. WikiTree is asked as
     * well, and if it knows a shorter way, or the only one, the people on it are added to the graph.
     */
    async connect() {
        const { one, other, relation } = this.$(".fn3d-connect form").elements;
        const ids = [one, other].map((input) => normaliseId(input.value));
        const answer = this.$(".fn3d-connection");
        if (!ids[0] || !ids[1] || ids[0] === ids[1]) {
            answer.textContent = "Choose two people.";
            return;
        }
        this.connecting?.abort();
        const connecting = (this.connecting = new AbortController());
        const { data } = this;
        const current = () => this.connecting === connecting && this.data === data;
        const [from, to] = ids.map((id) => data.byName.get(id));
        const own = relation.value === "0" && from && to ? data.kin.shortestPath(from, to) : null;
        this.connection = own;
        if (own) {
            if (!this.shownGroups.has(from.group)) await this.drawGroups([...this.shownGroups, from.group]);
            if (!current() || connecting.signal.aborted) return;
            this.showConnection();
            if (own.length <= 2) return; // nothing can be shorter
        }

        const { signal, onStatus } = data;
        const loading = this.$(".fn3d-connect-loading");
        const shown = this.scene?.nodes.map((node) => node.profile) || [];
        // What was found here stays in view while WikiTree is asked.
        const say = (text) => ((own ? this.$(".fn3d-connection-note") : answer).textContent = text);
        loading.hidden = Boolean(own);
        try {
            data.signal = connecting.signal;
            data.onStatus = (message) => current() && say(own ? "Looking for a shorter way on WikiTree…" : message);
            const path = await data.loadConnection(ids, Number(relation.value), own?.length);
            if (!current() || connecting.signal.aborted) return;
            if (!path) {
                say("WikiTree knows no shorter way.");
                return;
            }
            this.connection = path;
            // Groups may have been joined together, so they are looked up again.
            this.showGroups();
            await this.drawGroups(new Set([...shown, ...path].map((p) => p.group).filter(Boolean)));
            this.showConnection();
            if (own) this.$(".fn3d-connection-note").textContent = "WikiTree knew this shorter way.";
        } catch (error) {
            if (!current() || (own && connecting.signal.aborted)) return;
            const problem = this.explain(error, connecting);
            say(own ? `WikiTree couldn't be asked for a shorter way. ${problem}` : problem);
        } finally {
            Object.assign(data, { signal, onStatus });
            if (this.connecting === connecting) {
                this.connecting = null;
                if (this.root) loading.hidden = true;
            }
        }
    }

    /** One line of the table of a connection: which way it goes from the person before, who it is, and when they lived. */
    connectionRow(person, before) {
        const { name, direction } = before ? this.data.kin.stepBetween(before, person) : { name: "", direction: "" };
        const arrow = make("td", "fn3d-arrow", { up: "↑", down: "↓", across: "↔" }[direction] || "");
        arrow.ariaHidden = "true";
        // WikiTree's pale colours for the genders, as on the card, behind dark text.
        const button = make(
            "button",
            `fn3d-relative background--gender-${genderOf(person).background}`,
            displayName(person)
        );
        button.type = "button";
        button.title = `Go to ${person.Name || "this person"}`;
        button.addEventListener("click", () => this.scene?.select(this.scene.indexOf(person), true));
        return make(
            "tr",
            "",
            arrow,
            make("td", "fn3d-step", name),
            make("td", "", button),
            make("td", "fn3d-years", lifespan(person))
        );
    }

    /** Lists the people of the connection, and says what the two at its ends are to each other. */
    showConnection() {
        if (!this.scene || !this.connection) return;
        const { kin } = this.data;
        const path = this.connection;
        const [from, to] = [path[0], path.at(-1)];
        const { one, other } = this.$(".fn3d-connect form").elements;
        if (this.$(".fn3d-connect").hidden) {
            this.statistics.close();
            this.$(".fn3d-connect").hidden = false;
            this.$(".fn3d-connect-btn").setAttribute("aria-pressed", true);
            this.$(".fn3d-connect form").elements.relation.value = this.searchedFor.relation || 0;
        }
        [one.value, other.value] = [from.Name, to.Name];

        const rows = path.map((person, i) => this.connectionRow(person, path[i - 1]));
        const table = make("table", "", make("tbody", "", ...rows));
        const related = kin.relationship(from, to);
        const parts = [];
        if (related) {
            parts.push(make("h4", "", `${displayName(to)} is the ${related.name} of ${displayName(from)}`));
            const common = related.common.filter((p) => p !== from && p !== to);
            if (common.length) {
                const names = common.map(displayName).join(" and ");
                parts.push(
                    make("p", "", `Nearest common ${common.length > 1 ? "ancestors" : "ancestor"} here: ${names}.`)
                );
            }
        } else {
            parts.push(make("h4", "", `${displayName(from)} and ${displayName(to)}`));
        }
        parts.push(
            make(
                "p",
                "",
                `${count(path.length - 1, "step", "steps")} apart${related ? "" : ", with no common ancestor here"}.`
            )
        );
        parts.push(make("p", "fn3d-connection-note"));
        this.$(".fn3d-connection").replaceChildren(...parts, table);
        this.scene.select(-1);
        this.scene.refresh();
        const box = this.$(".fn3d-connect");
        this.scene.glideToPeople(this.scene.overlay?.people || new Set(path), {
            width: box.offsetLeft + box.offsetWidth,
            height: box.offsetTop + box.offsetHeight,
        });
    }

    /** Picks out the people with a parent missing, and says how many there are; or stops doing so. */
    showWalls(on) {
        this.wallsShown = on;
        this.$(".fn3d-walls").checked = on;
        const key = this.$(".fn3d-walls-key");
        key.replaceChildren();
        if (!this.scene) return;
        this.scene.showWalls(on);
        if (!on) return;
        const missing = this.scene.nodes.map(({ profile }) => missingParents(profile)).filter(Boolean);
        const entries = Object.entries(BRICK_WALLS).map(([kind, { picture, text }]) => {
            const total = missing.filter((m) => m === kind).length;
            return `<span><img src="${picture}" alt="" /> ${text}: ${total.toLocaleString("en")}</span>`;
        });
        key.innerHTML = missing.length
            ? entries.join("")
            : "Everyone here has both parents on WikiTree, or they are private.";
    }

    /** Leaves out the profile pictures that are sources, not photos, in the graph and on the card; or shows them all. */
    showPhotosOnly(on) {
        this.$(".fn3d-photos").checked = on;
        this.scene?.showPhotosOnly(on);
        this.changeCardPicture?.(on);
    }

    /**
     * Picks out the ancestors, or descendants, who are in more than one place, and says how many there are; or stops
     * doing so. The switch is only there for those two, as nobody else has a number.
     */
    showRepeats(on) {
        this.repeatsShown = on;
        this.$(".fn3d-repeats").checked = on;
        const kind = NUMBERED[this.data?.show];
        this.$(".fn3d-repeats-switch").hidden = !kind;
        const key = this.$(".fn3d-repeats-key");
        key.textContent = "";
        if (!kind || !this.scene) return;
        this.$(".fn3d-repeats-text").textContent = `Repeated ${kind[1]}`;
        this.scene.showRepeats(on);
        if (!on) return;
        const { repeats, nodes } = this.scene;
        const places = repeats.reduce((sum, i) => sum + this.data.numbers.get(nodes[i].profile).total, 0);
        key.textContent = repeats.length
            ? `${count(repeats.length, ...kind)} in more than one place: ${places.toLocaleString("en")} places in all.`
            : `No ${kind[0]} here is in more than one place.`;
    }

    /** Gives the groups shown a colour each while there are any left; a group keeps its colour as long as it's shown. */
    colourGroups() {
        for (const name of this.groupColours.keys()) if (!this.shownGroups.has(name)) this.groupColours.delete(name);
        const used = new Set(this.groupColours.values());
        const free = GROUP_COLOURS.filter((colour) => !used.has(colour));
        for (const name of this.shownGroups) {
            if (!free.length) break;
            if (!this.groupColours.has(name)) this.groupColours.set(name, free.shift());
        }
        const several = this.shownGroups.size > 1;
        for (const group of this.root.querySelectorAll(".fn3d-group")) {
            const dot = group.querySelector(".fn3d-dot");
            dot.classList.toggle("fn3d-off", !several || !this.shownGroups.has(group.dataset.group));
            dot.style.background = this.groupColours.get(group.dataset.group) || OTHER_COLOUR;
        }
        const entry = (colour, text) => `<span><b class="fn3d-dot" style="background:${colour}"></b> ${text}</span>`;
        this.$(".fn3d-dot-legend").innerHTML = several ? entry(OTHER_COLOUR, "other groups") : "";
    }

    /**
     * Makes the graph as tall as the window, less any bar that stays at the top of the page. The title and the tabs are
     * then above it, a scroll away.
     */
    fitChart() {
        const chart = this.$(".fn3d-chart");
        if (chart.hidden || document.fullscreenElement) return;
        const height = Math.max(innerHeight - topBar() - CHART_MARGIN * 2, MIN_CHART_HEIGHT);
        chart.style.setProperty("--fn3d-height", `${Math.round(height)}px`);
    }

    /** Scrolls the page so that the graph fills the window, unless it's there already. */
    scrollToChart() {
        const chart = this.$(".fn3d-chart");
        if (chart.hidden || document.fullscreenElement) return;
        const top = chart.getBoundingClientRect().top - topBar() - CHART_MARGIN;
        if (Math.abs(top) > 2) window.scrollTo({ top: scrollY + top, behavior: "smooth" });
    }

    /** Adds a group to the graph, or takes it out. */
    toggleGroup(name, on) {
        if (on) this.shownGroups.add(name);
        else this.shownGroups.delete(name);
        // Waits a moment, so that ticking several groups in a row draws them once.
        clearTimeout(this.drawTimer);
        this.drawTimer = setTimeout(() => this.drawGroups(this.shownGroups), 500);
    }

    /** The buttons that a phone has no room for. */
    showOptions(on) {
        this.$(".fn3d-picks").classList.toggle("fn3d-open", on);
        const button = this.$(".fn3d-options-btn");
        button.textContent = on ? "Options ▴" : "Options ▾";
        button.ariaExpanded = String(on);
    }

    showList(on) {
        this.list.show(on);
        this.$(".fn3d-people-btn").setAttribute("aria-pressed", on);
    }

    chooseFromList(profile) {
        const { scene } = this;
        if (!scene) {
            // Without a graph, their page on WikiTree is the next best thing.
            if (profile.Name)
                window.open(`https://www.wikitree.com/wiki/${encodeURIComponent(profile.Name)}`, "_blank");
            return;
        }
        if (matchMedia(PHONE).matches) this.showList(false); // it covers the graph there
        const index = scene.indexOf(profile);
        scene.select(index);
        if (index >= 0) scene.showPerson(index);
    }

    /** A few words over the graph, for a moment. */
    showToast(text) {
        const toast = this.$(".fn3d-toast");
        toast.textContent = text;
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => (toast.textContent = ""), TOAST_TIME);
    }

    /** The arrow keys go from the person chosen to a relative. */
    walk(event) {
        const { scene } = this;
        const { key, target, shiftKey } = event;
        if (!scene || (this.recording && !this.live) || !/^Arrow(Up|Down|Left|Right)$/.test(key) || event.isDefaultPrevented()) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        // Elsewhere, the arrows have work of their own to do.
        const inGraph = this.$(".fn3d-graph").contains(target);
        if (!inGraph && target !== document.body && !target.closest?.(".fn3d-card")) return;
        if (scene.selected < 0 && !inGraph) return;
        event.preventDefault();
        let index;
        if (scene.selected < 0) index = scene.startIndex();
        else {
            const [way, text] = {
                ArrowUp: shiftKey ? ["mother", "No mother here"] : ["father", "No father here"],
                ArrowDown: ["child", "No children here"],
                ArrowLeft: shiftKey
                    ? ["lastSpouse", "No husband or wife here"]
                    : ["older", "No earlier brother or sister here"],
                ArrowRight: shiftKey
                    ? ["spouse", "No husband or wife here"]
                    : ["younger", "No later brother or sister here"],
            }[key];
            index = scene.relativeOf(way);
            if (index < 0) this.showToast(text);
        }
        if (index < 0) return;
        scene.select(index);
        scene.showPerson(index);
        scene.canvas.focus({ preventScroll: true });
    }

    addRecordEvents() {
        const form = this.$(".fn3d-recorder");
        this.$(".fn3d-record-btn").addEventListener("click", () => {
            if (!this.live) this.showRecord(form.hidden);
        });
        this.$(".fn3d-recorder-close").addEventListener("click", () => {
            this.recording?.abort();
            this.showRecord(false);
        });
        this.$(".fn3d-recorder-stop").addEventListener("click", () => (this.live || this.recording)?.abort());
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            this.record(form.elements.what.value, form.elements.format.value);
        });
        canMakeVideo().then((can) => {
            form.elements.format.item(1).disabled = !can;
            form.querySelector(".fn3d-no-video").hidden = can;
        });
    }

    /** Opens the box for making moving pictures, for what is in the graph now. */
    showRecord(on) {
        const form = this.$(".fn3d-recorder");
        const button = this.$(".fn3d-record-btn");
        if (on && !this.scene) return;
        if (form.hidden === !on) return;
        form.hidden = !on;
        button.setAttribute("aria-pressed", on);
        if (!on) return;
        const { history } = this.scene.motion;
        const { what } = form.elements;
        what.value = history ? "history" : "spin";
        form.querySelector(".fn3d-recorder-history").textContent = history?.journeys ? "Moves" : "History";
        form.querySelector(".fn3d-recorder-history-text").textContent = history?.journeys
            ? ": people moving across the map, year by year"
            : ": people coming and going, year by year";
        // Without any dates, there is no history.
        const hasYears = this.scene.nodes.some(({ profile }) => profile.year);
        what.item(1).disabled = !hasYears;
        const warning = form.querySelector(".fn3d-recorder-warning");
        warning.hidden = !window.wtViewRegistry?.session?.lm?.user?.isLoggedIn() && !this.data.savedDate;
        warning.textContent =
            "Names that only you can see on WikiTree may be in it, such as those of living relatives. Please check it before you share it.";
        form.querySelector(".fn3d-recorder-status").textContent =
            "It's made on your computer, and nothing is uploaded.";
        form.querySelector("[type=submit]").focus({ preventScroll: true });
    }

    /** While a picture is made, nothing in the graph can be changed. */
    setBusy(on) {
        const parts = "toolbar results people graph statistics player connect legend card".split(" ");
        for (const part of parts) this.$(`.fn3d-${part}`).inert = on;
    }

    /** For when the graph is about to change. What people have recorded of their own moves is kept. */
    stopRecording() {
        if (this.live) {
            this.live.abort();
            return;
        }
        if (this.recording) this.$(".fn3d-recorder-status").textContent = "Cancelled.";
        this.recording?.abort();
        this.recording = null;
        this.setBusy(false);
        this.showProgress(null);
    }

    /** @param {?number} part from 0 to 1, or null if nothing is being recorded */
    showProgress(part) {
        const form = this.$(".fn3d-recorder");
        const on = part !== null;
        for (const fields of form.querySelectorAll("fieldset")) fields.disabled = on;
        form.querySelector("[type=submit]").hidden = on;
        form.querySelector(".fn3d-recorder-stop").hidden = !on;
        form.querySelector(".fn3d-recorder-stop").textContent = this.live ? "Stop and save" : "Cancel";
        form.querySelector(".fn3d-recorder-close").title = this.live && on ? "Stop without saving" : "Close";
        form.querySelector(".fn3d-recorder-time").textContent = "";
        form.classList.toggle("fn3d-live", Boolean(this.live) && on);
        const bar = form.querySelector("progress");
        bar.hidden = !on;
        bar.value = part || 0;
    }

    /** How much of their own moves someone has recorded, in seconds, and how much they can. */
    showTime(time, most) {
        const text = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
        this.$(".fn3d-recorder progress").value = time / most;
        this.$(".fn3d-recorder-time").textContent = `${text(time)} of ${text(most)}`;
    }

    async record(what, format) {
        const { scene, statistics } = this;
        if (!scene || this.recording) return;
        const recording = (this.recording = new AbortController());
        const { signal } = recording;
        const current = () => this.recording === recording;
        const live = (this.live = what === "live" ? new AbortController() : null);
        const status = this.$(".fn3d-recorder-status");
        const kind = what === "history" && scene.motion.history?.journeys ? "moves" : what;
        const name = `${this.fileName()}_${kind}.${format}`;
        this.showProgress(0);
        this.setBusy(!live);
        status.textContent = "Recording… It will play at its own speed, not as fast as here. Please keep this tab open.";
        (live ? scene.canvas : this.$(".fn3d-recorder-stop")).focus({ preventScroll: true });
        try {
            if (what === "history" && !scene.motion.history) {
                statistics.open();
                statistics.play();
            }
            const options = { what, format, title: this.pictureTitle(), signal };
            const { blob, missing } = live
                ? await recordLive(scene, this.$(".fn3d-stage"), {
                      ...options,
                      stop: live.signal,
                      onTime: (time, most) => current() && this.showTime(time, most),
                  })
                : await record(scene, this.$(".fn3d-stage"), {
                      ...options,
                      onProgress: (part) => current() && this.showProgress(part),
                  });
            if (!current()) return;
            saveAs(blob, name);
            const size = (blob.size / 1e6).toLocaleString("en", { maximumFractionDigits: 1 });
            status.textContent = `Saved in your downloads (${size} MB).${this.withoutPhotos(missing)}`;
        } catch (error) {
            if (!current()) return;
            if (!signal.aborted) console.error(error);
            status.textContent = signal.aborted ? "Cancelled." : `It couldn't be recorded: ${error.message}`;
        } finally {
            if (current()) {
                this.recording = null;
                this.live = null;
                if (!live) statistics.eventShown = 0; // that was in the time of the recording
                this.setBusy(false);
                this.showProgress(null);
            }
        }
    }

    /** Goes to a WikiTree ID, whichever group it's in, or picks out a name in the groups shown. */
    async find(text) {
        const found = this.$(".fn3d-found");
        if (!/-\d+$/.test(text)) {
            this.findName(text);
            return;
        }
        const id = normaliseId(text);
        const person = this.data.byName.get(id);
        if (person?.group) {
            if (!this.shownGroups.has(person.group)) await this.drawGroups([person.group]);
            const group = [...this.root.querySelectorAll(".fn3d-group")].find((g) => g.dataset.group === person.group);
            group.scrollIntoView({ block: "nearest" });
            const index = this.scene?.indexOf(person) ?? -1;
            this.scene?.select(index);
            if (index >= 0) this.scene.showPerson(index); // now that the card is there, which could be over them
            found.textContent = "";
            return;
        }
        // Not Smit-6410 for Smit-641, nor Goldsmit-641.
        const wanted = id.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const mention = new RegExp(`(?<!\\p{L})${wanted}(?!\\d)`, "u");
        const mentions = [...this.data.people.values()]
            .filter((p) => p !== person && mention.test(String(p.bio || "").toLowerCase().replaceAll(" ", "_")))
            .map((p) => p.Name);
        const message = person ? `${id} isn't connected to anyone else here.` : `${id} isn't among the people found.`;
        if (!mentions.length) {
            this.showFound(message);
            return;
        }
        const names = make("span", "", mentions.slice(0, MENTIONS_AT_FIRST).join(", "));
        const others = mentions.length - MENTIONS_AT_FIRST;
        if (others > 0) {
            const all = () => names.replaceChildren(mentions.join(", "));
            const more = `${others.toLocaleString("en")} more`;
            names.append(" and ", makeButton("fn3d-found-more", more, "Show them all", all));
        }
        const whose = mentions.length === 1 ? "the biography" : "the biographies";
        this.showFound(`${message} Mentioned in ${whose} of `, names, ".");
    }

    /** What Find has to say, with a button that closes it. */
    showFound(...content) {
        const close = makeButton("fn3d-found-close", "×", "Close", () => this.clearFind());
        close.ariaLabel = "Close";
        this.$(".fn3d-found").replaceChildren(make("div", "fn3d-found-text", ...content), close);
    }

    /** Empties the Find box, and takes away its message and the colours of the names it found. */
    clearFind() {
        this.$(".fn3d-find input").value = "";
        this.find("");
    }

    /** Yellow for the birth surname, pale yellow for another surname, blue when all the words are in the full name. */
    findName(text) {
        const wanted = words(text);
        const phrase = wanted.join(" ");
        const matches = (p) => {
            if (!phrase) return "";
            if (words(p.LastNameAtBirth).join(" ") === phrase) return "fn3d-hit";
            const others = [p.LastNameCurrent, ...String(p.LastNameOther || "").split(",")];
            if (others.some((name) => words(name).join(" ") === phrase)) return "fn3d-hit-other";
            const all = words([displayName(p), p.RealName, ...others].join(" "));
            return wanted.every((word) => all.includes(word)) ? "fn3d-hit-words" : "";
        };
        const here = this.scene?.highlight(matches) || 0;
        const total = [...this.data.people.values()].filter(matches).length;
        if (!phrase) {
            this.$(".fn3d-found").textContent = "";
            return;
        }
        const hidden = total > here ? `, and ${(total - here).toLocaleString("en")} who aren't shown` : "";
        this.showFound(`“${text}”: ${here.toLocaleString("en")} found${hidden}.`);
    }

    /** Shows a person's details, with their close family, each of whom can be gone to. */
    showCard(profile, family) {
        const card = this.$(".fn3d-card");
        card.hidden = !profile;
        this.list.choose(profile);
        this.showToast("");
        if (!profile) {
            card.classList.remove("fn3d-card-open");
            return;
        }
        if (!this.$(".fn3d-connect").hidden) this.chooseForConnection(profile);
        const group = this.data.groups.size > 1 && {
            label: this.groupInfo.get(profile.group)?.label || "none",
            colour: this.groupColours.get(profile.group) || OTHER_COLOUR,
        };
        const { scene } = this;
        const { data } = this;
        const { root } = data;
        const related = root && root !== profile && data.kin.relationship(root, profile);
        const steps = data.show === "relatives" && data.steps.get(profile.Id);
        const from = data.searched.size === 1 ? `from ${displayName(root)}` : "away"; // or from the nearest of several
        const facts = {
            group,
            numbers: data.numbers.get(profile),
            relationship: related ? `${related.name} of ${displayName(root)}` : "",
            photosOnly: this.$(".fn3d-photos").checked,
            degrees: steps ? `${count(steps, "degree", "degrees")} ${from}` : "",
        };
        this.changeCardPicture = fillCard(card, profile, family, facts, data, {
            close: () => scene.select(-1),
            centre: () => scene.select(scene.selected, true),
            go: (index) => scene.select(index, true),
            connect: () => this.startConnection(),
            showTest: (test) => this.showTest(test),
        });
    }

    /** Picks out the people here who are connected to a DNA test. */
    async showTest(test) {
        const { data } = this;
        const ids = new Set(await data.connectedByTest(test.taker.Name, test.dna_id));
        if (this.data !== data) return;
        const people = new Set([...data.people.values()].filter((p) => ids.has(p.Id)));
        const whose = `the ${test.dna_name} test of ${test.taker.Name}`;
        const text = `${people.size.toLocaleString("en")} of the ${count(
            ids.size,
            "person",
            "people"
        )} connected to ${whose} are here.`;
        this.showDna({ kind: "test", people, text });
    }
};
