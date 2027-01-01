/*
 * Allied Families
 *
 * Several founding families on one timeline by birth year, each family in its own colour band, with bold two-colour
 * lines wherever the families intermarry. The start person's family is filled in; add the families they married into.
 */

import { mountApp } from "./allied_families_app.js";

/** The options in the address after the view (#name=...&view=alliedfamilies&families=Massey:Massey-1,Massey-2|Snow:Snow-5). */
const URL_PARAMS = ["families", "start", "from", "to", "generations", "show", "example"];

/**
 * The families saved in the address belong to the person they were drawn for (start=, their profile number). With a
 * new person from the Go button at the top, start afresh from that person. An address without start= (an older link)
 * keeps its families if the person in it (name=) is one of them.
 */
function familiesFor(personId, params) {
    if (!params.families) return undefined;
    if (params.start !== undefined) return +params.start === +personId ? params.families : undefined;
    const name = (new URLSearchParams(location.hash.slice(1)).get("name") || "").toLowerCase();
    const ids = params.families.toLowerCase().split(/[|:,\s]+/);
    return !name || ids.includes(name) || ids.includes(String(personId)) ? params.families : undefined;
}

window.AlliedFamiliesView = class AlliedFamiliesView extends View {
    constructor() {
        super();
        this.app = null;
    }

    meta() {
        return {
            title: "Allied Families",
            description:
                "Several founding families and where they intermarry: on one timeline by birth year, as a matrix, as " +
                "streams down the generations, as a chart of only the lines that join, or as a " +
                "report to copy into WikiTree. Suggests families to add from the surnames that married in most.",
            docs: "https://github.com/wikitree/wikitree-dynamic-tree/blob/main/views/alliedFamilies/README.md",
            params: URL_PARAMS,
        };
    }

    init(container_selector, person_id, params = {}) {
        // The registry calls init again, without close, when Go is pressed for the same view.
        this.close();
        const container = document.querySelector(container_selector);
        const num = (v) => (v === undefined || v === "" || isNaN(+v) ? undefined : +v);
        this.app = mountApp(container, person_id, {
            families: familiesFor(person_id, params),
            from: num(params.from),
            to: num(params.to),
            generations: num(params.generations),
            show: params.show,
            example: params.example !== undefined && !/^(0|false|no|off)$/i.test(params.example),
        });
    }

    close() {
        if (this.app) this.app.destroy();
        this.app = null;
    }
};
