# Fan Chart: Birth Country

Select **Fan Chart: Birth Country** in Tree Apps, enter a WikiTree ID and choose **Go**.
The view uses the shared WikiTree API wrapper and the viewer's Apps Login. WikiTree decides which
profiles and names are available. A withheld name may also occur on a public ancestor of a
restricted starting profile. The chart leaves those IDs unlinked.

The registry ID is `fanChartBirthCountry`. Try `#name=Stuart-1&view=fanChartBirthCountry`.
The API app ID is `BirthCountryFanChart`.

## Controls and behaviour

- **Group by:** Country (default), Continent, or Region. Changes chart colours, legend and whole-tree/branch
  shares without reloading the API. Tooltips retain the recorded location and resolved country.
- **Country style:** Solid colours are the default. Select **Flags** to show modern and representative historical flags on the fan
  and in the country legend. The share bar and its key keep solid colours. Flags only apply to country
  grouping. Missing flags and unmapped historical places retain their colours. A UK-only birthplace
  with no inferred constituent country shows a UK flag but remains in the Unknown share.
- **Ancestor generations:** 4–10 (parents are generation 1; root is shown separately); default 5.
  Depths 4–10 load automatically, including saved settings and shared links. Eight generations
  have at most 510 ancestors plus the root, within the API's documented
  [1,000-related-profile page limit](https://github.com/wikitree/wikitree-api/blob/main/getPeople.md#start--limit).
  At nine or ten generations the chart requests extra pages as needed. Smaller depths
  reuse the deepest completed tree until you change profiles or leave the view.
  If a deeper load fails, the last complete chart, depth, branch and shares stay in place.
  Retry requests the depth you chose. A failed first load shows no percentages.
- **Names** controls the chart, tooltips, branch headings, review list, screenshot view and downloads.
  Full names includes the starting profile ID and available life years. Surnames only uses the birth
  surname with a current-surname fallback. Names off hides labels and uses ancestor numbers for branches.
  Both limited modes omit IDs, dates and identifying filenames from exports. The Tree Apps address
  still identifies the starting profile. Share an exported image if you want to hide the ID.
- **Fill unknowns** estimates genuinely missing locations and absent slots using the nearest known
  descendant in that branch. It leaves unrecognised recorded text alone.
- **Tools → Infer UK country** estimates the constituent country for UK-only records. It applies
  independently of Fill unknowns. Both options start off.
- **Zoom and pan:** the chart starts fitted. Use the wheel or pinch to zoom, then drag to pan.
  The small chart controls provide zoom and reset. With the chart focused, +/− zoom, arrow keys pan
  and 0 resets. Zoom is bounded to 1–6× and is temporary; dragging does not open profile links.
- **Export** saves the whole tree or the selected branch as SVG or PNG with the matching
  heading, legend, shares and recorded, inferred and unresolved percentages. Export waits
  for flags to load or fall back to solid colours. It respects the selected name mode,
  patterns and dimmed countries, fits the chart independently of zoom and recalculates label sizes.
  PNG normally uses 2× resolution, bounded to 20 million pixels and 8192px in height.
  No further WikiTree API request is needed.
- **Screenshot view** is in Export. It hides navigation, controls, help and optional tools, fits the chart
  and shows whole-tree shares or the pinned branch shares. Escape or the exit button returns to the previous zoom.
- **Tools → Focus a branch:** enable it, then choose an ancestor to redraw that branch as a full fan.
  Press F on an ancestor to focus. Ctrl+F and Cmd+F still find text. Empty slots cannot be focused.
  Shares stay pinned to the selected branch while hovering
  or navigating other ancestors. **Whole tree** restores the original fan and normal profile links.
- **Tools → Compare parents:** a table compares each country's/region's paternal and maternal share.
  Each side totals 100% and uses the same terminal slots, inference and repeated-ancestor weights as
  the chart. The table stays fixed while hovering a branch.
- **Tools → Review birthplaces** lists ambiguous or unresolved locations, UK-only records and
  unassigned geographic groups. Repeated profiles appear once with their slot count. The list is
  read-only, with 50 rows per page. Full names mode shows links for profiles with a returned ID.
- **Tools → Patterned groups:** regions and continents can use the [Okabe–Ito palette](https://jfly.uni-koeln.de/color/)
  plus patterns in wedges, legends, comparison swatches and exports. This option is disabled in Country
  mode. Regional colours otherwise use a fixed palette with wider separation.
- The heading follows the name mode and summarises the chart settings. Colour-key explanations,
  geographic classification and share methodology are available through the small **i** toggles.
  Successful load counts stay
  available to screen readers without adding visible chart text.
- **Legend:** every recognised country has a distinct, stable colour. Scotland stays blue, England red and Ireland (including Northern Ireland) green. Wales is gold; Other grey; Unknown white.
  Only countries present in the tree appear in the legend. Country buttons dim matching wedges without changing percentage calculations. The share panel lists nonzero contributions.
- Options sit in a compact toolbar above the chart, the colour legend sits on the right, and the share panel sits below the chart.
  Longer country lists wrap below the chart so the complete colour key remains visible.
  Narrow screens stack panels. Dashed wedge outlines and tooltip provenance mark inferred values.
- Wedges show the selected name format, original birth location, resolved country, explicit/inferred/unresolved
  status and the branch's ancestral birth-country share. Missing slots also have hover information.
  Full names mode also shows the ID and years with recorded qualifiers, decades or Unknown.
  Named profiles open WikiTree in a new tab on click or Enter/Space. Escape dismisses the tooltip.
- `close()` removes the app DOM and host class, aborts all app listeners, and invalidates pending responses.
  It also exits screenshot view when switching Tree Apps, and cleans up when reinitialised for another profile.
  The standard WikiTree navigation and page styles are preserved.

Accepted shareable hash parameters: `generations=4..10`, `infer=0|1`, `inferUK=0|1`, `names=full|surname|off`,
`group=country|continent|region`, `patterns=0|1`, `flags=0|1`.
Settings persist in app-specific local storage. URL parameters override saved settings.
Shared links include explicit off values so another browser can reproduce the chart.

## Geographic grouping

Modern countries and areas use a bundled snapshot of the [UN M49 geographic scheme](https://unstats.un.org/unsd/methodology/m49/),
retrieved 28 September 2026. Regions use the most specific geographic level, including Northern/Western/
Eastern/Southern Europe, Central/Eastern/Southern/South-eastern/Western Asia, the African regions,
Northern America, Central America, Caribbean, South America, and the Pacific regions.

Continent mode uses Africa, Asia, Europe, North America, South America, Oceania and Antarctica. This adapts
M49's Americas into North and South America; Caribbean and Central America belong to North America.
UK constituent countries and Ireland are Northern Europe. Russia is Eastern Europe; Turkey and Cyprus
are Western Asia. Territories follow their geographic location, e.g. French Guiana is South America.
Taiwan uses Eastern Asia, as a geographic extension for the existing catalogue.

Historical extensions cover common recorded states. Prussia and the Holy Roman Empire group into Europe,
with **Europe (region unspecified)** in Region mode because they span modern regions. Unassigned
historical places remain Other. This is geographic grouping of recorded birthplaces, not an ethnic label
or reconstruction of historical borders. All 196 names in the existing modern-country catalogue have mappings.

Grouping follows resolved/inferred country values and preserves slot weights and inference provenance.
A recorded UK-only location can be assigned to Europe/Northern Europe even when its constituent country
is unresolved. Genuinely missing places remain Unknown. Every group has a stable colour; dimming groups
does not affect shares. Switching back to Country restores the individual country categories.

## Country normalisation

`countryModel.js` reuses `Utils.settingsStyleLocation(location, "Country")` as a parsing hint and applies
case/accent/punctuation normalisation, home-country names, historic county names and common cities.
The normaliser also reuses the existing `views/oneNameTrees/location_data.js` country catalogue, native names, aliases and historical-country names, supplemented by all 277 country/area labels in `geographyData.js`.
It recognises selected historical/native variants, country suffixes without commas, parenthetical country annotations and contextual US/Canadian state/province abbreviations. A recognised historical label takes priority over its modern annotation. Recognised countries and territories retain their own categories. Foreign country/region suffixes take precedence over ambiguous British place names, e.g. London, Ontario,
Canada resolves to Canada. Wales and Welsh counties resolve to Wales. Historical labels such as Prussia and the Holy Roman Empire stay separate; Unknown single place names remain
Unknown; the normaliser is deliberately a finite rule set, not a worldwide geocoder.

A recorded UK, United Kingdom or Great Britain birthplace counts as Unknown at country level
by default. With **Infer UK country** on, the nearest specific descendant can supply Scotland,
England, Wales or Ireland. The original record stays intact. A repeated profile can therefore
receive different estimates on separate branches. At broader levels a UK record directly establishes
Northern Europe and Europe and counts as recorded.

Continental names alone cannot identify a country. South America still establishes a continent
and region. A final province or state can distinguish a town from a country, as in Scotland,
Ontario or Mexico, MO. A Georgia suffix without decisive context goes to review. Both
Česká republika and Czech Republic use Czechia.

## Ancestral birth-country share

These shares describe ancestral birthplaces. They cannot measure ethnicity or DNA.
Each parent branch has half the root's weight; each grandparent has one quarter; each great-grandparent
has one eighth. Only terminal slots at the selected depth represent countries, so intermediate generations
are not added together. Missing branches contribute their full remaining weight to Unknown, unless the
optional inference fills them. Known ancestors with missing parents do not automatically stand in for
those parents when the toggle is off. Root birth country is excluded from the ancestry share, except as
an inference source when enabled.

The summary counts terminal weight at the selected geographic level. Recorded means a birthplace
matched that level. Inferred means the estimate came from a descendant. Unresolved includes Unknown
and Other. The three displayed percentages share rounding remainders so they total 100%.
The bar, comparison and export use the underlying weights.

Pedigree collapse preserves every occurrence; no calculation uses a unique-profile count. The share
of a hovered branch is relative to that branch (its weights total 100%). Every model share totals 100%;
formatted display values can differ by a few hundredths of a percentage point from rounding.

## Testing

From the repository root, run `node --test views/birthCountryFanChart/tests/*.test.mjs` with Node 22.7 or newer.
Serve the checkout over HTTP and open `views/birthCountryFanChart/tests/fixture.html` for a small
offline tree. On the Apps server, check public profiles, a profile accessible through Apps Login,
and a profile with withheld ancestors. Switch views, change depth, compare parents, zoom, and export
with names hidden. Check that unavailable ancestors have no profile links.

## Flag assets

The chart fetches only the flags used in the selected tree, from the local `flags/` directory.
The SVGs are the 4×3 variants from [flag-icons 7.10.0](https://github.com/lipis/flag-icons/tree/v7.10.0/flags/4x3)
by Panayiotis Lipiridis, distributed under the [MIT licence](flags/LICENSE.md).
The chart also includes [historical flags](HISTORICAL_FLAGS.md) for 11 labels. Designs represent
the recorded place and may come from a different era than the birth. Export waits for local flag files
to load. Unavailable flags fall back to solid colours.

## Acknowledgements

The **About this chart and credits** info button acknowledges the original Fan Chart tree app:

- Original author: [Greg Clarke](https://www.wikitree.com/wiki/Clarke-11007).
- Additional programming: [Jonathan Duke](https://www.wikitree.com/wiki/Duke-5773).
- Assistance and code borrowed from: Rob Pavey, Kay Knight, Riel Smit and Ian Beacall.

These roles reproduce the original Fan Chart's acknowledgements in `views/fanChart/FanChartView.js`.
The Birth Country Fan Chart has its own SVG renderer and country/share model. It uses the shared Tree
Apps framework and API wrapper, `views/shared/Utils.js`, and the country catalogue in
`views/oneNameTrees/location_data.js`; thanks also to those contributors. The repository's existing
MIT license and copyright notice remain included.

Redirected-profile handling follows [udjeni's Fan Chart improvement in PR #417](https://github.com/wikitree/wikitree-dynamic-tree/commit/9adf3eb1c8c0d6de2d5e90acf3c172e30557fc6f),
adapted locally in `countryModel.js`. This does not require changes to shared framework files.
