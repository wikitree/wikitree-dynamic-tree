/*
Created By: Azure Robinson (Robinson-27225)
*/

import {
    LOOKS,
    SCOPES,
    buildMasks,
    buildTree,
    chooseByRelation,
    NAME_KINDS,
    fullName,
    kindById,
    lookById,
    groupNames,
    DEFAULT_NAME_OPTIONS,
    PALETTES,
    VERSION,
    AUTHOR_ID,
    AUTHOR_URL,
    HELP_URL,
    setPalette,
    BANNER_SCREENS,
    DEFAULT_BANNER_SCREEN,
    bannerClearZone,
    hashString,
    layoutToFill,
    layoutWords,
    scopeById,
    BANNER_FONTS,
    DEFAULT_BANNER_BACKGROUND,
    DEFAULT_BANNER_WORD,
    buildBannerShape,
    frameOf,
    groupQuery,
    unseenNote,
    unseenRows,
    seededRandom,
    parseWikiTreeId,
    isLivingOrPrivate,
    mostProfiles,
    READ_FREELY,
    READ_MANY,
} from "./name_cloud_core.js";
import { APP_ID, ReadError, fetchScope } from "./name_cloud_data.js";
import {
    BUILT_IN_PICTURES,
    DEFAULT_SENSITIVITY,
    MAX_SENSITIVITY,
    MIN_COVERAGE,
    MIN_SENSITIVITY,
    PLAIN_EDGE_SHARE,
    backdropDataUrl,
    readImageFile,
    readImageUrl,
    shapeFromPixels,
    wordColour,
} from "./name_cloud_image.js";
import { FONTS, inkOffsets, makeMeasure, setFont } from "./name_cloud_draw.js";
import {
    DEFAULT_SIZE,
    defaultSizeFor,
    sizesFor,
    FORMATS,
    MAX_WIDTH,
    MIN_WIDTH,
    PAPERS,
    exportFileName,
    formatById,
    renderImage,
    renderPdf,
    sizeLabel,
    widthFor,
} from "./name_cloud_export.js";
import { PAGE_SIZE, cardHtml, countText, escapeHtml, listHtml } from "./name_cloud_list.js";
import { attachZoom, renderTreeSvg } from "./name_cloud_svg.js";

// The Name Cloud app itself: a chart drawn in a container, with its controls, list and card. mountApp is given the
// container, the person to start from (their number or WikiTree ID) and the starting options.

/** Up to this many names that found no room are named in the note under the tree; more than that are listed in a popup. */
const UNSEEN_LISTED = 3;
/** The value if it is one of the choices, otherwise the usual one. */
const pick = (value, choices, usual) => (choices.includes(value) ? value : usual);
/** "both", "father" or "mother" from what the address gave ("paternal" and "maternal" mean the same as father and mother). */
const sideFrom = (value) => {
    const said = String(value ?? "").toLowerCase();
    return pick({ paternal: "father", maternal: "mother" }[said] || said, ["both", "father", "mother"], "both");
};
/** How many readings (a reach, an amount, a side) are kept, so that going back to a recent one does not ask the API again. */
const MAX_KEPT = 4;
const pluralize = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------------------------

/** Draw the app in `container` for the person with this ID (the Tree Apps page gives their number). Returns { destroy }. */
export function mountApp(container, key, options) {
    const startScope = scopeById(options.scope).id;
    const state = {
        scope: startScope,
        amount: {
            ancestors: clampAmount("ancestors", parseInt(options.generations, 10)),
            descendants: clampAmount("descendants", parseInt(options.generations, 10)),
            parents: clampAmount("parents", parseInt(options.generations, 10)),
            cc7: clampAmount("cc7", parseInt(options.degrees, 10)),
        },
        // for "a child of two parents": the other parent, and if the child was adopted a second couple (as typed)
        parents: {
            other: String(options.parent2 || "").trim(),
            extra: [options.parent3, options.parent4].map((v) => String(v || "").trim()),
            // whether the second couple are the child's adoptive parents (the usual) or their birth parents
            kind: pick(String(options.secondset || "").toLowerCase(), ["adoptive", "birth"], "adoptive"),
        },
        kind: kindById(options.names).id,
        biological: options.biological !== false,
        adoptive: options.adoptive !== false,
        fillGaps: options.fillGaps === true, // repeats of the rarer names are for the member to ask for
        query: String(options.query || "").trim(), // what was typed for a category or a search
        // which side of the family, for ancestors (paternal and maternal are other names in the address for father and mother)
        side: sideFrom(options.side),
        two: pick(options.twosurnames, ["both", "first", "together"], DEFAULT_NAME_OPTIONS.two), // two surnames in a field
        prefixes: pick(options.prefixes, ["keep", "drop"], DEFAULT_NAME_OPTIONS.prefixes), // van, de, da and the like
        feature: String(options.feature || "").trim(), // a name to make the biggest and put in the middle
        font: pick(
            options.font,
            FONTS.map((f) => f.id),
            FONTS[0].id
        ),
        palette: pick(
            options.colours,
            PALETTES.map((p) => p.id),
            PALETTES[0].id
        ), // the colours of the leaves and their words
        trunkWords: options.trunk !== false, // words on the oak's trunk
        seed: hashString(String(key)),
        shape: buildTree(hashString(String(key))), // what the words fill: an oak, or the shape cut out of a picture
        look: lookById(options.look).id,
        shapeKind: "tree", // "tree", "image" (the member's own picture), or the id of a built-in picture
        picture: null, // { pixels, rect, name }: the picture now used as the shape
        mine: null, // the member's own picture, kept while a built-in one is used
        pictures: {}, // built-in pictures already loaded, by id
        leaveWhite: false, // white parts inside a picture are left empty
        imagesUrl: options.imagesUrl || "", // where the built-in pictures are kept, ending in /
        sensitivity: DEFAULT_SENSITIVITY,
        shapeNote: "",
        name: "",
        shielded: false, // the person the cloud is of is living or private, so saved files do not name them
        id: String(key), // the person's WikiTree ID, once it is known (the Tree Apps page gives their number)
        loaded: {}, // what the API gave, by reach and amount, so ticking, shuffling and stepping back do not ask again
        raw: { entries: [], truncated: false },
        words: [],
        items: [],
        caption: "",
        selected: "", // the surname whose people are listed
        listShown: PAGE_SIZE,
        listEntries: [],
        request: 0,
        unseen: [], // the names that found no room
        saveFormat: "png",
        saveSize: DEFAULT_SIZE,
        sizeGroup: "tree", // whether the sizes now offered are the tree's or the banner's
        bannerBackground: DEFAULT_BANNER_BACKGROUND, // the wide banner: the colour behind the words
        bannerWords: "canopy", // "canopy" (the greens of the oak's leaves) or "one" (one colour, bannerWordColor)
        bannerWordColor: DEFAULT_BANNER_WORD,
        bannerClear: options.bannerclear === true, // keep the middle of the banner clear, for the profile's header
        bannerScreen: BANNER_SCREENS.includes(Number(options.bannerscreen))
            ? Number(options.bannerscreen)
            : DEFAULT_BANNER_SCREEN,
        customWidth: "2000",
        paper: "letter",
    };

    const $app = $(`
    <div class="ncloud-app">
      <div class="ncloud-dialog">
        <div class="ncloud-controls">
          <label>Cloud of <select id="ncloudKind"></select></label>
          <label>Look <select id="ncloudLook"></select></label>
          <label>Shape
            <select id="ncloudShapeKind">
              <option value="tree">Oak tree (drawn)</option>
              <option value="image">My picture</option>
              <option value="banner">Wide banner (profile background)</option>
            </select>
          </label>
          <span id="ncloudBannerBox" class="ncloud-bannerbox" hidden>
            <label>Words
              <select id="ncloudBannerWords">
                <option value="canopy">Greens of the canopy</option>
                <option value="one">One colour</option>
              </select>
            </label>
            <input type="color" id="ncloudBannerWordColor" aria-label="Colour of the words" hidden>
            <label>Background <input type="color" id="ncloudBannerBackground"></label>
            <label title="Leave empty the box where the white header card of a profile page covers the picture, so the names are around it">
              <input type="checkbox" id="ncloudBannerClear"> Keep the middle clear
            </label>
            <label id="ncloudBannerScreenLabel" title="How wide the screen is that the profile will be seen on: the header card is centred on it" hidden>
              for a screen
              <select id="ncloudBannerScreen"></select>
              wide
            </label>
          </span>
          <button type="button" id="ncloudChoose" title="Choose a picture to use as the shape" hidden>Choose picture…</button>
          <label id="ncloudSenseLabel" hidden title="Raise it to cut more of the background away; lower it to keep more of the picture">
            Cut-out <input type="range" id="ncloudSense" min="8" max="160" step="1">
          </label>
          <label id="ncloudWhiteLabel" hidden title="Leave the white parts of the picture empty, so a white design shows as a gap">
            <input type="checkbox" id="ncloudWhite"> Leave white empty
          </label>
          <label id="ncloudWholeLabel" hidden title="Use all of the picture as the shape, as for a photograph, rather than cutting a background away">
            <input type="checkbox" id="ncloudWhole"> Fill the whole picture
          </label>
          <input type="file" id="ncloudFile" accept="image/*" class="ncloud-file" tabindex="-1" aria-hidden="true">
          <label>Reach <select id="ncloudScope"></select></label>
          <label id="ncloudSideLabel" title="Both sides of the family, or only the paternal side (the father's) or the maternal side (the mother's)">
            Side
            <select id="ncloudSide">
              <option value="both">Both sides</option>
              <option value="father">Paternal side (father's)</option>
              <option value="mother">Maternal side (mother's)</option>
            </select>
          </label>
          <span id="ncloudParentsBox" class="ncloud-querybox" hidden>
            <span>A child of <b id="ncloudParent1"></b> and</span>
            <input type="text" id="ncloudParent2" size="14" placeholder="Other parent's ID" aria-label="The other parent's WikiTree ID" autocomplete="off" spellcheck="false">
            <button type="button" id="ncloudAdopted" aria-expanded="false" aria-controls="ncloudExtraParents" title="If the child was adopted, add the other couple">Adopted?</button>
            <span id="ncloudExtraParents" hidden>
              <label>The other couple are the child's
                <select id="ncloudExtraKind">
                  <option value="adoptive">adoptive parents (the two above are birth parents)</option>
                  <option value="birth">birth parents (the two above are adoptive parents)</option>
                </select>
              </label>
              <input type="text" id="ncloudParent3" size="14" placeholder="Parent's ID" aria-label="First parent of the other couple" autocomplete="off" spellcheck="false">
              <input type="text" id="ncloudParent4" size="14" placeholder="Parent's ID" aria-label="Second parent of the other couple" autocomplete="off" spellcheck="false">
            </span>
            <button type="button" id="ncloudParentsGo">Draw</button>
          </span>
          <span id="ncloudQueryBox" class="ncloud-querybox" hidden>
            <input type="text" id="ncloudQuery" size="38" autocomplete="off" spellcheck="false">
            <button type="button" id="ncloudGo">Draw</button>
          </span>
          <span class="ncloud-stepper" title="Go further out, or come back in">
            <button type="button" id="ncloudFewer" aria-label="One fewer">&minus;</button>
            <span id="ncloudAmount" aria-live="polite"></span>
            <button type="button" id="ncloudMore" aria-label="One more">+</button>
          </span>
          <span class="ncloud-show">
            <span>Show</span>
            <label title="Parents by birth, and their parents"><input type="checkbox" id="ncloudBio"> Biological</label>
            <label title="Adoptive, step and foster parents, and their families"><input type="checkbox" id="ncloudAdopt"> Adoptive</label>
          </span>
          <label><input type="checkbox" id="ncloudFill"> Fill the gaps</label>
          <button type="button" id="ncloudShuffle">Shuffle</button>
          <button type="button" id="ncloudOptions" aria-expanded="false" aria-controls="ncloudOptionsPanel" title="More choices: how names are split, a name to feature, and more">More…</button>
          <span class="ncloud-spacer"></span>
          <button type="button" id="ncloudZoomOut" title="Zoom out">Zoom &minus;</button>
          <button type="button" id="ncloudZoomIn" title="Zoom in (or scroll)">Zoom +</button>
          <button type="button" id="ncloudZoomReset" title="Show the whole picture">Reset</button>
          <button type="button" id="ncloudCopy" title="Copy the picture to paste into a post or document">Copy image</button>
          <button type="button" id="ncloudFull" title="Fill the screen">Full screen</button>
          <button type="button" id="ncloudSaveAs" aria-expanded="false" aria-controls="ncloudSavePanel" title="Save a picture or PDF">Save as…</button>
          <span class="ncloud-login" id="ncloudLogin"></span>
        </div>
        <div class="ncloud-options" id="ncloudOptionsPanel" hidden>
          <div class="ncloud-options-row" id="ncloudNameRow">
            <label title="A surname field with two surnames, such as Blanco Chavez or Diego-Smith">
              Two surnames in a field
              <select id="ncloudTwo">
                <option value="both">Count both</option>
                <option value="first">Count the first only</option>
                <option value="together">Keep together</option>
              </select>
            </label>
            <label title="Prefixes such as van, de, da and di. O', Mc, Mac and St always stay with the name">
              Prefixes (van, de, da…)
              <select id="ncloudPrefixes">
                <option value="keep">Keep with the name</option>
                <option value="drop">Leave off</option>
              </select>
            </label>
          </div>
          <div class="ncloud-options-row">
            <label title="Make one name the biggest, in the middle">
              Feature a name
              <input type="text" id="ncloudFeature" list="ncloudNames" size="16" placeholder="a name" autocomplete="off" spellcheck="false">
            </label>
            <datalist id="ncloudNames"></datalist>
            <label title="The face the names are drawn in: the ones your computer has">
              Font
              <select id="ncloudFont"></select>
            </label>
            <label id="ncloudPaletteLabel" title="The colours of the leaves and the names in them">
              Colours
              <select id="ncloudPalette"></select>
            </label>
            <label id="ncloudTrunkLabel" title="Untick to keep the names in the leaves only">
              <input type="checkbox" id="ncloudTrunk"> Words on the trunk
            </label>
          </div>
        </div>
        <div class="ncloud-save" id="ncloudSavePanel" hidden>
          <fieldset class="ncloud-formats">
            <legend>File type</legend>
          </fieldset>
          <div id="ncloudSizeRow" class="ncloud-save-row">
            <label>What size would you like? <select id="ncloudSize"></select></label>
            <label id="ncloudCustomLabel" hidden>Width <input type="number" id="ncloudCustom" step="100"> pixels</label>
          </div>
          <div id="ncloudPaperRow" class="ncloud-save-row" hidden>
            <label>Paper <select id="ncloudPaper"></select></label>
          </div>
          <div class="ncloud-save-row">
            <span class="ncloud-note"><span id="ncloudSizeNote"></span> Living and private people are left out.</span>
            <span class="ncloud-spacer"></span>
            <button type="button" id="ncloudSaveCancel">Cancel</button>
            <button type="button" id="ncloudSaveGo" class="ncloud-primary">Save</button>
          </div>
        </div>
        <p class="ncloud-status" id="ncloudStatus" role="status"></p>
        <div class="ncloud-main">
          <div class="ncloud-stage">
            <svg id="ncloudSvg" xmlns="http://www.w3.org/2000/svg"></svg>
            <div class="ncloud-tip" id="ncloudTip" role="tooltip"></div>
          </div>
          <aside class="ncloud-list" id="ncloudList" aria-label="People with this surname" hidden>
            <div class="ncloud-list-head">
              <span><strong id="ncloudListName"></strong> <span id="ncloudListCount"></span></span>
              <button type="button" id="ncloudListClose" aria-label="Close the list">&times;</button>
            </div>
            <div class="ncloud-list-body" id="ncloudListBody"></div>
          </aside>
          <div class="ncloud-card" id="ncloudCard" role="dialog" aria-label="Profile card" hidden></div>
          <div class="ncloud-unseen" id="ncloudUnseen" role="dialog" aria-label="Names that did not fit" hidden>
            <div class="ncloud-unseen-head">
              <strong id="ncloudUnseenTitle"></strong>
              <button type="button" id="ncloudUnseenClose" aria-label="Close the list">&times;</button>
            </div>
            <div class="ncloud-unseen-body" id="ncloudUnseenBody"></div>
          </div>
        </div>
        <p class="ncloud-version" id="ncloudVersion"></p>
      </div>
    </div>`);
    const find = (selector) => $app.find(selector);

    LOOKS.forEach((l) =>
        $("<option>")
            .val(l.id)
            .text(l.name)
            .prop("selected", l.id === state.look)
            .appendTo(find("#ncloudLook"))
    );
    find("#ncloudSense").attr({ min: MIN_SENSITIVITY, max: MAX_SENSITIVITY }).val(state.sensitivity);
    // the pictures that come with it go between the drawn oak and the member's own picture
    BUILT_IN_PICTURES.forEach((picture) =>
        $("<option>").val(picture.id).text(picture.name).insertBefore(find("#ncloudShapeKind option[value=image]"))
    );
    NAME_KINDS.forEach((k) =>
        $("<option>")
            .val(k.id)
            .text(k.name)
            .prop("selected", k.id === state.kind)
            .appendTo(find("#ncloudKind"))
    );
    SCOPES.forEach((scope) =>
        $("<option>")
            .val(scope.id)
            .text(scope.name)
            .attr("title", scope.hint)
            .prop("selected", scope.id === state.scope)
            .appendTo(find("#ncloudScope"))
    );
    find("#ncloudQuery").val(state.query);
    find("#ncloudParent1").text(state.id);
    find("#ncloudParent2").val(state.parents.other);
    find("#ncloudParent3").val(state.parents.extra[0]);
    find("#ncloudParent4").val(state.parents.extra[1]);
    find("#ncloudExtraKind").val(state.parents.kind);
    if (state.parents.extra.some(Boolean)) {
        find("#ncloudExtraParents").prop("hidden", false);
        find("#ncloudAdopted").attr("aria-expanded", "true");
    }
    find("#ncloudBio").prop("checked", state.biological);
    find("#ncloudAdopt").prop("checked", state.adoptive);
    find("#ncloudFill").prop("checked", state.fillGaps);
    find("#ncloudSide").val(state.side);
    find("#ncloudTwo").val(state.two);
    find("#ncloudPrefixes").val(state.prefixes);
    find("#ncloudFeature").val(state.feature);
    FONTS.forEach((f) => $("<option>").val(f.id).text(f.name).appendTo(find("#ncloudFont")));
    PALETTES.forEach((p) => $("<option>").val(p.id).text(p.name).appendTo(find("#ncloudPalette")));
    find("#ncloudFont").val(state.font);
    find("#ncloudPalette").val(state.palette);
    find("#ncloudTrunk").prop("checked", state.trunkWords);
    setFont(state.font);
    setPalette(state.palette);
    FORMATS.forEach((f) =>
        $("<label>")
            .append(
                $("<input>")
                    .attr({ type: "radio", name: "ncloudFormat", value: f.id })
                    .prop("checked", f.id === state.saveFormat)
            )
            .append(document.createTextNode(` ${f.name}`))
            .appendTo(find(".ncloud-formats"))
    );
    /** The sizes offered for the shape now shown (the banner's are wider), keeping the choice when it still exists. */
    function fillSizes() {
        const sizes = sizesFor(state.shape);
        const $size = find("#ncloudSize").empty();
        sizes.forEach((size) =>
            $("<option>")
                .val(size.id)
                .text(`${size.name}: ${sizeLabel(size.width, state.shape)} (${size.use})`)
                .appendTo($size)
        );
        $("<option>").val("custom").text("Custom width…").appendTo($size);
        // each kind of shape has its own usual size, so the choice starts again when the kind changes
        const group = state.shape.kind === "banner" ? "banner" : "tree";
        if (state.sizeGroup !== group) {
            state.sizeGroup = group;
            state.saveSize = defaultSizeFor(state.shape);
        } else if (state.saveSize !== "custom" && !sizes.some((size) => size.id === state.saveSize)) {
            state.saveSize = defaultSizeFor(state.shape);
        }
        $size.val(state.saveSize);
    }
    fillSizes();
    find("#ncloudBannerBackground").val(state.bannerBackground);
    BANNER_SCREENS.forEach((width) =>
        $("<option>").val(width).text(`${width.toLocaleString()} pixels`).appendTo(find("#ncloudBannerScreen"))
    );
    find("#ncloudBannerScreen").val(state.bannerScreen);
    find("#ncloudBannerClear").prop("checked", state.bannerClear);
    find("#ncloudBannerScreenLabel").prop("hidden", !state.bannerClear);
    find("#ncloudBannerWordColor").val(state.bannerWordColor);
    find("#ncloudBannerWords").val(state.bannerWords);
    find("#ncloudCustom").attr({ min: MIN_WIDTH, max: MAX_WIDTH }).val(state.customWidth);
    Object.entries(PAPERS).forEach(([id, paper]) =>
        $("<option>").val(id).text(paper.name).appendTo(find("#ncloudPaper"))
    );
    $(container).empty().append($app);

    const svg = find("#ncloudSvg")[0];
    const tip = find("#ncloudTip")[0];
    const card = find("#ncloudCard")[0];
    const zoom = attachZoom(svg, undefined, () => frameOf(state.shape));
    let wordGroups = new Map();

    // ---- the Apps login: the state of it, and a button to log in, so that profiles the member may see are included
    /** The WikiTree ID of the member logged in to the Apps, or "" (the Tree Apps page keeps it in a cookie). */
    const appsUser = () => {
        try {
            // the Tree Apps page knows who is logged in; the cookie it keeps that in is the way when this is used some other way
            const login = window.wtViewRegistry?.session?.lm;
            if (login?.user?.isLoggedIn?.()) return login.user.name || "";
            return (
                (window.WikiTreeAPI &&
                    window.WikiTreeAPI.cookie &&
                    window.WikiTreeAPI.cookie("WikiTreeAPI_userName")) ||
                ""
            );
        } catch (error) {
            return "";
        }
    };
    /** Go to WikiTree to log in to the Apps and come back to this page (as the Tree Apps page's own Apps Login button does). */
    function appsLogin() {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = "https://api.wikitree.com/api.php";
        [
            ["action", "clientLogin"],
            ["appId", `TA-${APP_ID}`], // without one, WikiTree allows very few requests
            ["returnURL", window.location.href],
        ].forEach(([name, value]) => {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = name;
            input.value = value;
            form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
    }
    const KEY_ICON =
        '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M7 15a5 5 0 1 1 4.9-6H22v4h-2v3h-4v-3h-4.1A5 5 0 0 1 7 15zm0-7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>';
    function showLogin() {
        const user = appsUser();
        const $box = find("#ncloudLogin").empty();
        if (user) {
            $("<span>", { class: "ncloud-login-state is-in", title: "Logged in to the WikiTree Apps" })
                .text(`Logged in as ${user}`)
                .appendTo($box);
            return;
        }
        $("<span>", { class: "ncloud-login-state", title: "Not logged in to the WikiTree Apps" })
            .text("Logged out")
            .appendTo($box);
        $("<button>", {
            type: "button",
            class: "ncloud-login-button",
            title: "Log in to the WikiTree Apps, to include private profiles that you are allowed to see",
        })
            .html(`${KEY_ICON} Apps`)
            .on("click", appsLogin)
            .appendTo($box);
    }
    showLogin();
    $("<a>", {
        href: "https://github.com/wikitree/wikitree-dynamic-tree/blob/main/views/nameCloud/CHANGELOG.md",
        target: "_blank",
        rel: "noopener",
        title: "What changed in each version",
    })
        .text(`Name Cloud ${VERSION}`)
        .appendTo(find("#ncloudVersion"));
    // who made it, and where its help is
    find("#ncloudVersion")
        .append(" · Created by ")
        .append(
            $("<a>", {
                href: AUTHOR_URL,
                target: "_blank",
                rel: "noopener",
                title: "The author's WikiTree profile",
            }).text(AUTHOR_ID)
        )
        .append(" · ")
        .append(
            $("<a>", {
                href: HELP_URL,
                target: "_blank",
                rel: "noopener",
                title: "About and how to use Name Cloud, on WikiTree",
            }).text("Help")
        );

    const say = (text, isError = false) =>
        find("#ncloudStatus").text(text).removeAttr("title").toggleClass("ncloud-error", isError);
    /** A button in the note, after what it says. */
    const addToNote = (text, onClick, attributes = {}) =>
        $("<button>", { type: "button", class: "ncloud-linkbutton", ...attributes })
            .text(text)
            .on("click", onClick)
            .appendTo(find("#ncloudStatus").append(" "));
    const actionButtons = "#ncloudCopy, #ncloudSaveAs, #ncloudShuffle, #ncloudZoomIn, #ncloudZoomOut, #ncloudZoomReset";
    const wordFor = (text) => state.words.find((w) => w.text === text);

    // ---- Escape closes the card, and leaves full screen
    const onKey = (e) => {
        if (e.key !== "Escape") return;
        if (!unseen.hidden) closeUnseen();
        else if (!card.hidden) hideCard();
        else if (!list.hidden && list.contains(document.activeElement)) closeList(true);
        else if ($app.hasClass("ncloud-full")) toggleFull();
    };
    $(document).on("keydown.ncloud", onKey);
    const toggleFull = () => {
        const full = $app.toggleClass("ncloud-full").hasClass("ncloud-full");
        find("#ncloudFull").text(full ? "Leave full screen" : "Full screen");
    };
    find("#ncloudFull").on("click", toggleFull);

    // ---- the controls
    const scopeInfo = () => scopeById(state.scope);
    function syncControls() {
        const scope = scopeInfo();
        const amount = state.amount[scope.id];
        find("#ncloudAmount").text(`${amount} ${amount === 1 ? scope.unit : scope.units}`);
        find("#ncloudFewer").prop("disabled", amount <= scope.min);
        find("#ncloudMore").prop("disabled", amount >= scope.max);
        // a category or a search has no generations or degrees, and no biological or adoptive family
        find(".ncloud-stepper, .ncloud-show").prop("hidden", !!scope.group);
        find("#ncloudQueryBox").prop("hidden", !scope.group);
        find("#ncloudParentsBox").prop("hidden", scope.id !== "parents");
        find("#ncloudSideLabel").prop("hidden", scope.id !== "ancestors"); // one side of the family is for ancestors
        find("#ncloudQuery").attr("placeholder", scope.placeholder || "");
    }
    /** "paternal side, " or "maternal side, " when only one side of the family is shown, for the note under the picture. */
    const sideText = () =>
        scopeInfo().id === "ancestors" && state.side !== "both"
            ? `${state.side === "father" ? "paternal" : "maternal"} side, `
            : "";
    const typesText = () =>
        state.biological && state.adoptive
            ? "biological and adoptive"
            : state.biological
              ? "biological only"
              : "adoptive only";

    const emptyMessage = () => {
        if (scopeInfo().group) {
            const what = scopeInfo().what;
            return groupQuery(state.scope, state.query)
                ? `Nobody was found in that ${what}. Check how it is written${
                      what === "category" ? " (the name as on its WikiTree page)" : ", as WikiTree+ would take it"
                  }; private profiles are not counted.`
                : `Type the ${what === "category" ? "name of a category" : "WikiTree+ search"} above and press Draw.`;
        }
        if (state.scope === "parents" && state.raw.missing && state.raw.missing.length) {
            return `No profile was found for ${state.raw.missing.join(" or ")}. Check the WikiTree ID.`;
        }
        if (state.scope === "descendants" && state.biological && state.adoptive) {
            return "No descendants could be found. This profile may have no children recorded, or they may be private.";
        }
        if (!state.biological) {
            return "No adoptive connections were found for this person in this reach. Tick Biological as well to see the whole family.";
        }
        const kind = kindById(state.kind);
        if (state.kind === "middle" || state.kind === "given") {
            return `No ${kind.nouns} could be found. They may not be recorded, or the profiles may be private.`;
        }
        return state.scope === "cc7"
            ? `No ${kind.nouns} could be found. The people close to this profile may be private.`
            : `No ${kind.nouns} could be found. The ancestors may be private, or this profile may have no known parents.`;
    };

    /** Where words may go in an oak: the leaves and the trunk, or the leaves only. */
    function oakMasks(oak) {
        const masks = buildMasks(oak);
        if (!state.trunkWords) masks.trunk.fill(0);
        return masks;
    }

    // ---- the name to feature, and the names to choose it from
    let featureNote = "";
    /** The word to feature: the one the member typed, found whatever its case. */
    function featuredWord(words = state.words) {
        const wanted = state.feature.trim().toLocaleUpperCase();
        return wanted ? words.find((word) => word.text === wanted) : undefined;
    }
    /** The names to offer as the member types in the Feature box, and whether the surname choices apply. */
    function fillNameChoices() {
        find("#ncloudNames").empty();
        state.words.slice(0, 300).forEach((word) => $("<option>").val(word.text).appendTo(find("#ncloudNames")));
        find("#ncloudNameRow").prop("hidden", state.kind !== "surname");
    }

    /** Lay these words out in the shape, and colour them. */
    function placeWords(words, shape) {
        // A featured name is laid out first, as if it were the commonest, so that it is the biggest and in the middle. The counts the
        // member sees stay the true ones.
        const featured = featuredWord(words);
        const layoutWordsList = featured
            ? [{ ...featured, count: words[0].count + 1 }, ...words.filter((word) => word !== featured)]
            : words;
        const layoutArgs = {
            words: layoutWordsList,
            measure: makeMeasure(),
            fillGaps: state.fillGaps,
            masks: shape.kind === "image" || shape.kind === "banner" ? shape.masks : oakMasks(shape),
            look: shape.kind === "banner" ? "flat" : state.look, // the banner's words are packed tightly
            fonts: shape.kind === "banner" ? BANNER_FONTS : undefined,
            ink: inkOffsets, // the names take up their letters' room, so short ones can go inside the O and the D of long ones
        };
        // a whole picture (a photograph) is filled right up, with the names as big as will let every one fit
        const items = shape.whole
            ? layoutToFill({ ...layoutArgs, makeRandom: () => seededRandom(state.seed) })
            : layoutWords({ ...layoutArgs, random: seededRandom(state.seed) });
        items.forEach((item) => {
            const word = words.find((w) => w.text === item.text);
            if (word) item.count = word.count; // the true count, not the one that made a featured name the biggest
        });
        // every word one colour, when the member chose one for the banner
        if (shape.kind === "banner" && shape.wordColor) items.forEach((item) => (item.color = shape.wordColor));
        // a word in a picture's shape has the colour of the picture under it
        if (shape.kind === "image") items.forEach((item) => (item.color = wordColour(shape, item)));
        return items;
    }

    /** "3 surnames from 5 people (Ancestors, 5 generations, ...).", for the note and a saved PDF. */
    function captionFor(words) {
        const scope = scopeInfo();
        const kind = kindById(state.kind);
        // (a person with two first names is in two words, but is one person)
        const people = new Set(words.flatMap((w) => w.entries)).size;
        return (
            `${pluralize(words.length, kind.noun, kind.nouns)} from ${pluralize(people, "person", "people")} ` +
            (scope.group
                ? `(${scope.name}: ${state.query}).`
                : `(${scope.name}, ${state.amount[scope.id]} ${
                      state.amount[scope.id] === 1 ? scope.unit : scope.units
                  }, ${sideText()}${typesText()}).`)
        );
    }

    /**
     * What goes in a saved or copied picture: the cloud without anyone living or private, since the picture can be passed on. Returns
     * { items, caption, left }, where `left` is how many people were left out; items is empty when nobody else is in the cloud.
     */
    function shareable() {
        const chosen = chooseByRelation(state.raw.entries, state);
        const safe = chosen.filter((entry) => !isLivingOrPrivate(entry.person));
        const left = chosen.length - safe.length;
        if (!left) return { items: state.items, caption: state.caption, left };
        const words = groupNames(safe, state.kind, { two: state.two, prefixes: state.prefixes });
        if (!words.length) return { items: [], caption: "", left };
        return { items: placeWords(words, state.shape), caption: captionFor(words), left };
    }
    const leftOutText = (left) =>
        left ? ` ${pluralize(left, "living or private person was", "living or private people were")} left out.` : "";
    const NOBODY_TO_SHARE =
        "Everyone in this cloud is living or has a private profile, so there is no picture to save or copy.";

    // ---- drawing the tree from what has been loaded
    /** Take the drawing away: what it showed is no longer what the controls say. */
    function clearCloud() {
        hideCard();
        closeUnseen();
        state.raw = { entries: [], truncated: false };
        state.words = [];
        state.items = [];
        state.caption = "";
        wordGroups = new Map();
        svg.replaceChildren();
        tip.style.opacity = "0";
        list.hidden = true; // (the name stays selected, and its list opens again if the new cloud has it)
        closePanel();
        $app.find(actionButtons).prop("disabled", true);
    }
    /** Choose who to show, lay the words out, and draw. */
    function refresh() {
        hideCard();
        closeUnseen();
        const chosen = chooseByRelation(state.raw.entries, state);
        state.words = groupNames(chosen, state.kind, { two: state.two, prefixes: state.prefixes });
        fillNameChoices();
        $app.find(actionButtons).prop("disabled", !state.words.length);
        if (!state.words.length) {
            svg.replaceChildren();
            state.items = [];
            closeList();
            say(emptyMessage(), true);
            return;
        }
        // What the words fill: the picture the member chose, or an oak. Each seed is a different oak, so Shuffle changes the shape
        // of the tree as well as where the names go.
        state.shapeNote = "";
        let shape = null;
        if (state.shapeKind === "banner") {
            shape = buildBannerShape({
                background: state.bannerBackground,
                wordColor: state.bannerWords === "one" ? state.bannerWordColor : "",
                clear: state.bannerClear ? bannerClearZone(state.bannerScreen) : null,
            });
        } else if (state.shapeKind !== "tree" && state.picture) {
            const cut = (whole) =>
                shapeFromPixels(state.picture.pixels, state.picture.rect, state.sensitivity, {
                    leaveWhite: state.leaveWhite,
                    whole,
                });
            shape = cut(state.picture.whole === true);
            if (state.picture.whole === undefined) {
                // a photograph, with scenery to its edges, has no background to cut away: all of it is the shape
                state.picture.whole = shape.plainShare < PLAIN_EDGE_SHARE;
                if (state.picture.whole) shape = cut(true);
                find("#ncloudWhole").prop("checked", state.picture.whole);
            }
            find("#ncloudSense").prop("disabled", state.picture.whole === true); // nothing is cut away from a whole picture
            if (shape.coverage < MIN_COVERAGE) {
                shape = null;
                state.shapeNote =
                    " No shape could be found in that picture, so the oak is shown. Try the Cut-out slider, or another picture.";
                setShapeKind("tree");
            } else {
                shape.picture = backdropDataUrl(shape, state.picture.pixels);
            }
        }
        if (!shape) shape = buildTree(state.seed);
        if (shape.kind !== "banner") shape.look = state.look;
        state.shape = shape;
        fillSizes();
        const featured = featuredWord();
        featureNote =
            state.feature && !featured ? ` "${state.feature}" is not one of these ${kindById(state.kind).nouns}.` : "";
        state.items = placeWords(state.words, shape);
        wordGroups = renderTreeSvg(svg, state.items, shape).words;
        zoom.reset();
        const scope = scopeInfo();
        const kind = kindById(state.kind);
        state.caption = captionFor(state.words);
        // the names that found no room are told: the first few in the note, and more when the pointer rests on it
        const left = state.words.filter((w) => !wordGroups.has(w.text)).map((w) => w.text);
        const unseenText = unseenNote(left, kind.noun, kind.nouns, UNSEEN_LISTED);
        const sideParent = state.side === "father" ? "father" : "mother";
        const sideNote =
            scope.id === "ancestors" && state.side !== "both" && state.raw.entries.length <= 1
                ? state.raw.hidden
                    ? ` The ${sideParent}'s profile could not be read, so only this person is shown.`
                    : ` No ${sideParent} is recorded for this person, so only they are shown.`
                : "";
        const parentsNote =
            scope.id === "parents" && !state.parents.other && !state.parents.extra.some(Boolean)
                ? " Only this profile's family is shown. Type the other parent's WikiTree ID above and press Draw."
                : "";
        const missing = (state.raw.missing || []).length
            ? ` No profile was found for ${state.raw.missing.join(" or ")}: check the WikiTree ID.`
            : "";
        const noChildren =
            scope.id === "descendants" && state.raw.entries.length <= 1
                ? " No children are recorded for this profile (or they are private), so only they are shown."
                : "";
        const hidden = state.raw.hidden || 0;
        const hiddenText = hidden
            ? ` ${pluralize(hidden, "profile", "profiles")} could not be read: ${
                  appsUser()
                      ? `${hidden === 1 ? "it is" : "they are"} private.`
                      : "private profiles need an Apps login. Use the Apps button to log in."
              }`
            : "";
        const cut = state.raw.truncated
            ? ` Only the first ${(state.raw.limit || 60000).toLocaleString()} people were read.`
            : "";
        say(
            `${state.caption}${sideNote}${noChildren}${parentsNote}${missing}${unseenText}${hiddenText}${cut}${state.shapeNote}${featureNote} Hover a ${kind.noun} to see how many profiles it has, and click it to list them.`
        );
        if (left.length > UNSEEN_LISTED) {
            state.unseen = left;
            addToNote("See the list", openUnseen, { "aria-haspopup": "dialog" });
        }
        if (state.selected) {
            if (wordFor(state.selected)) openList(state.selected, state.listShown);
            else closeList();
        }
    }

    /** Ask the API for the reach and amount chosen (unless already loaded), then draw. */
    /**
     * `asked` is how the member asked for it. "open": the app has just opened, so only a small reach is read. "choice": a menu or the + and -
     * buttons, which is one click. "draw": a Draw button, which is enough for any size. A reach too big for what was pressed waits for Draw.
     */
    async function load(asked = "draw") {
        const request = ++state.request;
        const wanted = () => request === state.request;
        clearCloud(); // nothing old is left to be taken for what is now chosen
        const { scope } = state;
        const group = scopeInfo().group;
        const query = group ? groupQuery(scope, state.query) : "";
        const amount = group ? query : state.amount[scope];
        // one side of the family is loaded and kept separately from the whole
        const side = scope === "ancestors" ? state.side : "both";
        // the parents of a child with no profile: who they are goes in the cache key, or a new pair would show the old cloud
        const parents = scope === "parents" ? parentIds() : null;
        const cacheKey = `${scope}:${amount}:${side}${parents ? `:${JSON.stringify(parents)}` : ""}`;
        syncControls();
        if (group && !query) {
            // nothing to look for yet
            return refresh();
        }
        if (parents && parents.bad.length) return say(notAnId(parents.bad), true);
        if (state.loaded[cacheKey]) {
            // used again: it is now the newest
            const again = state.loaded[cacheKey];
            delete state.loaded[cacheKey];
            state.loaded[cacheKey] = again;
        } else {
            const most = group
                ? READ_MANY
                : mostProfiles(scope, amount, {
                      side,
                      parents: parents ? 1 + parents.first.length + parents.second.length : 0,
                  });
            if ((asked === "open" && most > READ_FREELY) || (asked === "choice" && most >= READ_MANY)) {
                say(
                    group
                        ? "This can be thousands of profiles, so they are read when you ask."
                        : `${scopeInfo().name}, ${amount} ${amount === 1 ? scopeInfo().unit : scopeInfo().units}, can be ${
                              most >= READ_MANY ? "a thousand profiles or more" : "hundreds of profiles"
                          }, so they are read when you ask.`
                );
                addToNote("Draw the cloud", () => load("draw"), { id: "ncloudDrawNow", class: "ncloud-action" });
                return;
            }
            say("Counting names...");
            try {
                state.loaded[cacheKey] = await fetchScope(
                    scope,
                    key,
                    amount,
                    (count, generation, generations) => {
                        if (!wanted()) return;
                        const where = generation
                            ? `Reading generation ${generation} of ${generations}: `
                            : "Counting names: ";
                        say(`${where}${pluralize(count, "profile", "profiles")} read so far...`);
                    },
                    { side, parents, wanted }
                );
                // keep only the newest few: a big CC7 is tens of thousands of profiles
                Object.keys(state.loaded)
                    .slice(0, -MAX_KEPT)
                    .forEach((old) => delete state.loaded[old]);
            } catch (e) {
                if (!wanted()) return; // given up because something else was chosen
                const known = e instanceof ReadError;
                say(known ? e.message : "WikiTree could not be reached, so the word cloud could not be drawn.", true);
                if (known && e.link) {
                    $("<a>", { href: e.link.href, target: "_blank", rel: "noopener" })
                        .text(e.link.text)
                        .appendTo(find("#ncloudStatus").append(" "));
                }
                addToNote("Try again", () => load("draw"), { class: "ncloud-action" });
                return;
            }
        }
        if (request !== state.request) return; // the member changed the choice while this was loading
        state.raw = state.loaded[cacheKey];
        if (state.raw.entries.length > 250) {
            // a big cloud takes a few seconds to place: say so, and let the page show it before the work begins
            say("Placing the names...");
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (request !== state.request) return;
        }
        const root = state.raw.entries.find((e) => Number(e.person.Id) === Number(state.raw.rootId));
        state.shielded = !!root && isLivingOrPrivate(root.person);
        state.name = root ? fullName(root.person) : state.name;
        state.id = (root && root.person.Name) || state.id;
        if (scope === "parents") {
            // no profile for the child: the cloud is named for the parents
            const named = (state.raw.roots || []).filter(Boolean);
            if (named.length) {
                state.shielded = named.some((person) => isLivingOrPrivate(person));
                state.name = `a child of ${named.map((person) => fullName(person)).join(" and ")}`;
                state.id = named.map((person) => person.Name).join("-and-");
                find("#ncloudParent1").text(named[0].Name);
            }
        }
        refresh();
    }

    // the names are all in what has been loaded, so changing the kind of name only draws again
    find("#ncloudKind").on("change", (e) => {
        state.kind = e.target.value;
        closeList(); // the old list was of another kind of name
        if (state.raw.entries.length) refresh();
    });
    const redraw = () => state.raw.entries.length && refresh();
    // ---- more choices: how surnames are split, and a name to feature
    find("#ncloudOptions").on("click", () => {
        const open = find("#ncloudOptionsPanel").prop("hidden");
        find("#ncloudOptionsPanel").prop("hidden", !open);
        find("#ncloudOptions").attr("aria-expanded", String(open));
    });
    find("#ncloudSide").on("change", (e) => {
        state.side = e.target.value;
        load();
    });
    find("#ncloudTwo").on("change", (e) => {
        state.two = e.target.value;
        closeList(); // the names in the list may have changed
        redraw();
    });
    find("#ncloudPrefixes").on("change", (e) => {
        state.prefixes = e.target.value;
        closeList();
        redraw();
    });
    find("#ncloudFont").on("change", (e) => {
        state.font = e.target.value;
        setFont(state.font);
        redraw();
    });
    find("#ncloudPalette").on("change", (e) => {
        state.palette = e.target.value;
        setPalette(state.palette);
        redraw();
    });
    find("#ncloudTrunk").on("change", (e) => {
        state.trunkWords = e.target.checked;
        redraw();
    });
    find("#ncloudFeature").on("change", (e) => {
        state.feature = e.target.value.trim();
        redraw();
    });
    find("#ncloudLook").on("change", (e) => {
        state.look = e.target.value;
        redraw();
    });

    // ---- the shape: a drawn oak, a picture that comes with the view, or a picture of the member's own
    /** Show the controls that go with the shape: choosing a picture, how much of it to cut out, and whether white is left empty. */
    function setShapeKind(kind) {
        state.shapeKind = kind;
        find("#ncloudShapeKind").val(kind);
        const banner = kind === "banner";
        find("#ncloudChoose").prop("hidden", kind !== "image");
        find("#ncloudSenseLabel").prop("hidden", kind === "tree" || banner);
        find("#ncloudWhiteLabel").prop("hidden", kind === "tree" || banner);
        // the banner has its own colours; the look (shaded, flat, outlined) is for the trees
        find("#ncloudBannerBox").prop("hidden", !banner);
        find("#ncloudBannerWordColor").prop("hidden", state.bannerWords !== "one");
        find("#ncloudLook").prop("disabled", banner);
        find(".ncloud-stage").toggleClass("ncloud-banner", banner);
        // the colours are for the oak and the banner's canopy words; the trunk is the oak's
        find("#ncloudPaletteLabel").prop("hidden", kind !== "tree" && !banner);
        find("#ncloudTrunkLabel").prop("hidden", kind !== "tree");
        find("#ncloudWhite").prop("checked", state.leaveWhite);
        find("#ncloudWholeLabel").prop("hidden", kind === "tree" || banner);
        find("#ncloudWhole").prop("checked", !!(state.picture && state.picture.whole));
        if (kind === "image" && state.mine) {
            find("#ncloudChoose").attr("title", `Using ${state.mine.name}. Choose another picture`);
        }
    }
    const chooseFile = () => find("#ncloudFile")[0].click();

    /**
     * "My picture" was chosen and there is no picture yet. The file chooser is opened at once where the browser allows it, but
     * Safari only opens one from a click on a button, not from choosing in a menu, so the Choose picture button is shown too,
     * with a note saying to click it. Until a picture is chosen the tree stays as it was.
     */
    function askForPicture() {
        find("#ncloudShapeKind").val("image");
        find("#ncloudChoose").prop("hidden", false);
        say("Click Choose picture… to pick a picture from your computer.");
        chooseFile();
    }

    /** Use a picture that comes with the view, loading it the first time. */
    let shapeChoice = 0; // counts the choices of shape, so that a picture slow to load does not replace a later one
    async function useBuiltIn(picture) {
        const choice = shapeChoice;
        try {
            if (!state.pictures[picture.id]) {
                say("Loading the picture...");
                state.pictures[picture.id] = {
                    ...(await readImageUrl(state.imagesUrl + picture.file)),
                    name: picture.name,
                    whole: false, // the pictures that come with the view are designs with a background to cut away
                };
            }
            if (choice !== shapeChoice) return;
            state.picture = state.pictures[picture.id];
            state.leaveWhite = picture.leaveWhite;
            setShapeKind(picture.id);
            redraw();
        } catch (error) {
            if (choice !== shapeChoice) return;
            say(error.message, true);
            setShapeKind(state.shapeKind); // back to what was working
        }
    }

    find("#ncloudShapeKind").on("change", (e) => {
        const choice = e.target.value;
        shapeChoice++;
        if (choice === "tree") {
            setShapeKind("tree");
            return redraw();
        }
        if (choice === "banner") {
            setShapeKind("banner");
            return redraw();
        }
        if (choice === "image") {
            if (!state.mine) return askForPicture(); // setShapeKind follows once there is a picture
            state.picture = state.mine;
            state.leaveWhite = false;
            setShapeKind("image");
            return redraw();
        }
        useBuiltIn(BUILT_IN_PICTURES.find((picture) => picture.id === choice));
    });
    find("#ncloudChoose").on("click", chooseFile);
    // the banner's colours: the words (the canopy's greens, or one colour) and what is behind them
    find("#ncloudBannerWords").on("change", (e) => {
        state.bannerWords = e.target.value;
        find("#ncloudBannerWordColor").prop("hidden", state.bannerWords !== "one");
        redraw();
    });
    // a colour chooser tells of every colour the pointer passes over: draw when it rests, or when one is chosen
    let redrawTimer = 0;
    const redrawForColour = (event) => {
        clearTimeout(redrawTimer);
        if (event.type === "change") redraw();
        else redrawTimer = setTimeout(redraw, 200);
    };
    find("#ncloudBannerWordColor").on("input change", (e) => {
        state.bannerWordColor = e.target.value;
        redrawForColour(e);
    });
    find("#ncloudBannerClear").on("change", (e) => {
        state.bannerClear = e.target.checked;
        find("#ncloudBannerScreenLabel").prop("hidden", !state.bannerClear);
        redraw();
    });
    find("#ncloudBannerScreen").on("change", (e) => {
        state.bannerScreen = Number(e.target.value);
        redraw();
    });
    find("#ncloudBannerBackground").on("input change", (e) => {
        state.bannerBackground = e.target.value;
        redrawForColour(e);
    });
    find("#ncloudFile").on("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = ""; // so the same picture can be chosen again
        if (!file) return setShapeKind(state.shapeKind);
        say("Reading the picture...");
        const choice = ++shapeChoice;
        try {
            state.mine = { ...(await readImageFile(file)), name: file.name };
            if (choice !== shapeChoice) return;
            state.picture = state.mine;
            state.leaveWhite = false;
            setShapeKind("image");
            redraw();
        } catch (error) {
            if (choice !== shapeChoice) return;
            say(error.message, true);
            setShapeKind(state.shapeKind);
        }
    });
    // the file chooser was closed without a choice
    find("#ncloudFile").on("cancel", () => setShapeKind(state.shapeKind));
    find("#ncloudWhole").on("change", (e) => {
        if (state.picture) state.picture.whole = e.target.checked;
        redraw();
    });
    find("#ncloudWhite").on("change", (e) => {
        state.leaveWhite = e.target.checked;
        redraw();
    });
    find("#ncloudSense").on("change", (e) => {
        state.sensitivity = Number(e.target.value);
        redraw();
    });

    /**
     * The ids typed for a child of two parents: { second: [...], secondKind, other }, read from the boxes. Anything typed that is not
     * a WikiTree ID is named in `bad`.
     */
    function parentIds() {
        const bad = [];
        const read = (text) => {
            const typed = String(text || "").trim();
            if (!typed) return "";
            const id = parseWikiTreeId(typed);
            if (!id) bad.push(typed);
            return id;
        };
        const other = read(state.parents.other);
        const extra = state.parents.extra.map(read).filter(Boolean);
        return {
            first: other ? [other] : [],
            second: extra,
            secondKind: state.parents.kind,
            bad,
        };
    }
    const notAnId = (bad) =>
        `"${bad.join('" and "')}" is not a WikiTree ID. Use the ID on the profile's page, such as Smith-123.`;
    const drawParents = () => {
        state.parents.other = String(find("#ncloudParent2").val()).trim();
        state.parents.extra = [find("#ncloudParent3").val(), find("#ncloudParent4").val()].map((v) => String(v).trim());
        state.parents.kind = find("#ncloudExtraKind").val();
        closeList();
        load();
    };
    find("#ncloudParentsGo").on("click", drawParents);
    find("#ncloudParentsBox input").on("keydown", (e) => {
        if (e.key === "Enter") drawParents();
    });
    find("#ncloudExtraKind").on("change", () => {
        // the choice is read when the cloud is drawn, but an open cloud is changed at once if the ids are already in
        if (state.parents.extra.some(Boolean)) drawParents();
    });
    find("#ncloudAdopted").on("click", () => {
        const box = find("#ncloudExtraParents");
        const open = box.prop("hidden");
        box.prop("hidden", !open);
        find("#ncloudAdopted").attr("aria-expanded", String(open));
        if (open) find("#ncloudParent3").trigger("focus");
    });

    find("#ncloudScope").on("change", (e) => {
        state.scope = e.target.value;
        load("choice");
    });
    // a category or a search is drawn when the member presses Draw (or Enter), not at every key
    const draw = () => {
        state.query = String(find("#ncloudQuery").val()).trim();
        if (state.query) state.seed = hashString(state.query);
        closeList();
        load();
    };
    find("#ncloudGo").on("click", draw);
    find("#ncloudQuery").on("keydown", (e) => {
        if (e.key === "Enter") draw();
    });
    const step = (by) => {
        const scope = scopeInfo();
        state.amount[scope.id] = clampAmount(scope.id, state.amount[scope.id] + by);
        load("choice");
    };
    find("#ncloudFewer").on("click", () => step(-1));
    find("#ncloudMore").on("click", () => step(1));
    find("#ncloudBio, #ncloudAdopt").on("change", (e) => {
        const biological = find("#ncloudBio").prop("checked");
        const adoptive = find("#ncloudAdopt").prop("checked");
        if (!biological && !adoptive) {
            // there has to be someone to show: put back the one just taken off
            const undo = e.target.id === "ncloudBio" ? "#ncloudBio" : "#ncloudAdopt";
            find(undo).prop("checked", true);
            return say("Keep at least one of Biological and Adoptive ticked.", true);
        }
        state.biological = biological;
        state.adoptive = adoptive;
        redraw();
    });
    find("#ncloudFill").on("change", (e) => {
        state.fillGaps = e.target.checked;
        if (state.words.length) refresh();
    });
    find("#ncloudShuffle").on("click", () => {
        state.seed = (state.seed + 0x9e3779b9) >>> 0;
        refresh();
    });
    find("#ncloudZoomIn").on("click", () => zoom.zoomIn());
    find("#ncloudZoomOut").on("click", () => zoom.zoomOut());
    find("#ncloudZoomReset").on("click", () => zoom.reset());

    // ---- hovering a surname: how many profiles; clicking it: who they are
    let hot = "";
    function setHot(surname) {
        if (hot === surname) return;
        (wordGroups.get(hot) || []).forEach((g) => g.classList.remove("is-hot"));
        hot = surname;
        (wordGroups.get(hot) || []).forEach((g) => g.classList.add("is-hot"));
        svg.classList.toggle("ncloud-hovering", !!hot);
    }
    const surnameAt = (target) => target.closest && target.closest(".ncloud-word")?.dataset.surname;

    function showTip(event, surname) {
        const word = wordFor(surname);
        if (!word) return;
        const stage = find(".ncloud-stage")[0];
        const rect = stage.getBoundingClientRect();
        // a name seen more than once has small copies that fill the gaps; say so, since it can look like a mistake
        const copies = (wordGroups.get(surname) || []).length;
        tip.innerHTML =
            `<b></b> <span class="ncloud-tip-count"></span><div class="ncloud-tip-hint">Click to list them</div>` +
            (copies > 1
                ? `<div class="ncloud-tip-hint">This name is shown ${copies} times. The small copies fill the gaps; untick Fill the gaps to see each name once.</div>`
                : "");
        tip.querySelector("b").textContent = surname;
        tip.querySelector(".ncloud-tip-count").textContent = countText(word);
        tip.style.left = `${Math.max(4, Math.min(event.clientX - rect.left + 14, rect.width - 260))}px`;
        tip.style.top = `${Math.max(4, Math.min(event.clientY - rect.top + 14, rect.height - 70))}px`;
        tip.style.opacity = "1";
    }
    svg.addEventListener("mouseover", (event) => {
        const surname = surnameAt(event.target);
        if (surname) {
            setHot(surname);
            showTip(event, surname);
        }
    });
    svg.addEventListener("mousemove", (event) => {
        const surname = surnameAt(event.target);
        if (surname) showTip(event, surname);
    });
    svg.addEventListener("mouseout", (event) => {
        if (surnameAt(event.relatedTarget || document.body) === hot) return; // still on the same surname
        setHot("");
        tip.style.opacity = "0";
    });
    // a keyboard user gets the same note and highlight when a name takes focus (the tip sits at the name, as there is no pointer)
    svg.addEventListener("focusin", (event) => {
        const surname = surnameAt(event.target);
        if (!surname) return;
        const box = event.target.getBoundingClientRect();
        setHot(surname);
        showTip({ clientX: box.left + box.width / 2, clientY: box.bottom }, surname);
    });
    svg.addEventListener("focusout", (event) => {
        if (surnameAt(event.relatedTarget || document.body) === hot) return;
        setHot("");
        tip.style.opacity = "0";
    });
    svg.addEventListener("click", (event) => {
        const surname = surnameAt(event.target);
        if (surname && !zoom.wasDragged()) openList(surname);
    });
    svg.addEventListener("keydown", (event) => {
        const surname = surnameAt(event.target);
        if (surname && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openList(surname, PAGE_SIZE, true);
        }
    });

    const list = find("#ncloudList")[0];
    list.tabIndex = -1; // so that a keyboard user can be taken into it
    /** List everyone with the surname: full name, born and died, WikiTree ID, each linking to the profile. */
    function openList(surname, shown = PAGE_SIZE, withKeyboard = false) {
        const word = wordFor(surname);
        if (!word) return;
        hideCard();
        tip.style.opacity = "0"; // the words move over when the list opens, so the note would be left where they were
        (wordGroups.get(state.selected) || []).forEach((g) => g.classList.remove("is-selected"));
        state.selected = surname;
        state.listShown = shown;
        (wordGroups.get(surname) || []).forEach((g) => g.classList.add("is-selected"));
        const built = listHtml(word, shown);
        state.listEntries = built.entries;
        find("#ncloudListName").text(surname);
        find("#ncloudListCount").text(countText(word));
        find("#ncloudListBody").html(built.html);
        list.hidden = false;
        // opened from the keyboard: move into the list, since it is out of the way of the names' tab order; closing it brings focus back
        if (withKeyboard) list.focus({ preventScroll: true });
    }
    /** Close the list. `returnFocus` (a keyboard close) puts focus back on the name that was open, as the list is about to vanish. */
    function closeList(returnFocus = false) {
        const name = state.selected;
        const hadFocus = list.contains(document.activeElement);
        (wordGroups.get(name) || []).forEach((g) => g.classList.remove("is-selected"));
        state.selected = "";
        list.hidden = true;
        hideCard();
        if (returnFocus === true || hadFocus) {
            const word = (wordGroups.get(name) || []).find((g) => g.hasAttribute("tabindex"));
            if (word) word.focus({ preventScroll: true });
        }
    }
    find("#ncloudListClose").on("click", () => closeList(true));
    find("#ncloudListBody").on("click", ".ncloud-more", () => openList(state.selected, state.listShown + PAGE_SIZE));
    // A click on a name or ID shows the person's card; a click with Ctrl, Cmd or Shift, or a middle click, still goes to the profile.
    find("#ncloudListBody").on("click", "a.ncloud-name, a.ncloud-id", (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.which === 2) return;
        e.preventDefault();
        const entry = state.listEntries[Number(e.currentTarget.dataset.index)];
        if (entry) showCard(entry, e.currentTarget);
    });

    /** The card: beside the list, level with the link that was clicked. */
    function showCard(entry, anchor) {
        card.innerHTML = cardHtml(entry);
        card.hidden = false;
        const main = find(".ncloud-main")[0].getBoundingClientRect();
        const link = anchor.getBoundingClientRect();
        const listBox = list.getBoundingClientRect();
        card.style.right = `${Math.max(8, main.right - listBox.left + 10)}px`;
        card.style.top = `${Math.max(8, Math.min(link.top - main.top - 10, main.height - card.offsetHeight - 8))}px`;
    }
    // ---- the names that did not fit, when there are more than a few: a list with how many profiles each has
    const unseen = find("#ncloudUnseen")[0];
    let unseenOpener = null; // what had focus when the popup opened, to give it back
    function openUnseen() {
        unseenOpener = document.activeElement;
        const kind = kindById(state.kind);
        const { rows, more } = unseenRows(state.words, state.unseen || []);
        hideCard();
        find("#ncloudUnseenTitle").text(
            `${pluralize(state.unseen.length, `rarer ${kind.noun}`, `rarer ${kind.nouns}`)} did not fit`
        );
        find("#ncloudUnseenBody").html(
            `<p class="ncloud-unseen-hint">There was no room left for these, even in small type. Click one to list its people.</p>` +
                `<ul class="ncloud-unseen-list">${rows
                    .map(
                        (row) =>
                            `<li><button type="button" class="ncloud-unseen-name" data-name="${escapeHtml(row.text)}">` +
                            `${escapeHtml(row.text)}</button> <span>${pluralize(row.count, "profile", "profiles")}</span></li>`
                    )
                    .join("")}</ul>` +
                (more
                    ? `<p class="ncloud-unseen-hint">and ${more.toLocaleString()} more, each with fewer profiles.</p>`
                    : "")
        );
        unseen.hidden = false;
        find("#ncloudUnseenClose")[0].focus();
    }
    function closeUnseen() {
        const hadFocus = unseen.contains(document.activeElement);
        unseen.hidden = true;
        if (hadFocus && unseenOpener && unseenOpener.isConnected && unseenOpener.focus) unseenOpener.focus();
        unseenOpener = null;
    }
    find("#ncloudUnseenClose").on("click", closeUnseen);
    find("#ncloudUnseenBody").on("click", ".ncloud-unseen-name", (e) => {
        const name = e.currentTarget.dataset.name;
        closeUnseen();
        openList(name, PAGE_SIZE, true);
    });

    function hideCard() {
        card.hidden = true;
        card.innerHTML = "";
    }
    $(card).on("click", ".ncloud-card-close", hideCard);

    // ---- Save as: the file type, and for a picture the size
    const $panel = find("#ncloudSavePanel");

    /** The title of a saved PDF: the kind of cloud and whose it is, or which category or search. */
    const savedTitle = () =>
        scopeInfo().group
            ? `${kindById(state.kind).title} for ${state.query}`
            : `${kindById(state.kind).title} of ${state.shielded ? "a family" : state.name || "this person"}`;
    /** What goes in the name of a saved file: the person's WikiTree ID, or the category or search made safe to use in a file name. */
    const savedName = () =>
        scopeInfo().group
            ? state.query
                  .replace(/[^A-Za-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "")
                  .slice(0, 40) || "group"
            : state.shielded
              ? "family"
              : state.id;

    /** Show only the questions that go with the chosen file type, and say how big the picture will be. */
    function syncSavePanel() {
        const format = formatById(state.saveFormat);
        find("#ncloudSizeRow").prop("hidden", !format.sized);
        find("#ncloudCustomLabel").prop("hidden", !format.sized || state.saveSize !== "custom");
        find("#ncloudPaperRow").prop("hidden", format.sized);
        const width = widthFor(state.saveSize, state.customWidth, state.shape);
        find("#ncloudSizeNote").text(
            !format.sized
                ? "A single page with the word cloud under its title."
                : width
                  ? `The picture will be ${sizeLabel(width, state.shape)}.`
                  : `Enter a width from ${MIN_WIDTH} to ${MAX_WIDTH.toLocaleString()} pixels.`
        );
        find("#ncloudSaveGo").prop("disabled", format.sized && !width);
    }
    const closePanel = () => {
        $panel.prop("hidden", true);
        find("#ncloudSaveAs").attr("aria-expanded", "false");
    };
    find("#ncloudSaveAs").on("click", () => {
        const open = $panel.prop("hidden");
        $panel.prop("hidden", !open);
        find("#ncloudSaveAs").attr("aria-expanded", String(open));
        if (open) syncSavePanel();
    });
    find("#ncloudSaveCancel").on("click", closePanel);
    $app.find('input[name="ncloudFormat"]').on("change", (e) => {
        state.saveFormat = e.target.value;
        syncSavePanel();
    });
    find("#ncloudSize").on("change", (e) => {
        state.saveSize = e.target.value;
        syncSavePanel();
    });
    find("#ncloudCustom").on("input", (e) => {
        state.customWidth = e.target.value;
        syncSavePanel();
    });
    find("#ncloudPaper").on("change", (e) => {
        state.paper = e.target.value;
    });
    find("#ncloudSaveGo").on("click", async () => {
        const format = formatById(state.saveFormat);
        const width = format.sized ? widthFor(state.saveSize, state.customWidth, state.shape) : 0;
        if (format.sized && !width) return syncSavePanel();
        find("#ncloudSaveGo").prop("disabled", true);
        say("Preparing the file...");
        let blob = null;
        const share = shareable();
        if (!share.items.length) {
            find("#ncloudSaveGo").prop("disabled", false);
            return say(NOBODY_TO_SHARE, true);
        }
        try {
            blob =
                format.id === "pdf"
                    ? await renderPdf(share.items, {
                          title: savedTitle(),
                          tree: state.shape,
                          caption: share.caption,
                          paper: state.paper,
                      })
                    : await renderImage(share.items, format.mime, width, state.shape);
        } catch (e) {
            blob = null;
        }
        find("#ncloudSaveGo").prop("disabled", false);
        if (!blob) {
            return say(
                format.sized
                    ? "The picture could not be made. That size may be too big for this browser, so try a smaller one."
                    : "The PDF could not be made.",
                true
            );
        }
        download(blob, exportFileName(savedName(), format.id, width, kindById(state.kind).file));
        closePanel();
        say(`Saved as ${format.name}.${leftOutText(share.left)}`);
    });
    find("#ncloudCopy").on("click", async () => {
        const share = shareable();
        if (!share.items.length) return say(NOBODY_TO_SHARE, true);
        try {
            // the picture is given as a promise: Safari allows a copy only if it is asked for before any waiting
            const picture = renderImage(
                share.items,
                "image/png",
                widthFor(defaultSizeFor(state.shape), "", state.shape),
                state.shape
            ).then((blob) => blob || Promise.reject(new Error("no picture")));
            await navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
            say(`Copied. Paste it into a post or a document.${leftOutText(share.left)}`);
        } catch (e) {
            say("This browser would not copy the picture. Use Save as instead.", true);
        }
    });

    load("open");
    return {
        destroy() {
            clearTimeout(redrawTimer);
            state.request++; // a load still under way is no longer wanted
            $(document).off("keydown.ncloud");
            $app.remove();
        },
    };
}

/** An amount of generations or degrees, kept within what the + and - buttons allow (and the API can give). */
function clampAmount(scopeId, value) {
    const scope = scopeById(scopeId);
    return Math.min(scope.max, Math.max(scope.min, Number.isFinite(value) ? value : scope.start));
}

function download(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
