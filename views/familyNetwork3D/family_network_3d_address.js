/*
 * 3D Family Network: the search and the settings in the address of the page, so that they can be bookmarked and linked to:
 *   #name=Clemens-1&view=familynetwork3d
 *   #view=familynetwork3d&place=Pitchford&surname=Wilde&centuries=16-17
 *   #view=familynetwork3d&category=Salem Pioneer Cemetery, Salem, Oregon
 *   #view=familynetwork3d&ids=Clemens-1,Langdon-1&degrees=2
 *   #view=familynetwork3d&show=ancestors&ids=Clemens-1&generations=8
 *   #view=familynetwork3d&show=descendants&ids=Clemens-1&generations=3&spouses=0
 *   #view=familynetwork3d&show=connection&ids=Clemens-1,Darwin-15&relation=0
 *   #name=Clemens-1&view=familynetwork3d&walls=1&places=region
 *   #name=Clemens-1&view=familynetwork3d&show=ancestors&repeats=1
 *   #name=Clemens-1&view=familynetwork3d&statistics=weddings&born=1800-1850
 *   #name=Clemens-1&view=familynetwork3d&play=history, or play=moves
 *   #view=familynetwork3d&place=Pitchford&groups=all, or none, or groups=Wilde-1,Smith-2: the groups that these people are in
 */

const VIEW_ID = "familynetwork3d"; // as in index.js
const SEARCH_PARAMS = ["place", "surname", "centuries", "category"];
const ID_PARAMS = ["show", "ids", "degrees", "generations", "spouses", "relation"];
// What is shown of the people found.
const VIEW_PARAMS = ["groups", "walls", "repeats", "photos", "places", "dna", "statistics", "born", "play"];
export const ADDRESS_PARAMS = [...SEARCH_PARAMS, ...ID_PARAMS, ...VIEW_PARAMS];
const SOMEONE = "Clemens-1"; // Tree Apps opens nothing without somebody's ID, even when a view doesn't need one

let goPressed = false;

/** Whether the view is being opened with the GO button at the top of the page, and not by an address. */
export const openedWithGo = () => goPressed;

/** To be called before Tree Apps reads the address. */
export function watchAddress() {
    // Tree Apps presses GO itself to open an address: only a real press means the person beside the button is wanted.
    document.addEventListener(
        "click",
        (event) => {
            if (event.target.closest?.("#show-btn")) goPressed = event.isTrusted;
        },
        true
    );
    // It remembers the last person looked at, so only on a first visit is there nobody.
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get("view") !== VIEW_ID || params.get("name") || /(^|; )viewTreePersonName=[^;]/.test(document.cookie))
        return;
    params.set("name", params.get("ids")?.split(",")[0].trim() || SOMEONE);
    history.replaceState(null, "", `#${params}`);
}

/**
 * Puts a search, and how its people are shown, in the address, without adding to the browser's history.
 * @param {string} name the ID at the top of the page
 * @param {object} search as in FamilyNetwork3DView.searchedFor, with any of VIEW_PARAMS
 * @param {object} usual the values that are left out of the address, as are IDs that are only that name
 */
export function showInAddress(name, search, usual) {
    const params = new URLSearchParams({ name, view: VIEW_ID });
    for (const key of ADDRESS_PARAMS) {
        const value = search[key];
        if (!value || (key === "ids" && value === name) || String(value) === String(usual[key])) continue;
        params.set(key, value);
    }
    // Commas are common here, and allowed as they are.
    history.replaceState(null, "", `#${params.toString().replaceAll("%2C", ",")}`);
}
