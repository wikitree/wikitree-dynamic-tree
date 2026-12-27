import {
    flagCountry,
    flagImage,
    loadFlags,
    flagDefinition,
    sectorFlag,
    flagFill,
    needsFlag,
    historicalFlagLabel,
} from "./countryFlags.js";
import {
    buildCountryModel,
    fetchAncestors,
    personLabel,
    identityWithheld,
    eventYear,
    emptyMix,
    COUNTRIES,
} from "./countryModel.js";
import { countryTextColour, countryStyle, patternMarkup, swatchStyle } from "./countryColours.js";
import { GROUPINGS } from "./geography.js";
import {
    FIT_VIEW,
    constrainView,
    zoomView,
    pinchView,
    parentComparison,
    reviewBirthplaces,
    formatEvidence,
} from "./chartTools.js";
import { chartMarkupForExport, createChartExport, exportPng, downloadBlob } from "./chartExport.js";
import { adaptiveLabel } from "./chartLayout.js";

window.BirthCountryFanChartView = class BirthCountryFanChartView extends View {
    static APP_ID = "BirthCountryFanChart";
    static STORAGE_KEY = "wt_birth_country_fan_chart_settings";
    static DEFAULT_GENERATIONS = 5;

    meta() {
        return {
            title: "Fan Chart: Birth Country",
            description:
                "Visualises ancestral birth countries and genealogical slot-weighted ancestral birth-country share, with optional inference for missing locations.",
            docs: "views/birthCountryFanChart/README.md",
            params: ["generations", "infer", "inferUK", "names", "group", "patterns", "flags"],
        };
    }

    init(containerSelector, personId, params = {}) {
        this.close();

        this.container = document.querySelector(containerSelector);
        this.personId = Number(personId);
        this.requestSerial = (this.requestSerial || 0) + 1;
        this.countries = [...COUNTRIES];
        this.hiddenCountries = new Set();
        this.visibleCountries = new Set(this.countries);
        this.settings = this._loadSettings(params);
        this.loadedAncestors = null;
        this.focusSlot = null;
        this.isFocusing = false;
        this.reviewPage = 0;
        this.isPresenting = false;
        this.isComparing = false;
        this.isReviewing = false;
        this.isExporting = false;
        this.viewState = { ...FIT_VIEW };
        this.pointers = new Map();
        this.isDragging = false;
        this.suppressClicksUntil = 0;
        this.peopleById = {};
        this.slots = new Map();
        this.overallMix = this._emptyMix();

        if (!this.container) {
            throw new ViewError("Birth Country Fan Chart could not find its view container.");
        }

        this.container.classList.add("bcfc-view-host");
        this.events = new AbortController();
        this._renderShell();
        this.app = this.container.querySelector(".bcfc-app");
        this._renderCountryPanels();
        this._bindControls();
        this._syncControls();
        this._syncUrlParams();
        this._loadData();
    }

    close() {
        this.requestSerial = (this.requestSerial || 0) + 1;
        this.events?.abort();
        this.chartEvents?.abort();
        this.flagsLoading = false;
        this.pendingDepth = null;
        this.retryDepth = null;
        this.labelScale = null;
        document.body.classList.remove("bcfc-presenting");
        this.tooltipTarget = null;
        this.app?.remove();
        this.app = null;
        this.model = null;
        this.loadedAncestors = null;
        this.focusSlot = null;
        if (this.container) {
            this.container.classList.remove("bcfc-view-host");
        }
        this.container = null;
        this.peopleById = {};
        this.slots = new Map();
    }

    _loadSettings(params) {
        let stored = {};
        try {
            stored = JSON.parse(localStorage.getItem(BirthCountryFanChartView.STORAGE_KEY) || "{}") || {};
        } catch (e) {
            stored = {};
        }

        const paramGenerations = Number(params.generations);
        const savedGenerations = Number(stored.generations);
        const generations = Math.round(
            this._clamp(
                Number.isFinite(paramGenerations) && paramGenerations
                    ? paramGenerations
                    : savedGenerations || BirthCountryFanChartView.DEFAULT_GENERATIONS,
                4,
                10
            )
        );

        const inferFromParam = params.infer === "1" || params.infer === "true";
        const infer = params.infer !== undefined ? inferFromParam : Boolean(stored.infer);

        const inferUK = params.inferUK !== undefined ? params.inferUK === "1" : stored.inferUK === true;
        const modes = ["full", "surname", "off"];
        const names = modes.includes(params.names)
            ? params.names
            : modes.includes(stored.names)
              ? stored.names
              : "full";

        const grouping = Object.hasOwn(GROUPINGS, params.group)
            ? params.group
            : Object.hasOwn(GROUPINGS, stored.group)
              ? stored.group
              : "country";
        const patterns = params.patterns !== undefined ? params.patterns === "1" : Boolean(stored.patterns);
        const flags = params.flags !== undefined ? params.flags === "1" : Boolean(stored.flags);
        return { generations, infer, inferUK, names, group: grouping, patterns, flags };
    }

    _saveSettings() {
        try {
            localStorage.setItem(BirthCountryFanChartView.STORAGE_KEY, JSON.stringify(this.settings));
        } catch (e) {
            // localStorage can be unavailable in hardened/private browsing contexts. The app still works.
        }
        this._syncUrlParams();
    }

    _syncUrlParams() {
        try {
            const hash = new URLSearchParams(window.location.hash.slice(1));
            hash.set("generations", String(this.settings.generations));
            hash.set("infer", this.settings.infer ? "1" : "0");
            hash.set("inferUK", this.settings.inferUK ? "1" : "0");
            hash.set("names", this.settings.names);
            hash.set("group", this.settings.group);
            hash.set("flags", this.settings.flags ? "1" : "0");
            hash.set("patterns", this.settings.patterns ? "1" : "0");
            history.replaceState("", "", `${window.location.pathname}${window.location.search}#${hash.toString()}`);
        } catch (e) {
            // Sharing settings in the URL is convenient but not required for rendering.
        }
    }

    _renderShell() {
        this.container.innerHTML = `
            <section class="bcfc-app" aria-label="Birth Country Fan Chart">
                <div class="bcfc-canvas-wrap">
                    <header class="bcfc-hero">
                        <div>
                            <div class="bcfc-heading-meta">
                                <p class="bcfc-eyebrow">WikiTree · Birthplace ancestry</p>
                                <details class="bcfc-info bcfc-about">
                                    <summary title="About this chart and credits"><span aria-hidden="true">i</span><span class="bcfc-sr-only">About this chart and credits</span></summary>
                                    <div class="bcfc-info-popover">
                                        <strong>Acknowledgements</strong>
                                        <p>With thanks to the original Fan Chart tree app:</p>
                                        <p>Original author: <a href="https://www.wikitree.com/wiki/Clarke-11007" target="_blank" rel="noopener noreferrer">Greg Clarke</a><br>
                                        Additional programming by: <a href="https://www.wikitree.com/wiki/Duke-5773" target="_blank" rel="noopener noreferrer">Jonathan Duke</a><br>
                                        Assistance and code borrowed from: Rob Pavey, Kay Knight, Riel Smit &amp; Ian Beacall.</p>
                                        <p>This birthplace view also uses the shared WikiTree Tree Apps framework, location utilities and country catalogue. Thanks to their contributors.</p>
                                        <p>The patterned geographic palette uses colours by <a href="https://jfly.uni-koeln.de/color/" target="_blank" rel="noopener noreferrer">Masataka Okabe and Kei Ito</a>.</p>
                                    </div>
                                </details>
                            </div>
                            <h1><span id="bcfc-profile-title">Your family tree</span> <span id="bcfc-profile-years" class="bcfc-profile-years" hidden></span></h1>
                            <p id="bcfc-profile-meta" class="bcfc-profile-meta"></p>
                        </div>
                        <div class="bcfc-header-actions">
                            <details class="bcfc-action-menu" id="bcfc-tools-menu">
                                <summary>Tools</summary>
                                <div class="bcfc-menu-panel">
                                    <label><input id="bcfc-compare" type="checkbox"> Compare parents</label>
                                    <label><input id="bcfc-review-toggle" type="checkbox"> Review birthplaces</label>
                                    <label><input id="bcfc-focus-mode" type="checkbox"> Focus a branch</label>
                                    <label><input id="bcfc-infer-uk" type="checkbox" aria-describedby="bcfc-uk-note"> Infer UK country</label>
                                    <p id="bcfc-uk-note">Estimate UK-only birthplaces if the nearest known descendant was born in Scotland, England, Wales or Ireland.</p>
                                    <label><input id="bcfc-pattern-toggle" type="checkbox"> Patterned groups</label>
                                    <p>Patterns apply to regions and continents.</p>
                                    <p id="bcfc-navigation-help">Wheel or pinch to zoom. Drag to pan. With the chart focused, use +/− to zoom, arrow keys to pan and 0 to reset. Enable Focus a branch and choose an ancestor, or press F on a focused ancestor.</p>
                                </div>
                            </details>
                            <details class="bcfc-action-menu" id="bcfc-export-menu">
                                <summary>Export</summary>
                                <div class="bcfc-menu-panel">
                                    <button type="button" data-export="png">Download PNG</button>
                                    <button type="button" data-export="svg">Download SVG</button>
                                    <button id="bcfc-present" type="button" aria-pressed="false"><span>Screenshot view</span></button>
                                    <p id="bcfc-export-status" role="status" aria-live="polite" hidden></p>
                                </div>
                            </details>
                        </div>
                    </header>
                    <section class="bcfc-panel bcfc-controls" aria-label="Chart options">
                        <div class="bcfc-options">
                            <label class="bcfc-select-row" for="bcfc-group">
                                <span>Group by</span>
                                <select id="bcfc-group">${Object.entries(GROUPINGS)
                                    .map(([value, label]) => `<option value="${value}">${label}</option>`)
                                    .join("")}</select>
                            </label>
                            <label class="bcfc-select-row" for="bcfc-fill">
                                <span>Country style</span>
                                <select id="bcfc-fill">
                                    <option value="colour">Colours</option>
                                    <option value="flags">Flags</option>
                                </select>
                            </label>
                            <label class="bcfc-select-row" for="bcfc-generations">
                                <span>Generations</span>
                                <select id="bcfc-generations">${[4, 5, 6, 7, 8, 9, 10].map((n) => `<option value="${n}">${n}</option>`).join("")}</select>
                            </label>
                            <label class="bcfc-select-row" for="bcfc-names">
                                <span>Names</span>
                                <select id="bcfc-names">
                                    <option value="full">Full names</option>
                                    <option value="surname">Surnames only</option>
                                    <option value="off">Names off</option>
                                </select>
                            </label>
                            <label class="bcfc-switch-row" for="bcfc-infer" title="Fill missing birthplaces from the nearest known child. Dashed outlines mark inferred values.">
                                <input id="bcfc-infer" type="checkbox" aria-describedby="bcfc-infer-help">
                                <span class="bcfc-switch" aria-hidden="true"></span>
                                <span class="bcfc-switch-copy"><strong>Fill unknowns</strong></span>
                            </label>
                            <span id="bcfc-infer-help" class="bcfc-sr-only">Fill missing birthplaces and ancestor slots from the nearest known child. Dashed outlines mark inferred values.</span>
                        </div>
                        <div class="bcfc-load-feedback">
                            <div id="bcfc-status" class="bcfc-status" tabindex="-1" role="status" aria-live="polite"></div>
                            <button type="button" id="bcfc-retry" hidden>Retry</button>
                        </div>
                    </section>
                    <div id="bcfc-branch-focus" class="bcfc-branch-focus" hidden>
                        <span id="bcfc-branch-description"></span>
                        <button id="bcfc-whole-tree" type="button">Whole tree</button>
                    </div>
                    <div class="bcfc-results" hidden>
                    <div class="bcfc-chart-area">
                        <svg id="bcfc-svg" viewBox="0 0 1600 870" role="group" tabindex="0" aria-describedby="bcfc-navigation-help" aria-label="Ancestor fan chart coloured by birth country">
                            <defs id="bcfc-patterns"></defs>
                            <g id="bcfc-viewport"><g id="bcfc-chart"></g></g>
                        </svg>
                        <div class="bcfc-chart-navigation" aria-label="Chart navigation">
                            <button type="button" data-zoom="1.3" aria-label="Zoom in">+</button>
                            <button type="button" data-zoom="0.769230769" aria-label="Zoom out">−</button>
                            <button type="button" id="bcfc-reset-view" hidden>Reset view</button>
                        </div>
                        <p id="bcfc-label-hint" class="bcfc-label-hint" hidden>Zoom in or focus a branch to reveal smaller names.</p>
                    </div>
                    <aside class="bcfc-panel bcfc-country-legend" aria-label="Birth country colour key">
                        <div class="bcfc-section-heading">
                            <h2>Birth country</h2>
                            <details class="bcfc-info">
                                <summary title="About the colour key"><span aria-hidden="true">i</span><span class="bcfc-sr-only">About the colour key</span></summary>
                                <div class="bcfc-info-popover">
                                    <strong>Reading the colours</strong>
                                    <p id="bcfc-grouping-note" hidden></p>
                                    <p>Click a colour to dim or restore matching ancestors.</p>
                                    <p>UK-only locations stay Unknown in country mode unless you enable Infer UK country in Tools. Region and continent still use Northern Europe and Europe.</p>
                                    <p>Dashed outlines mark inferred birthplaces.</p>
                                </div>
                            </details>
                        </div>
                        <div class="bcfc-legend-items"></div>
                        <p class="bcfc-inferred-key"><span></span>Inferred birthplace</p>
                    </aside>
                    <section class="bcfc-panel bcfc-ancestry" aria-label="Ancestral birth-country share">
                        <div class="bcfc-mix-head">
                            <div class="bcfc-section-heading">
                                <h2>Ancestral birth-country share</h2>
                                <details class="bcfc-info">
                                    <summary title="About the percentages"><span aria-hidden="true">i</span><span class="bcfc-sr-only">About the percentages</span></summary>
                                    <div class="bcfc-info-popover">
                                        <strong>How the shares work</strong>
                                        <p class="bcfc-mix-note">These shares describe birthplaces in your family tree. They do not measure ethnicity or DNA.</p>
                                        <p>Recorded means a birthplace matched the selected geographic level. Inferred means a descendant supplied the estimate. Unresolved includes missing places and unassigned groups.</p>
                                        <p>Parents contribute 50% each, grandparents 25%, and so on. Uses terminal slots at the selected depth. Missing branches stay Unknown unless filled. A repeated ancestor counts in every slot.</p>
                                    </div>
                                </details>
                            </div>
                            <span class="bcfc-mix-scope" id="bcfc-mix-scope">Whole tree</span>
                        </div>
                        <div class="bcfc-mix-bar" aria-hidden="true"></div>
                        <div class="bcfc-mix-rows"></div>
                        <p id="bcfc-evidence" class="bcfc-evidence"></p>
                        <div id="bcfc-comparison" class="bcfc-comparison" hidden></div>
                    </section>
                    </div>
                </div>
                <section id="bcfc-review" class="bcfc-review" aria-label="Birthplace review" hidden></section>
                <button id="bcfc-exit-present" class="bcfc-exit-present" type="button" hidden>Exit screenshot view</button>
                <div id="bcfc-tooltip" class="bcfc-tooltip" role="tooltip" aria-hidden="true"></div>
            </section>`;
    }

    _bindControls() {
        const on = (element, type, handler) => element.addEventListener(type, handler, { signal: this.events.signal });
        const find = (selector) => this.container.querySelector(selector);
        const generations = find("#bcfc-generations");
        const infer = find("#bcfc-infer");
        const names = find("#bcfc-names");

        on(find("#bcfc-retry"), "click", () => {
            if (this.retryDepth) this._loadData(this.retryDepth);
        });
        on(find("#bcfc-infer-uk"), "change", (event) => {
            this.settings.inferUK = event.target.checked;
            this._saveSettings();
            this._rebuildModel();
            this._renderChart();
        });
        on(find("#bcfc-present"), "click", () => this._setPresentation(!this.isPresenting));
        on(find("#bcfc-exit-present"), "click", () => this._setPresentation(false));
        on(find("#bcfc-compare"), "change", (event) => {
            this.isComparing = event.target.checked;
            this._renderToolsPanels();
        });
        on(find("#bcfc-review-toggle"), "change", (event) => {
            this.isReviewing = event.target.checked;
            this._renderToolsPanels();
        });
        on(find("#bcfc-focus-mode"), "change", (event) => {
            this.isFocusing = event.target.checked;
            this._renderChart();
        });
        on(find("#bcfc-whole-tree"), "click", () => this._focusBranch(null));
        on(find("#bcfc-review"), "click", (event) => {
            const page = event.target.closest("[data-review-page]");
            if (page) {
                this.reviewPage += Number(page.dataset.reviewPage);
                this._renderToolsPanels();
            }
        });
        on(find("#bcfc-fill"), "change", (event) => {
            this.settings.flags = event.target.value === "flags";
            this._saveSettings();
            this._renderCountryPanels();
            this._renderChart();
        });
        on(find("#bcfc-pattern-toggle"), "change", (event) => {
            this.settings.patterns = event.target.checked;
            this._saveSettings();
            this._renderCountryPanels();
            this._renderChart();
        });
        find("#bcfc-export-menu")
            .querySelectorAll("[data-export]")
            .forEach((button) => {
                on(button, "click", () => this._exportChart(button.dataset.export));
            });
        this._bindNavigation();
        this._bindChartInteractions();
        on(find("#bcfc-group"), "change", (event) => {
            this.settings.group = event.target.value;
            this._saveSettings();
            this._rebuildModel();
            this._renderChart();
        });
        on(generations, "change", () => {
            const depth = this._clamp(Number(generations.value) || BirthCountryFanChartView.DEFAULT_GENERATIONS, 4, 10);
            this._loadData(depth);
        });
        on(infer, "change", () => {
            this.settings.infer = infer.checked;
            this._saveSettings();
            this._rebuildModel();
            this._renderChart();
        });
        on(names, "change", () => {
            this.settings.names = names.value;
            this._saveSettings();
            this._renderChart();
        });
        on(find(".bcfc-legend-items"), "click", (event) => {
            const button = event.target.closest("[data-country-toggle]");
            if (!button) return;
            const country = button.dataset.countryToggle;
            if (this.hiddenCountries.has(country)) this.hiddenCountries.delete(country);
            else this.hiddenCountries.add(country);
            this.visibleCountries = new Set(this.countries.filter((name) => !this.hiddenCountries.has(name)));
            button.classList.toggle("bcfc-is-off", this.hiddenCountries.has(country));
            button.setAttribute("aria-pressed", String(!this.hiddenCountries.has(country)));
            this._applyCountryVisibility();
        });
        on(this.container, "keydown", (event) => {
            if (event.key === "Escape") {
                this._hideTooltip();
                this.container.querySelectorAll("details[open]").forEach((details) => {
                    const hasFocus = details.contains(document.activeElement);
                    details.open = false;
                    if (hasFocus) details.querySelector("summary").focus();
                });
            }
        });
        on(window, "keydown", (event) => {
            if (event.key === "Escape" && this.isPresenting) this._setPresentation(false);
        });
        on(document, "pointerdown", (event) => {
            this.container.querySelectorAll(".bcfc-info[open], .bcfc-action-menu[open]").forEach((details) => {
                if (!details.contains(event.target)) details.open = false;
            });
        });
        on(window, "scroll", () => this._hideTooltip());
        on(window, "resize", () => {
            this._hideTooltip();
            this._applyView();
        });
    }

    _syncControls() {
        this.container.querySelector("#bcfc-generations").value = String(
            this.pendingDepth || this.settings.generations
        );
        this.container.querySelector("#bcfc-infer-uk").checked = this.settings.inferUK;
        this.container.querySelector("#bcfc-infer").checked = this.settings.infer;
        this.container.querySelector("#bcfc-names").value = this.settings.names;
        this.container.querySelector("#bcfc-group").value = this.settings.group;
        const fill = this.container.querySelector("#bcfc-fill");
        fill.disabled = this.settings.group !== "country";
        fill.value = this._flagsActive() ? "flags" : "colour";
        const patternToggle = this.container.querySelector("#bcfc-pattern-toggle");
        patternToggle.checked = this.settings.patterns;
        patternToggle.disabled = this.settings.group === "country";
        this.container.querySelector("#bcfc-focus-mode").checked = this.isFocusing;
    }

    _flagsActive() {
        return this.settings.group === "country" && this.settings.flags;
    }

    _historicalMarker(country) {
        return this._flagsActive() && flagImage(country) ? historicalFlagLabel(country) : "";
    }

    _swatch(country) {
        const flag = this._flagsActive() && flagImage(country);
        return flag
            ? `background: white url('${flag}') center / 100% 100% no-repeat`
            : swatchStyle(this._countryStyle(country));
    }

    _countryStyle(country) {
        return countryStyle(country, this.settings.group, this.settings.patterns);
    }

    _countryFill(country) {
        if (this._flagsActive() && flagImage(country)) return flagFill(country);
        const style = this._countryStyle(country);
        return style.pattern ? `url(#${style.id})` : style.colour;
    }

    _applyView() {
        if (!this.container) return;
        const { scale, x, y } = this.viewState;
        this.container
            .querySelector("#bcfc-viewport")
            .setAttribute("transform", `translate(${x} ${y}) scale(${scale})`);
        this.container.querySelector("#bcfc-reset-view").hidden = scale === 1;
        this.container.querySelector(".bcfc-chart-area").classList.toggle("bcfc-is-zoomed", scale > 1);
        this._updateLabels();
    }

    _updateLabels(force = false) {
        const svg = this.container?.querySelector("#bcfc-svg");
        const matrix = svg?.getScreenCTM();
        if (!matrix) return;
        const pixelsPerUnit = Math.hypot(matrix.a, matrix.b) * this.viewState.scale;
        // Panning changes translation only. Leave all labels alone at the same scale.
        if (!force && this.labelScale === pixelsPerUnit) return;
        this.labelScale = pixelsPerUnit;
        let hidden = 0;
        this.container.querySelectorAll(".bcfc-person-label[data-label]").forEach((element) => {
            const { label, ringWidth, radius, angle, fontSize } = element.dataset;
            const result = adaptiveLabel({
                label,
                ringWidth: +ringWidth,
                radius: +radius,
                sectorAngle: +angle,
                fontSize: +fontSize,
                pixelsPerUnit,
            });
            if (element.textContent !== result.text) element.textContent = result.text;
            const display = result.visible ? "" : "none";
            if (element.style.display !== display) element.style.display = display;
            if (result.visible && element.getAttribute("font-size") !== String(result.fontSize)) {
                element.setAttribute("font-size", String(result.fontSize));
            }
            if (!result.visible) hidden++;
        });
        this.container.querySelector("#bcfc-label-hint").hidden = hidden === 0;
    }

    _focusBranch(slot) {
        if (slot !== null && !this.slots.get(slot)?.person) return;
        this.focusSlot = slot === 1 ? null : slot;
        if (slot === null) this.isFocusing = false;
        this.viewState = { ...FIT_VIEW };
        this._renderCountryPanels();
        this._syncControls();
        this._renderChart();
        this._applyView();
        this.container.querySelector("#bcfc-svg").focus({ preventScroll: true });
    }

    _branchName(node) {
        if (!node.person) return "Unknown ancestor";
        return this.settings.names === "off" ? `Ancestor #${node.slot}` : this._personLabel(node.person);
    }

    _restoreMixPanel() {
        const node = this.focusSlot && this.slots.get(this.focusSlot);
        this._updateMixPanel(
            node ? this._branchMix(node.slot) : this.overallMix,
            node ? `${this._branchName(node)} · Branch` : "Whole tree",
            node?.slot || 1
        );
    }

    _bindNavigation() {
        const svg = this.container.querySelector("#bcfc-svg");
        const on = (element, type, handler, options = {}) =>
            element.addEventListener(type, handler, { ...options, signal: this.events.signal });
        const point = (event) =>
            new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
        const zoom = (factor, anchor = { x: 800, y: 435 }) => {
            if (this.isPresenting || !this.model) return;
            this.viewState = zoomView(this.viewState, factor, anchor);
            this._hideTooltip();
            this._applyView();
        };
        this.container.querySelectorAll("[data-zoom]").forEach((button) => {
            on(button, "click", () => zoom(Number(button.dataset.zoom)));
        });
        on(this.container.querySelector("#bcfc-reset-view"), "click", () => {
            this.viewState = { ...FIT_VIEW };
            this._applyView();
        });
        on(svg, "keydown", (event) => {
            if (this.isPresenting || !this.model || event.ctrlKey || event.metaKey || event.altKey) return;
            const moves = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };
            if (["+", "=", "-", "0"].includes(event.key)) {
                event.preventDefault();
                if (event.key === "0") {
                    this.viewState = { ...FIT_VIEW };
                    this._applyView();
                } else zoom(event.key === "-" ? 1 / 1.3 : 1.3);
            } else if (moves[event.key] && this.viewState.scale > 1) {
                event.preventDefault();
                this.viewState = constrainView({
                    ...this.viewState,
                    x: this.viewState.x + moves[event.key][0],
                    y: this.viewState.y + moves[event.key][1],
                });
                this._hideTooltip();
                this._applyView();
            }
        });
        on(
            svg,
            "wheel",
            (event) => {
                if (this.isPresenting || !this.model) return;
                if (this.viewState.scale === 1 && event.deltaY > 0) {
                    if (event.ctrlKey || event.metaKey) event.preventDefault();
                    return;
                }
                event.preventDefault();
                zoom(Math.exp(-event.deltaY * (event.deltaMode === 1 ? 16 : 1) * 0.0025), point(event));
            },
            { passive: false }
        );
        on(svg, "pointerdown", (event) => {
            if (this.isPresenting || !this.model || event.button !== 0) return;
            const position = point(event);
            this.pointers.set(event.pointerId, { position, start: position });
        });
        on(svg, "pointermove", (event) => {
            const previous = this.pointers.get(event.pointerId);
            if (!previous) return;
            const oldPoints = [...this.pointers.values()].map((entry) => entry.position);
            const position = point(event);
            this.pointers.set(event.pointerId, { ...previous, position });
            if (this.pointers.size === 2) {
                const newPoints = [...this.pointers.values()].map((entry) => entry.position);
                this.viewState = pinchView(this.viewState, oldPoints, newPoints);
            } else if (
                this.pointers.size === 1 &&
                this.viewState.scale > 1 &&
                Math.hypot(position.x - previous.start.x, position.y - previous.start.y) >= 5
            ) {
                this.viewState = constrainView({
                    ...this.viewState,
                    x: this.viewState.x + position.x - previous.position.x,
                    y: this.viewState.y + position.y - previous.position.y,
                });
            } else return;
            this.isDragging = true;
            this.suppressClicksUntil = performance.now() + 300;
            svg.setPointerCapture(event.pointerId);
            event.preventDefault();
            this._hideTooltip();
            this._applyView();
        });
        const finish = (event) => {
            this.pointers.delete(event.pointerId);
            if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
            // A remaining finger starts a new pan after a pinch.
            this.pointers.forEach((entry) => {
                entry.start = entry.position;
            });
            if (!this.pointers.size) this.isDragging = false;
        };
        on(svg, "pointerup", finish);
        on(svg, "pointercancel", finish);
        on(svg, "pointerleave", (event) => {
            if (!svg.hasPointerCapture(event.pointerId)) finish(event);
        });
    }

    _renderToolsPanels() {
        if (!this.container) return;
        const escape = (value) => this._escapeHtml(value);
        const comparison = this.container.querySelector("#bcfc-comparison");
        comparison.hidden = !this.isComparing;
        if (this.isComparing) {
            const rows = parentComparison(this.model);
            const percent = (share) => `${(share * 100).toFixed(share >= 0.1 ? 1 : 2)}%`;
            comparison.innerHTML = `<h3>Whole-tree paternal and maternal ancestry</h3><p>Each side totals 100% at the selected depth.</p>
                <div class="bcfc-table-wrap" tabindex="0" aria-label="Parent comparison table"><table><thead><tr><th scope="col">Birth ${GROUPINGS[this.settings.group].toLowerCase()}</th><th scope="col">Paternal</th><th scope="col">Maternal</th></tr></thead><tbody>${rows
                    .map(
                        (row) =>
                            `<tr><th scope="row"><span class="bcfc-mix-dot" style="${this._swatch(row.country)}"></span>${escape(row.country)}</th><td>${percent(row.paternal)}</td><td>${percent(row.maternal)}</td></tr>`
                    )
                    .join("")}</tbody></table></div>`;
        }
        const review = this.container.querySelector("#bcfc-review");
        review.hidden = !this.isReviewing;
        if (review.hidden) review.replaceChildren();
        else {
            const rows = reviewBirthplaces(this.slots, this.settings.group, this.settings.names);
            this.reviewPage = Math.max(0, Math.min(this.reviewPage, Math.ceil(rows.length / 50) - 1));
            const pageRows = rows.slice(this.reviewPage * 50, (this.reviewPage + 1) * 50);
            review.innerHTML = `<h2>Birthplace review</h2><p>${rows.length ? `${rows.length} ${rows.length === 1 ? "profile listed" : "profiles listed"}.` : this.model ? "All recorded birthplaces matched." : "Load a chart to review its birthplaces."}</p><p>${this.settings.names === "full" ? "Open a profile on WikiTree to review its recorded birthplace." : "Select Full names to show WikiTree profile links."}</p>${
                rows.length
                    ? `<div class="bcfc-table-wrap" tabindex="0" aria-label="Recorded birthplaces table"><table><thead><tr><th scope="col">Profile</th><th scope="col">Recorded birthplace</th><th scope="col">Review</th><th scope="col">Slots</th></tr></thead><tbody>${pageRows
                          .map(
                              (row) =>
                                  `<tr><th scope="row">${row.profile ? `<a href="https://www.wikitree.com/wiki/${encodeURIComponent(row.profile)}" target="_blank" rel="noopener noreferrer">${escape(row.name)}</a>` : escape(row.name)}</th><td>${escape(row.location)}</td><td>${escape(row.reason)}</td><td>${row.occurrences}</td></tr>`
                          )
                          .join("")}</tbody></table></div>`
                    : ""
            }${
                rows.length > 50
                    ? `<div class="bcfc-review-pages"><button type="button" data-review-page="-1" ${this.reviewPage === 0 ? "disabled" : ""}>Previous places</button> Page ${this.reviewPage + 1} of ${Math.ceil(rows.length / 50)} <button type="button" data-review-page="1" ${(this.reviewPage + 1) * 50 >= rows.length ? "disabled" : ""}>Next places</button></div>`
                    : ""
            }`;
        }
    }

    async _exportChart(format) {
        if (!this.model || this.isExporting || this.flagsLoading || this.pendingDepth) return;
        this.isExporting = true;
        const serial = this.requestSerial;
        const profile = (this.settings.names === "full" && this._personById(this.rootId)?.Name) || "ancestry";
        const exportGroup = this.settings.group;
        const exportGenerations = this.settings.generations;
        const focusSlot = this.focusSlot;
        const exportMix = focusSlot ? this._branchMix(focusSlot) : this.overallMix;
        const status = this.container.querySelector("#bcfc-export-status");
        status.hidden = false;
        status.textContent = "Preparing image…";
        const buttons = [...this.container.querySelectorAll("[data-export]")];
        buttons.forEach((button) => {
            button.disabled = true;
        });
        try {
            const chartMarkup = chartMarkupForExport(this.container.querySelector("#bcfc-svg"));
            const heading = this._profileHeading();
            const legend = [...this.container.querySelectorAll("[data-country-toggle]")].map((button) => {
                const country = button.dataset.countryToggle;
                const share = (exportMix[country] || 0) * 100;
                return {
                    label: country,
                    fill: this._countryFill(country),
                    percent: `${share.toFixed(share >= 10 ? 1 : 2)}%`,
                    dimmed: this.hiddenCountries.has(country),
                };
            });
            const hasHistoricalFlags = legend.some(({ label }) => this._historicalMarker(label));
            const image = createChartExport({
                chartMarkup,
                title: heading.title + (focusSlot ? ` — Branch: ${this._branchName(this.slots.get(focusSlot))}` : ""),
                years: heading.years,
                evidence: this._evidenceText(focusSlot || 1),
                metadata: `${heading.summary} · ${this.settings.names === "off" ? "Names off" : this.settings.names === "surname" ? "Surnames" : "Full names"}${this.settings.patterns && this.settings.group !== "country" ? " · Patterned groups" : ""}${hasHistoricalFlags ? " · Representative flags may differ from those at birth" : ""}`,
                scope: focusSlot ? "the selected branch" : "the whole tree",
                legend,
                inferred: !!this.container.querySelector("#bcfc-chart .bcfc-inferred"),
            });
            const blob =
                format === "png"
                    ? await exportPng(image)
                    : new Blob([image.svg], { type: "image/svg+xml;charset=utf-8" });
            if (!this.container || serial !== this.requestSerial) return;
            const filename = `${profile.replace(/[^\p{L}\p{N}._-]/gu, "-")}-birth-${exportGroup}-${exportGenerations}gen${focusSlot ? `-branch-${focusSlot}` : ""}.${format}`;
            downloadBlob(blob, filename);
            status.textContent = "Download ready.";
            this.container.querySelector("#bcfc-export-menu").open = false;
        } catch (error) {
            if (this.container && serial === this.requestSerial)
                status.textContent = `Could not export: ${error.message}`;
        } finally {
            if (this.container && serial === this.requestSerial) {
                this.isExporting = false;
                buttons.forEach((button) => {
                    button.disabled = !!this.flagsLoading || !!this.pendingDepth;
                });
            }
        }
    }

    async _loadData(depth = this.settings.generations) {
        const cached = this.loadedAncestors && depth <= this.loadedAncestors.depth ? this.loadedAncestors : null;
        const serial = ++this.requestSerial;
        this.isExporting = false;
        this.pendingDepth = depth;
        this.retryDepth = null;
        this._hideTooltip();
        this._setLoading(true, cached ? "Updating chart…" : `Loading ${depth} generations…`);

        // Don't change the displayed depth, URL, model or chart until the request has succeeded.
        let result, model;
        try {
            result =
                cached ||
                (await fetchAncestors(
                    WikiTreeAPI,
                    BirthCountryFanChartView.APP_ID,
                    this.personId,
                    depth,
                    () => serial === this.requestSerial && !!this.container
                ));
            if (serial !== this.requestSerial || !this.container) return;
            if (!result.people?.[result.rootId])
                throw new Error("The starting WikiTree profile was not returned by the API.");
            model = this._createModel(result.people, result.rootId, depth);
        } catch (error) {
            if (serial !== this.requestSerial || !this.container) return;
            this.pendingDepth = null;
            this.retryDepth = depth;
            const shown = this.model?.generations;
            const reason = error?.message || "The WikiTree request failed.";
            if (shown) this.settings.generations = shown;
            this.container.querySelector("#bcfc-generations").value = String(this.settings.generations);
            this._setLoading(
                false,
                `Could not load ${depth} generations. ${reason}${shown ? " Still showing " + shown + " generations." : ""}`,
                true
            );
            return;
        }

        this.pendingDepth = null;
        const changedDepth = depth !== this.settings.generations;
        this.settings.generations = depth;
        if (changedDepth) this._saveSettings();
        this.peopleById = result.people;
        this.rootId = result.rootId;
        if (!cached) this.loadedAncestors = { people: result.people, rootId: result.rootId, depth };
        this.focusSlot = null;
        this.isFocusing = false;
        this.viewState = { ...FIT_VIEW };
        this.container.querySelector(".bcfc-results").hidden = false;
        this.container.querySelector("#bcfc-branch-focus").hidden = true;
        this.container.querySelector("#bcfc-focus-mode").checked = false;
        this._rebuildModel(model);
        this._renderChart();
        this._applyView();
        const count = new Set([...model.slots.values()].map((node) => node.person).filter(Boolean)).size;
        this._setLoading(false, `${count} ${count === 1 ? "profile" : "profiles"} loaded.`);
    }

    _createModel(people, rootId, depth) {
        return buildCountryModel(
            people,
            rootId,
            depth,
            this.settings.infer,
            this.settings.group,
            this.settings.inferUK
        );
    }

    _rebuildModel(model) {
        if (!this.peopleById || !Object.keys(this.peopleById).length) return;
        this.model = model || this._createModel(this.peopleById, this.rootId, this.settings.generations);
        this.slots = this.model.slots;
        this.countries = this.model.countries;
        this.visibleCountries = new Set(this.countries.filter((country) => !this.hiddenCountries.has(country)));
        this._renderCountryPanels();
        this._syncControls();
        this.overallMix = this.model.overallMix;
        this._restoreMixPanel();
    }

    _computeOverallMix() {
        return this.model?.overallMix || this._unitMix("Unknown");
    }

    _branchMix(slot) {
        return this.model?.branchMix(slot) || this._unitMix("Unknown");
    }

    _renderChart(loadMissingFlags = true) {
        if (!this.container || !this.slots.size) return;

        const svgGroup = this.container.querySelector("#bcfc-chart");
        if (!svgGroup) return;

        this.chartEvents?.abort();
        this.chartEvents = new AbortController();
        this._hideTooltip();
        this._renderHeader();
        this._renderToolsPanels();
        const flags = this._flagsActive();
        const flagCountries = flags
            ? [...new Set([...this.slots.values()].filter((node) => this._inFocus(node)).map(flagCountry))]
            : [];
        // Capture only a settled chart, including when a flag falls back to its solid colour.
        this.flagsLoading = flags && loadMissingFlags && flagCountries.some(needsFlag);
        this._syncExportControls();
        if (this.flagsLoading) {
            const signal = this.chartEvents.signal;
            loadFlags(flagCountries, signal).then((changed) => {
                if (signal.aborted || !this.container) return;
                this.flagsLoading = false;
                if (changed) {
                    this._renderCountryPanels();
                    this._renderChart(false);
                } else this._syncExportControls();
            });
        }
        const defs = this.container.querySelector("#bcfc-patterns");
        const flagPatterns = [];
        defs.innerHTML = flags
            ? [...new Set(flagCountries.map(flagDefinition))].join("")
            : this.countries.map((country) => patternMarkup(this._countryStyle(country))).join("");
        const fragment = document.createDocumentFragment();
        this.overallMix = this._computeOverallMix();
        this._restoreMixPanel();

        const NS = "http://www.w3.org/2000/svg";
        const rootSlot = this.focusSlot || 1;
        const root = this.slots.get(rootSlot);
        const depth = this.settings.generations - root.generation;
        const cx = 800;
        const cy = depth ? 790 : 435;
        const rootRadius = depth ? 63 : 150;
        const outerRadius = 710;
        const ringWidth = (outerRadius - rootRadius) / Math.max(1, depth);
        const focusBar = this.container.querySelector("#bcfc-branch-focus");
        focusBar.hidden = !this.focusSlot && !this.isFocusing;
        this.container.querySelector("#bcfc-branch-description").textContent = this.focusSlot
            ? `Branch: ${this._branchName(root)} · ${depth} ancestor ${depth === 1 ? "generation" : "generations"} · Shares pinned to this branch`
            : "Choose an ancestor in the chart to enlarge its branch.";

        for (let generation = depth; generation >= 1; generation -= 1) {
            const count = 2 ** generation;
            const innerRadius = rootRadius + (generation - 1) * ringWidth;
            const outer = rootRadius + generation * ringWidth;

            for (let position = 0; position < count; position += 1) {
                const slot = rootSlot * 2 ** generation + position;
                const node = this.slots.get(slot);
                const startAngle = 180 + (position * 180) / count;
                const endAngle = 180 + ((position + 1) * 180) / count;
                const path = document.createElementNS(NS, "path");
                const country = node?.displayGroup || "Unknown";

                path.setAttribute("d", this._annularSectorPath(cx, cy, innerRadius, outer, startAngle, endAngle));
                if (flags && flagImage(flagCountry(node))) {
                    flagPatterns.push(
                        sectorFlag(flagCountry(node), slot, cx, cy, innerRadius, outer, startAngle, endAngle)
                    );
                    path.setAttribute("fill", `url(#bcfc-slot-${slot})`);
                } else path.setAttribute("fill", this._countryFill(country));
                path.setAttribute("stroke", "#171717");
                path.setAttribute("stroke-width", generation >= 7 ? "0.8" : "1.1");
                path.setAttribute("vector-effect", "non-scaling-stroke");
                path.dataset.slot = String(slot);
                path.dataset.country = country;
                path.classList.add("bcfc-wedge", "bcfc-country-wedge");
                if (node?.evidence === "inferred") path.classList.add("bcfc-inferred");

                if (node?.person) path.setAttribute("tabindex", "0");
                if (node?.person)
                    path.setAttribute("role", this.isFocusing ? "button" : node.person.Name ? "link" : "img");
                path.setAttribute("aria-label", this._ariaLabelForNode(node));

                fragment.appendChild(path);
            }
        }

        if (flagPatterns.length) defs.insertAdjacentHTML("beforeend", flagPatterns.join(""));
        // Root profile circle.
        const rootCircle = document.createElementNS(NS, "circle");
        const rootCountry = root?.displayGroup || "Unknown";
        rootCircle.setAttribute("cx", String(cx));
        rootCircle.setAttribute("cy", String(cy));
        rootCircle.setAttribute("r", String(rootRadius));
        rootCircle.setAttribute(
            "fill",
            this._countryFill(flags && flagImage(flagCountry(root)) ? flagCountry(root) : rootCountry)
        );
        rootCircle.setAttribute("stroke", "#171717");
        rootCircle.setAttribute("stroke-width", "1.3");
        rootCircle.dataset.slot = String(rootSlot);
        rootCircle.dataset.country = rootCountry;
        rootCircle.classList.add("bcfc-wedge", "bcfc-country-wedge");
        if (root?.evidence === "inferred") rootCircle.classList.add("bcfc-inferred");
        if (root?.person) {
            rootCircle.setAttribute("tabindex", "0");
            rootCircle.setAttribute("role", this.isFocusing ? "button" : root.person.Name ? "link" : "img");
            rootCircle.setAttribute("aria-label", this._ariaLabelForNode(root));
        }
        fragment.appendChild(rootCircle);

        // Labels are drawn after all wedges so they stay legible.
        for (let generation = 1; generation <= depth; generation += 1) {
            const count = 2 ** generation;
            const innerRadius = rootRadius + (generation - 1) * ringWidth;
            const outer = rootRadius + generation * ringWidth;
            const labelRadius = (innerRadius + outer) / 2;

            for (let position = 0; position < count; position += 1) {
                const slot = rootSlot * 2 ** generation + position;
                const node = this.slots.get(slot);
                if (!node?.person || this.settings.names === "off") continue;

                const midAngle = 180 + ((position + 0.5) * 180) / count;
                const point = this._polar(cx, cy, labelRadius, midAngle);
                const text = document.createElementNS(NS, "text");
                const country = node.displayGroup || "Unknown";
                const rotation = this._readableRotation(midAngle);
                const angle = 180 / count;
                const fontSize = Math.min(
                    Math.max(7, 15 - generation * 0.9),
                    ((labelRadius * angle * Math.PI) / 180) * 0.85
                );
                const label = this._personLabel(node.person);

                text.setAttribute("x", point.x.toFixed(2));
                text.setAttribute("y", point.y.toFixed(2));
                text.setAttribute(
                    "transform",
                    `rotate(${rotation.toFixed(2)} ${point.x.toFixed(2)} ${point.y.toFixed(2)})`
                );
                text.setAttribute("font-size", String(fontSize));
                text.setAttribute("aria-hidden", "true");
                this._styleLabel(text, flags ? flagCountry(node) : country);
                text.setAttribute("text-anchor", "middle");
                text.setAttribute("dominant-baseline", "middle");
                text.dataset.slot = String(slot);
                text.dataset.country = country;
                Object.assign(text.dataset, {
                    label,
                    ringWidth: String(ringWidth),
                    radius: String(labelRadius),
                    angle: String(angle),
                    fontSize: String(fontSize),
                });
                text.classList.add("bcfc-person-label", "bcfc-country-wedge");
                // Radial labels must stay inside their ring; truncation keeps neighbouring wedges readable.
                fragment.appendChild(text);
            }
        }

        if (root?.person && this.settings.names !== "off") {
            const rootText = document.createElementNS(NS, "text");
            rootText.setAttribute("x", String(cx));
            rootText.setAttribute("y", String(cy));
            rootText.setAttribute("font-size", "15");
            rootText.setAttribute("aria-hidden", "true");
            this._styleLabel(rootText, flags ? flagCountry(root) : rootCountry);
            rootText.setAttribute("text-anchor", "middle");
            rootText.setAttribute("dominant-baseline", "middle");
            rootText.dataset.slot = String(rootSlot);
            rootText.dataset.country = rootCountry;
            rootText.classList.add("bcfc-person-label", "bcfc-country-wedge");
            const rootLabel = this._personLabel(root.person);
            Object.assign(rootText.dataset, {
                label: rootLabel,
                ringWidth: String(rootRadius * 2),
                radius: String(rootRadius),
                angle: "360",
                fontSize: "15",
            });
            fragment.appendChild(rootText);
        }

        svgGroup.replaceChildren(fragment);
        if (this.hiddenCountries.size) this._applyCountryVisibility();
        this._updateLabels(true);
    }

    _bindChartInteractions() {
        const chart = this.container.querySelector("#bcfc-chart");
        const tooltip = this.container.querySelector("#bcfc-tooltip");
        // Keep the same handlers across redraws, irrespective of the number of wedges.
        const onWedge = (type, handler) =>
            chart.addEventListener(
                type,
                (event) => {
                    const element = event.target.closest?.(".bcfc-wedge");
                    const node = element && this.slots.get(Number(element.dataset.slot));
                    if (node && !this.isPresenting) handler(event, element, node);
                },
                { signal: this.events.signal }
            );
        const show = (event, element, node) => {
            if (this.isDragging || this.pointers.size || event.pointerType === "touch") return;
            this.tooltipTarget?.removeAttribute("aria-describedby");
            tooltip.innerHTML = this._tooltipHtml(node);
            tooltip.style.display = "block";
            tooltip.setAttribute("aria-hidden", "false");
            element.setAttribute("aria-describedby", "bcfc-tooltip");
            this.tooltipTarget = element;
            if (event.type === "focusin") {
                const rect = element.getBoundingClientRect();
                this._moveTooltip({ clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 }, tooltip);
            } else this._moveTooltip(event, tooltip);
            if (!this.focusSlot) this._updateMixPanel(this._branchMix(node.slot), this._branchName(node), node.slot);
        };
        onWedge("pointerover", show);
        onWedge("focusin", show);
        onWedge("pointermove", (event, element) => {
            if (element === this.tooltipTarget) this._moveTooltip(event, tooltip);
        });
        const hide = (_, element) => {
            if (element === this.tooltipTarget) this._hideTooltip();
        };
        onWedge("pointerout", hide);
        onWedge("focusout", hide);
        const activate = (node) => {
            if (!node.person) return;
            if (this.isFocusing) this._focusBranch(node.slot);
            else this._openProfile(node);
        };
        onWedge("click", (event, element, node) => {
            if (!this.isDragging && performance.now() >= this.suppressClicksUntil) activate(node);
        });
        onWedge("keydown", (event, element, node) => {
            if (!node.person || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing)
                return;
            if (event.key.toLowerCase() === "f") {
                event.preventDefault();
                this._focusBranch(node.slot);
            } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate(node);
            }
        });
    }

    _hideTooltip() {
        if (!this.container) return;
        const tooltip = this.container.querySelector("#bcfc-tooltip");
        if (tooltip) {
            tooltip.replaceChildren();
            tooltip.style.display = "none";
            tooltip.setAttribute("aria-hidden", "true");
        }
        this.tooltipTarget?.removeAttribute("aria-describedby");
        this.tooltipTarget = null;
        this._restoreMixPanel();
    }

    _openProfile(node) {
        if (!node?.person?.Name) return;
        window.open(`https://www.wikitree.com/wiki/${encodeURIComponent(node.person.Name)}`, "_blank", "noopener");
    }

    _moveTooltip(event, tooltip) {
        const { width, height } = tooltip.getBoundingClientRect();
        const x = Math.min(Math.max(event.clientX + 14, 8), Math.max(8, window.innerWidth - width - 8));
        const y = Math.min(Math.max(event.clientY + 14, 8), Math.max(8, window.innerHeight - height - 8));
        tooltip.style.left = `${x}px`;
        tooltip.style.top = `${y}px`;
    }

    _tooltipHtml(node) {
        const person = node.person;
        const mix = this._branchMix(node.slot);
        const composition = this.countries
            .filter((country) => mix[country] > 0)
            .map((country) => `${country} ${(mix[country] * 100).toFixed(2)}%`)
            .join(" · ");
        const marker = this._historicalMarker(flagCountry(node));
        const provenance =
            node.inference || (node.provenance === "explicit" ? `Explicit: ${node.base.reason}` : node.base.reason);
        return `
            <strong>${this._escapeHtml(this._branchName(node))}</strong>
            ${this.settings.names === "full" ? `<div>WikiTree ID: ${this._escapeHtml(person?.Name || (identityWithheld(person) ? "Withheld by API" : person ? "Unavailable" : "No profile"))}</div>` : ""}
            ${person && this.settings.names === "full" ? `<div>Born: ${this._escapeHtml(eventYear(person, "Birth"))} · Died: ${this._escapeHtml(eventYear(person, "Death"))}</div>` : ""}
            <div>Recorded birth location: ${this._escapeHtml(person?.BirthLocation || "Not recorded")}</div>
            <div>Resolved country: ${this._escapeHtml(node.displayCountry)}</div>
            ${marker ? `<div>Representative flag: ${this._escapeHtml(marker)}. The design may date from a different period.</div>` : ""}
            ${this.settings.group !== "country" ? `<div>${GROUPINGS[this.settings.group]}: ${this._escapeHtml(node.displayGroup)}</div>` : ""}
            <div class="${node.inference ? "bcfc-tip-inferred" : ""}">${this._escapeHtml(provenance)}</div>
            <div class="bcfc-tip-mix">${this._escapeHtml(this._mixTitle())}: ${this._escapeHtml(composition)}</div>`;
    }

    _ariaLabelForNode(node) {
        const person = node.person;
        const country =
            flagCountry(node) === "UK" ? "UK, constituent country unknown" : node.displayCountry || "Unknown";
        const group = this.settings.group !== "country" ? `, ${node.displayGroup}` : "";
        return `${this._branchName(node)}, ${country}${group}${node.inference ? ", inferred" : ""}.${this.isFocusing && person ? " Focus this branch." : person?.Name ? " Open WikiTree profile. Press F to focus this branch." : ""}`;
    }

    _inFocus(node) {
        if (!this.focusSlot) return true;
        const distance = node.generation - Math.floor(Math.log2(this.focusSlot));
        return distance >= 0 && Math.floor(node.slot / 2 ** distance) === this.focusSlot;
    }

    _renderCountryPanels() {
        this.app?.classList.toggle("bcfc-flags", !!this._flagsActive());
        const label = GROUPINGS[this.settings.group].toLowerCase();
        const legend = this.container.querySelector(".bcfc-country-legend");
        legend.querySelector("h2").textContent = `Birth ${label}`;
        legend.setAttribute("aria-label", `Birth ${label} colour key`);
        const ancestry = this.container.querySelector(".bcfc-ancestry");
        ancestry.querySelector("h2").textContent = this._mixTitle();
        ancestry.setAttribute("aria-label", this._mixTitle());
        this.container
            .querySelector("#bcfc-svg")
            .setAttribute("aria-label", `Ancestor fan chart coloured by birth ${label}`);
        const note = this.container.querySelector("#bcfc-grouping-note");
        note.hidden = this.settings.group === "country" && !this._flagsActive();
        note.innerHTML = this._flagsActive()
            ? 'We use <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noopener">modern flags</a> and representative flags for historical places. Designs may differ from those in use at birth. UK-only flags count under Unknown when the constituent country is unresolved. Unmapped places keep their colours.'
            : this.settings.group === "region"
              ? '<a href="https://unstats.un.org/unsd/methodology/m49/" target="_blank" rel="noopener">UN geographic regions</a>. UK and Ireland are Northern Europe. Historical states spanning regions use a broader label.'
              : "Geographic continents; North and South America are separate. Historical states without a clear assignment remain Other.";
        const present = new Set(["Unknown"]);
        let hasInferred = false;
        for (const node of this.slots.values()) {
            if (!this._inFocus(node)) continue;
            present.add(node.displayGroup);
            if (node.evidence === "inferred") hasInferred = true;
        }
        this.container.querySelector(".bcfc-inferred-key").hidden = !hasInferred;
        const legendCountries = this.countries.filter((country) => present.has(country));
        this.app?.classList.toggle("bcfc-many-countries", legendCountries.length > 9);
        const escape = (value) => this._escapeHtml(value);
        // Keep the share bar and its key on the same palette, even when the fan uses flags.
        const shareStyle = (country) => swatchStyle(this._countryStyle(country));
        this.container.querySelector(".bcfc-legend-items").innerHTML = legendCountries
            .map(
                (country) => `
            <button type="button" ${this._historicalMarker(country) ? `title="Representative flag: ${escape(historicalFlagLabel(country))}"` : ""} class="bcfc-legend-item ${this.hiddenCountries.has(country) ? "bcfc-is-off" : ""}"
                data-country-toggle="${escape(country)}" aria-pressed="${!this.hiddenCountries.has(country)}">
                <span class="bcfc-swatch" style="${this._swatch(country)}"></span><span>${escape(country)}</span>
            </button>`
            )
            .join("");
        this.container.querySelector(".bcfc-mix-bar").innerHTML = this.countries
            .map(
                (country) =>
                    `<span class="bcfc-mix-seg" data-bar-country="${escape(country)}" style="${shareStyle(country)}"></span>`
            )
            .join("");
        this.container.querySelector(".bcfc-mix-rows").innerHTML = this.countries
            .map(
                (country) => `
            <div class="bcfc-mix-row" data-mix-row="${escape(country)}">
                <span class="bcfc-mix-dot" style="${shareStyle(country)}"></span><span>${escape(country)}</span>
                <span class="bcfc-mix-value" data-pct-country="${escape(country)}">0%</span>
            </div>`
            )
            .join("");
    }

    _evidenceText(slot) {
        const weights = this.model?.branchEvidence?.(slot);
        return weights ? formatEvidence(weights) : "";
    }

    _updateMixPanel(mix, scope, slot = 1) {
        if (!this.container) return;
        this.container.querySelector("#bcfc-evidence").textContent = this._evidenceText(slot);
        const normalized = this._normaliseMix(mix);
        const scopeEl = this.container.querySelector("#bcfc-mix-scope");
        if (scopeEl) {
            scopeEl.textContent = scope;
            scopeEl.hidden = scope === "Whole tree";
        }
        this.container.querySelectorAll("[data-pct-country]").forEach((element) => {
            const pct = (normalized[element.dataset.pctCountry] || 0) * 100;
            element.textContent = `${pct.toFixed(pct >= 10 ? 1 : 2)}%`;
            element.closest("[data-mix-row]").hidden = pct < 0.005;
        });
        this.container.querySelectorAll("[data-bar-country]").forEach((element) => {
            element.style.width = `${(normalized[element.dataset.barCountry] || 0) * 100}%`;
        });
    }

    _mixTitle() {
        return this.settings.group === "country"
            ? "Ancestral birth-country share"
            : `Ancestral birthplaces by ${this.settings.group}`;
    }

    _profileHeading() {
        const person = this._personById(this.rootId);
        const full = this.settings.names === "full";
        const title = this.settings.names === "off" ? "Family tree" : this._personLabel(person);
        const birth = eventYear(person, "Birth");
        const death = eventYear(person, "Death");
        const years =
            !full || (birth === "Unknown" && death === "Unknown")
                ? ""
                : birth !== "Unknown" && death !== "Unknown"
                  ? `${birth}–${death}`
                  : birth !== "Unknown"
                    ? `b. ${birth}`
                    : `d. ${death}`;
        const summary = [
            full ? person?.Name : null,
            `${this.settings.generations} generations`,
            `By ${this.settings.group}`,
            this.settings.infer ? "Fill unknowns on" : null,
            this.settings.inferUK ? "UK inference on" : null,
        ]
            .filter(Boolean)
            .join(" · ");
        return { title, years, summary };
    }

    _renderHeader() {
        const heading = this._profileHeading();
        this.container.querySelector("#bcfc-profile-title").textContent = heading.title;
        const years = this.container.querySelector("#bcfc-profile-years");
        years.hidden = !heading.years;
        years.textContent = heading.years;
        this.container.querySelector("#bcfc-profile-meta").textContent = heading.summary;
    }

    _setPresentation(isPresenting) {
        this.isPresenting = isPresenting;
        document.body.classList.toggle("bcfc-presenting", isPresenting);
        const button = this.container.querySelector("#bcfc-present");
        button.setAttribute("aria-pressed", String(isPresenting));
        button.querySelector("span").textContent = isPresenting ? "Exit screenshot view" : "Screenshot view";
        this.container.querySelector("#bcfc-exit-present").hidden = !isPresenting;
        if (isPresenting) {
            this.savedViewState = { ...this.viewState };
            this.viewState = { ...FIT_VIEW };
        } else {
            this.viewState = this.savedViewState || { ...FIT_VIEW };
        }
        this._applyView();
        this._hideTooltip();
        this.container.querySelectorAll("details[open]").forEach((details) => {
            details.open = false;
        });
        this._restoreMixPanel();
        if (!isPresenting) this.container.querySelector("#bcfc-export-menu > summary").focus();
    }

    _applyCountryVisibility() {
        if (!this.container) return;
        this.container.querySelectorAll("[data-country]").forEach((element) => {
            const country = element.dataset.country;
            element.classList.toggle("bcfc-dimmed", !this.visibleCountries.has(country));
        });
    }

    _personLabel(person) {
        return personLabel(person, this.settings.names);
    }

    _personById(id) {
        if (!id) return null;
        return this.peopleById[String(id)] || this.peopleById[id] || null;
    }

    _setLoading(isLoading, message, isError = false) {
        if (!this.container) return;
        const status = this.container.querySelector("#bcfc-status");
        const generationSelect = this.container.querySelector("#bcfc-generations");
        if (status) {
            status.textContent = message || "";
            status.classList.toggle("bcfc-is-error", isError);
            status.classList.toggle("bcfc-is-loading", isLoading);
            status.classList.toggle("bcfc-is-idle", !isLoading && !isError);
        }
        if (generationSelect) generationSelect.disabled = isLoading;
        const retry = this.container.querySelector("#bcfc-retry");
        const lostFocus = retry === document.activeElement;
        retry.hidden = !this.retryDepth;
        if (this.retryDepth) retry.textContent = `Retry ${this.retryDepth} generations`;
        if (lostFocus && retry.hidden) this.container.querySelector("#bcfc-status").focus({ preventScroll: true });
        this.container.querySelector(".bcfc-results").hidden = !this.model;
        this.container.querySelector("#bcfc-focus-mode").disabled = !this.model;
        this.container.querySelector("#bcfc-compare").disabled = !this.model;
        this.container.querySelector("#bcfc-review-toggle").disabled = !this.model;
        this._syncExportControls();
    }

    _syncExportControls() {
        const disabled = !!this.pendingDepth || !this.model || !!this.flagsLoading;
        this.container.querySelector("#bcfc-present").disabled = disabled;
        this.container.querySelectorAll("[data-export]").forEach((button) => {
            button.disabled = disabled || this.isExporting;
        });
    }

    _annularSectorPath(cx, cy, innerRadius, outerRadius, startAngle, endAngle) {
        const p1 = this._polar(cx, cy, innerRadius, startAngle);
        const p2 = this._polar(cx, cy, outerRadius, startAngle);
        const p3 = this._polar(cx, cy, outerRadius, endAngle);
        const p4 = this._polar(cx, cy, innerRadius, endAngle);
        const largeArc = endAngle - startAngle > 180 ? 1 : 0;

        return [
            `M ${p1.x} ${p1.y}`,
            `L ${p2.x} ${p2.y}`,
            `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${p3.x} ${p3.y}`,
            `L ${p4.x} ${p4.y}`,
            `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${p1.x} ${p1.y}`,
            "Z",
        ].join(" ");
    }

    _polar(cx, cy, radius, degrees) {
        const radians = (degrees * Math.PI) / 180;
        return {
            x: cx + radius * Math.cos(radians),
            y: cy + radius * Math.sin(radians),
        };
    }

    _readableRotation(angle) {
        let rotation = angle;
        while (rotation > 90) rotation -= 180;
        while (rotation < -90) rotation += 180;
        return rotation;
    }

    _textColour(country) {
        return countryTextColour(country, this.settings.group, this.settings.patterns);
    }

    _styleLabel(text, country) {
        if (this._flagsActive() && flagImage(country)) {
            text.setAttribute("fill", "#12243e");
            text.setAttribute("paint-order", "stroke fill");
            text.setAttribute("stroke", "white");
            text.setAttribute("stroke-linejoin", "round");
            text.setAttribute("stroke-width", "3");
            return;
        }
        const fill = this._textColour(country);
        text.setAttribute("fill", fill);
        if (this.settings.patterns && this.settings.group !== "country") {
            text.setAttribute("paint-order", "stroke fill");
            text.setAttribute("stroke", fill === "#ffffff" ? "#000000" : "#ffffff");
            text.setAttribute("stroke-width", "1.8");
            text.setAttribute("stroke-opacity", "0.85");
        }
    }

    _emptyMix() {
        return emptyMix(this.countries);
    }

    _unitMix(country) {
        const mix = this._emptyMix();
        const key = this.countries.includes(country) ? country : "Unknown";
        mix[key] = 1;
        return mix;
    }

    _normaliseMix(mix) {
        const normalized = this._emptyMix();
        const total = this.countries.reduce((sum, key) => sum + (mix?.[key] || 0), 0);
        if (!total) {
            normalized.Unknown = 1;
            return normalized;
        }
        this.countries.forEach((key) => {
            normalized[key] = (mix?.[key] || 0) / total;
        });
        return normalized;
    }

    _clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    _escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }
};
