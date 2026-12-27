// Flag icons 7.10.0 by Panayiotis Lipiridis, MIT. See flags/LICENSE.md.
const codes = new Map(
    Object.entries({
        "Afghanistan": "af",
        "Aland Islands": "ax",
        "Albania": "al",
        "Algeria": "dz",
        "American Samoa": "as",
        "Andorra": "ad",
        "Angola": "ao",
        "Anguilla": "ai",
        "Antarctica": "aq",
        "Antigua and Barbuda": "ag",
        "Argentina": "ar",
        "Armenia": "am",
        "Aruba": "aw",
        "Australia": "au",
        "Austria": "at",
        "Azerbaijan": "az",
        "Bahamas": "bs",
        "Bahrain": "bh",
        "Bangladesh": "bd",
        "Barbados": "bb",
        "Belarus": "by",
        "Belgium": "be",
        "Belize": "bz",
        "Benin": "bj",
        "Bermuda": "bm",
        "Bhutan": "bt",
        "Bolivia": "bo",
        "Bonaire, Sint Eustatius and Saba": "bq",
        "Bosnia and Herzegovina": "ba",
        "Botswana": "bw",
        "Bouvet Island": "bv",
        "Brazil": "br",
        "British Indian Ocean Territory": "io",
        "Brunei Darussalam": "bn",
        "Bulgaria": "bg",
        "Burkina Faso": "bf",
        "Burundi": "bi",
        "Cabo Verde": "cv",
        "Cambodia": "kh",
        "Cameroon": "cm",
        "Canada": "ca",
        "Cayman Islands": "ky",
        "Central African Republic": "cf",
        "Chad": "td",
        "Chile": "cl",
        "China": "cn",
        "Christmas Island": "cx",
        "Cocos (Keeling) Islands": "cc",
        "Colombia": "co",
        "Comoros": "km",
        "Cook Islands": "ck",
        "Costa Rica": "cr",
        "Croatia": "hr",
        "Cuba": "cu",
        "Curaçao": "cw",
        "Cyprus": "cy",
        "Czechia": "cz",
        "Côte d'Ivoire": "ci",
        "Democratic Republic of the Congo": "cd",
        "Denmark": "dk",
        "Djibouti": "dj",
        "Dominica": "dm",
        "Dominican Republic": "do",
        "Ecuador": "ec",
        "Egypt": "eg",
        "El Salvador": "sv",
        "England": "gb-eng",
        "Equatorial Guinea": "gq",
        "Eritrea": "er",
        "Estonia": "ee",
        "Eswatini": "sz",
        "Ethiopia": "et",
        "Falkland Islands": "fk",
        "Faroe Islands": "fo",
        "Federated States of Micronesia": "fm",
        "Fiji": "fj",
        "Finland": "fi",
        "France": "fr",
        "French Guiana": "gf",
        "French Polynesia": "pf",
        "French Southern Territories": "tf",
        "Gabon": "ga",
        "Gambia": "gm",
        "Georgia": "ge",
        "Germany": "de",
        "Ghana": "gh",
        "Gibraltar": "gi",
        "Greece": "gr",
        "Greenland": "gl",
        "Grenada": "gd",
        "Guadeloupe": "gp",
        "Guam": "gu",
        "Guatemala": "gt",
        "Guernsey": "gg",
        "Guinea": "gn",
        "Guinea-Bissau": "gw",
        "Guyana": "gy",
        "Haiti": "ht",
        "Heard Island and McDonald Islands": "hm",
        "Holy See": "va",
        "Honduras": "hn",
        "Hong Kong": "hk",
        "Hungary": "hu",
        "Iceland": "is",
        "India": "in",
        "Indonesia": "id",
        "Iran": "ir",
        "Iraq": "iq",
        "Ireland": "ie",
        "Isle of Man": "im",
        "Israel": "il",
        "Italy": "it",
        "Jamaica": "jm",
        "Japan": "jp",
        "Jersey": "je",
        "Jordan": "jo",
        "Kazakhstan": "kz",
        "Kenya": "ke",
        "Kiribati": "ki",
        "Kosovo": "xk",
        "Kuwait": "kw",
        "Kyrgyzstan": "kg",
        "Laos": "la",
        "Latvia": "lv",
        "Lebanon": "lb",
        "Lesotho": "ls",
        "Liberia": "lr",
        "Libya": "ly",
        "Liechtenstein": "li",
        "Lithuania": "lt",
        "Luxembourg": "lu",
        "Macau": "mo",
        "Madagascar": "mg",
        "Malawi": "mw",
        "Malaysia": "my",
        "Maldives": "mv",
        "Mali": "ml",
        "Malta": "mt",
        "Marshall Islands": "mh",
        "Martinique": "mq",
        "Mauritania": "mr",
        "Mauritius": "mu",
        "Mayotte": "yt",
        "Mexico": "mx",
        "Moldova": "md",
        "Monaco": "mc",
        "Mongolia": "mn",
        "Montenegro": "me",
        "Montserrat": "ms",
        "Morocco": "ma",
        "Mozambique": "mz",
        "Myanmar": "mm",
        "Namibia": "na",
        "Nauru": "nr",
        "Nepal": "np",
        "Netherlands": "nl",
        "New Caledonia": "nc",
        "New Zealand": "nz",
        "Nicaragua": "ni",
        "Niger": "ne",
        "Nigeria": "ng",
        "Niue": "nu",
        "Norfolk Island": "nf",
        "North Korea": "kp",
        "North Macedonia": "mk",
        "Northern Mariana Islands": "mp",
        "Norway": "no",
        "Oman": "om",
        "Pakistan": "pk",
        "Palau": "pw",
        "Panama": "pa",
        "Papua New Guinea": "pg",
        "Paraguay": "py",
        "Peru": "pe",
        "Philippines": "ph",
        "Pitcairn": "pn",
        "Poland": "pl",
        "Portugal": "pt",
        "Puerto Rico": "pr",
        "Qatar": "qa",
        "Republic of the Congo": "cg",
        "Romania": "ro",
        "Russia": "ru",
        "Rwanda": "rw",
        "Réunion": "re",
        "Saint Barthélemy": "bl",
        "Saint Helena, Ascension and Tristan da Cunha": "sh",
        "Saint Kitts and Nevis": "kn",
        "Saint Lucia": "lc",
        "Saint Martin": "mf",
        "Saint Pierre and Miquelon": "pm",
        "Saint Vincent and the Grenadines": "vc",
        "Samoa": "ws",
        "San Marino": "sm",
        "Sao Tome and Principe": "st",
        "Saudi Arabia": "sa",
        "Scotland": "gb-sct",
        "Senegal": "sn",
        "Serbia": "rs",
        "Seychelles": "sc",
        "Sierra Leone": "sl",
        "Singapore": "sg",
        "Sint Maarten": "sx",
        "Slovakia": "sk",
        "Slovenia": "si",
        "Solomon Islands": "sb",
        "Somalia": "so",
        "South Africa": "za",
        "South Georgia and the South Sandwich Islands": "gs",
        "South Korea": "kr",
        "South Sudan": "ss",
        "Spain": "es",
        "Sri Lanka": "lk",
        "State of Palestine": "ps",
        "Sudan": "sd",
        "Suriname": "sr",
        "Svalbard and Jan Mayen": "sj",
        "Sweden": "se",
        "Switzerland": "ch",
        "Syria": "sy",
        "Taiwan": "tw",
        "Tajikistan": "tj",
        "Tanzania": "tz",
        "Thailand": "th",
        "Timor-Leste": "tl",
        "Togo": "tg",
        "Tokelau": "tk",
        "Tonga": "to",
        "Trinidad and Tobago": "tt",
        "Tunisia": "tn",
        "Turkmenistan": "tm",
        "Turks and Caicos Islands": "tc",
        "Tuvalu": "tv",
        "Türkiye": "tr",
        "Uganda": "ug",
        "Ukraine": "ua",
        "United Arab Emirates": "ae",
        "United Kingdom": "gb",
        "United States Minor Outlying Islands": "um",
        "United States of America": "us",
        "Uruguay": "uy",
        "Uzbekistan": "uz",
        "Vanuatu": "vu",
        "Venezuela": "ve",
        "Vietnam": "vn",
        "Virgin Islands (British)": "vg",
        "Virgin Islands (U.S.)": "vi",
        "Wales": "gb-wls",
        "Wallis and Futuna": "wf",
        "Western Sahara": "eh",
        "Yemen": "ye",
        "Zambia": "zm",
        "Zimbabwe": "zw",
        "United States": "us",
        "USA": "us",
        "Czech Republic": "cz",
        "Turkey": "tr",
        "Viet Nam": "vn",
        "Côte d’Ivoire": "ci",
        "Congo (Kinshasa)": "cd",
        "Congo (Brazzaville)": "cg",
        "Cape Verde": "cv",
        "Palestine": "ps",
        "The Netherlands": "nl",
        // Canonical names emitted by the WikiTree location and geography catalogues.
        "Brunei": "bn",
        "Micronesia": "fm",
        "UK": "gb",
        "Vatican City": "va",
        "Saint Helena": "sh",
        "China, Hong Kong Special Administrative Region": "hk",
        "China, Macao Special Administrative Region": "mo",
        "Svalbard and Jan Mayen Islands": "sj",
        "Åland Islands": "ax",
        "British Virgin Islands": "vg",
        "Saint Martin (French Part)": "mf",
        "Sint Maarten (Dutch part)": "sx",
        "United States Virgin Islands": "vi",
        "Wallis and Futuna Islands": "wf",
        "Falkland Islands (Malvinas)": "fk",
    })
);

// These are markers for recorded place names, independent of the year of birth.
// See HISTORICAL_FLAGS.md for design references and credits.
const historicalFlags = new Map([
    ["Holy Roman Empire", ["hist-empire", "Imperial banner with a double-headed eagle"]],
    ["Prussia", ["hist-prussia", "Kingdom of Prussia, black and white with the Prussian eagle"]],
    ["Bremen", ["hist-bremen", "Bremen civil flag (Speckflagge)"]],
    ["Pomerania", ["hist-pomerania", "Province of Pomerania, blue over white"]],
    ["Saxony", ["hist-saxony", "Saxon civil flag, white over green"]],
    ["Yugoslavia", ["hist-yugoslavia", "Yugoslav tricolour, 1918–1941"]],
    ["Schwarzburg-Rudolstadt", ["hist-schwarzburg", "Shared flag of the two Schwarzburg principalities"]],
    ["Schwarzburg-Sondershausen", ["hist-schwarzburg", "Shared flag of the two Schwarzburg principalities"]],
    ["Kingdom of Bohemia", ["hist-bohemia", "Bohemian bicolour, white over red"]],
    ["Kingdom of Naples", ["hist-naples", "Angevin banner of Naples"]],
    ["Oldenburg", ["hist-oldenburg", "Grand Duchy of Oldenburg, red cross on blue"]],
]);
for (const [country, [code]] of historicalFlags) codes.set(country, code);

export function historicalFlagLabel(country) {
    return historicalFlags.get(country)?.[1] || "";
}

// A UK-only birthplace can display the UK flag without guessing its constituent
// country or moving its weight out of the Unknown share.
export function flagCountry(node) {
    if (node?.base?.country === "UK" && node.displayCountry === "Unknown") return "UK";
    return node?.displayGroup || "Unknown";
}

const images = new Map();
export function flagImage(country) {
    return images.get(codes.get(country));
}

export function needsFlag(country) {
    return codes.has(country) && !flagImage(country);
}

export async function loadFlags(countries, signal) {
    const missing = [
        ...new Set(countries.map((country) => codes.get(country)).filter((code) => code && !images.has(code))),
    ];
    await Promise.all(
        missing.map(async (code) => {
            try {
                const response = await fetch(new URL("./flags/" + code + ".svg", import.meta.url), { signal });
                if (!response.ok) return;
                const svg = (await response.text()).replace("<svg ", '<svg preserveAspectRatio="none" ');
                if (signal?.aborted || !svg.trimStart().startsWith("<svg ")) return;
                const bytes = new TextEncoder().encode(svg);
                let binary = "";
                for (let i = 0; i < bytes.length; i += 8192)
                    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
                images.set(code, "data:image/svg+xml;base64," + btoa(binary));
            } catch {
                // The existing colour stays available if a flag is missing or loading is cancelled.
            }
        })
    );
    return missing.some((code) => images.has(code));
}

export function flagDefinition(country) {
    const image = flagImage(country);
    if (!image) return "";
    const id = "bcfc-flag-" + codes.get(country);
    return `<image id="${id}" href="${image}" width="640" height="480" preserveAspectRatio="none"/>
        <pattern id="${id}-key" width="1" height="1" viewBox="0 0 640 480" preserveAspectRatio="none"><use href="#${id}"/></pattern>`;
}

export function flagFill(country) {
    return "url(#bcfc-flag-" + codes.get(country) + "-key)";
}

// Rotate each flag around the middle of its sector. A thin outer sector has its long axis along the radius.
export function sectorFlag(country, slot, cx, cy, inner, outer, start, end) {
    const angle = (start + end) / 2;
    const half = ((end - start) * Math.PI) / 360;
    const radial = outer - inner * Math.cos(half);
    const across = 2 * outer * Math.sin(half);
    const radius = outer - radial / 2;
    const x = cx + radius * Math.cos((angle * Math.PI) / 180);
    const y = cy + radius * Math.sin((angle * Math.PI) / 180);
    const rotation = across >= radial ? angle - 270 : angle < 270 ? angle - 180 : angle - 360;
    const w = Math.max(radial, across) + 1;
    const h = Math.min(radial, across) + 1;
    const transform = `translate(${x} ${y}) rotate(${rotation}) translate(${-w / 2} ${-h / 2})`;
    return `<pattern id="bcfc-slot-${slot}" patternUnits="userSpaceOnUse" patternTransform="${transform}" width="${w}" height="${h}" viewBox="0 0 640 480" preserveAspectRatio="none"><use href="#bcfc-flag-${codes.get(country)}"/></pattern>`;
}
