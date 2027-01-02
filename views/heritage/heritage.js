import { Utils } from "../shared/Utils.js";
import { CountryNameMerger, countryKey } from "../shared/CountryNames.js";

window.HeritageView = class HeritageView extends View {
    static #GROUPS_KEY = "heritageCountryGroups"; // for local storage
    static #helpText = `
    <xx>[ x ]</xx>
    <h2 style="text-align: center">About Heritage Charts</h2>
    <p>
        This app shows the heritage of a profile based on the birth countries of that profile's ancestors or descendants.
        The birth country is the right most part of the birth location field. The number of generations to analyse can
        be changed. Hover over any pie section to display the country name and percentage. Click a pie section or
        a legend entry to see the people born in that country.
    </p>
    <p>
        To group countries together, drag one legend entry onto another. Click the group to choose which country's name
        to show for it, or to ungroup it again. Groups apply to both modes and to all generations.
        They are remembered in this browser and used for every profile you look at.
    </p>
    <h3>Overview Mode</h3>
    <p>
        In overview mode, the output is a single pie chart of ancestors only. You can choose which ancestors to count.
    </p>
    <p>
        <b>Last known on each line</b> shows where the person's ancestral lines lead back to. Each line is followed
        back to the selected generation, or to the last known ancestor if it ends earlier, and only the birth country
        of that last person is counted. Each line's share halves with every generation: a parent counts for 50%, a
        grandparent for 25%, a great-grandparent for 12.5%, and so on. If only one parent of an ancestor is known, the
        missing parent's half is counted under that ancestor's own birth country. If the birth location of the last
        person on a line is not recorded, or is unavailable due to privacy, their share is shown as 'Unknown'.
    </p>
    <p>
        <b>All ancestors</b> counts every known ancestor up to the selected generation once, and shows how many of them
        were born in each country as a percentage of the total. The starting person is not counted, and neither are
        missing ancestors. Ancestors without a recorded birth location are shown as 'Unknown'.
    </p>
    <h3>Details Mode</h3>
    <p>
        In details mode, one pie is shown per generation. These can either be ancestors or descendants, depending on
        the direction. At each generation, if the birth location value is not recorded, or unavailable due to privacy,
        the country is shown as 'Unknown'.
    </p>
    <p>
        For full instructions and details about the app, <a href="https://www.wikitree.com/wiki/Space:Tree_Apps_-_Heritage_Charts"
        target="_blank">click here</a>
        <br/>
        If you find problems with this app or have suggestions for improvements, please
        post a comment on <a href="https://www.wikitree.com/g2g/1808677" target="_blank">the G2G post</a>.
    </p>
    <p>You can double click in this box, or click the X in the top right corner to remove this About text.</p>
    `;

    meta() {
        return {
            // short title - will be in select control
            title: "Heritage Charts",
            // some longer description or usage
            description: "For each generation show a chart of the birth countries",
            // link pointing at some webpage with documentation
            docs: "",
        };
    }

    init(container_selector, person_id) {
        // do whathever you want there
        // to showcase your awesome view, e.g.

        let genNames = [];
        let GENERATIONS = 5; // default value
        let familyMembers = {};
        // What we have already fetched from WikiTree, per direction: { id, generations, people }
        const fetched = {};
        let isGathering = false; // true while gatherHeritage is busy
        let gatherAgain = false; // true if something was changed while gatherHeritage was busy
        // Countries the user has grouped together: { members: [country names], alias: the member to show it as, or null }
        // They are kept in local storage and apply to every profile.
        let groups = loadGroups();
        let redraw = () => {}; // draws the current results again, e.g. after the groups have changed
        let countryNames = new CountryNameMerger(); // so "Danmark" and "Denmark" etc. count as one country

        // The country part of a location, with its name standardised (see CountryNames.js)
        function countryOf(location) {
            return countryNames.name(Utils.settingsStyleLocation(location, "Country"));
        }
        let direction = "ancestor"; // default value

        document.querySelector(container_selector).innerHTML = `
            <div id="heritageContainer" class="heritage">
                <div id="controlBlock" class="heritage-not-printable">
                    <label for="generations" title="The number of generations to fetch from WikiTree">Max Generations:</label>
                    <select id="generations" title="The number of generations to fetch from WikiTree">
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                        <option value="5" selected>5</option>
                        <option value="6">6</option>
                        <option value="7">7</option>
                        <option value="8">8</option>
                        <option value="9">9</option>
                        <option value="10">10</option>
                    </select>
                    <button id="getHeritageButton" class="small button" title="Show heritage">Show heritage</button>
                    <span id="help-button" title="About this">?</span>
                    <div id="help-text">${window.HeritageView.#helpText}</div><br>
                    <fieldset id="heritageFieldset">
                        <legend id="aleOptions" title="Click to Close/Open the options">Options:</legend>
                        <table id="optionsTbl">
                            <tr>
                                <td>Mode:
                                    <input type="radio" id="overview" name="mode" value="overview" checked="checked">
                                    <label for="overview" title="Single overview chart">Overview</label>
                                    <input type="radio" id="details" name="mode" value="details">
                                    <label for="details" title="Table of details per generation">Details</label>
                                </td>
                            </tr>
                            <tr id="overview_options">
                                <td>Count:
                                    <input type="radio" id="lastOnLine" name="overviewCount" value="lastOnLine" checked="checked">
                                    <label for="lastOnLine" title="Only the furthest known ancestor on each line, weighted by their share of the heritage">Last known on each line</label>
                                    <input type="radio" id="allAncestors" name="overviewCount" value="allAncestors">
                                    <label for="allAncestors" title="Every known ancestor up to the selected generation, each counted once">All ancestors</label>
                                </td>
                            </tr>
                            <tr id="details_options">
                                <td>Direction:
                                    <input type="radio" id="ancestor" name="direction" value="ancestor" checked="checked">
                                    <label for="ancestor" title="Ancestor">Ancestors</label>
                                    <input type="radio" id="descendant" name="direction" value="descendant">
                                    <label for="descendant" title="Descendant">Descendants</label>
                                </td>
                            </tr>
                            <tr id="ancestors_options">
                                <td>Missing Ancestors:
                                    <input type="checkbox" id="missingAsUnknown" name="missingAsUnknown" value="missingAsUnknown">
                                    <label for="missingAsUnknown" title="Show missing ancestors as 'Unknown' country">Show missing ancestors as 'Unknown' country</label>
                                </td>
                            </tr>
                        </table>
                    </fieldset>
                </div>
                <table id="heritage-table">
                    <thead>
                        <tr>
                            <th>Generation</th>
                            <th>Relation</th>
                            <th>Total Profiles</th>
                            <th class="center">Birth Heritage</th>
                        </tr>
                    </thead>
                    <tbody></tbody>
                </table>
                <h3 id="overview-heading"></h3>
                <div id="results-container"></div>
            </div>
            <div id="g2g">If you have suggestions for this app, please post a comment on
                <a href="https://www.wikitree.com/g2g/1808677" target="_blank">the G2G post</a>.</div>
        `;

        $("#getHeritageButton").on("click", function () {
            gatherHeritage(person_id);
        });

        // Add click action to help button
        const helpButton = document.getElementById("help-button");
        helpButton.addEventListener("click", function () {
            $("#help-text").slideToggle();
        });
        $("#help-text").draggable();

        // Add the help text as a pop-up
        const help = document.getElementById("help-text");
        help.addEventListener("dblclick", function () {
            $(this).slideToggle();
        });
        document.querySelector("#help-text xx").addEventListener("click", function () {
            $(this).parent().slideUp();
        });

        $(document).on("keyup", function (e) {
            if (e.key === "Escape" || e.keyCode === 27) {
                $("#help-text").slideUp();
                $("#heritage-people").remove();
            }
        });

        document.querySelector("#overview").addEventListener("change", optionsEventListner);
        document.querySelector("#details").addEventListener("change", optionsEventListner);
        document.querySelector("#ancestor").addEventListener("change", optionsEventListner);
        document.querySelector("#descendant").addEventListener("change", optionsEventListner);
        document.querySelector("#missingAsUnknown").addEventListener("change", optionsEventListner);
        document.querySelector("#lastOnLine").addEventListener("change", optionsEventListner);
        document.querySelector("#allAncestors").addEventListener("change", optionsEventListner);

        function optionsEventListner() {
            if ($("#details").is(":checked")) {
                document.querySelector("#overview_options").style.display = "none";
                document.querySelector("#details_options").style.display = "block";
                if ($("#ancestor").is(":checked")) {
                    document.querySelector("#ancestors_options").style.display = "block";
                } else {
                    document.querySelector("#ancestors_options").style.display = "none";
                }
            } else {
                document.querySelector("#overview_options").style.display = "block";
                document.querySelector("#details_options").style.display = "none";
                document.querySelector("#ancestors_options").style.display = "none";
            }
            // Show the effect of the change immediately
            gatherHeritage(person_id);
        }

        gatherHeritage(person_id);

        // Show the heritage for the current options, fetching profiles only if we don't already have them.
        // If this is called while a previous call is still busy, that call starts over with the new options once its
        // profiles have arrived, so that we never fetch the same profiles twice.
        async function gatherHeritage(id) {
            if (isGathering) {
                gatherAgain = true;
                return;
            }
            isGathering = true;
            try {
                do {
                    gatherAgain = false;
                    await gatherAndShow(id);
                } while (gatherAgain);
            } finally {
                isGathering = false;
            }
        }

        async function gatherAndShow(id) {
            $("#getHeritageButton").prop("disabled", true);

            countryNames = new CountryNameMerger();
            $("#heritage-people").remove();

            GENERATIONS = $("#generations").val();
            let outputMode = "overview"; // default value
            let missingAsUnknown = false;
            if ($("#overview").is(":checked")) {
                outputMode = "overview";
                direction = "ancestor";
            }
            if ($("#details").is(":checked")) {
                outputMode = "details";
                if ($("#ancestor").is(":checked")) {
                    direction = "ancestor";
                    if ($("#missingAsUnknown").is(":checked")) {
                        missingAsUnknown = true;
                    }
                }
                if ($("#descendant").is(":checked")) {
                    direction = "descendant";
                }
            }
            const countAllAncestors = $("#allAncestors").is(":checked"); // only used in overview mode
            // toggle heritage-table visibility
            let table = document.getElementById("heritage-table");
            table.hidden = outputMode == "overview";

            clearResults();

            try {
                await getFamilyMembers(id);
                if (gatherAgain) return; // the options have changed in the meantime

                if (Object.keys(familyMembers).length == 1) {
                    alert("Only one result. Have you used a private or unlisted profile?");
                    Utils.hideShakingTree();
                    $("#getHeritageButton").prop("disabled", false);
                } else {
                    redraw = async () => {
                        clearResults();
                        if (outputMode == "overview") {
                            if (countAllAncestors) {
                                countBirthCountries();
                            } else {
                                findOverallHeritage(id);
                            }
                        } else {
                            fillGenNames();
                            await findCountryCountByGeneration(missingAsUnknown);
                        }
                    };
                    await redraw();
                }
            } catch (error) {
                // Don't leave the shaking tree up and the button disabled if something goes wrong.
                console.error("Heritage Charts:", error);
                Utils.hideShakingTree();
                $("#getHeritageButton").prop("disabled", false);
            }
        }

        function clearResults() {
            document.getElementById("results-container").innerHTML = "";
            $("#overview-heading").text("");
            document.querySelector("#heritage-table > tbody").innerHTML = "";
        }

        async function getFamilyMembers(id) {
            // get ancestors / descendants of given ID with getPeople, unless we already have enough generations of them
            const maxDegrees = Number(GENERATIONS);
            const previous = fetched[direction];
            if (previous && previous.id == id && previous.generations >= maxDegrees) {
                familyMembers = Object.fromEntries(
                    Object.entries(previous.people).filter(([, person]) => person.Meta.Degrees <= maxDegrees)
                );
                return;
            }

            Utils.showShakingTree();
            familyMembers = {};

            let status,
                resultByKey,
                ancestor_json = {};

            const options = {};
            if (direction == "ancestor") {
                options["ancestors"] = GENERATIONS;
            }
            if (direction == "descendant") {
                options["descendants"] = GENERATIONS;
            }

            let getMore = false;
            do {
                let startProfile = Object.keys(familyMembers).length;
                options["start"] = startProfile;
                [status, resultByKey, ancestor_json] = await WikiTreeAPI.getPeople(
                    "heritage",
                    id,
                    [
                        "BirthLocation",
                        "BirthDate",
                        "DeathLocation",
                        "Name",
                        "Derived.BirthName",
                        "Father",
                        "Mother",
                        "Meta",
                    ],
                    options
                );
                // save the list of familyMembers
                familyMembers = { ...familyMembers, ...ancestor_json };

                getMore = status.startsWith("Maximum number of profiles");
            } while (getMore);

            // Only remember complete results, so that the user can try again after an error
            if (!status && Object.keys(familyMembers).length > 0) {
                fetched[direction] = { id: id, generations: maxDegrees, people: familyMembers };
            }
        }

        function findOverallHeritage(id) {
            let countries = []; // The data for the chart

            // The people to process, each with their distance from the starting profile along the line we followed.
            // We don't use Meta.Degrees for this, because someone can be an ancestor on lines of different lengths.
            let processingList = [];
            // Add starting profile to the list to be processed
            processingList.push({ id: id, generation: 0 });

            let index = 0;
            // Process the list
            while (index < processingList.length) {
                let generation = processingList[index].generation;
                let familyMember = familyMembers[processingList[index].id];
                // Check father
                checkParent(familyMember, familyMember.Father, generation);

                // Check mother
                checkParent(familyMember, familyMember.Mother, generation);

                index++;
            }

            showOverview(countries, `End of Line Birth Countries at Generation ${GENERATIONS}`);

            function checkParent(familyMember, parent, generation) {
                // Keep climbing for as long as we have a parent's profile, even if they have no birth location.
                // The last known person on a line determines its country ("Unknown" if they have no location).
                if (parent && generation < GENERATIONS && familyMembers[parent]) {
                    processingList.push({ id: parent, generation: generation + 1 });
                } else {
                    let heritageFraction = 0.5 / Math.pow(2, Number(generation));

                    let birthCountry;
                    if (familyMember.hasOwnProperty("BirthLocation")) {
                        birthCountry = countryOf(familyMember["BirthLocation"]);
                    }
                    if (!birthCountry) {
                        birthCountry = "Unknown";
                    }

                    // check if country is already in the list
                    let item = countries.find((element) => element.name == birthCountry);
                    if (item) {
                        // increase the percentage
                        item.percentage += heritageFraction;
                    } else {
                        item = { name: birthCountry, percentage: heritageFraction, people: [] };
                        countries.push(item);
                    }
                    // Remember who this share comes from (one entry per person, even if both their parents are unknown)
                    let contributor = item.people.find((entry) => entry.member === familyMember);
                    if (contributor) {
                        contributor.share += heritageFraction;
                    } else {
                        item.people.push({ member: familyMember, share: heritageFraction });
                    }
                }
            }
        }

        // Overview of all ancestors: the percentage of them that were born in each country
        function countBirthCountries() {
            const countries = []; // The data for the chart
            // Ignore the starting profile, as we do for the details
            const ancestors = Object.values(familyMembers).filter((member) => member.Meta.Degrees > 0);
            ancestors.forEach((member) => {
                const country = countryOf(member.BirthLocation) || "Unknown";
                let item = countries.find((element) => element.name == country);
                if (!item) {
                    item = { name: country, percentage: 0, people: [] };
                    countries.push(item);
                }
                item.people.push({ member });
            });
            countries.forEach((item) => {
                item.percentage = item.people.length / ancestors.length;
            });
            showOverview(countries, `Birth Countries up to Generation ${GENERATIONS}`);
        }

        function showOverview(countryData, heading) {
            const countries = applyGroups(countryData);
            const colorFunction = generateColorMapFunction(countries);
            countries.sort(sortByPercentageDesc);
            const results = document.getElementById("results-container");
            $("#overview-heading").text(heading);
            results.appendChild(getLengend(countries, colorFunction));
            results.appendChild(generateChart(countries, colorFunction));

            Utils.hideShakingTree();
            $("#getHeritageButton").prop("disabled", false);
        }

        function fillGenNames() {
            let modifier = ""; // Either parents or children
            if (direction == "ancestor") {
                genNames[0] = "Parents";
                modifier = "parents";
            } else if (direction == "descendant") {
                genNames[0] = "Children";
                modifier = "children";
            }
            genNames[1] = "Grand" + modifier;
            genNames[2] = "Great-Grand" + modifier;
            if (GENERATIONS > 2) {
                for (let i = 3; i <= GENERATIONS; i++) {
                    let greats = i - 1;
                    genNames[i] = greats + "x Great-Grand" + modifier;
                }
            }
        }

        async function findCountryCountByGeneration(missingAsUnknown) {
            // setup birth and death country storage with an array for each generation
            const profileCounts = {};
            const birthCountries = {};
            const deathCountries = {};
            for (let i = 0; i < GENERATIONS; i++) {
                profileCounts[i] = 0;
                birthCountries[i] = [];
                deathCountries[i] = [];
            }

            // for each family member
            for (const person in familyMembers) {
                const familyMember = familyMembers[person];

                let generation = familyMember["Meta"]["Degrees"] - 1;
                // Ignore starting profile as their heritage is derived from their parents
                if (generation >= 0) {
                    let birthCountry;
                    let deathCountry;
                    if (familyMember.hasOwnProperty("BirthLocation")) {
                        birthCountry = countryOf(familyMember["BirthLocation"]);
                    }
                    if (familyMember.hasOwnProperty("DeathLocation")) {
                        deathCountry = countryOf(familyMember["DeathLocation"]);
                    }

                    // increase the profile count of the proper generation
                    profileCounts[generation]++;

                    // add the birth country to the proper generation
                    let birthGeneration = birthCountries[generation];
                    birthGeneration.push({ name: birthCountry || "Unknown", member: familyMember });

                    // add the death country to the proper generation
                    let deathGeneration = deathCountries[generation];
                    if (deathCountry) {
                        deathGeneration.push(deathCountry);
                    } else {
                        deathGeneration.push("Unknown");
                    }
                }
            }

            // calculate country profile count for each generation
            const displayBirthCountries = [];
            const colorFunctions = [];
            const chartSVGs = [];
            for (const generation in birthCountries) {
                let countries = [];
                birthCountries[generation].forEach(({ name: country, member }) => {
                    // check if country is already in the list
                    let item = countries.find((element) => element.name == country);
                    if (item) {
                        // increment the profile count
                        item.count++;
                    } else {
                        item = { name: country, count: 1, people: [] };
                        countries.push(item);
                    }
                    item.people.push({ member });
                });

                let totalForGeneration = missingAsUnknown
                    ? Math.pow(2, Number(generation) + 1)
                    : profileCounts[generation];

                if (missingAsUnknown) {
                    // Find the unknown country entry and increase it if there are any missing profiles
                    let missingProfiles = totalForGeneration - profileCounts[generation];
                    if (missingProfiles > 0) {
                        let item = countries.find((element) => element.name == "Unknown");
                        if (item) {
                            // increment the profile count
                            item.count += missingProfiles;
                        } else {
                            item = { name: "Unknown", count: missingProfiles, people: [] };
                            countries.push(item);
                        }
                        item.missing = missingProfiles;
                    }
                }

                countries = applyGroups(countries);
                let colorFunction = generateColorMapFunction(countries);
                colorFunctions.push(colorFunction);

                countries.sort(sortByCountDesc);
                countries.forEach((entry) => {
                    entry.percentage = entry.count / totalForGeneration;
                });

                displayBirthCountries.push(countries);

                let chart = generateChart(countries, colorFunction);
                chartSVGs.push(chart);
            }

            const displayDeathCountries = [];

            // Show a list of all countries across all generations
            let results = document.getElementById("results-container");

            // let avgGenLengthDiv = document.createElement("div");
            // avgGenLengthDiv.innerHTML = `Average generation length: ${overallAvgGenLength}`;
            // results.appendChild(avgGenLengthDiv);

            // // calculate the average lifespan overall
            // let overallAvgLifeSpan = 0;
            // let lifeSpanSum = 0;
            // let totalLifeSpans = 0;

            // for (const lifeSpan in avgLifeSpans) {
            //     if (avgLifeSpans[lifeSpan] != "-") {
            //         lifeSpanSum += avgLifeSpans[lifeSpan];
            //         totalLifeSpans++;
            //     }
            // }
            // overallAvgLifeSpan = Math.round(lifeSpanSum / totalLifeSpans);
            // let avgLifeSpanDiv = document.createElement("div");
            // avgLifeSpanDiv.innerHTML = `Average lifespan: ${overallAvgLifeSpan}`;
            // results.appendChild(avgLifeSpanDiv);

            fillTable({
                profileCounts: profileCounts,
                displayBirthCountries: displayBirthCountries,
                displayDeathCountries: displayDeathCountries,
                colorFunctions: colorFunctions,
                chartSVGs: chartSVGs,
            });
        }

        function fillTable(values) {
            let table = document.querySelector("#heritage-table > tbody");

            for (let generation = 0; generation < GENERATIONS; generation++) {
                let maxAncestorsForGen = Math.pow(2, generation + 1);

                let row = table.insertRow(-1);
                row.id = "heritage-row" + generation;
                row.insertCell(0).innerHTML = generation + 1;
                row.insertCell(1).innerHTML = genNames[generation];
                if (direction == "ancestor") {
                    row.insertCell(2).innerHTML = `${values.profileCounts[generation]}/${maxAncestorsForGen}`;
                } else {
                    row.insertCell(2).innerHTML = `${values.profileCounts[generation]}`;
                }
                let cell3 = row.insertCell(3);
                cell3.setAttribute("rowspan", 2);
                cell3.appendChild(values.chartSVGs[generation]);

                let legendRow = table.insertRow(-1);
                legendRow.id = "legend-row" + generation;
                let legendDiv = getLengend(values.displayBirthCountries[generation], values.colorFunctions[generation]);
                let legendCell = legendRow.insertCell();
                legendCell.setAttribute("colspan", 3);
                legendCell.appendChild(legendDiv);

                // row.insertCell(5).innerHTML = values.latestBirthCountries[generation];
                // row.insertCell(6).innerHTML = values.avgBirthCountries[generation];
                // row.insertCell(7).innerHTML = values.avgGenLengths[generation];
                // row.insertCell(8).innerHTML = values.avgLifeSpans[generation];
                // row.insertCell(9).innerHTML = "<i>loading</i>";
                // row.insertCell(10).innerHTML = "<i>loading</i>";
            }

            Utils.hideShakingTree();
            $("#getHeritageButton").prop("disabled", false);
        }

        // The same country can be spelled differently from one chart to the next (see CountryNameMerger)
        function isSameCountry(a, b) {
            return countryKey(a) === countryKey(b);
        }

        function groupName(group) {
            return group.alias || group.members.join("/");
        }

        // Combine the chart entries of countries that the user has grouped together
        function applyGroups(countries) {
            const result = [];
            countries.forEach((item) => {
                const group = groups.find((g) => g.members.some((member) => isSameCountry(member, item.name)));
                if (!group) {
                    result.push(item);
                    return;
                }
                const combined = result.find((entry) => entry.group === group);
                if (!combined) {
                    result.push({ ...item, name: groupName(group), group: group });
                    return;
                }
                // Overview entries have a percentage, and details entries a count
                ["percentage", "count", "missing"].forEach((key) => {
                    if (item[key] !== undefined) combined[key] = (combined[key] || 0) + item[key];
                });
                combined.people = combined.people.concat(item.people);
            });
            return result;
        }

        function loadGroups() {
            try {
                const saved = JSON.parse(localStorage.getItem(HeritageView.#GROUPS_KEY)) || [];
                return saved
                    .filter((group) => group.members.length > 1 && group.members.every((m) => typeof m == "string"))
                    .map(({ members, alias }) => ({ members, alias: members.includes(alias) ? alias : null }));
            } catch (error) {
                console.warn("Heritage Charts: could not load the saved country groups", error);
                return [];
            }
        }

        function saveGroups() {
            try {
                localStorage.setItem(HeritageView.#GROUPS_KEY, JSON.stringify(groups));
            } catch (error) {
                // The groups still work, but only until the page is reloaded
                console.warn("Heritage Charts: could not save the country groups", error);
            }
        }

        // Group two chart entries, each of which can be a country or an existing group.
        // If the target is a group that is shown as one of its countries, it keeps that name.
        function groupTogether(target, dragged) {
            const membersOf = (item) => (item.group ? item.group.members : [item.name]);
            const combined = {
                members: [...membersOf(target), ...membersOf(dragged)],
                alias: target.group ? target.group.alias : null,
            };
            groups = groups.filter((group) => group !== target.group && group !== dragged.group);
            groups.push(combined);
            saveGroups();
            $("#heritage-people").remove();
            redraw();
        }

        function ungroup(group) {
            groups = groups.filter((g) => g !== group);
            saveGroups();
            $("#heritage-people").remove();
            redraw();
        }

        let draggedItem = null; // the chart entry whose legend line is being dragged

        // Let the user drag a legend line onto another one to group them
        function makeDraggable(el, item) {
            const canDrop = () =>
                draggedItem &&
                (item.group ? draggedItem.group !== item.group : !isSameCountry(draggedItem.name, item.name));

            el.addEventListener("dragstart", (event) => {
                draggedItem = item;
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", item.name); // Firefox doesn't start a drag without data
            });
            el.addEventListener("dragend", () => {
                draggedItem = null;
            });
            el.addEventListener("dragover", (event) => {
                if (!canDrop()) return;
                event.preventDefault(); // allow dropping here
                event.dataTransfer.dropEffect = "move";
                el.classList.add("drop-target");
            });
            el.addEventListener("dragleave", (event) => {
                if (!el.contains(event.relatedTarget)) el.classList.remove("drop-target");
            });
            el.addEventListener("drop", (event) => {
                event.preventDefault();
                if (!canDrop()) return;
                const dragged = draggedItem;
                draggedItem = null;
                groupTogether(item, dragged);
            });
        }

        function getLengend(countries, colorFunction) {
            let legendHTML = "";
            countries.forEach((item, index) => {
                const members = item.group ? item.group.members : [];
                const title =
                    (item.group ? `Grouped: ${members.join(", ")}.\n` : "") +
                    `Show the people born in ${item.name}.\nDrag onto another line to group them.`;
                const groupTag = item.group ? `<span class='legend-group'>${members.length} grouped</span>` : "";
                legendHTML +=
                    `<span class='legend-item' draggable='true' data-index='${index}' title='${escapeHtml(title)}'>` +
                    "<span class='legend-bullet' style='background-color:" +
                    colorFunction(item.name) +
                    "'></span>" +
                    "&nbsp" +
                    "<span class='legend-label'>" +
                    escapeHtml(item.name) +
                    "&nbsp" +
                    item.percentage.toLocaleString(undefined, {
                        style: "percent",
                        maximumSignificantDigits: 2,
                    }) +
                    "</span>" +
                    groupTag +
                    "</span>";
            });
            let div = document.createElement("div");
            div.setAttribute("id", "legend");
            div.innerHTML = legendHTML;
            div.querySelectorAll(".legend-item").forEach((el) => {
                const item = countries[Number(el.dataset.index)];
                el.addEventListener("click", () => showPeople(item, colorFunction(item.name)));
                makeDraggable(el, item);
            });

            return div;
        }

        function escapeHtml(text) {
            return String(text ?? "").replace(
                /[&<>"']/g,
                (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
            );
        }

        function formatPercent(value) {
            return value.toLocaleString(undefined, { style: "percent", maximumSignificantDigits: 2 });
        }

        function displayName(member) {
            return member.BirthName || member.Name || "Private profile";
        }

        function birthYear(member) {
            const year = member.BirthDate ? member.BirthDate.slice(0, 4) : "";
            return year && year !== "0000" ? year : "";
        }

        // The people in a country's slice, sorted by share (overview) and then by birth year
        function sortedPeople(item) {
            return (item.people || []).slice().sort((a, b) => {
                if ((b.share || 0) !== (a.share || 0)) return (b.share || 0) - (a.share || 0);
                const yearA = birthYear(a.member) || "9999";
                const yearB = birthYear(b.member) || "9999";
                return yearA === yearB
                    ? displayName(a.member).localeCompare(displayName(b.member))
                    : yearA < yearB
                      ? -1
                      : 1;
            });
        }

        // Tooltip for a pie slice: the country, its percentage and the first few names
        function sliceTitle(item) {
            const people = sortedPeople(item);
            const maxNames = 10;
            let title = `${item.name}: (${formatPercent(item.percentage)})`;
            if (people.length) {
                title +=
                    "\n" +
                    people
                        .slice(0, maxNames)
                        .map((p) => "• " + displayName(p.member))
                        .join("\n");
                if (people.length > maxNames) title += `\n… and ${people.length - maxNames} more`;
            }
            if (item.missing) title += `\n(${item.missing} missing from WikiTree or private)`;
            return title + "\nClick for the full list";
        }

        // A box listing the people behind a country's slice, with links to their profiles
        function showPeople(item, colour) {
            $("#heritage-people").remove();
            const isOverview = (item.people || []).some((p) => p.share !== undefined);
            const people = sortedPeople(item);
            const rows = people
                .map(({ member, share }) => {
                    const year = birthYear(member);
                    const name = member.Name
                        ? `<a href="https://www.wikitree.com/wiki/${encodeURI(member.Name)}" target="_blank">${escapeHtml(
                              displayName(member)
                          )}</a>`
                        : escapeHtml(displayName(member));
                    return `<li>
                        ${name}${year ? ` <span class="year">(b. ${year})</span>` : ""}
                        ${share !== undefined ? `<span class="share">${formatPercent(share)}</span>` : ""}
                        <div class="place">${escapeHtml(member.BirthLocation || "No birth place")}</div>
                    </li>`;
                })
                .join("");
            const intro = isOverview
                ? `<p class="intro">The furthest known ancestor on each line who was born here, with the share of heritage that comes through them.</p>`
                : "";
            const missing = item.missing
                ? `<p class="intro">Plus ${item.missing} missing from WikiTree or private.</p>`
                : "";
            const count = people.length == 1 ? "1 person" : `${people.length} people`;
            const group = item.group;
            const groupControls = group
                ? `<div class="group-controls">
                        <button class="small button ungroup" title="Show these countries separately again">Ungroup</button>
                        <div>Show as: ${group.members
                            .map(
                                (member, index) =>
                                    `<button class="small button show-as" data-index="${index}">${escapeHtml(member)}</button>`
                            )
                            .join(" ")}</div>
                    </div>`
                : "";
            const box = $(`
                <div id="heritage-people" class="heritage-not-printable">
                    <xx title="Close">[ x ]</xx>
                    <h3><span class="legend-bullet" style="background-color:${colour}"></span>
                        <span class="name">${escapeHtml(item.name)}</span>
                        <span class="share">${formatPercent(item.percentage)}</span></h3>
                    ${groupControls}
                    <p class="count">${count}</p>
                    ${intro}
                    ${people.length ? `<ol>${rows}</ol>` : ""}
                    ${missing}
                </div>`);
            box.appendTo("#heritageContainer");
            box.find("xx").on("click", () => box.remove());

            if (group) {
                const markAlias = () =>
                    box.find(".show-as").each((index, button) => {
                        const isAlias = group.members[index] === group.alias;
                        $(button)
                            .toggleClass("selected", isAlias)
                            .attr(
                                "title",
                                isAlias ? "Click again to show all the names" : "Show the group by this name"
                            );
                    });
                markAlias();
                box.find(".ungroup").on("click", () => ungroup(group));
                box.find(".show-as").on("click", function () {
                    const member = group.members[Number(this.dataset.index)];
                    // Clicking the selected name again goes back to showing all the names
                    group.alias = group.alias === member ? null : member;
                    saveGroups();
                    box.find("h3 .name").text(groupName(group));
                    markAlias();
                    redraw();
                });
            }
        }

        function generateColorMapFunction(data) {
            // Create the color scale.
            const color = d3
                .scaleOrdinal()
                .domain(data.map((d) => d.name))
                .range(
                    d3
                        .quantize(
                            (t) => d3.interpolateSpectral(t * 0.8 + 0.1),
                            data.length == 1 ? data.length + 1 : data.length
                        )
                        .reverse()
                );
            return color;
        }

        function generateChart(data, color) {
            // Specify the chart’s dimensions.
            const width = 750;
            const height = Math.min(width, 600);

            // Create the pie layout and arc generator.
            const pie = d3
                .pie()
                .sort(null)
                .value((d) => d.percentage);

            const arc = d3
                .arc()
                .innerRadius(0)
                .outerRadius(Math.min(width, height) / 2 - 1)
                .startAngle((d) => d.startAngle + Math.PI / 2)
                .endAngle((d) => d.endAngle + Math.PI / 2);

            const labelRadius = arc.outerRadius()() * 0.8;

            // A separate arc generator for labels.
            const arcLabel = d3
                .arc()
                .innerRadius(labelRadius)
                .outerRadius(labelRadius)
                .startAngle((d) => d.startAngle + Math.PI / 2)
                .endAngle((d) => d.endAngle + Math.PI / 2);

            const arcs = pie(data);

            // Create the SVG container.
            const svg = d3
                .create("svg")
                .attr("width", width)
                .attr("height", height)
                .attr("viewBox", [-width / 2, -height / 2, width, height])
                .attr("style", "max-width: 100%; height: auto;"); // font: 14px sans-serif;");

            // Add a sector path for each value.
            svg.append("g")
                .attr("stroke", "grey")
                .selectAll()
                .data(arcs)
                .join("path")
                .attr("fill", (d) => color(d.data.name))
                .attr("d", arc)
                .style("cursor", "pointer")
                .on("click", (event, d) => showPeople(d.data, color(d.data.name)))
                .append("title")
                .text((d) => sliceTitle(d.data));

            // Create a new arc generator to place a label close to the edge.
            // The label shows the value if there is enough room.
            svg.append("g")
                .attr("text-anchor", "middle")
                .attr("pointer-events", "none") // let clicks on a label reach its slice
                .selectAll()
                .data(arcs)
                .join("text")
                .call((text) =>
                    text
                        .filter((d) => d.endAngle - d.startAngle > 0.05 && d.endAngle - d.startAngle <= 0.2)
                        .attr(
                            "transform",
                            (d) =>
                                `translate(${arcLabel.centroid(d)}) rotate(${
                                    ((d.startAngle + d.endAngle) / 2 / (2 * Math.PI)) * 360 - 360
                                })`
                        )
                        .attr("text-anchor", "middle")
                        .append("tspan")
                        .attr("fill", (d) => Utils.chooseForeground(color(d.data.name)))
                        .text((d) => d.data.name)
                )
                .call((text) =>
                    text
                        .filter((d) => d.endAngle - d.startAngle > 0.2)
                        .attr("transform", (d) => `translate(${arcLabel.centroid(d)})`)
                        .append("tspan")
                        .attr("y", "-0.4em")
                        .attr("fill", (d) => Utils.chooseForeground(color(d.data.name)))
                        .text((d) => d.data.name)
                )
                .call((text) =>
                    text
                        .filter((d) => d.endAngle - d.startAngle > 0.2)
                        .attr("transform", (d) => `translate(${arcLabel.centroid(d)})`)
                        .append("tspan")
                        .attr("x", 0)
                        .attr("y", "0.7em")
                        .attr("fill", (d) => Utils.chooseForeground(color(d.data.name)))
                        .attr("fill-opacity", 0.7)
                        .attr("style", "font-size: 12px")
                        .text(
                            (d) =>
                                // d.data.count.toLocaleString() +
                                "(" +
                                d.data.percentage.toLocaleString(undefined, {
                                    style: "percent",
                                    maximumSignificantDigits: 2,
                                }) +
                                ")"
                        )
                );

            return svg.node();
        }

        function sortByCount(a, b) {
            if (a.count == b.count) {
                return a.name < b.name ? -1 : 1;
            }
            return a.count - b.count;
        }
        function sortByCountDesc(a, b) {
            if (a.count == b.count) {
                return a.name < b.name ? -1 : 1;
            }
            return sortByCount(b, a);
        }
        function sortByPercentageDesc(a, b) {
            if (a.percentage == b.percentage) {
                return a.name < b.name ? -1 : 1;
            }
            return b.percentage - a.percentage;
        }
    }
};
