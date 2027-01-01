/*
 * 3D Family Network: the country, and the county or state, in the places people were born or died.
 */

const USA = "United States";
const COLONIES = "Colonial America"; // before 1776
const STATES =
    /^(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)$/i;
// The other names of countries, in lower case. Countries that no longer exist keep their own names.
const COUNTRIES = {
    [USA]: ["usa", "us", "u.s.a", "u.s", "united states of america", "the united states", "america"],
    [COLONIES]: ["british america", "british colonial america", "british north america", "american colonies"],
    "England": ["eng", "angleterre"],
    "Scotland": ["sct", "écosse", "alba"],
    "Wales": ["wls", "cymru"],
    "Ireland": ["éire", "eire", "republic of ireland", "irl"],
    "Germany": ["deutschland", "allemagne", "deutsches reich", "german empire", "duitsland"],
    "Netherlands": ["nederland", "the netherlands", "holland", "nederlanden", "pays-bas", "koninkrijk der nederlanden"],
    "Belgium": ["belgië", "belgie", "belgique", "belgien"],
    "France": ["frankreich", "république française", "frankrijk"],
    "Switzerland": ["schweiz", "suisse", "svizzera"],
    "Austria": ["österreich"],
    "Italy": ["italia"],
    "Spain": ["españa"],
    "Sweden": ["sverige"],
    "Norway": ["norge", "noreg"],
    "Denmark": ["danmark"],
    "Finland": ["suomi"],
    "Poland": ["polska"],
    "New Zealand": ["aotearoa", "nz"],
    "South Africa": ["suid-afrika"],
    "Canada": ["can"],
    "Australia": ["aus"],
};
const COUNTRY_NAMES = new Map(
    Object.entries(COUNTRIES).flatMap(([name, others]) => [name.toLowerCase(), ...others].map((o) => [o, name]))
);
const UNITED_KINGDOM = /^(united kingdom.*|uk|u\.k|great britain|gb|kingdom of great britain)$/i;
const UK_PARTS = /^(england|scotland|wales|northern ireland|ireland|cymru)$/i;

/** "Virginia" for "Colony of Virginia", "Virginia Colony" and the like, or "" if it isn't one of the states. */
function stateOf(name) {
    const state = name
        .replace(/^(the )?(british |royal )?(province|colony|commonwealth|state|territory) of (the )?/i, "")
        .replace(/ (colony|province|territory)$/i, "")
        .replace(/^massachusetts bay$/i, "Massachusetts");
    return STATES.test(state) ? state : "";
}

/**
 * Where someone was born or, if that isn't known, died.
 * @param {"country"|"region"} detail a region is a county, a state or the like
 * @returns {string} "England", or "Shropshire, England", or "Virginia"; "" if there is no place
 */
export function placeOf(person, detail) {
    const parts = String(person.BirthLocation || person.DeathLocation || "")
        .replace(/\([^)]*\)|\[[^\]]*\]/g, "")
        .split(",")
        .map((part) => part.trim().replace(/[.;]+$/, ""))
        .filter(Boolean);
    // England rather than the United Kingdom, if both are given.
    if (parts.length > 1 && UNITED_KINGDOM.test(parts.at(-1)) && UK_PARTS.test(parts.at(-2))) parts.pop();
    if (!parts.length) return "";
    if (stateOf(parts.at(-1))) parts.push(/\b(colony|province)\b/i.test(parts.at(-1)) ? COLONIES : USA);
    const last = parts.at(-1);
    const country = UNITED_KINGDOM.test(last) ? "United Kingdom" : COUNTRY_NAMES.get(last.toLowerCase()) || last;
    if (detail === "country") return country;
    if (parts.length < 2) return country;
    // The colony and the state are the same place.
    const state = [USA, COLONIES].includes(country) && stateOf(parts.at(-2));
    if (state) return state;
    const region = parts
        .at(-2)
        .replace(/^(county|co\.?) (of )?/i, "")
        .replace(/ (county|co\.?)$/i, "");
    return `${region}, ${country}`;
}

// Places that count as one when it comes to moving from one to the other: what changed was the border or the name.
const SAME = [
    [USA, COLONIES],
    ["Ireland", "Northern Ireland"],
];
const UK = ["England", "Scotland", "Wales", "Northern Ireland"];
let allCountries = null;

/** Whether this is the name of a country, rather than of a town or a county given on its own. */
function isCountry(name) {
    if (!allCountries) {
        const names = new Intl.DisplayNames(["en"], { type: "region" });
        const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
        const codes = letters.flatMap((a) => letters.map((b) => a + b));
        const known = codes.map((code) => names.of(code)).filter((country, i) => country !== codes[i]);
        allCountries = new Set([...known, ...UK, ...Object.keys(COUNTRIES)]);
    }
    return allCountries.has(name);
}

/** Whether going from one of these places to the other, as placeOf gives them, is a move between countries or regions. */
export function isMove(from, to, detail) {
    if (!from || !to || from.toLowerCase() === to.toLowerCase()) return false;
    // A region that isn't known more closely than its country could be the same as the other.
    if (detail === "region") return !isCountry(from) && !isCountry(to);
    if (!isCountry(from) || !isCountry(to)) return false;
    if (SAME.some((names) => names.includes(from) && names.includes(to))) return false;
    return !(from === "United Kingdom" && UK.includes(to)) && !(to === "United Kingdom" && UK.includes(from));
}
