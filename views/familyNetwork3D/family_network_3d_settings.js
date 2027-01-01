/*
 * 3D Family Network: the choices that are kept in the browser from one visit to the next.
 */

import { DNA_KINDS } from "./family_network_3d_picks.js";

const KEY = "familyNetwork3D_settings"; // in the local storage
export const USUAL = { degrees: 3, ancestors: 6, descendants: 4 }; // how far to look for each, unless another number is chosen
export const MOST = { degrees: 7, ancestors: 25, descendants: 10 }; // what getPeople allows, or the CC7

/** A number of degrees or generations, or the usual one if it makes no sense. */
export const distance = (kind, value) => (value >= 1 && value <= MOST[kind] ? Math.round(value) : USUAL[kind]);

/**
 * What was chosen last. The number of degrees isn't kept: a CC7 would be loaded at every visit.
 * @returns {{ancestors: number, descendants: number, spouses: boolean, walls: boolean, repeats: boolean, photos: boolean,
 *   places: string, dna: string}} `photos` is whether to show only photos, and not pictures of sources
 */
export function loadSettings() {
    let kept;
    try {
        kept = JSON.parse(localStorage.getItem(KEY));
    } catch {
        // Not allowed by the browser, or not something this view has written.
    }
    const { ancestors, descendants, spouses, walls, repeats, photos, places, dna } = kept || {};
    return {
        ancestors: distance("ancestors", ancestors),
        descendants: distance("descendants", descendants),
        spouses: spouses !== false,
        walls: walls === true,
        repeats: repeats === true,
        photos: photos === true,
        places: ["country", "region"].includes(places) ? places : "",
        dna: Object.hasOwn(DNA_KINDS, dna) ? dna : "",
    };
}

/** The choices that an address makes, which count for more than those kept, but only for this visit. */
export function settingsIn({ walls, repeats, photos, places, dna }) {
    const settings = {};
    if (walls === "1" || walls === "0") settings.walls = walls === "1";
    if (repeats === "1" || repeats === "0") settings.repeats = repeats === "1";
    if (photos === "1" || photos === "0") settings.photos = photos === "1";
    if (["country", "region"].includes(places)) settings.places = places;
    if (Object.hasOwn(DNA_KINDS, dna)) settings.dna = dna;
    return settings;
}

/** Keeps a choice. The others are read again first, as they may have been changed in another tab of the browser. */
export function keepSetting(name, value) {
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...loadSettings(), [name]: value }));
    } catch {
        // Then it only lasts for this visit.
    }
}
