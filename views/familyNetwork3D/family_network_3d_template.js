/*
 * 3D Family Network: the HTML of the view, and of its help.
 */

import { MAX_PEOPLE } from "./family_network_3d_data.js";
import { DNA_KINDS } from "./family_network_3d_picks.js";
import { BRICK_WALLS, LINK_COLOURS } from "./family_network_3d_scene.js";

export const LOADING_PICTURE = new URL("../cc7/images/tree.gif", import.meta.url).href;
export const GROUP_COLOUR_COUNT = 8;

/** What can be shown, in the order of the tabs. */
const MODES = {
    relatives: ["CC7", "Everyone within some degrees of a person: 7 degrees is the CC7"],
    ancestors: ["Ancestors", "Parents, grandparents and so on, with ahnentafel numbers"],
    descendants: ["Descendants", "Children, grandchildren and so on, with d'Aboville numbers"],
    connection: ["Connection", "How two people are connected"],
    matches: ["Place, surname, category", "Everyone from a place, with a surname, or in a category"],
};
/** What getConnections can look for, by its numbers. */
export const RELATIONS = {
    0: "shortest way",
    1: "without marriages",
    2: "common ancestor",
    3: "common descendant",
    4: "through fathers only",
    5: "through mothers only",
    6: "Y-DNA",
    7: "mitochondrial DNA",
    8: "autosomal DNA",
};
/** What the statistics can show, in the order of their tabs. */
export const TOPICS = {
    overview: ["Overview", "The whole family, and its record holders"],
    lives: ["Lifespans", "How long people lived"],
    weddings: ["Marriage", "How old people were when they first married"],
    parents: ["First child", "How old people were when their first child was born"],
    names: ["Names", "The commonest first names"],
    places: ["Places", "Where people were born, and where they went"],
    months: ["Birthdays", "The months people were born in"],
    siblings: ["Siblings", "How many children there were in each family"],
};
const relations = Object.entries(RELATIONS).map(([value, text]) => `<option value="${value}">${text}</option>`);

const numbers = (most, usual, text = (n) => n) =>
    Array.from({ length: most }, (_, i) => i + 1)
        .map((n) => `<option value="${n}"${n === usual ? " selected" : ""}>${text(n)}</option>`)
        .join("");

const HELP = `
    <h2>About the 3D Family Network</h2>
    <h3>Choosing the people</h3>
    <ul>
      <li><b>CC7</b>: everyone within the number of degrees you choose, in every direction, from 1 degree up to 7 (the CC7). Each
        extra degree can double or triple the number of people. This is what opens first, for the ID at the top of the page.</li>
      <li><b>Ancestors</b>: each has their ahnentafel number. The first person is 1, a father has twice the number of his
        child, and a mother one more than that. Click someone to light up every line from them to the first person.</li>
      <li><b>Descendants</b>: each has the same number as in the Descendants app (d'Aboville). The first person is 0, their
        children are 1, 2 and 3 in order of birth, and the children of 2 are 2.1, 2.2 and so on. Click someone to
        light up the line to them.</li>
      <li><b>Connection</b>: how two people are connected, and what their relationship is called.</li>
      <li><b>Place, surname, category</b>: people who were born or died in the place, who had the surname at birth or later
        (variants aren't included), or who are in the category (choose it from the list; its subcategories aren't included).
        Fill in several boxes to find only the people who match them all. <b>Centuries</b> can be 18, 17-19 or 1700s, for example.</li>
    </ul>
    <p>You can type several IDs, separated by commas. The numbers are then counted from the first. <b>24 +3</b> means that the
      person has three other numbers besides 24, because they are related in more than one way. The numbers are on the person's card.</p>
    <p>The <b>GO</b> button at the top of the page changes the person, and keeps the tab and the settings you have chosen.</p>
    <p>Your choices of <b>Generations</b>, <b>with spouses</b>, <b>Brick walls</b>, <b>Repeated ancestors</b>, <b>Photos only</b>, <b>Places</b> and <b>DNA</b> are remembered for your next visit.</p>
    <p>If you choose fewer degrees or generations than have been loaded, the graph changes at once, without asking WikiTree
      again. Then you can go back up to the number you started with. For more than that, or for the latest from WikiTree, press <b>Go</b>.</p>
    <p>People whom WikiTree doesn't name, because their profile or one of their children's is private, are shown as “Private person” where they link others together.</p>
    <p>People are sorted into groups connected by family links. If there are several groups, they are listed beside the graph:
      click a name to draw only that group, or tick several to draw them together. Point at a name to see its earliest person.</p>
    <p>WikiTree leaves private people out of a <b>CC7</b>, though they often join the others together. Those who are needed for
      that are put back, as “Private person” unless another relative's profile names them. If there are still several groups,
      the links between them weren't found. If you aren't logged in, use the <b>Apps Login</b> button, then press <b>Go</b>
      again, to include the private people you have access to.</p>
    <p>A large search can take a minute or two. If a CC7 search, or one for ancestors or descendants, finds too many, only the nearest ${MAX_PEOPLE.toLocaleString(
        "en"
    )} people
      are loaded; other searches that find more than that aren't loaded at all. With more than 2,000 people, the links made from
      biographies are left out. Places, surnames and categories are looked up in WikiTree+, which is updated once a week.</p>
    <h3>Moving around the graph</h3>
    <ul>
      <li><b>Drag</b> to turn it. <b>Scroll</b>, pinch, or use <b>+</b> and <b>−</b>, to zoom into what is under the pointer.
        <b>Ctrl (or ⌘) + drag</b>, or drag with the right button, to move it.</li>
      <li><b>Click a person</b> to see their card. <b>Double-click</b> to bring them to the middle. Click the background, or
        press Esc, to see everyone again. Double-click the background, or press <b>Reset</b>, to go back to the first view.</li>
      <li><b>Arrow keys</b> go from the person chosen to their relatives: ↑ to the father, <b>Shift + ↑</b> to the mother, ↓ to the
        first child, ← and → to the brother or sister born before or after, and <b>Shift + →</b> to the husband or wife
        (<b>Shift + ←</b> to the last one, if there were several). If nobody is chosen, press Tab until the graph has a yellow frame, and
        then any arrow.</li>
      <li><b>Find</b> picks out a name, or a WikiTree ID, whichever group it's in. The view only moves if the person isn't in it already.
        The × beside the message, or Esc, clears it.</li>
    </ul>
    <p>The rings, like those of a tree, show the years, the earliest at the top. People without a birth date are placed 30
      years before their death, or near their relatives. Profile photos are shown where there is room. Where names or photos would overlap, only the nearest are shown:
      zoom in to see more.</p>
    <p>Dashed gold links lead to parents marked as non-biological on WikiTree. Teal links are made from links in the
      biographies. With one group, the dots are blue for men and pink for women. With several, each of the first ${GROUP_COLOUR_COUNT}
      has its own colour.</p>
    <p>On a phone, <b>Options</b> shows the rest of the buttons, and <b>More</b> the rest of a person's card.</p>
    <p>The <b>Key</b> button, at the bottom of the graph, hides or shows what the colours mean.</p>
    <h3>Seeing more in the graph</h3>
    <ul>
      <li><b>List</b>: the people in the graph, in a table. Click a heading to sort by it, and again to reverse the order.
        Click a name to pick out that person in the graph.</li>
      <li><b>Statistics</b>: the groups shown, in numbers. Click a number, a bar or a record holder to pick out
        the people. Under the other tabs, such as <b>Lifespans</b> or <b>Names</b>, everyone flies out of the graph to line up in a
        chart: each dot is still a person you can click. For <b>Siblings</b> and <b>First child</b>, WikiTree is asked about the
        children who aren't in the graph. Drag across the births, or type
        two years, for only those born then.</li>
      <li><b>Play the history</b>, in the statistics, starts with the first birth. People appear when they were born and
        fade when they died; if that isn't known, they are taken to have lived to 70. Drag the slider to go to any
        year. Choose <b>Places</b> first to see where they were.</li>
      <li><b>Play the moves</b>, next to it, does the same on a map. People appear where they were born, stand in a tower for each
        county, state or the like, and fly to where they went. When they went isn't known, so this is a guess from where
        and when their children were born and where they died. The number at a tower is how many are living there, and people
        keep the colour of the place they came from. Places too near to each other on the map share a
        tower: <b>Virginia +2</b> is Virginia and two other states, and <b>England +2</b> is England and two
        other countries.</li>
      <li><b>Connect</b>: click two people, or type their IDs, to light up the way between them and see their relationship. WikiTree
        is asked too: if it knows a shorter way, or nothing here links them, the people between them are added to the graph.
        In the table, ↑ goes up to a parent, ↓ down to a child, and ↔ across to a husband, wife, brother or sister.</li>
      <li><b>Brick walls</b>: people whose father (blue), mother (pink) or both parents (purple) haven't been added to WikiTree.
        Parents who are private, or just weren't found by the search, don't count as missing.</li>
      <li><b>Repeated ancestors</b>, for a search for ancestors: those with more than one number, who fill more than one place in
        the ahnentafel, because relatives had children together. All their own ancestors are repeated too. For
        descendants there is <b>Repeated descendants</b>.</li>
      <li><b>Photos only</b>: leaves out the profile pictures that are marked on WikiTree as sources, such as a scan of a
        certificate, in the graph and on the cards. WikiTree is asked about each picture when it's about to be shown, so they
        appear a few at a time.</li>
      <li><b>Places</b>: clouds of colour for the countries, or for the counties, states and the like, where people were born
        or, if that isn't known, died. The eight commonest have a colour each. Family members from the same place share
        one cloud.</li>
      <li><b>DNA</b>: who should have the same Y chromosome or mitochondrial DNA as the person you click, who may share some of
        their X chromosome, or how much autosomal DNA relatives share on average. This follows the biological
        parents in the graph, and isn't a test result. <b>Confirmed with DNA</b> shows the parents marked so on WikiTree. The
        DNA tests connected to a person, with their haplogroups and kit numbers, are on the person's card.</li>
    </ul>
    <h3>Saving, exporting and linking</h3>
    <ul>
      <li><b>Save</b> keeps the results in a file on your computer, and <b>Load</b> shows them again without searching.</li>
      <li><b>Export</b> gives the people in the groups shown, or everyone, as JSON, as a wikitable to paste into a WikiTree page,
        or as a spreadsheet. For ancestors or descendants, the spreadsheet has a <b>Paths</b> tab, with a row for every line from
        the first person to each of the others: someone with the number <b>24 +3</b> has four rows. If there are very many, they go on in <b>Paths 2</b> and so on, up to 300,000 rows in all.</li>
      <li><b>Picture</b>, under <b>Export</b>, saves the graph as you see it now, with the names, the photos and the key.</li>
      <li><b>Record</b> makes a moving picture to share, as a GIF or as a video. <b>Spin</b> turns the graph once around, just as
        you have set it up, and joins up at the end, so that it can go on for ever. <b>History</b> is the history of the family from the first birth;
        if you have opened the moves on the map, those are recorded instead. With <b>Your own moves</b>, it records while you turn the graph, zoom,
        choose people or play the history, until you click <b>Stop and save</b>: up to three minutes for a video, or 30 seconds for a GIF.
        The names may change their size meanwhile, as the page shows them as they will be. The card and the boxes aren't in the recording. If the key is hidden, it's left out. It's all made on your computer.
        Private people without a name here have none in it either, but if you are logged in, check whether it shows anyone whom only you can see.</li>
      <li><b>Copy link</b> copies the address of what you see, to paste into a message or a WikiTree page.</li>
      <li>The <b>address</b> of the page changes with the tab, the settings, the groups and the statistics you choose, so you can bookmark
        it or paste it as a link. You can also write one yourself: after <b>#view=familynetwork3d</b>, add <b>&amp;ids=</b> with
        <b>&amp;degrees=</b>, or with <b>&amp;show=ancestors</b> or <b>&amp;show=descendants</b> and <b>&amp;generations=</b>, or with
        <b>&amp;show=connection</b>; or else any of <b>&amp;place=</b>, <b>&amp;surname=</b>, <b>&amp;centuries=</b> and
        <b>&amp;category=</b>. The groups that are ticked are in it too: <b>&amp;groups=all</b> shows them all, and
        <b>&amp;groups=</b> with some IDs shows the groups that those people are in. <b>&amp;play=history</b> or
        <b>&amp;play=moves</b> starts playing as soon as the graph is there.</li>
    </ul>
    <p>This app is based on one written by Pierre Frappé.</p>
    <p>You can drag this box. To close it, double-click it, press Esc, or click the X in the top right corner.</p>`;

/**
 * @param {{degrees: number, ancestors: number, descendants: number}} usual the numbers chosen at first
 * @param {{degrees: number, ancestors: number, descendants: number}} most
 */
export const template = (usual, most) => `
<div class="fn3d">
  <div class="fn3d-head">
    <h2>3D Family Network</h2>
    <button type="button" class="fn3d-help-btn btn btn-secondary btn-sm" title="About this application" aria-label="Help"><b>?</b></button>
    <div class="fn3d-tools">
      <button type="button" class="fn3d-clear btn btn-secondary btn-sm" title="Empty the boxes and remove the results">Clear</button>
      <button type="button" class="fn3d-load btn btn-secondary btn-sm" title="Load a file saved here before">Load</button>
      <input type="file" class="fn3d-file" accept=".json,application/json" hidden />
      <button type="button" class="fn3d-save btn btn-secondary btn-sm" title="Save the results as a file, to load them quickly next time" disabled>Save</button>
      <span class="fn3d-export">
        <button type="button" class="fn3d-export-btn btn btn-secondary btn-sm" aria-expanded="false" disabled>Export ▾</button>
        <div class="fn3d-menu" hidden>
          <label>Who <select>
            <option value="shown">the groups shown</option>
            <option value="all">everyone found</option>
          </select></label>
          <button type="button" data-export="sheet">Spreadsheet</button>
          <button type="button" data-export="wikitable">Copy as a wikitable</button>
          <button type="button" data-export="json">JSON file</button>
          <button type="button" data-export="picture" title="The graph as it is now">Picture (PNG)</button>
        </div>
      </span>
      <button type="button" class="fn3d-copy-link btn btn-secondary btn-sm" title="Copy a link to these people and settings">Copy link</button>
    </div>
  </div>
  <div class="fn3d-help" role="dialog" aria-label="About the 3D Family Network">
    <button type="button" class="fn3d-help-close" title="Close" aria-label="Close">[ x ]</button>
    ${HELP}
  </div>
  <form class="fn3d-search">
    <div class="fn3d-modes" role="tablist" aria-label="Who to show">
      ${Object.entries(MODES)
          .map(
              ([mode, [name, title]]) =>
                  `<button type="button" role="tab" data-mode="${mode}" title="${title}">${name}</button>`
          )
          .join("")}
    </div>
    <div class="fn3d-fields">
      <label data-modes="relatives ancestors descendants" title="One or more, separated by commas">WikiTree ID <input name="ids" type="text" placeholder="Smith-1" /></label>
      <label data-modes="relatives">within <select name="degrees">${numbers(most.degrees, usual.degrees, (n) =>
          n === 1 ? "1 degree" : `${n} degrees (CC${n})`
      )}</select></label>
      <label data-modes="ancestors">Generations <select name="ancestors">${numbers(
          most.ancestors,
          usual.ancestors
      )}</select></label>
      <label data-modes="descendants">Generations <select name="descendants">${numbers(
          most.descendants,
          usual.descendants
      )}</select></label>
      <label data-modes="descendants"><input name="spouses" type="checkbox" checked /> with spouses</label>
      <label data-modes="connection">From <input name="from" type="text" placeholder="Smith-1" /></label>
      <label data-modes="connection">to <input name="to" type="text" placeholder="Jones-2" /></label>
      <label data-modes="connection">by <select name="relation">${relations.join("")}</select></label>
      <label data-modes="matches">Place <input name="place" type="text" /></label>
      <label data-modes="matches">Surname <input name="surname" type="text" /></label>
      <label data-modes="matches" title="When they were born or died: 18, 17-19 or 1700s, for example">Centuries <input name="centuries" type="text" placeholder="17-19" /></label>
      <span data-modes="matches" class="fn3d-category"><label>Category <input name="category" type="text" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fn3d-categories" /></label>
        <ul id="fn3d-categories" class="fn3d-suggestions" role="listbox" aria-label="Categories" hidden></ul></span>
      <span class="fn3d-search-buttons">
        <button type="submit" class="btn btn-primary btn-sm">Go</button>
        <button type="button" class="fn3d-cancel fn3d-off btn btn-secondary btn-sm">Cancel</button>
      </span>
    </div>
    <div class="fn3d-status-row">
      <span class="fn3d-status" role="status"></span>
      <span class="fn3d-exported" role="status"></span>
    </div>
  </form>
  <div class="fn3d-loading" hidden><img src="${LOADING_PICTURE}" alt="Loading" title="Working" /></div>
  <div class="fn3d-chart" hidden>
    <div class="fn3d-toolbar">
      <button type="button" class="fn3d-groups-btn btn btn-secondary btn-sm" aria-pressed="true" title="Show or hide the list of groups">Groups</button>
      <form class="fn3d-find"><input type="search" placeholder="Name or ID" aria-label="Find a name or a WikiTree ID" />
        <button type="submit" class="btn btn-secondary btn-sm">Find</button></form>
      <button type="button" class="fn3d-options-btn btn btn-secondary btn-sm" aria-expanded="false" aria-controls="fn3d-picks">Options ▾</button>
      <span class="fn3d-picks" id="fn3d-picks">
        <button type="button" class="fn3d-people-btn btn btn-secondary btn-sm" aria-pressed="false" title="List the people in the graph">List</button>
        <button type="button" class="fn3d-statistics-btn btn btn-secondary btn-sm" aria-pressed="false" title="Numbers, records and shapes, and the history year by year">Statistics</button>
        <button type="button" class="fn3d-connect-btn btn btn-secondary btn-sm" aria-pressed="false" title="Show how two people are connected">Connect</button>
        <label class="fn3d-switch" title="Pick out the people with no father or no mother on WikiTree"><input type="checkbox" class="fn3d-walls" role="switch" /><span class="fn3d-switch-track" aria-hidden="true"></span><img src="${
            BRICK_WALLS.both.picture
        }" alt="" /> Brick walls</label>
        <select class="fn3d-places" aria-label="Places" title="Clouds of colour for where people were born">
          <option value="">Places</option>
          <option value="country">Countries</option>
          <option value="region">Counties, states</option>
        </select>
        <select class="fn3d-dna" aria-label="DNA" title="Who shares DNA with a person">
          <option value="">DNA</option>
          ${Object.entries(DNA_KINDS)
              .map(([kind, text]) => `<option value="${kind}">${text}</option>`)
              .join("")}
        </select>
        <label class="fn3d-switch fn3d-repeats-switch" title="Pick out those with more than one number, who are related in more than one way" hidden><input type="checkbox" class="fn3d-repeats" role="switch" /><span class="fn3d-switch-track" aria-hidden="true"></span> <span class="fn3d-repeats-text"></span></label>
        <label class="fn3d-switch" title="Leave out profile pictures that are marked as sources, not photos"><input type="checkbox" class="fn3d-photos" role="switch" /><span class="fn3d-switch-track" aria-hidden="true"></span> Photos only</label>
      </span>
      <span class="fn3d-zoom">
        <button type="button" class="btn btn-secondary btn-sm" data-zoom="0.75" title="Zoom in" aria-label="Zoom in">+</button>
        <button type="button" class="btn btn-secondary btn-sm" data-zoom="1.333" title="Zoom out" aria-label="Zoom out">−</button>
        <button type="button" class="btn btn-secondary btn-sm" data-zoom="reset" title="Back to the first view">Reset</button>
        <button type="button" class="fn3d-record-btn btn btn-secondary btn-sm" aria-pressed="false" title="Make a moving picture of the graph">Record</button>
        <button type="button" class="fn3d-fullscreen btn btn-secondary btn-sm">Full screen</button>
      </span>
    </div>
    <div class="fn3d-main">
      <aside class="fn3d-results">
        <div class="fn3d-groups-head">
          <label>Sort by <select class="fn3d-sort">
            <option value="size">people</option>
            <option value="name">name</option>
            <option value="earliest">earliest</option>
          </select></label>
          <button type="button" class="fn3d-show-all btn btn-secondary btn-sm">Show all</button>
        </div>
        <div class="fn3d-groups"></div>
      </aside>
      <aside class="fn3d-people" aria-label="The people in the graph" hidden>
        <div class="fn3d-people-head"><span class="fn3d-people-count"></span>
          <button type="button" class="fn3d-people-close" title="Close" aria-label="Close">×</button></div>
        <div class="fn3d-people-rows"></div>
      </aside>
      <div class="fn3d-stage">
        <div class="fn3d-graph"></div>
        <p class="fn3d-empty" hidden>Tick a group, or click its name, to see it here.</p>
        <div class="fn3d-connect" hidden>
          <button type="button" class="fn3d-connect-close" title="Close" aria-label="Close">×</button>
          <h3>Connect two people</h3>
          <p>Click them in the graph, or type their IDs.</p>
          <form>
            <input name="one" type="text" placeholder="First person" aria-label="First person" />
            <input name="other" type="text" placeholder="Second person" aria-label="Second person" />
            <select name="relation" aria-label="How">${relations.join("")}</select>
            <button type="submit" class="btn btn-secondary btn-sm">Go</button>
            <button type="reset" class="btn btn-secondary btn-sm">Start again</button>
          </form>
          <img class="fn3d-connect-loading" src="${LOADING_PICTURE}" alt="Loading" title="Working" hidden />
          <div class="fn3d-connection" role="status"></div>
        </div>
        <section class="fn3d-statistics" aria-label="Statistics" hidden>
          <button type="button" class="fn3d-statistics-close" title="Close" aria-label="Close">×</button>
          <h3>Statistics</h3>
          <button type="button" class="fn3d-play-history btn btn-secondary btn-sm" title="Watch people come and go, year by year">▶ Play the history</button>
          <button type="button" class="fn3d-play-moves btn btn-secondary btn-sm" title="Watch people move across a map, year by year">▶ Play the moves</button>
          <p class="fn3d-play-text" role="status" hidden></p>
          <div class="fn3d-births-box">
            <div class="fn3d-births-head"><span>Births: <i class="fn3d-female"></i> women <i class="fn3d-male"></i> men</span><span class="fn3d-births-text"></span></div>
            <svg class="fn3d-births" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Births through the years"></svg>
            <form class="fn3d-period">
              <label>Born from <input name="from" type="number" /></label>
              <label>to <input name="to" type="number" /></label>
              <button type="button" class="fn3d-everyone btn btn-secondary btn-sm">Everyone</button>
            </form>
          </div>
          <div class="fn3d-topics" role="tablist" aria-label="Statistics">
            ${Object.entries(TOPICS)
                .map(
                    ([topic, [name, title]]) =>
                        `<button type="button" role="tab" data-topic="${topic}" title="${title}">${name}</button>`
                )
                .join("")}
          </div>
          <div class="fn3d-numbers"></div>
        </section>
        <div class="fn3d-player" hidden>
          <div class="fn3d-player-top">
            <div class="fn3d-player-year"></div>
            <div class="fn3d-player-counts"></div>
            <div class="fn3d-player-event" role="status"></div>
          </div>
          <div class="fn3d-player-bar">
            <button type="button" class="fn3d-player-play btn btn-secondary btn-sm"></button>
            <div class="fn3d-player-track">
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"></svg>
              <input type="range" aria-label="Year" />
            </div>
            <button type="button" class="fn3d-player-speed btn btn-secondary btn-sm" title="Speed" aria-label="Speed"></button>
            <button type="button" class="fn3d-player-close btn btn-secondary btn-sm" title="Back to the statistics">Close</button>
          </div>
        </div>
        <form class="fn3d-recorder" aria-label="Record" hidden>
          <button type="button" class="fn3d-recorder-close" title="Close" aria-label="Close">×</button>
          <h3>Record</h3>
          <fieldset>
            <label><input type="radio" name="what" value="spin" checked /> <b>Spin</b>: the graph as it is now, turning once around</label>
            <label><input type="radio" name="what" value="history" /> <b class="fn3d-recorder-history"></b><span class="fn3d-recorder-history-text"></span></label>
            <label><input type="radio" name="what" value="live" /> <b>Your own moves</b>: turn it, zoom and click while it records</label>
          </fieldset>
          <fieldset>
            <label><input type="radio" name="format" value="gif" checked /> <b>GIF</b>: plays almost anywhere</label>
            <label><input type="radio" name="format" value="mp4" /> <b>Video</b> (MP4): sharper and smoother<span class="fn3d-no-video" hidden>, but this browser can't make one</span></label>
          </fieldset>
          <p class="fn3d-recorder-warning" hidden></p>
          <p class="fn3d-recorder-buttons">
            <button type="submit" class="btn btn-secondary btn-sm">Start</button>
            <button type="button" class="fn3d-recorder-stop btn btn-secondary btn-sm" hidden>Cancel</button>
            <progress max="1" value="0" hidden></progress>
            <span class="fn3d-recorder-time"></span>
          </p>
          <p class="fn3d-recorder-status" role="status">It's made on your computer, and nothing is uploaded.</p>
        </form>
        <div class="fn3d-toast" role="status"></div>
        <div class="fn3d-legend">
          <button type="button" class="fn3d-key-btn btn btn-secondary btn-sm"></button>
          <div class="fn3d-messages">
          <div class="fn3d-found" role="status"></div>
          <div class="fn3d-dna-key" role="status"></div>
          <div class="fn3d-key">
          <div class="fn3d-places-key"></div>
          <div class="fn3d-walls-key" role="status"></div>
          <div class="fn3d-repeats-key" role="status"></div>
          <div>
            <span><i style="background:${LINK_COLOURS.spouse}"></i> spouse</span>
            <span><i style="background:${LINK_COLOURS.parent}"></i> parent and child</span>
            <span class="fn3d-non-biological"><i style="background:repeating-linear-gradient(90deg,${
                LINK_COLOURS.parent
            } 0 6px,transparent 6px 9px)"></i> non-biological</span>
            <label class="fn3d-bio-key" title="Show the links made from links in the biographies"><input type="checkbox" class="fn3d-bio" checked />
              <i style="background:${LINK_COLOURS.bio}"></i> biography link</label>
            <span class="fn3d-dot-legend"></span>
          </div>
          </div>
          </div>
        </div>
        <div class="fn3d-card" hidden></div>
      </div>
    </div>
  </div>
</div>`;
