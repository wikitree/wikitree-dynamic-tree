import { HierarchyView } from "./HierarchyView.js";
import { LanceView } from "./LanceView.js";
import { MissingLinksView } from "./MissingLinksView.js";
import { CirclesView } from "./CirclesView.js";
import { StatsView } from "./StatsView.js";
import { Settings } from "./Settings.js";
import { CC7Notes } from "./CC7Notes.js";
import { CC7Utils } from "./CC7Utils.js";
import { Utils } from "../../shared/Utils.js";
import { CC7, CC7MLParamMap, CC7CirclesParamMap } from "./cc7.js";

export { PeopleTable, showTable, PRIVACY_LEVELS, RESEARCH_STATUS };

class PeopleTable {
    static EXCEL = "xlsx";
    static CSV = "csv";
    static ACTIVE_VIEW = CC7.VIEWS.TABLE;
    static PREVIOUS_SUBSET = null;
    static NOTES_COL = 3;
    static BIOCHECK_COL = 10;

    // From https://github.com/wikitree/wikitree-api/blob/main/getProfile.md :
    // Privacy_IsPrivate            True if Privacy = 20
    // Privacy_IsPublic             True if Privacy = 50
    // Privacy_IsOpen               True if Privacy = 60
    // Privacy_IsAtLeastPublic      True if Privacy >= 50
    // Privacy_IsSemiPrivate        True if Privacy = 30-40
    // Privacy_IsSemiPrivateBio     True if Privacy = 30
    static PRIVACY_LEVELS = new Map([
        [60, { title: "Privacy: Open", img: "./views/cc7/images/privacy_open.png" }],
        [50, { title: "Public", img: "./views/cc7/images/privacy_public.png" }],
        [40, { title: "Private with Public Bio and Tree", img: "./views/cc7/images/privacy_public-tree.png" }],
        [35, { title: "Private with Public Tree", img: "./views/cc7/images/privacy_privacy35.png" }],
        [30, { title: "Public Bio", img: "./views/cc7/images/privacy_public-bio.png" }],
        [20, { title: "Private", img: "./views/cc7/images/privacy_private.png" }],
        [10, { title: "Unlisted", img: "./views/cc7/images/privacy_unlisted.png" }],
        ["?", { title: "Unknown", img: "./views/cc7/images/question-mark-circle-outline-icon.png" }],
    ]);

    static RESEARCH_STATUS = new Map([
        [0, { title: "No Research Status", class: "" }],
        [10, { title: "Unfinished", class: "cc7-icon--rs-unfinished" }],
        [20, { title: "Help Requested", class: "cc7-icon--rs-help" }],
        [30, { title: "Sources to Review", class: "cc7-icon--rs-sources" }],
        [40, { title: "Silver Standard", class: "cc7-icon--rs-silver" }],
        [50, { title: "Gold Standard Candidate", class: "cc7-icon--rs-gold" }],
        [60, { title: "Gold Standard; Genealogically Complete and Peer Reviewed", class: "cc7-icon--rs-complete" }],
    ]);

    static async addPeopleTable() {
        $("#savePeople").show();
        // Set root person if it is not already set
        if (window.rootPerson) {
            if (window.rootPerson?.Name != Utils.getTreeAppWtId()) {
                window.rootPerson = false;
            }
        }
        let rootPerson = window.people.get(window.rootId) || window.rootPerson;
        if (!rootPerson) {
            const rslt = await WikiTreeAPI.postToAPI({
                appId: Settings.APP_ID,
                action: "getPerson",
                key: window.rootId,
                fields: CC7.GET_PEOPLE_FIELDS,
            });
            rootPerson = rslt[0].person;
        }
        window.rootPerson = rootPerson;

        const rootFirstName =
            rootPerson?.FirstName || rootPerson?.BirthNamePrivate || rootPerson?.Name || window.rootId; // Get first name of root person
        const sortTitle = "title='Click to sort'";
        const bioCheck = Settings.current["biocheck_options_biocheckOn"];

        let idsAndStatus = await CC7Notes.getIdsAndStatus();
        const idsWithNotes = new Map(idsAndStatus);
        idsAndStatus = null;

        const aTable = $(
            `<table id='peopleTable' class='cc7ViewTab subsetable peopleTable'>` +
                `<caption></caption>` +
                "<thead><tr>" +
                "<th title='Privacy'>Priv</th>" +
                "<th></th><th></th>" +
                `<th id='research' title="Research Status and Notes">RS</th>` +
                `<th id='degree' title="Distance (Degree). Click to sort." style="text-align: center;">°</th>` +
                `<th id="relation" title="Relation between ${rootFirstName} and each person">Relation</th>` +
                "<th id='parent' title='Parents. Click to sort.' data-order='desc'>Par.</th>" +
                "<th id='sibling' title='Siblings. Click to sort.' data-order='desc'>Sib.</th>" +
                "<th id='spouse' title='Spouses. Click to sort.' data-order='desc'>Sp.</th>" +
                "<th id='child' title='Children. Click to sort.' data-order='desc'>Ch.</th>" +
                (bioCheck
                    ? "<th id='bioscore' title='Bio Check scores & issues. Click to sort.' data-order='desc'>BCS</th>"
                    : "") +
                `<th data-order='' id='firstname' ${sortTitle}>Given Name(s)</th>` +
                `<th data-order='' id='lnab' ${sortTitle}>Last Name at Birth</th>` +
                `<th data-order='' id='lnc' ${sortTitle}>Current Last Name</th>` +
                `<th data-order='' id='birthdate' ${sortTitle}>Birth Date</th>` +
                `<th data-order='' id="birthlocation" data-flow="f2b" >` +
                `<span class="sortColumn" ${sortTitle}>Birth Place</span>` +
                `<span class="reverseWords" style="cursor: pointer;" title="Click to reverse the location names"> ` +
                `<img src="${CC7Utils.imagePath(
                    "reverse.svg"
                )}" alt="Reverse Icon" width="20" height="20"></span></th>` +
                `<th data-order='' id='deathdate' ${sortTitle}>Death Date</th>` +
                `<th data-order='' id="deathlocation" data-flow="f2b" >` +
                `<span class="sortColumn" ${sortTitle}>Death Place</span>` +
                `<span class="reverseWords" style="cursor: pointer;" title="Click to reverse the location names"> ` +
                `<img src="${CC7Utils.imagePath(
                    "reverse.svg"
                )}" alt="Reverse Icon" width="20" height="20"></span></th>` +
                "<th id='age-at-death' title='Age at Death. Click to sort.'  data-order='desc'>Age</th>" +
                `<th data-order='' id='manager' ${sortTitle}>Manager</th>` +
                `<th id='created' ${sortTitle} data-order='asc'>Created</th>` +
                `<th id='touched' ${sortTitle} data-order='asc'>Modified</th>` +
                "</tr></thead><tbody></tbody></table>"
        );

        if ($(".peopleTable").length) {
            $(".peopleTable").eq(0).replaceWith(aTable);
        } else {
            aTable.appendTo($("#cc7Container"));
        }

        PeopleTable.addWideTableButton();

        if ($("#hierarchyViewButton").length == 0) {
            $("#wideTableButton").before(
                $(
                    // Note: the values of the #cc7Subset selector must be unique in their first 3 letter
                    // since those are used in the exported file name when the user export a filtered set
                    "<select id='cc7Subset' title='Select which profiles should be displayed'>" +
                        "<option value='all' selected>Everyone</option>" +
                        "<optgroup label='Ancestors'></optgroup>" +
                        "<option value='ancestors'   title='All ancestors, following all known biological and adoptive parent relationships'>Anc: All</option>" +
                        "<option value='sbancestors' title='Biological ancestors only'>Anc: Biological (strict)</option>" +
                        "<option value='ebancestors' title='Biological ancestors including all biological and adoptive ancestors of those people'>Anc: Biological (extended)</option>" +
                        "<option value='oaancestors' title='Only ancestors who were themselves adopted'>Anc: Adopted</option>" +
                        "<option value='apancestors'  title='All ancestors, but when adoptive parents exist, exclude the corresponding biological parent paths'>Anc: Adoptive preferred</option>" +
                        "<option value='saancestors' title='All ancestors (including the root if relevant) who were themselves adopted, including only their adoptive ancestors, if any'>Anc: Adoptive (strict)</option>" +
                        "<option value='eaancestors' title='All ancestors (including the root if relevant) who were themselves adopted, including all biological and adoptive ancestors of those people'>Anc: Adoptive (extended)</option>" +
                        "</optgroup>" +
                        "<optgroup label='Descendants'></optgroup>" +
                        "<option value='descendants' title='All descendants, biological and adopted'>Desc: All</option>" +
                        "<option value='bdescendants' title='Biological descendants only'>Desc: Biological</option>" +
                        "<option value='oadescendants' title='Only descendants who were themselves adopted'>Desc: Adopted (strict)</option>" +
                        "<option value='eadescendants' title='All descendants who were themselves adopted, including all biological and adoptive descendants of those people'>Desc: Adopted (extended)</option>" +
                        "</optgroup>" +
                        "<optgroup label='Other'></optgroup>" +
                        "<option value='blood' title='Blood relatives only'>Blood Relatives</option>" +
                        '<option value="above" title="Anyone that can be reached by first following a parent link">All "Above"</option>' +
                        '<option value="below" title="Anyone that can be reached by first following a non-parent link">All "Below"</option>' +
                        '<option value="missing-links" title="People that may be missing family members" link">Missing Family</option>' +
                        '<option value="complete" ' +
                        'title="People with birth and death dates and places, both parents, No (More) Spouses box checked, and No (More) Children box checked">' +
                        "Complete</option>" +
                        "</optgroup>" +
                        "</select>" +
                        "<select id='cc7Gender' title='Which gender profiles should be considered'>" +
                        "<option value='all' selected>All</option>" +
                        "<option value='Male' title='Males only'>M</option>" +
                        "<option value='Female' title='Females only'>F</option>" +
                        "<option value='No Gender' title='No gender specified only'>N</option>" +
                        "</select>" +
                        "<button class='btn btn-secondary btn-sm viewButton' id='hierarchyViewButton'>Hierarchy</button>" +
                        "<button class='btn btn-secondary btn-sm viewButton' id='listViewButton'>List</button>" +
                        "<button class='btn btn-secondary btn-sm viewButton active' id='tableViewButton'>Table</button>" +
                        "<button class='btn btn-secondary btn-sm viewButton' id='statsViewButton'>Stats</button>" +
                        "<button class='btn btn-secondary btn-sm viewButton' id='missingLinksViewButton'>Missing Links</button>" +
                        "<button class='btn btn-secondary btn-sm viewButton' id='circlesViewButton'>Circles</button>"
                )
            );
        }
        PeopleTable.applyViewParameters(CC7.URL_PARAMS);
        if ($(`#${CC7Utils.CC7_CONTAINER_ID}`).hasClass("degreeView")) {
            disableSubsetOptions([
                "ancestors",
                "sbancestors",
                "ebancestors",
                "oaancestors",
                "apancestors",
                "saancestors",
                "eaancestors",
                "descendants",
                "bdescendants",
                "oadescendants",
                "eadescendants",
                "blood",
                "above",
                "below",
            ]);
        } else {
            // Disable subset options that are not available based on the data we have
            // console.log("window.cc7Breakdown", window.cc7Breakdown);
            const disabledOptions = [];
            if (!window.cc7Breakdown.adoptiveAncestors) {
                // if there are no adoptive ancestors, all ancestors, extended bio ancestors, and strict bio ancestors
                // are all the same, so we only allow all ancestors
                disabledOptions.push(
                    "sbancestors",
                    "ebancestors",
                    "oaancestors",
                    "apancestors",
                    "saancestors",
                    "eaancestors"
                );
                if (!window.cc7Breakdown.bioAncestors) {
                    // No adoptive nor bio ancestors means we can show no ancestors
                    disabledOptions.push("ancestors");
                }
            } else if (!window.cc7Breakdown.adoptedAncestors) {
                // If no ancestor was adopted, disable the Adopted ancestors item
                disabledOptions.push("oaancestors");
            }
            if (!window.cc7Breakdown.adoptedInDescendants) {
                // If there are no adopted in decendants, bio descendants are the same as all descendants.
                disabledOptions.push("bdescendants");

                // However, if there are bio descendants that were adopted out, we still want the adopted
                // descendants options
                if (!window.cc7Breakdown.adoptedOutDescendants) disabledOptions.push("oadescendants", "eadescendants");

                // No adoptive nor bio descendants means there are no decendants
                if (!window.cc7Breakdown.bioDescendants) disabledOptions.push("descendants");
            }

            // console.log("People breakdown", window.cc7Breakdown);
            // console.log(
            //     "disabledOptions",
            //     disabledOptions,
            //     disabledOptions.map((value) => $(`#cc7Subset option[value="${value}"]`).text())
            // );
            dimSubsetOptions(disabledOptions);
        }
        function dimSubsetOptions(optionValues) {
            const $select = $("#cc7Subset");

            $select.find("option").removeClass("subset-disabled").prop("disabled", false);

            optionValues.forEach((value) => {
                $select.find(`option[value="${value}"]`).addClass("subset-disabled");
            });

            $select.trigger("change.select2");
        }
        function disableSubsetOptions(optionValues) {
            const $select = $("#cc7Subset");
            const currentValue = $select.val();

            $select.find("option").removeClass("subset-disabled").prop("disabled", false);

            optionValues.forEach((value) => {
                $select.find(`option[value="${value}"]`).prop("disabled", true);
            });

            if (optionValues.includes(currentValue)) {
                $select.val("all");
                $select.trigger("change.select2");
                CC7.updateURL();
            }
        }

        const subset = $("#cc7Subset").val() || "all";
        const genderFilter = $("#cc7Gender").val() || "all";
        aTable.addClass([subset, CC7Utils.genderClass(genderFilter)]);
        aTable.find("caption").html(CC7Utils.tableCaption());

        let complete = 0;
        let totalPeople = 0;
        function sortIdsByDegreeAndBirthDate(keys) {
            const collator = new Intl.Collator();
            return [...keys]
                .map((k) => {
                    const mPerson = window.people.get(k);
                    const degree = +mPerson.Meta.Degrees;
                    // if we got a profile without a degree (i.e. -1, we got that at some point with private profiles)
                    // then sort them last
                    return [+k, degree < 0 ? 100 : degree, mPerson.adjustedBirth];
                })
                .sort((a, b) => {
                    if (a[1] == b[1]) {
                        return collator.compare(a[2].date, b[2].date);
                    } else {
                        return a[1] - b[1];
                    }
                });
        }

        for (let [id, , adjustedBirth] of sortIdsByDegreeAndBirthDate(window.people.keys())) {
            totalPeople++;
            const mPerson = window.people.get(id);
            if (mPerson.Hide) continue;

            const completeCondition = CC7Utils.isProfileComplete(mPerson);
            if (completeCondition) {
                complete++;
            }
            // Ignore profiles not in the selected subset
            if (!CC7Utils.profileIsInSubset(mPerson, subset, genderFilter)) continue;

            const ajustedDeath = mPerson.adjustedDeath;
            let birthLocation = mPerson.BirthLocation;
            let birthLocationReversed = "";
            if (birthLocation == null || typeof birthLocation == "undefined") {
                birthLocation = "";
            } else {
                const bLocation2ways = PeopleTable.location2ways(birthLocation);
                birthLocation = bLocation2ways[0];
                birthLocationReversed = bLocation2ways[1];
            }
            let deathLocation = mPerson.DeathLocation;
            let deathLocationReversed = "";
            if (deathLocation == null || typeof deathLocation == "undefined") {
                deathLocation = "";
            } else {
                const dLocation2ways = PeopleTable.location2ways(deathLocation);
                deathLocation = dLocation2ways[0];
                deathLocationReversed = dLocation2ways[1];
            }

            const privacyLevel = +mPerson.Privacy || "?";
            const privacyDetail = PeopleTable.PRIVACY_LEVELS.get(privacyLevel);
            let privacyImg = null;
            let privacyTitle = "";
            let dPrivacy = "";
            if (privacyDetail) {
                privacyTitle = privacyDetail.title;
                privacyImg = privacyDetail.img;
                dPrivacy = "data-cc7privacy='" + privacyLevel + "'";
            }

            let firstName = mPerson.FirstName;
            if (mPerson.MiddleName) {
                firstName = mPerson.FirstName + " " + mPerson.MiddleName;
            }

            if (!mPerson.FirstName && mPerson.RealName) {
                firstName = mPerson.RealName;
            }

            const dBirthDate = adjustedBirth.date.replaceAll("-", "");
            const dDeathDate = ajustedDeath.date.replaceAll("-", "");

            if (firstName == undefined) {
                firstName = "Private";
                mPerson.LastNameCurrent = "";
                if (mPerson.Name && mPerson.Name.includes("-") && mPerson.Name.match(/Private/) == null) {
                    mPerson.LastNameAtBirth = mPerson.Name.split("-")[0];
                } else {
                    mPerson.LastNameAtBirth = "Private";
                }
            }

            const oLink = CC7Utils.optionalAdoptedProfileLink(mPerson, mPerson.Name, firstName);
            let managerLink;
            let dManager;
            if (typeof mPerson.Manager != "undefined" && mPerson.Manager == 0) {
                // Trial and error showed this means it is orphaned
                managerLink = "Orphaned";
                dManager = managerLink;
            } else if (mPerson.Managers && mPerson.Managers.length > 0) {
                // If the current user is a manager, show them, else grab the first manager in the list
                const watcher = window.WTUser.name;
                const mgrWtId = watcher
                    ? mPerson.Managers.find((m) => m.Name == watcher)?.Name || mPerson.Managers[0]?.Name
                    : mPerson.Managers[0]?.Name;
                dManager = CC7Utils.htmlEntities(mgrWtId);
                managerLink = CC7Utils.profileLink(mgrWtId, dManager);
            } else if (mPerson.Manager) {
                // We have a number, so we might as well use it
                dManager = mPerson.Manager;
                managerLink = CC7Utils.profileLink(dManager, dManager);
            } else {
                managerLink = "Unknown";
                dManager = managerLink;
            }

            let researchCell = "";
            let degreeCell = "";
            let relationCell = "";
            let touched = "";
            let created = "";
            let dDegree = "";
            let dRelation = "";
            let dBioScore = "";
            let dTouched = "";
            let dCreated = "";
            let ageAtDeathCell = "";
            let dAgeAtDeath = "";
            let diedYoung = false;
            let diedVeryYoung = false;
            let diedYoungIcon = "";
            let diedYoungTitle = "";

            let relNums = {
                Parent_data: "",
                Sibling_data: "",
                Spouse_data: "",
                Child_data: "",
                Parent_cell: "",
                Sibling_cell: "",
                Spouse_cell: "",
                Child_cell: "",
            };

            if ($("#cc7Container").length) {
                const hasNote = idsWithNotes.has(mPerson.Id);
                const researchStatus = mPerson.ResearchStatus || 0;
                const rsDetail = PeopleTable.RESEARCH_STATUS.get(researchStatus) || {
                    title: researchStatus,
                    class: "",
                };
                let status = hasNote ? idsWithNotes.get(mPerson.Id) : "";
                if (status != "") status = " " + status;
                const titleStatus = status == "" ? ". " : `, Note status:${status}. `;

                researchCell = `<td class="research${hasNote ? " hasNote" : ""}${status}" data-rs="${
                    researchStatus
                }" title="Research Status: ${
                    rsDetail.title.startsWith("No Research") ? "None" : rsDetail.title
                }${titleStatus} Click to add/edit Notes."><span class="${rsDetail.class} icon--inline"></span></td>`;

                degreeCell = `<td class="degree" title="Degree">${mPerson.Meta.Degrees}°</td>`;
                relationCell = `<td class='relation' title="${mPerson.Relationship?.full || ""}">${
                    mPerson.Relationship?.abbr || ""
                }</td>`;
                dDegree = `data-degree="${mPerson.Meta.Degrees}"`;
                dRelation = `data-relation="${mPerson.Relationship?.abbr || ""}"`;
                dBioScore = bioCheck ? ` data-bioscore="${mPerson.bioScore || ""}"` : "";

                if (mPerson.Created) {
                    created =
                        "<td class='created aDate'>" +
                        mPerson.Created.replace(/([0-9]{4})([0-9]{2})([0-9]{2}).*/, "$1-$2-$3") +
                        "</td>";
                    dCreated = `data-created="${mPerson.Created}"`;
                } else {
                    created = "<td class='created aDate'></td>";
                }

                const atDeath = Utils.ageAtDeath(mPerson);
                if (atDeath.age != "") {
                    if (atDeath.age < 5) {
                        diedYoung = true;
                        diedVeryYoung = true;
                        diedYoungIcon = Settings.current["icons_options_veryYoung"];
                        diedYoungTitle = "Died before age 5";
                    } else if (atDeath.age < 16) {
                        diedYoung = true;
                        diedYoungIcon = Settings.current["icons_options_young"];
                        diedYoungTitle = "Died before age 16";
                    }
                }
                ageAtDeathCell = "<td class='age-at-death'>" + atDeath.annotatedAge + "</td>";
                dAgeAtDeath = "data-age-at-death='" + Utils.ageForSort(atDeath) + "'";

                if (mPerson.Touched) {
                    touched =
                        "<td class='touched aDate'>" +
                        PeopleTable.changesLink(
                            mPerson.Name,
                            mPerson.Touched.replace(/([0-9]{4})([0-9]{2})([0-9]{2}).*/, "$1-$2-$3")
                        ) +
                        "</td>";
                    dTouched = "data-touched='" + mPerson.Touched + "'";
                } else {
                    touched = "<td class='touched aDate'></td>";
                    dTouched = "data-touched=''";
                }

                relNums = {};
                const rArr = ["Sibling", "Spouse", "Child"];
                rArr.forEach(function (aR) {
                    let cellClass = "class='number'";
                    // For spouse count we check the Spouses arrays since it contains everyone, not just
                    // those present in the returned data
                    const realAr = aR == "Spouse" ? "Spouses" : aR;
                    if (mPerson[realAr].length) {
                        relNums[aR] = mPerson[realAr].length;
                    } else {
                        relNums[aR] = "";
                    }
                    relNums[aR + "_data"] = "data-" + aR + "='" + relNums[aR] + "'";
                    let word = aR + "s";
                    if (aR == "Child") {
                        word = "Children";
                        if (diedYoung && relNums[aR] == "") {
                            const imgClass = diedVeryYoung ? "diedVeryYoungImg" : "diedYoungImg";
                            relNums[aR] = `<img class="${imgClass}" src="${CC7Utils.imagePath(diedYoungIcon)}" />`;
                            cellClass = "class='number diedYoung'";
                            word = diedYoungTitle;
                        } else if (mPerson.NoChildren == 1) {
                            cellClass = "class='none number'";
                        }
                    } else if (
                        aR == "Sibling" &&
                        mPerson.Parent.length == 2 &&
                        mPerson.Parent[0].NoChildren &&
                        mPerson.Parent[0].NoChildren
                    ) {
                        cellClass = "class='none number'";
                    }
                    if (aR == "Spouse") {
                        if (mPerson.DataStatus?.Spouse == "blank" || (diedYoung && relNums[aR] == "")) {
                            cellClass = "class='none number'";
                        }
                    }
                    relNums[aR + "_cell"] = "<td " + cellClass + " title='" + word + "'>" + relNums[aR] + "</td>";
                });

                if (!mPerson.Father && !mPerson.Mother) {
                    relNums["Parent"] = 0;
                    relNums["Parent_data"] = "data-Parent='0'";
                    relNums["Parent_cell"] = "<td class='noParents number' title='Missing parents'>0</td>";
                } else if (!mPerson.Father) {
                    relNums["Parent"] = 1;
                    relNums["Parent_data"] = "data-Parent='1'";
                    relNums["Parent_cell"] = "<td class='noFather number' title='Missing father'>1</td>";
                } else if (!mPerson.Mother) {
                    relNums["Parent"] = 1;
                    relNums["Parent_data"] = "data-Parent='1'";
                    relNums["Parent_cell"] = "<td class='noMother number' title='Missing mother'>1</td>";
                } else {
                    relNums["Parent"] = 2;
                    relNums["Parent_data"] = "data-Parent='2'";
                    relNums["Parent_cell"] = "<td class='number' title='Parents'>2</td>";
                }
            }

            const gender = CC7Utils.genderOf(mPerson);
            const aLine = $(
                "<tr " +
                    dPrivacy +
                    " " +
                    dDegree +
                    " " +
                    dRelation +
                    " " +
                    dAgeAtDeath +
                    " " +
                    dTouched +
                    " " +
                    dCreated +
                    " " +
                    relNums["Parent_data"] +
                    " " +
                    relNums["Sibling_data"] +
                    " " +
                    relNums["Spouse_data"] +
                    " " +
                    relNums["Child_data"] +
                    dBioScore +
                    " data-id='" +
                    mPerson.Id +
                    "' data-name='" +
                    CC7Utils.htmlEntities(mPerson.Name) +
                    "' data-firstname='" +
                    CC7Utils.htmlEntities(firstName) +
                    "' data-lnab='" +
                    CC7Utils.htmlEntities(mPerson.LastNameAtBirth) +
                    "'  data-lnc='" +
                    CC7Utils.htmlEntities(mPerson.LastNameCurrent) +
                    "' data-birthdate='" +
                    dBirthDate +
                    "' data-deathdate='" +
                    dDeathDate +
                    "' data-birthlocation='" +
                    CC7Utils.htmlEntities(birthLocation) +
                    "' data-birthlocation-reversed='" +
                    CC7Utils.htmlEntities(birthLocationReversed) +
                    "' data-deathlocation='" +
                    CC7Utils.htmlEntities(deathLocation) +
                    "' data-deathlocation-reversed='" +
                    CC7Utils.htmlEntities(deathLocationReversed) +
                    "' data-manager='" +
                    dManager +
                    "' class='" +
                    gender +
                    "'>" +
                    //
                    // Start of column elements (td-s)
                    //
                    "<td class='cc7privacy'>" +
                    (privacyImg
                        ? "<img class='privacyImage' src='" + privacyImg + "' title='" + privacyTitle + "'>"
                        : "<span title='Unknown'>?</span>") +
                    `</td><td><img class='familyHome' src='./views/cc7/images/Home_icon.png' title="Click to see ${firstName}'s family sheet"></td>` +
                    `<td><img class='timelineButton' src='./views/cc7/images/timeline.png' title="Click to see a timeline for ${firstName}"></td>` +
                    researchCell +
                    degreeCell +
                    relationCell +
                    relNums["Parent_cell"] +
                    relNums["Sibling_cell"] +
                    relNums["Spouse_cell"] +
                    relNums["Child_cell"] +
                    (bioCheck
                        ? `<td ${
                              mPerson.hasBioIssues
                                  ? Settings.mustHighlight(mPerson.bioCheckReport)
                                      ? "class='bioScore number bioIssue' title='Click to see Bio Check Report'"
                                      : "class='bioScore number bioIssue2' title='Click to see Bio Check Report'"
                                  : "class='bioScore number'"
                          }>${mPerson.bioScore || ""}</td>`
                        : "") +
                    "<td class='connectionsName' >" +
                    oLink +
                    "</td><td class='lnab'>" +
                    (mPerson.LastNameAtBirth.startsWith("Private")
                        ? mPerson.LastNameAtBirth
                        : "<a target='_blank' href='https://www.wikitree.com/index.php?title=Special:Surname&order=name&layout=table&s=" +
                          CC7Utils.htmlEntities(mPerson.LastNameAtBirth) +
                          "'>" +
                          mPerson.LastNameAtBirth +
                          "</a>") +
                    "</td><td class='lnc'><a target='_blank' href='https://www.wikitree.com/index.php?title=Special:Surname&order=name&layout=table&s=" +
                    CC7Utils.htmlEntities(mPerson.LastNameCurrent) +
                    "'>" +
                    mPerson.LastNameCurrent +
                    "</a></td><td class='aDate birthdate'>" +
                    adjustedBirth.display +
                    "</td><td class='location birthlocation'>" +
                    CC7Utils.htmlEntities(birthLocation) +
                    "</td><td  class='aDate deathdate'>" +
                    ajustedDeath.display +
                    "</td><td class='location deathlocation'>" +
                    CC7Utils.htmlEntities(deathLocation) +
                    "</td>" +
                    ageAtDeathCell +
                    "<td class='managerCell'>" +
                    managerLink +
                    "</td>" +
                    created +
                    touched +
                    "</tr>"
            );

            aTable.find("tbody").append(aLine);
        }

        const completeSpan = $("#completeSpan");
        const ancReport = $("#ancReport");
        const completePct = Math.round((complete / totalPeople) * 100);
        const completeText =
            `<span id="completeSpan" ` +
            `title="Complete profiles are those with birth and death dates and places, both parents, No (More) Spouses box checked, and No (More) Children box checked.">` +
            ` Out of a total of ${totalPeople} profiles retrieved, ${complete} (${completePct}%) ${complete == 1 ? "is" : "are"} complete.</span>`;
        if (completeSpan.length == 0) {
            ancReport.append(completeText);
        } else {
            completeSpan.replaceWith(completeText);
        }

        if (Utils.getCookie("w_wideTable") == "0") {
            CC7Utils.setOverflow("visible");
        } else {
            CC7Utils.setOverflow("auto");
        }

        $("#cc7Container")
            .off("click", "img.privacyImage, .bioIssue")
            .on("click", "img.privacyImage, .bioIssue", function (event) {
                event.stopImmediatePropagation();
                const id = $(this).closest("tr").attr("data-id");
                const p = window.people.get(+id);
                if (event.altKey) {
                    // Provide a way to examine the data record of a specific person
                    console.log(`${p.Name}, ${p.BirthNamePrivate}`, p);
                } else if (p.hasBioIssues) {
                    PeopleTable.showBioCheckReport($(this));
                }
            });

        $("#cc7Container")
            .off("click", "img.familyHome")
            .on("click", "img.familyHome", function (event) {
                PeopleTable.showFamilySheet(event, $(this));
            });

        // Hovering over a name shows the person popup (the one used by the Fan Chart and the Circles view).
        // Clicking the name still opens the profile.
        window.personPopup?.enableHoverPopup({
            container: "#cc7Container",
            selector: "td.connectionsName",
            getPerson: (el) => window.people.get(+$(el).closest("tr").attr("data-id")),
            showPopup: (person) => CirclesView.showPersonPopup(person),
        });

        $("#cc7Container")
            .off("click", "img.timelineButton")
            .on("click", "img.timelineButton", function () {
                PeopleTable.showTimeline($(this));
            });

        $("#cc7Container")
            .off("click", "td.research")
            .on("click", "td.research", function (event) {
                CC7Notes.processNoteCellClick($(this));
            });

        $("#cc7Container")
            .off("click", ".deleteNoteBtn")
            .on("click", ".deleteNoteBtn", function (event) {
                CC7Notes.deleteNote($(this));
            });

        $("#cc7Container")
            .off("click", ".cancelNoteBtn")
            .on("click", ".cancelNoteBtn", function (event) {
                CC7Notes.cancelNote($(this));
            });

        $("#cc7Container")
            .off("click", "th[id]")
            .on("click", "th[id]", function () {
                const el = $(this);
                const id = el.attr("id");
                if (id !== "birthlocation" && id !== "deathlocation") {
                    PeopleTable.sortByThis(el);
                }
            });
        $("#cc7Container")
            .off("click", "th span.sortColumn")
            .on("click", "th span.sortColumn", function () {
                var el = $(this).closest("th");
                PeopleTable.sortByThis(el);
            });

        $("#cc7Container")
            .off("click", "th span.reverseWords")
            .on("click", "th span.reverseWords", function () {
                PeopleTable.reverseWordOrder($(this));
            });

        $("#cc7Subset, #cc7Gender")
            // Preserve Select2's own change.select2 handler, which keeps its rendered selection in sync.
            .off("change.cc7")
            .on("change.cc7", function () {
                if ($("#cc7Subset").val() == "missing-links") {
                    PeopleTable.showMissingLinksCheckboxes();
                } else {
                    $("#mlButtons").hide();
                }
                CC7.updateURL();
                switch (PeopleTable.ACTIVE_VIEW) {
                    case CC7.VIEWS.TABLE:
                        drawPeopleTable();
                        break;
                    case CC7.VIEWS.LIST:
                        LanceView.build();
                        break;
                    case CC7.VIEWS.STATS:
                        StatsView.build(CC7.URL_PARAMS.gender);
                        break;
                    case CC7.VIEWS.MISSING_LINKS:
                        drawMissingLinksTable();
                        break;
                    case CC7.VIEWS.HIERARCHY:
                    case CC7.VIEWS.CIRCLES:
                    default:
                }
                CC7.updateURL();
            });

        // Initialise Select2 after CC7's change handler so its internal change.select2 handler is retained.
        if (!$("#cc7Subset").data("select2")) {
            $("#cc7Subset").select2({
                width: "resolve",
                dropdownParent: $("#tableButtons"),
                minimumResultsForSearch: Infinity,
                dropdownAutoWidth: true,
                templateResult: function (option) {
                    const $result = $("<span>").text(option.text);
                    if ($(option.element).hasClass("subset-disabled")) {
                        $result.css("opacity", "0.5");
                    }
                    return $result;
                },
            });
        }

        function drawPeopleTable() {
            PeopleTable.addPeopleTable();
        }

        async function drawMissingLinksTable() {
            // We have to redraw every time here because this might be called as result of the user changing the filter
            if ($("#missingLinksTable").length > 0) {
                $("#missingLinksTable").remove();
            }
            await MissingLinksView.buildView();

            // determine how many people are missing relationships and show it on the page
            const missingLinksCount = $(`#missingLinksTable tbody tr`).length;
            const html = `<p id="ml-count"><strong>Missing Links: </strong>Displaying ${missingLinksCount} people within ${
                window.cc7Degree
            } degrees of ${wtViewRegistry.getCurrentWtId()} who may be missing family members.
                <span style="background-color: rgba(255, 0, 0, 0.1); padding: 3px;">Red</span> means family members are missing.
                <span style="background-color: rgba(255, 255, 0, 0.1); padding: 3px;">Yellow</span> means there are spouses or
                children but the "no more spouses" or "no more children" checkbox is not selected.</p>`;

            if ($("#ml-count").length === 0) {
                $("#tableButtons").before(html);
            } else {
                $("#ml-count").html(html);
            }
            $("#missingLinksTable").show().addClass("active");
        }

        $("#listViewButton")
            .off("click")
            .on("click", function () {
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                PeopleTable.resetHeader();
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.LIST;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                const $lanceTable = $("#lanceTable");

                if (
                    $lanceTable.length &&
                    $lanceTable.hasClass($("#cc7Subset").val()) &&
                    $lanceTable.hasClass(CC7Utils.genderClass($("#cc7Gender").val()))
                ) {
                    // We don't have to re-draw the table
                    $lanceTable.show().addClass("active");
                    $("#wideTableButton").hide();
                } else {
                    LanceView.build();
                }
                $("#cc7Subset option")
                    .filter("[value='missing-links'], [value='complete']")
                    .prop("disabled", false)
                    .trigger("change.select2");
                $("#cc7Subset").show();
                if ($("#cc7Subset").val() == "missing-links") {
                    PeopleTable.showMissingLinksCheckboxes();
                }
                CC7.updateURL();
            });
        $("#hierarchyViewButton")
            .off("click")
            .on("click", function () {
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                if (!window.people.get(window.rootId)) {
                    // We don't have a root, so we can't do anything
                    return;
                }
                PeopleTable.resetHeader();
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.HIERARCHY;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                if ($("#hierarchyView").length == 0) {
                    Utils.showShakingTree(CC7Utils.CC7_CONTAINER_ID, function () {
                        // We only call HierarchyView.buildView after a timeout in order to give the shaking tree
                        // animation a change to complete first
                        setTimeout(() => HierarchyView.buildView(), 10);
                    });
                    $("#wideTableButton").hide();
                } else {
                    $("#hierarchyView").show().addClass("active");
                }
                $("#cc7Subset").hide();
                $("#cc7Gender").hide();
                $("#mlButtons").hide();
                CC7.updateURL();
            });
        $("#tableViewButton")
            .off("click")
            .on("click", function () {
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                PeopleTable.resetHeader();
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.TABLE;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                $("#cc7Subset option")
                    .filter("[value='missing-links'], [value='complete']")
                    .prop("disabled", false)
                    .trigger("change.select2");
                $("#cc7Subset").show();
                $("#cc7Gender").show();
                const $peopleTable = $("#peopleTable");
                if (
                    $peopleTable.hasClass($("#cc7Subset").val()) &&
                    $peopleTable.hasClass(CC7Utils.genderClass($("#cc7Gender").val()))
                ) {
                    // We don't have to re-draw the table
                    $("#peopleTable").show().addClass("active");
                    $("#wideTableButton").show();
                } else {
                    drawPeopleTable();
                }
                if ($("#cc7Subset").val() == "missing-links") {
                    PeopleTable.showMissingLinksCheckboxes();
                }
                CC7.updateURL();
            });
        $("#statsViewButton")
            .off("click")
            .on("click", function () {
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                PeopleTable.resetHeader();
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.STATS;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                $("#cc7Subset").show();
                $("#cc7Gender").show();
                // Remember the previous cc7Subset value if it's not what we want
                const subset = $("#cc7Subset").val();
                if (subset == "missing-links" || subset == "complete") {
                    // We don't allow missing-links or complete in the stats view, but we want
                    // to return to them when we switch back to another view
                    PeopleTable.PREVIOUS_SUBSET = subset;
                }
                const $statsView = $("#statsView");
                if (
                    $statsView.hasClass($("#cc7Subset").val()) &&
                    $statsView.hasClass(CC7Utils.genderClass($("#cc7Gender").val()))
                ) {
                    // We don't have to re-draw the table
                    $("#cc7Subset option")
                        .filter("[value='missing-links'], [value='complete']")
                        .prop("disabled", true)
                        .trigger("change.select2");
                    $("#statsView").show().addClass("active");
                    $("#wideTableButton").show();
                } else {
                    StatsView.build(CC7.URL_PARAMS.gender);
                }
                CC7.updateURL();
            });

        $("#missingLinksViewButton")
            .off("click")
            .on("click", function () {
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.MISSING_LINKS;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                // Remember the previous cc7Subset value if it's not what we want
                const subset = $("#cc7Subset").val();
                if (subset != "missing-links") {
                    PeopleTable.PREVIOUS_SUBSET = subset;
                    PeopleTable.setSubsetTo("missing-links");
                }
                // switch to missing links checkboxes
                PeopleTable.showMissingLinksCheckboxes();
                drawMissingLinksTable();

                // hide top menu stuff
                $("#degreesTable").hide();
                $("#wideTableButton").hide();
                $("#savePeople").hide();
                $("#loadButton").hide();
                $("#cc7csv").hide();
                $("#cc7excel").hide();
                $("#getExtraDegrees").hide();
                $("#getDegreeButton").hide();
                $("#cc7Subset").hide();
                $("#cc7Gender").hide();
                $("#ancReport").hide();
                $("label[for='getExtraDegrees']").hide();
                wtViewRegistry.hideInfoPanel();
                CC7.updateURL();
            });
        $("#circlesViewButton")
            .off("click", function () {
                // console.log("CLICK OFF - Circles View btn");
            })
            .on("click", function () {
                // console.log("CLICK ON the CIRCLES VIEW BUTTON !!!!");
                if ($(this).hasClass("active")) return; // Don't do anything if already active
                PeopleTable.ACTIVE_VIEW = CC7.VIEWS.CIRCLES;
                $(".cc7ViewTab").removeClass("active").hide();
                $(".viewButton").removeClass("active");
                $(this).addClass("active");

                $("#wideTableButton").hide();
                $("#cc7Subset").hide();
                $("#cc7Gender").hide();
                $("#mlButtons").hide();
                $("#ml-links").hide();
                $("#ml-count").hide();
                $("#ancReport").hide();
                $("#savePeople").show();
                $("#loadButton").show();
                $("#cc7csv").show();
                $("#cc7excel").show();
                $("#getDegreeButton").show();
                $("#degreesTable").show();

                if ($("#circlesDisplay").length > 0) {
                    // We don't have to re-draw the table
                    $("#circlesDisplay").show().addClass("active");
                    CirclesView.updateView();
                } else {
                    CirclesView.buildView();
                }

                CC7.updateURL();
            });

        if (!window.people.get(window.rootId)) {
            // We don't have a root, so disable the hierarchy view
            $("#hierarchyViewButton").prop("disabled", true);
        }
        Utils.hideShakingTree();

        PeopleTable.addFiltersToPeopleTable();
        aTable.css({
            "overflow-x": "auto",
            "width": "100%",
        });

        if ($("#cc7excel").length == 0) {
            $(
                '<button id="cc7excel" title="Export an Excel file." class="btn btn-secondary btn-sm ms-1" style="display: inline-block;">Excel</button>'
            ).insertAfter($("#loadButton"));
            $("#cc7excel")
                .off("click")
                .on("click", function () {
                    PeopleTable.cc7excelOut(PeopleTable.EXCEL);
                });
        }
        if ($("#cc7csv").length == 0) {
            $(
                '<button id="cc7csv" title="Export a CSV file." class="btn btn-secondary btn-sm ms-1" style="display: inline-block;">CSV</button>'
            ).insertAfter($("#loadButton"));
            $("#cc7csv")
                .off("click")
                .on("click", function () {
                    PeopleTable.cc7excelOut(PeopleTable.CSV);
                });
        }
        $("#lanceTable").removeClass("active");
        aTable.addClass("active");
        aTable.floatingScroll();
        PeopleTable.setupStickyHeader();

        // check the parameters to see which view should be shown
        $(document).ready(function () {
            switch (PeopleTable.ACTIVE_VIEW) {
                case CC7.VIEWS.MISSING_LINKS:
                    $("#missingLinksViewButton").trigger("click");
                    break;
                case CC7.VIEWS.STATS:
                    $("#statsViewButton").trigger("click");
                    break;
                case CC7.VIEWS.CIRCLES:
                    $("#circlesViewButton").trigger("click");
                    break;
                case CC7.VIEWS.HIERARCHY:
                    $("#hierarchyViewButton").trigger("click");
                    break;
                case CC7.VIEWS.LIST:
                    $("#listViewButton").trigger("click");
                    break;
                default:
                    // table view is already the default
                    break;
            }
        });
    }

    static location2ways(locationText) {
        const alSplit = locationText.split(",");
        const alSplit2 = alSplit.map((string) => string.trim());
        const s2b = alSplit2.join(", ");
        const b2s = alSplit2.reverse().join(", ");
        return [s2b, b2s];
    }

    static fillLocations(rows, colClass, order) {
        rows.each(function () {
            $(this)
                .find(`td.${colClass}`)
                .text($(this).attr(`data-${colClass}${order}`));
        });
        return rows;
    }

    static reverseWordOrder(el) {
        const th = el.closest("th");
        const flow = th.attr("data-flow");
        const newFlow = flow == "f2b" ? "b2f" : "f2b";
        th.attr("data-flow", newFlow);
        const col = th.attr("id");

        const aTable = $("#peopleTable");
        let rows = aTable.find("tbody tr");
        PeopleTable.fillLocations(rows, col, newFlow == "b2f" ? "-reversed" : "");
    }

    static sortByThis(el) {
        const collator = new Intl.Collator();
        const aTable = $("#peopleTable");

        let sortFieldName = el.attr("id");
        let rows = aTable.find("tbody tr");
        const locationSort = sortFieldName == "birthlocation" || sortFieldName == "deathlocation";
        // For location sorts, determine whether we sort on back-to-front or front-to-back names
        if (locationSort && el.attr("data-flow") == "b2f") sortFieldName = `${sortFieldName}-reversed`;
        // If the column wasn't sorted before, we sort it ascending, otherwise we flip the direction of sort
        if (locationSort || hasNaN(rows, sortFieldName)) {
            if (el.attr("data-order") == "asc") {
                // Sort descending
                rows.sort(function (a, b) {
                    return collator.compare($(b).data(sortFieldName), $(a).data(sortFieldName));
                });
                el.attr("data-order", "desc");
            } else {
                // Sort ascending
                rows.sort(function (a, b) {
                    return collator.compare($(a).data(sortFieldName), $(b).data(sortFieldName));
                });
                el.attr("data-order", "asc");
            }
        } else {
            // We're sorting only numeric values
            if (el.attr("data-order") == "asc") {
                // Sort descending
                rows.sort((a, b) => $(b).data(sortFieldName) - $(a).data(sortFieldName));
                el.attr("data-order", "desc");
            } else {
                // Sort ascending
                rows.sort((a, b) => $(a).data(sortFieldName) - $(b).data(sortFieldName));
                el.attr("data-order", "asc");
            }
        }
        // Rewrite the table rows in the new order
        aTable.find("tbody").append(rows);

        function hasNaN(rows, sorter) {
            let hasNaN = false;
            rows.each(function () {
                if (isNaN($(this).data(sorter))) {
                    hasNaN = true;
                    return false; // Stops further iteration
                }
            });
            return hasNaN;
        }
    }

    static stickyHeaderFrame = null;

    // Keep the table's header row visible while the page is scrolled.
    // CSS "position: sticky" can't be used here because #view-container has overflow: auto
    // (needed for the wide table), which stops the header from sticking to the page,
    // and because the page itself has a sticky tabs bar at the top that would cover it.
    static setupStickyHeader() {
        $(window)
            .off("scroll.cc7StickyHeader resize.cc7StickyHeader")
            .on("scroll.cc7StickyHeader resize.cc7StickyHeader", function () {
                if (PeopleTable.stickyHeaderFrame) return;
                PeopleTable.stickyHeaderFrame = requestAnimationFrame(function () {
                    PeopleTable.stickyHeaderFrame = null;
                    PeopleTable.updateStickyHeader();
                });
            });
        PeopleTable.updateStickyHeader();
    }

    // The bottom of any sticky/fixed bar at the top of the page (e.g. the WikiTree tabs bar)
    static stickyHeaderTopOffset() {
        let offset = 0;
        $(".tabs--wrapper, .jump--wrapper").each(function () {
            const position = getComputedStyle(this).position;
            if ((position == "sticky" || position == "fixed") && this.offsetHeight > 0) {
                offset = Math.max(offset, this.getBoundingClientRect().bottom);
            }
        });
        return offset;
    }

    static updateStickyHeader() {
        const table = document.getElementById("peopleTable");
        const thead = table?.tHead;
        if (!thead) return;

        const currentShift = +thead.dataset.stickyShift || 0;
        let shift = 0;
        if (table.offsetParent) {
            // The table is visible
            const theadRect = thead.getBoundingClientRect();
            const naturalTop = theadRect.top - currentShift;
            const tableBottom = table.getBoundingClientRect().bottom;
            shift = Math.max(0, PeopleTable.stickyHeaderTopOffset() - naturalTop);
            // Don't let the header move past the end of the table
            shift = Math.min(shift, Math.max(0, tableBottom - naturalTop - theadRect.height));
            shift = Math.round(shift);
        }
        if (shift != currentShift) {
            thead.style.transform = shift ? `translateY(${shift}px)` : "";
            thead.dataset.stickyShift = shift;
            thead.classList.toggle("stuck", shift > 0);
        }
    }

    static async addWideTableButton() {
        $("#wideTableButton").show();

        if ($("#wideTableButton").length == 0) {
            const pTable = $(".peopleTable");
            const wideTableButton = $(
                "<div id='tableButtons'><button class='btn btn-secondary btn-sm' id='wideTableButton'>Wide Table</button></div>"
            );
            wideTableButton.insertBefore(pTable);

            $("#wideTableButton")
                .off("click")
                .on("click", function (e) {
                    e.preventDefault();

                    const dTable = $(".peopleTable").eq(0);
                    if (Utils.getCookie("w_wideTable") == "1") {
                        // Display a normal table
                        Utils.setCookie("w_wideTable", 0, { expires: 365 });
                        CC7Utils.setOverflow("visible");
                        dTable.removeClass("wide");
                        $(this).text("Wide table");
                        $("#peopleTable").attr("title", "");
                        dTable.css({
                            position: "relative",
                            top: "0px",
                            left: "0px",
                        });
                        dTable.draggable("disable");
                    } else {
                        // Display a wide table
                        Utils.setCookie("w_wideTable", 1, { expires: 365 });
                        CC7Utils.setOverflow("auto");
                        $(this).text("Normal Table");
                        $("#peopleTable").attr("title", "Drag to scroll left or right");
                        dTable.addClass("wide");
                        dTable.find("th").each(function () {
                            $(this).data("width", $(this).css("width"));
                            $(this).css("width", "auto");
                        });
                        var isiPad = navigator.userAgent.match(/iPad/i) != null;
                        if (isiPad) {
                            if ($("#cc7Container").length) {
                                dTable.draggable({
                                    cursor: "grabbing",
                                });
                            }
                        } else {
                            if ($("#cc7Container").length) {
                                dTable.draggable({
                                    axis: "x",
                                    cursor: "grabbing",
                                });
                            }
                        }
                        dTable.draggable("enable");
                    }
                });
        }
        if (Utils.getCookie("w_wideTable") == "1") {
            Utils.setCookie("w_wideTable", 0, { expires: 365 });
            $("#wideTableButton").trigger("click");
        }
    }

    static changesLink(wtRef, text) {
        return wtRef.startsWith("Private")
            ? text
            : `<a target='_blank' href='https://www.wikitree.com/index.php?title=Special:NetworkFeed&who=${wtRef}'>${text}</a>`;
    }

    static showMissingLinksCheckboxes() {
        $("#mlButtons").show();
        if ($("#mlButtons").length == 0) {
            const mlButtons = $(
                "<div id=mlButtons>" +
                    '<label><input id="mlNoParents" type="checkbox" class="mfCheckbox"> No parents</label>' +
                    '<label><input id="mlOneParent" type="checkbox" class="mfCheckbox"> One parent</label>' +
                    '<label><input id="mlNoNoSpouses" type="checkbox" class="mfCheckbox"> No "No more spouses"</label>' +
                    '<label><input id="mlNoNoChildren" type="checkbox" class="mfCheckbox"> No "No more children"</label>' +
                    '<label><input id="mlNoChildren" type="checkbox" class="mfCheckbox"> No children and no "No more children"</label>' +
                    "</div>"
            );
            mlButtons.insertAfter($("#tableButtons"));
            $(".mfCheckbox")
                .off("change")
                .on("change", function (e) {
                    const id = $(this).attr("id");
                    const optId = `#missingFamily_options_${id[2].toLowerCase() + id.substring(3)}`;
                    $(optId).prop("checked", $(this).prop("checked"));
                    $("#saveSettingsChanges").trigger("click");
                    CC7.updateURL();
                });
        }
        $("#mlNoParents").prop("checked", Settings.current["missingFamily_options_noParents"]);
        $("#mlOneParent").prop("checked", Settings.current["missingFamily_options_oneParent"]);
        $("#mlNoNoSpouses").prop("checked", Settings.current["missingFamily_options_noNoSpouses"]);
        $("#mlNoNoChildren").prop("checked", Settings.current["missingFamily_options_noNoChildren"]);
        $("#mlNoChildren").prop("checked", Settings.current["missingFamily_options_noChildren"]);
    }

    static addFiltersToPeopleTable() {
        const table = document.querySelector("#peopleTable");
        const hasTbody = table.querySelector("tbody") !== null;
        const hasThead = table.querySelector("thead") !== null;
        const headerRow = hasThead
            ? table.querySelector("thead tr:first-child")
            : hasTbody
              ? table.querySelector("tbody tr:first-child")
              : table.querySelector("tr:first-child");

        let headerCells = headerRow.querySelectorAll("th");
        const isFirstRowHeader = headerCells.length > 0;
        if (!isFirstRowHeader) {
            const firstRowCells = headerRow.querySelectorAll("td");
            const dummyHeaderRow = document.createElement("tr");
            firstRowCells.forEach(() => {
                const emptyHeaderCell = document.createElement("th");
                dummyHeaderRow.appendChild(emptyHeaderCell);
            });
            headerRow.parentElement.insertBefore(dummyHeaderRow, headerRow);
            headerCells = dummyHeaderRow.querySelectorAll("th");
        }

        const filterRow = document.createElement("tr");
        filterRow.classList.add("cc7filter-row");

        headerCells.forEach((headerCell, i) => {
            const filterCell = document.createElement("th");
            if (i == 0) {
                filterCell.title = "Select a column value to which to limit the rows";
                filterRow.appendChild(filterCell);
                // $(
                // "<select id='cc7PrivFilter' title='Select which Privacy rows should be displayed'>"
                // <option value='all' title="Everything" selected>&nbsp;</option>"
                // <option value='60' title='Privacy: Open'>./views/cc7/images/privacy_open.png</option>" +
                // <option value='50' title='Public'>./views/cc7/images/privacy_public.png</option>" +
                // <option value='40' title='Private with Public Bio and Tree'>./views/cc7/images/privacy_public-tree.png</option>"
                // etc.
                // );
                const filterSelect = document.createElement("select");
                filterSelect.id = "cc7PrivFilter";
                filterSelect.title = "Select which Privacy rows should be displayed";
                let filterOption = document.createElement("option");
                filterOption.value = "all";
                filterOption.title = "Everything";
                filterOption.text = " ";
                filterSelect.appendChild(filterOption);
                for (const privLevel of PeopleTable.PRIVACY_LEVELS.keys()) {
                    const privacy = PeopleTable.PRIVACY_LEVELS.get(privLevel);
                    filterOption = document.createElement("option");
                    filterOption.value = privLevel;
                    filterOption.title = privacy.title;
                    filterOption.text = privacy.img;
                    filterSelect.appendChild(filterOption);
                }
                filterCell.appendChild(filterSelect);
                return;
            } else if (i == 1) {
                filterCell.colSpan = 2;
                filterCell.style.textAlign = "right";
                filterCell.innerHTML = "Filters";
                filterCell.title =
                    "Use the filters in this row to show only rows with the enterd column values. > and < may be used for numerical columns.";
                filterRow.appendChild(filterCell);
                return;
            } else if (i == 2) {
                return;
            } else if (i == PeopleTable.NOTES_COL) {
                $(filterCell).append(
                    $("<select id='cc7NotesFilter' title='Select a Research Status or Notes filter'></select>")
                );
                $(filterRow).append(filterCell);
                return;
            } else if (i == PeopleTable.BIOCHECK_COL && Settings.current["biocheck_options_biocheckOn"]) {
                const filterSelect = document.createElement("select");
                filterSelect.id = "cc7BCSFilter";
                filterSelect.title =
                    "Enter a Bio Check score (> and < prefixes are allowed) or select an issue filter.";

                // Clear filter
                let filterOption = new Option("", "");
                filterOption.title = "Clear filter";
                filterSelect.appendChild(filterOption);

                // BioCheck issues
                filterOption = new Option("./views/cc7/images/checkbox-cross-red-icon.png", "bioBad");
                filterOption.title = "With Bio Check Issues";
                filterSelect.appendChild(filterOption);

                // No BioCheck Issues
                filterOption = new Option("./views/cc7/images/checkmark-box-green-icon.png", "bioOK");
                filterOption.title = "No Bio Check Issue";
                filterSelect.appendChild(filterOption);
                filterCell.appendChild(filterSelect);
                filterRow.appendChild(filterCell);
                return;
            }

            filterCell.title = "Enter a column value to which to limit the rows";
            const filterInput = document.createElement("input");
            filterInput.type = "text";
            filterInput.classList.add("filter-input");

            // Check the the text in the first 50 cells of the column to determine its type
            const rows = hasTbody ? table.querySelectorAll("tbody tr") : table.querySelectorAll("tr");
            let isNumeric = 0;
            let isDate = 0;
            let isText = 0;
            for (let j = 1; j < Math.min(50, rows.length); j++) {
                if (rows[j]) {
                    const cellText = rows[j].children[i].textContent.trim();
                    const cellTextStripped = cellText.replace(/[<>~]?(\d+)°?/g, "$1");
                    const dateMatch = cellText.match(/(\d{4})(-(\d{2})-(\d{2}))?/);
                    if (dateMatch) {
                        isDate++;
                    } else if (CC7Utils.isNumeric(cellTextStripped)) {
                        isNumeric++;
                    } else if (cellText !== "") {
                        isText++;
                    }
                }
            }

            let maxVal;
            if (isNumeric > isDate && isNumeric > isText) {
                maxVal = "isNumeric";
            } else if (isDate > isNumeric && isDate > isText) {
                maxVal = "isDate";
            } else {
                maxVal = "isText";
            }

            if (maxVal == "isNumeric") {
                filterInput.classList.add("numeric-input");
            } else if (maxVal == "isDate") {
                filterInput.classList.add("date-input");
            } else {
                filterInput.classList.add("text-input");
                filterInput.addEventListener("input", PeopleTable.stripLtGt);
            }

            filterCell.appendChild(filterInput);
            filterRow.appendChild(filterCell);
        });

        if (isFirstRowHeader) {
            headerRow.parentElement.insertBefore(filterRow, headerRow.nextSibling);
        } else {
            headerRow.parentElement.insertBefore(filterRow, headerRow);
        }

        function formatPBOption(option) {
            // option:
            // {
            //     "id": "value attribute" || "option text",
            //     "text": "label attribute" || "option text",
            //     "element": HTMLOptionElement
            // }
            if (!option.id || option.id == "all") {
                return option.text;
            }
            return $(`<img class="privacyImage" src="./${option.text}"/>`);
        }
        $("#cc7PrivFilter").select2({
            templateResult: formatPBOption,
            templateSelection: formatPBOption,
            dropdownParent: $("#cc7Container"),
            minimumResultsForSearch: Infinity,
            width: "2.5em",
        });

        const noteShapeOptions = new Map([
            [
                "none",
                {
                    title: "Clear filter",
                    html: '<span class="icon--inline" style="background-color: white;"></span>',
                    // html: '<svg viewBox="0 0 100 100"><polygon points="10,10 90,90" style="fill:white;"/></svg>',
                },
            ],
            [
                "all",
                {
                    title: "All notes, regardless of status",
                    html: `<svg viewBox="0 0 100 100">
                        <defs>
                        <linearGradient id="blue-pink-gradient" x1="0%" y1="100%" x2="100%" y2="0%">
                            <stop offset="0%" style="stop-color:#1daddd;stop-opacity:1" />
                            <stop offset="100%" style="stop-color:#e05c6a;stop-opacity:1" />
                        </linearGradient>
                        </defs>
                        <rect x="0" y="0" width="100" height="100" fill="url(#blue-pink-gradient)" />
                        <polygon points="100,0 100,50 50,0" style="fill:white;" />
                    </svg>`,
                },
            ],
            [
                "st-none",
                {
                    title: "Notes with no defined state",
                    html: `<svg viewBox="0 0 100 100">
                        <defs>
                        <linearGradient id="blue-pink-gradient" x1="0%" y1="100%" x2="100%" y2="0%">
                            <stop offset="0%" style="stop-color:#1daddd;stop-opacity:1" />
                            <stop offset="100%" style="stop-color:#e05c6a;stop-opacity:1" />
                        </linearGradient>
                        </defs>
                        <rect x="0" y="0" width="100" height="100" fill="url(#blue-pink-gradient)" />
                    </svg>`,
                },
            ],
            [
                "st-todo",
                {
                    title: "Notes with ToDo state",
                    html: '<svg viewBox="0 0 100 100"><polygon points="25,10 90,10 90,75" style="fill:red;"/></svg>',
                },
            ],
            [
                "st-busy",
                {
                    title: "Notes with In Progress state",
                    html: '<svg viewBox="0 0 100 100"><polygon points="25,10 90,10 90,75" style="fill:rgb(255, 255, 0);"/></svg>',
                },
            ],
            [
                "st-done",
                {
                    title: "Notes with Done state",
                    html: '<svg viewBox="0 0 100 100"><polygon points="25,10 90,10 90,75" style="fill:rgb(0, 255, 0);"/></svg>',
                },
            ],
        ]);

        function formatNotesOption(data) {
            // data:
            // {
            //     "id": "value attribute" || "option text",
            //     "text": "label attribute" || "option text",
            //     "element": HTMLOptionElement
            // }
            let option = noteShapeOptions.get(data.id);
            if (option) {
                return $('<span class="cc7NotesFilter-option">' + option.html + "</span>");
            }
            option = PeopleTable.RESEARCH_STATUS.get(+data.id);
            if (option) {
                return data.id == "0"
                    ? `<span class="cc7NotesFilter-option">ø</span>`
                    : `<span class="cc7NotesFilter-option ${option.class} icon--inline"></span>`;
            }
            return $('<span class="cc7NotesFilter-option">?</span>');
        }

        $("#cc7NotesFilter").select2({
            minimumResultsForSearch: Infinity, // Don't allow custom input
            data: [...noteShapeOptions.entries(), ...PeopleTable.RESEARCH_STATUS.entries()].map((opt) => ({
                id: opt[0],
                title: opt[1].title,
            })),
            templateResult: formatNotesOption,
            templateSelection: formatNotesOption,
            // dropdownParent: $("#cc7Container"),
            escapeMarkup: function (markup) {
                return markup;
            }, // Allow custom HTML
            width: "2.5em",
            dropdownParent: $("#cc7Container"),
        });

        function formatBCOption(option) {
            if (!option.id || option.newTag || !option.element || !option.text.startsWith("./views")) {
                return option.text;
            }
            // Image-backed predefined options
            const title = option.element.title || "";
            return $(`<img class="bioIssueImg" src="./${option.text}" title="${title}"/>`);
        }

        $("#cc7BCSFilter").select2({
            tags: true,
            templateResult: formatBCOption,
            templateSelection: formatBCOption,
            dropdownParent: $("#cc7Container"),
            width: "2.5em",
        });

        document.getElementById("view-container").addEventListener("input", function (event) {
            // Check if the event target matches .filter-input elements
            if (event.target.matches(".filter-input")) {
                PeopleTable.filterListener(event);
            }
        });

        $("#cc7PrivFilter").off("select2:select").on("select2:select", PeopleTable.filterListener);
        $("#cc7NotesFilter").off("select2:select").on("select2:select", PeopleTable.filterListener);
        $("#cc7BCSFilter").off("select2:select").on("select2:select", PeopleTable.filterListener);

        // Add Clear Filters button
        $("#clearTableFiltersButton").remove();
        const clearFiltersButton = document.createElement("button");
        clearFiltersButton.className = "btn btn-secondary btn-sm ms-1";
        clearFiltersButton.textContent = "X";
        clearFiltersButton.title = "Clear Filters";
        clearFiltersButton.id = "clearTableFiltersButton";
        //  clearFiltersButton.style.position = "absolute";
        clearFiltersButton.addEventListener("click", PeopleTable.clearFilterClickListener);

        $(clearFiltersButton).insertAfter($("#wideTableButton"));
        clearFiltersButton.textContent = "Clear Filters";

        // Initially hide the button
        clearFiltersButton.style.display = "none";
    }

    static clearFilterClickListener() {
        document.querySelectorAll(".filter-input").forEach((input) => {
            input.value = "";
        });
        $("#cc7PrivFilter").val("all").trigger("change");
        $("#cc7NotesFilter").val("none").trigger("change");
        $("#cc7BCSFilter").val("").trigger("change");
        PeopleTable.filterFunction();
        PeopleTable.updateClearFiltersButtonVisibility();
    }

    static filterFunction() {
        const table = document.querySelector("#peopleTable");
        const hasTbody = table.querySelector("tbody") !== null;
        const hasThead = table.querySelector("thead") !== null;
        const rows = hasTbody ? table.querySelectorAll("tbody tr") : table.querySelectorAll("tr");
        const filterInputs = table.querySelectorAll(".filter-input");

        // Collect the active filter info, i.e. all the filter inputs that have values
        // Note that these do not include the privacy nor the degree filter
        const filters = [];
        filterInputs.forEach((input, inputIndex) => {
            const filterText = input.value.toLowerCase();
            if (filterText.length == 0) {
                return;
            }
            filters.push({
                colIndex: Array.from(input.parentElement.parentElement.children).indexOf(input.parentElement) + 1,
                text: filterText,
                isDateCol: input.classList.contains("date-input"),
                isNumericCol: input.classList.contains("numeric-input"),
            });
        });

        // Get the filter values for the privacy, degree and BioCheck filters
        const reqPrivacy = $("#cc7PrivFilter").select2("data")[0].id;
        const reqNotes = $("#cc7NotesFilter").val();
        const reqBioCheck = $("#cc7BCSFilter").val();

        rows.forEach((row, rowIndex) => {
            // Skip first row only if there's no 'thead'
            if (!hasThead && rowIndex === 0) {
                return;
            }

            // Skip if row is a filter-row or contains 'th' elements
            if (row.classList.contains("cc7filter-row") || row.querySelector("th")) {
                return;
            }

            // Perform the filter action for each of the found filters
            for (const filter of filters) {
                let cellText = row.children[filter.colIndex].textContent.toLowerCase();
                if (!shouldKeepRow(cellText, filter.text, filter.isNumericCol, filter.isDateCol)) {
                    // Once one filter says no, we can stop looking
                    row.style.display = "none";
                    return;
                }
            }

            // Check the Privacy filter
            if (reqPrivacy != "all") {
                const rowPrivacy = row.getAttribute("data-cc7privacy");
                if (rowPrivacy != reqPrivacy) {
                    row.style.display = "none";
                    return;
                }
            }

            // Check the notes/research filter
            let displayRow = true;
            if (reqNotes != "none") {
                const $cell = $(row.children[PeopleTable.NOTES_COL]);
                if (reqNotes == "all") {
                    displayRow = $cell.hasClass("hasNote");
                } else if (reqNotes == "st-none") {
                    displayRow =
                        $cell.hasClass("hasNote") &&
                        !$cell.hasClass("ToDo") &&
                        !$cell.hasClass("InProgress") &&
                        !$cell.hasClass("Done");
                } else if (reqNotes == "st-todo") {
                    displayRow = $cell.hasClass("ToDo");
                } else if (reqNotes == "st-busy") {
                    displayRow = $cell.hasClass("InProgress");
                } else if (reqNotes == "st-done") {
                    displayRow = $cell.hasClass("Done");
                } else {
                    // Treat it as a numeric research status filter
                    displayRow = shouldKeepRow($cell.attr("data-rs"), reqNotes, true, false);
                }
            }
            if (!displayRow) {
                row.style.display = "none";
                return;
            }

            // Check the BioCheck filter
            if (reqBioCheck && reqBioCheck !== "") {
                const $cell = $(row.children[PeopleTable.BIOCHECK_COL]);
                if (reqBioCheck == "bioOK") {
                    displayRow = !$cell.hasClass("bioIssue");
                } else if (reqBioCheck == "bioBad") {
                    displayRow = $cell.hasClass("bioIssue");
                } else {
                    displayRow = shouldKeepRow($cell.text(), reqBioCheck, true, false);
                }
            }

            row.style.display = displayRow ? "" : "none";
        });
        $("#peopleTable").floatingScroll("update");
        PeopleTable.updateStickyHeader();

        function shouldKeepRow(cellValue, filterValue, isNumericColumn, isDateColumn) {
            let cellText = cellValue;
            let filterText = filterValue;
            let keepRow = true;
            let operator;
            if (["<", ">", "!", "?"].includes(filterText[0])) {
                operator = filterText[0];
                if (operator == "!") operator = "!=";
                filterText = filterText.slice(1);
                if (filterText.length == 0 && operator != "?") {
                    // filtertext start with an operator, but is still incomplete, so ignore the filter
                    return keepRow;
                }
            }

            // Perform the appropriate checks
            // Note, since we want the && of all the filters, the code below should only set
            // displayRow to false as and when necessary (and never set it to true).
            if (operator == "?") {
                // Select rows with an empty cell in this column
                if (cellText != "") keepRow = false;
            } else if (
                (isNumericColumn && filterText != "~") ||
                (isDateColumn && (operator == ">" || operator == "<"))
            ) {
                // Use the operator to do an actual comparison
                if (filterText.length > 0) {
                    if (operator) {
                        filterText = parseFloat(filterText);
                    } else if (!operator && isNumericColumn) {
                        operator = "=="; // Default to equality if there's no operator
                        filterText = parseFloat(filterText.replace(/[<>~°]/g, ""));
                    } else {
                        filterText = `"${filterText}"`;
                    }
                    if (isDateColumn) {
                        let year = cellText.slice(0, 4); // Get the year part of the date
                        if (year.endsWith("s")) {
                            year = year.slice(0, -1); // Remove the 's' for decade dates
                        }
                        cellText = parseFloat(year);
                    } else if (isNumericColumn) {
                        cellText = parseFloat(cellText.replace(/[<>~]/g, ""));
                    } else {
                        cellText = `"${cellText}"`;
                    }
                    if (!eval(cellText + operator + filterText)) {
                        keepRow = false;
                    }
                }
            } else {
                // Perform partial matching and flip the result for the not (!) operator
                let aMatch = cellText.includes(filterText);
                if (operator == "!=") {
                    aMatch = !aMatch;
                }
                if (!aMatch) keepRow = false;
            }
            return keepRow;
        }
    }

    static anyFilterActive() {
        return (
            Array.from(document.querySelectorAll(".filter-input")).some((input) => input.value.trim() !== "") ||
            $("#cc7PrivFilter").select2("data")[0].id != "all" ||
            $("#cc7NotesFilter").val() != "none" ||
            ($("#cc7BCSFilter").length && $("#cc7BCSFilter").val() !== "")
        );
    }

    static updateClearFiltersButtonVisibility() {
        const clearFiltersButton = document.querySelector("#clearTableFiltersButton");
        clearFiltersButton.style.display = PeopleTable.anyFilterActive() ? "inline-block" : "none";
    }

    static stripLtGt() {
        if (this.value == ">" || this.value == "<") {
            this.value = "";
        }
    }

    static filterListener() {
        PeopleTable.filterFunction();
        PeopleTable.updateClearFiltersButtonVisibility();
    }

    static #BMD_EVENTS = ["Birth", "Death", "Marriage"];

    static getTimelineEvents(tPerson) {
        const family = [tPerson].concat(
            tPerson.Parent,
            tPerson.AParent,
            tPerson.Sibling,
            tPerson.Spouse,
            tPerson.Child,
            tPerson.AChild
        );

        const timeLineEvent = [];
        const marriagesProcessed = new Set();

        function marriageId(p1Id, p2Id) {
            return `${Math.min(p1Id, p2Id)}:${Math.max(p1Id, p2Id)}`;
        }

        // Get birth, marriage, and death (BMD) events for each family member.
        // Since this is a timeline we only add events that have known dates.
        family.forEach(function (evPerson) {
            PeopleTable.#BMD_EVENTS.forEach(function (ev) {
                let evDate = { date: "", annotation: "", annotatedAge: "" }; // for compatibility with Utils.ageAtEvent()
                let evLocation;
                if (ev == "Marriage") {
                    // Marriage event needs extra fields and we also cater for marriages to people that did not
                    // have their own separate profile in the CCn returned.
                    if (evPerson.Spouse.length > 0) {
                        for (const sp of evPerson.Spouse) {
                            const marrId = marriageId(evPerson.Id, sp.Id);
                            if (!marriagesProcessed.has(marrId)) {
                                const marriageData = evPerson.Marriage[sp.Id];
                                if (marriageData) {
                                    evDate = Utils.formAdjustedDate(
                                        marriageData.MarriageDate,
                                        "",
                                        marriageData.DataStatus?.MarriageDate
                                    );
                                    evLocation = marriageData[ev + "Location"] || "";
                                }
                                if (evDate.date != "" && evDate.date != "0000-00-00" && CC7Utils.isOK(evDate.date)) {
                                    const otherPersonAge = Utils.ageAtEvent(sp.adjustedBirth, evDate);
                                    let renderedOtherAge = otherPersonAge.annotatedAge;
                                    if (otherPersonAge.age == 0 || sp.adjustedBirth.date.match(/0000/) != null) {
                                        renderedOtherAge = "";
                                    }
                                    timeLineEvent.push({
                                        eventDate: evDate,
                                        location: evLocation,
                                        firstName: evPerson.FirstName || evPerson.RealName,
                                        LastNameAtBirth: evPerson.LastNameAtBirth,
                                        lastNameCurrent: evPerson.LastNameCurrent,
                                        birthDate: evPerson.adjustedBirth,
                                        relation: evPerson.GenderedRelation,
                                        isAdopted: evPerson.isAdopted,
                                        isAdoptedOutByRoot:
                                            evPerson.isAdopted && CC7Utils.bioParentIds(evPerson).includes(+tPerson.Id),
                                        evnt: ev,
                                        wtId: evPerson.Name,

                                        otherWtId: sp.Name,
                                        otherFirstName: sp.FirstName || sp.RealName,
                                        otherLNAB: sp.LastNameAtBirth,
                                        otherAge: renderedOtherAge,
                                        otherIsAdopted: sp.isAdopted,
                                    });
                                    marriagesProcessed.add(marrId);
                                }
                            }
                        }
                    } else {
                        // Spouse only contains "loaded" profiles. The spouse of a person in the outer ring is most
                        // likely in the next ring and therefore was not returned as a separate profile. They are,
                        // however, present in the Spouses array, so let's retrieve the information from there.
                        for (const sp of evPerson.Spouses) {
                            const marrId = marriageId(evPerson.Id, sp.Id);
                            if (!marriagesProcessed.has(marrId)) {
                                evDate = Utils.formAdjustedDate(sp.MarriageDate, "", sp.DataStatus?.MarriageDate);
                                evLocation = sp[ev + "Location"] || "";
                                if (evDate.date != "" && evDate.date != "0000-00-00" && CC7Utils.isOK(evDate.date)) {
                                    const otherBirthDate = Utils.getTheDate(sp, "Birth");
                                    const otherPersonAge = Utils.ageAtEvent(otherBirthDate, evDate);
                                    let renderedOtherAge = otherPersonAge.annotatedAge;
                                    if (otherPersonAge.age == 0 || otherBirthDate.date.match(/0000/) != null) {
                                        renderedOtherAge = "";
                                    }
                                    timeLineEvent.push({
                                        eventDate: evDate,
                                        location: evLocation,
                                        firstName: evPerson.FirstName || evPerson.RealName,
                                        LastNameAtBirth: evPerson.LastNameAtBirth,
                                        lastNameCurrent: evPerson.LastNameCurrent,
                                        birthDate: evPerson.adjustedBirth,
                                        relation: evPerson.GenderedRelation,
                                        isAdopted: evPerson.isAdopted,
                                        isAdoptedOutByRoot:
                                            evPerson.isAdopted && CC7Utils.bioParentIds(evPerson).includes(+tPerson.Id),
                                        evnt: ev,
                                        wtId: evPerson.Name,

                                        otherWtId: sp.Name,
                                        otherFirstName: sp.FirstName || sp.RealName,
                                        otherLNAB: sp.LastNameAtBirth,
                                        otherAge: renderedOtherAge,
                                        otherIsAdopted: CC7Utils.adoptiveParentIds(sp).length > 0,
                                    });
                                    marriagesProcessed.add(marrId);
                                }
                            }
                        }
                    }
                } else {
                    // This is not a marriage event
                    evDate = evPerson[`adjusted${ev}`];
                    evLocation = evPerson[ev + "Location"];
                    if (evDate.date != "" && evDate.date != "0000-00-00" && CC7Utils.isOK(evDate.date)) {
                        if (evLocation == undefined) {
                            evLocation = "";
                        }
                        timeLineEvent.push({
                            eventDate: evDate,
                            location: evLocation,
                            firstName: evPerson.FirstName || evPerson.RealName,
                            LastNameAtBirth: evPerson.LastNameAtBirth,
                            lastNameCurrent: evPerson.LastNameCurrent,
                            birthDate: evPerson.adjustedBirth,
                            relation: evPerson.GenderedRelation,
                            isAdopted: evPerson.isAdopted,
                            isAdoptedOutByRoot:
                                evPerson.isAdopted && CC7Utils.bioParentIds(evPerson).includes(+tPerson.Id),
                            evnt: ev,
                            wtId: evPerson.Name,
                        });
                    }
                }
            });
            // Look for military events in templates
            const tlTemplates = evPerson.Templates;
            if (tlTemplates && tlTemplates.length > 0) {
                const warTemplates = [
                    "Creek War",
                    "French and Indian War",
                    "Iraq War",
                    "Korean War",
                    "Mexican-American War",
                    "Spanish-American War",
                    "The Great War",
                    "US Civil War",
                    "Vietnam War",
                    "War in Afghanistan",
                    "War of 1812",
                    "World War II",
                ];
                tlTemplates.forEach(function (aTemp) {
                    let evLocation = "";
                    let evDateStart = "";
                    let evDateEnd = "";
                    let evStart;
                    let evEnd;
                    const templateTitle = aTemp["name"];
                    if (templateTitle && !warTemplates.includes(templateTitle)) return;

                    let the = "the ";
                    const lowerTitle = templateTitle.toLowerCase();
                    if (lowerTitle.startsWith("the") || lowerTitle.startsWith("world")) the = "";
                    const params = aTemp["params"];
                    if (params) {
                        Object.entries(params).forEach(([param, value]) => {
                            const paramValue = value?.trim()?.replaceAll(/\n/g, "");
                            // These dates are not necessarily in YYYY-MM-DD format so we need to convert them first
                            if (CC7Utils.isOK(paramValue)) {
                                if (param == "startdate") {
                                    evDateStart = Utils.formAdjustedDate(PeopleTable.dateToYMD(paramValue));
                                    evStart = `joined ${the}` + templateTitle;
                                } else if (param == "enddate") {
                                    evDateEnd = Utils.formAdjustedDate(PeopleTable.dateToYMD(paramValue));
                                    evEnd = `left ${the}` + templateTitle;
                                } else if (param == "enlisted") {
                                    evDateStart = Utils.formAdjustedDate(PeopleTable.dateToYMD(paramValue));
                                    evStart = `enlisted in ${the}` + templateTitle.replace("american", "American");
                                } else if (param == "discharged") {
                                    evDateEnd = Utils.formAdjustedDate(PeopleTable.dateToYMD(paramValue));
                                    evEnd = `discharged from ${the}` + templateTitle.replace("american", "American");
                                } else if (param == "branch") {
                                    evLocation = paramValue;
                                }
                            }
                        });
                    }
                    if (evDateStart && CC7Utils.isOK(evDateStart.date)) {
                        timeLineEvent.push({
                            eventDate: evDateStart,
                            location: evLocation,
                            firstName: evPerson.FirstName,
                            LastNameAtBirth: evPerson.LastNameAtBirth,
                            lastNameCurrent: evPerson.LastNameCurrent,
                            birthDate: evPerson.adjustedBirth,
                            relation: evPerson.GenderedRelation,
                            isAdopted: evPerson.isAdopted,
                            isAdoptedOutByRoot:
                                evPerson.isAdopted && CC7Utils.bioParentIds(evPerson).includes(+tPerson.Id),
                            evnt: evStart,
                            wtId: evPerson.Name,
                        });
                    }
                    if (evDateEnd && CC7Utils.isOK(evDateEnd.date)) {
                        timeLineEvent.push({
                            eventDate: evDateEnd,
                            location: evLocation,
                            firstName: evPerson.FirstName,
                            LastNameAtBirth: evPerson.LastNameAtBirth,
                            lastNameCurrent: evPerson.LastNameCurrent,
                            birthDate: evPerson.adjustedBirth,
                            relation: evPerson.GenderedRelation,
                            isAdopted: evPerson.isAdopted,
                            isAdoptedOutByRoot:
                                evPerson.isAdopted && CC7Utils.bioParentIds(evPerson).includes(+tPerson.Id),
                            evnt: evEnd,
                            wtId: evPerson.Name,
                        });
                    }
                });
            }
        });
        return timeLineEvent;
    }

    /**
     * Attempt to convert a user entered date to YYYY-MM-DD if necessary
     * @param {*} enteredDate
     * @returns
     */
    static dateToYMD(enteredDate) {
        let enteredD;
        if (enteredDate.match(/[0-9]{3,4}\-[0-9]{2}\-[0-9]{2}/)) {
            enteredD = enteredDate;
        } else {
            let eDMonth = "00";
            let eDYear = enteredDate.match(/[0-9]{3,4}/);
            if (eDYear != null) {
                eDYear = eDYear[0];
            }
            let eDDate = enteredDate.match(/\b[0-9]{1,2}\b/);
            if (eDDate != null) {
                eDDate = eDDate[0].padStart(2, "0");
            }
            if (eDDate == null) {
                eDDate = "00";
            }

            if (enteredDate.match(/jan/i) != null) {
                eDMonth = "01";
            } else if (enteredDate.match(/feb/i) != null) {
                eDMonth = "02";
            } else if (enteredDate.match(/mar/i) != null) {
                eDMonth = "03";
            } else if (enteredDate.match(/apr/i) != null) {
                eDMonth = "04";
            } else if (enteredDate.match(/may/i) != null) {
                eDMonth = "05";
            } else if (enteredDate.match(/jun/i) != null) {
                eDMonth = "06";
            } else if (enteredDate.match(/jul/i) != null) {
                eDMonth = "07";
            } else if (enteredDate.match(/aug/i) != null) {
                eDMonth = "08";
            } else if (enteredDate.match(/sep/i) != null) {
                eDMonth = "09";
            } else if (enteredDate.match(/oct/i) != null) {
                eDMonth = "10";
            } else if (enteredDate.match(/nov/i) != null) {
                eDMonth = "11";
            } else if (enteredDate.match(/dec/i) != null) {
                eDMonth = "12";
            }
            enteredD = eDYear + "-" + eDMonth + "-" + eDDate;
        }
        return enteredD;
    }

    static buildTimeline(tPerson, timelineEvents) {
        // tPerson is the person for which a timeline is being constructed
        const RIBBON = "&#x1F397;";
        const tPersonFirstName = tPerson.FirstName || "(Private)";
        const timelineTable = $(
            `<div class='timeline pop-up' data-wtid='${tPerson.Name}'><w>↔</w><x>[ x ]</x><table class="timelineTable">` +
                `<caption>Events in the life of ${tPersonFirstName}'s family</caption>` +
                "<thead><th class='tlDate'>Date</th><th class='tlBioAge'>Age</th>" +
                "<th class='tlEventDescription'>Event</th><th class='tlEventLocation'>Location</th>" +
                `</thead><tbody></tbody></table></div>`
        );
        let tlpDead = false;
        let tlpDeadAge;
        timelineEvents.forEach(function (aFact) {
            // Add events to the table
            const isEventForBioPerson = aFact.wtId == tPerson.Name;
            const tlDate = "<td class='tlDate'>" + aFact.eventDate.display + "</td>";
            const tlPersonBirth = tPerson.adjustedBirth;
            const eventDate = aFact.eventDate;
            const evPersonBirth = aFact.birthDate;
            const tlpAgeAtEvent = Utils.ageAtEvent(tlPersonBirth, eventDate);
            let renderedAgeAtEvent = "";

            if (tlpDead == true) {
                const theDiff = tlpAgeAtEvent.age - tlpDeadAge.age;
                const diffAnnotation = Utils.statusOfDiff(tlpDeadAge.annotation, tlpAgeAtEvent.annotation);
                renderedAgeAtEvent = `${RIBBON}+ ${diffAnnotation}${Math.floor(theDiff)}`;
            } else if (isEventForBioPerson && aFact.evnt == "Birth") {
                renderedAgeAtEvent = "";
            } else {
                renderedAgeAtEvent = tlpAgeAtEvent.annotatedAge;
            }

            const tlBioAge =
                "<td class='tlBioAge'>" +
                (aFact.evnt == "Death" && aFact.wtId == tPerson.Name ? `${RIBBON} ` : "") +
                renderedAgeAtEvent +
                "</td>";
            if (aFact.relation == undefined || isEventForBioPerson) {
                aFact.relation = "";
            }

            const relation = aFact.relation.toLowerCase();
            const eventName = aFact.evnt.replaceAll(/Us\b/g, "US").replaceAll(/Ii\b/g, "II");

            const fNames = aFact.firstName || "(Private)";
            const evPersonAge = Utils.ageAtEvent(evPersonBirth, eventDate);
            let renderedEvpAge = evPersonAge.annotatedAge;
            if (evPersonAge.age == 0 || evPersonBirth.date.match(/0000/) != null) {
                renderedEvpAge = "";
            }
            let tlFirstName;
            if (aFact.evnt == "Marriage") {
                tlFirstName =
                    CC7Utils.optionalAdoptedProfileLink(aFact, aFact.wtId, fNames) +
                    (isEventForBioPerson ? "" : ` (${renderedEvpAge})`) +
                    ", with " +
                    CC7Utils.optionalAdoptedProfileLink(
                        { isAdopted: aFact.otherIsAdopted },
                        aFact.otherWtId,
                        aFact.otherFirstName + " " + aFact.otherLNAB
                    ) +
                    (aFact.otherAge == "" ? "" : ` (${aFact.otherAge})`);
            } else {
                tlFirstName =
                    CC7Utils.optionalAdoptedProfileLink(aFact, aFact.wtId, fNames) +
                    (renderedEvpAge == "" ? "" : ` (${renderedEvpAge})`);
            }
            const tlEventLocation = "<td class='tlEventLocation'>" + aFact.location + "</td>";

            let descr;
            if (PeopleTable.#BMD_EVENTS.includes(aFact.evnt)) {
                descr =
                    CC7Utils.capitalizeFirstLetter(eventName) +
                    " of " +
                    (relation == "" ? relation : relation + ", ") +
                    tlFirstName;
            } else {
                const who = relation == "" ? tlFirstName : CC7Utils.capitalizeFirstLetter(relation) + " " + tlFirstName;
                descr = who + ", " + eventName;
            }

            const tlEventDescription = "<td class='tlEventDescription'>" + descr + "</td>";

            let classText = "";
            if (isEventForBioPerson) {
                classText += "BioPerson ";
            }
            classText += aFact.evnt + " ";
            const tlTR = $(
                "<tr class='" + classText + "'>" + tlDate + tlBioAge + tlEventDescription + tlEventLocation + "</tr>"
            );
            timelineTable.find("tbody").append(tlTR);
            if (aFact.evnt == "Death" && aFact.wtId == tPerson.Name) {
                tlpDead = true;
                tlpDeadAge = tlpAgeAtEvent;
            }
        });
        return timelineTable;
    }

    static showTimeline(jqClicked) {
        const theClickedRow = jqClicked.closest("tr");
        const id = +theClickedRow.attr("data-id");
        const tPerson = window.people.get(id);
        const theClickedName = tPerson.Name;
        const familyId = theClickedName.replace(" ", "_") + "_timeLine";
        const $timelineTable = $(`#${familyId}`);
        if ($timelineTable.length) {
            $timelineTable.css("z-index", `${Settings.getNextZLevel()}`).slideToggle(() => {
                PeopleTable.setOffset(jqClicked, $timelineTable, 30, 30);
            });
            return;
        }

        CC7Utils.assignRelationsFor(tPerson);
        const familyFacts = PeopleTable.getTimelineEvents(tPerson);
        console.log(`Timeline facts for ${theClickedName}`, familyFacts);
        // Sort the events
        familyFacts.sort((a, b) => {
            return a.eventDate.date.localeCompare(b.eventDate.date);
        });
        if (!tPerson.FirstName) {
            tPerson.FirstName = tPerson.RealName;
        }
        // Make a table
        const timelineTable = PeopleTable.buildTimeline(tPerson, familyFacts);
        timelineTable.attr("id", familyId);
        PeopleTable.showTable(jqClicked, timelineTable, 30, 30);
    }

    static showTable(jqClicked, theTable, lOffset, tOffset) {
        // Attach the table to the container div
        theTable.prependTo($("#cc7Container"));
        theTable.draggable();

        PeopleTable.setOffset(jqClicked, theTable, lOffset, tOffset);
        $(window).resize(function () {
            if (theTable.length) {
                PeopleTable.setOffset(jqClicked, theTable, lOffset, tOffset);
            }
        });

        theTable.css("z-index", `${Settings.getNextZLevel()}`);
        theTable.slideDown("slow");
        theTable
            .find("w")
            .off("click")
            .on("click", function () {
                theTable.toggleClass("wrap");
            });
    }

    static getOffset(el) {
        const rect = el.getBoundingClientRect();
        return {
            left: rect.left + window.scrollX,
            top: rect.top + window.scrollY,
        };
    }

    static setOffset(theClicked, elem, lOffset, tOffset) {
        const theLeft = PeopleTable.getOffset(theClicked[0]).left + lOffset;
        elem.css({ top: PeopleTable.getOffset(theClicked[0]).top + tOffset, left: theLeft });
    }

    static showBioCheckReport(jqClicked) {
        const theClickedRow = jqClicked.closest("tr");
        const id = +theClickedRow.attr("data-id");
        const person = window.people.get(id);
        if (typeof person.bioCheckReport == "undefined" || person.bioCheckReport.length == 0) {
            return;
        }
        const theClickedName = person.Name;
        const bioReportId = theClickedName.replace(" ", "_") + "_bioCheck";
        const $bioReportTable = $(`#${bioReportId}`);
        if ($bioReportTable.length) {
            $bioReportTable.css("z-index", `${Settings.getNextZLevel()}`).slideToggle(() => {
                PeopleTable.setOffset(jqClicked, $bioReportTable, 30, 30);
            });
            return;
        }

        const bioReportTable = PeopleTable.getBioCheckReportTable(person);
        bioReportTable.attr("id", bioReportId);
        PeopleTable.showTable(jqClicked, bioReportTable, 30, 30);
    }

    static getBioCheckReportTable(person) {
        const issueWord = person.bioCheckReport.length == 1 ? "issue" : "issues";
        const bioCheckTable = $(
            `<div class='bioReport pop-up' data-wtid='${person.Name}'><w>↔</w><x>[ x ]</x><table class="bioReportTable">` +
                `<caption>Bio Check found the following ${issueWord} with the biography of ${person.FirstName}</caption>` +
                "<tbody><tr><td><ol></ol></td></tr></tbody></table></div>"
        );

        const ol = bioCheckTable.find("tbody ol");
        for (const [msg, subLines] of person.bioCheckReport) {
            let msgLI = $("<li></li>").text(msg);
            if (subLines && subLines.length > 0) {
                const subList = $("<ul></ul>");
                for (const line of subLines) {
                    subList.append($("<li></li>").text(line));
                }
                msgLI = msgLI.append(subList);
            }
            ol.append(msgLI);
        }
        return bioCheckTable;
    }

    static peopleToTable(kPeople) {
        console.log("People to Table:", kPeople);
        const personOfInterest = kPeople[0];
        let disName = PeopleTable.displayName(personOfInterest)[0];
        if ($("#cc7Container").length) {
            if (personOfInterest.MiddleName) {
                disName = disName.replace(personOfInterest.MiddleName + " ", "");
            }
        }
        const captionHTML = CC7Utils.profileLink(CC7Utils.htmlEntities(kPeople[0].Name), disName);
        const kTable = $(
            `<div class='familySheet pop-up'><w>↔</w><x>[ x ]</x><table><caption>${captionHTML}</caption>` +
                "<thead><tr><th>Relation</th><th>Name</th><th>Birth Date</th><th>Birth Place</th><th>Death Date</th><th>Death Place</th></tr></thead>" +
                "<tbody></tbody></table></div>"
        );
        kPeople.forEach(function (kPers) {
            let rClass = "";
            kPers.RelationShow = kPers.GenderedRelation;
            if (kPers.Relation == undefined || kPers.Active) {
                kPers.Relation = "Sibling";
                kPers.RelationShow = "";
                rClass = "self";
            }

            if (typeof kPers.adjustedBirth == "undefined") {
                Utils.setAdjustedDates(kPers);
            }
            const bDate = kPers.adjustedBirth;
            const dDate = kPers.adjustedDeath;

            if (kPers.BirthLocation == null || kPers.BirthLocation == undefined) {
                kPers.BirthLocation = "";
            }

            if (kPers.DeathLocation == null || kPers.DeathLocation == undefined) {
                kPers.DeathLocation = "";
            }

            if (kPers.MiddleName == null) {
                kPers.MiddleName = "";
            }
            let oName = PeopleTable.displayName(kPers)[0];

            if (oName) {
                const linkName = CC7Utils.htmlEntities(kPers.Name);
                const aLine = $(
                    "<tr data-name='" +
                        kPers.Name +
                        "' data-birthdate='" +
                        bDate.date.replaceAll(/\-/g, "") +
                        "' data-relation='" +
                        kPers.Relation +
                        "' class='" +
                        rClass +
                        " " +
                        kPers.Gender +
                        "'><td>" +
                        kPers.RelationShow +
                        "</td><td>" +
                        CC7Utils.optionalAdoptedProfileLink(kPers, linkName, oName) +
                        "</td><td class='aDate'>" +
                        bDate.display +
                        "</td><td>" +
                        kPers.BirthLocation +
                        "</td><td class='aDate'>" +
                        dDate.display +
                        "</td><td>" +
                        kPers.DeathLocation +
                        "</td></tr>"
                );

                kTable.find("tbody").append(aLine);
            }

            if (kPers.Relation == "Spouse") {
                let marriageDeets = "m.";
                const marriageData = personOfInterest.Marriage[kPers.Id];
                if (marriageData) {
                    const dMdate = CC7Utils.ymdFix(marriageData.MarriageDate);
                    if (dMdate != "") {
                        marriageDeets += " " + dMdate;
                    }
                    if (CC7Utils.isOK(marriageData.MarriageLocation)) {
                        marriageDeets += " " + marriageData.MarriageLocation;
                    }
                    if (marriageDeets != "m.") {
                        const spouseLine = $(
                            "<tr class='marriageRow " +
                                kPers.Gender +
                                "' data-spouse='" +
                                kPers.Name +
                                "'><td>&nbsp;</td><td colspan='3'>" +
                                marriageDeets +
                                "</td><td></td><td></td></tr>"
                        );
                        kTable.find("tbody").append(spouseLine);
                    }
                }
            }
        });
        const rows = kTable.find("tbody tr");
        rows.sort((a, b) => ($(b).data("birthdate") < $(a).data("birthdate") ? 1 : -1));
        kTable.find("tbody").append(rows);

        const familyOrder = ["Parent", "Sibling", "Spouse", "Child"];
        familyOrder.forEach(function (relWord) {
            kTable.find("tr[data-relation='" + relWord + "']").each(function () {
                $(this).appendTo(kTable.find("tbody"));
            });
        });

        kTable.find(".marriageRow").each(function () {
            $(this).insertAfter(kTable.find("tr[data-name='" + $(this).data("spouse") + "']"));
        });

        return kTable;
    }

    static buildAndShowFamilySheet(fPerson, jqClicked) {
        CC7Utils.assignRelationsFor(fPerson);
        const thisFamily = [fPerson].concat(
            fPerson.Parent,
            fPerson.AParent,
            fPerson.Sibling,
            fPerson.Spouse,
            fPerson.Child,
            fPerson.AChild
        );
        const famSheet = PeopleTable.peopleToTable(thisFamily);

        const theClickedName = fPerson.Name;
        const familyId = theClickedName.replace(" ", "_") + "_family";
        famSheet.attr("id", familyId);
        PeopleTable.showTable(jqClicked, famSheet, 30, 30);
    }

    static showFamilySheet(ev, jqClicked) {
        const theClickedRow = jqClicked.closest("tr");
        const theClickedName = theClickedRow.attr("data-name");
        const theClickedId = +theClickedRow.attr("data-id");
        if (ev.ctrlKey || ev.metaKey) {
            // log debug info about this person
            ev.preventDefault();
            const p = window.people.get(theClickedId);
            console.log(p.Name, p);
            return;
        }

        const familyId = theClickedName.replace(" ", "_") + "_family";
        const $famSheet = $(`#${familyId}`);
        if ($famSheet.length) {
            $famSheet.css("z-index", `${Settings.getNextZLevel()}`).slideToggle(() => {
                PeopleTable.setOffset(jqClicked, $famSheet, 30, 30);
            });
            return;
        }

        const clickedPerson = window.people.get(theClickedId);
        if (clickedPerson?.Parent?.length && clickedPerson?.Child?.length) {
            PeopleTable.buildAndShowFamilySheet(clickedPerson, jqClicked);
        } else if (!theClickedName.startsWith("Private") || theClickedId > 0) {
            const key = theClickedName.startsWith("Private") ? theClickedId : theClickedName;
            console.log(`Calling getPeople to obtain relatives for ${key}`);
            const $spinner = $("<img>", {
                src: "https://www.wikitree.com/images/icons/ajax-loader-snake-333-trans.gif",
                class: "cc7-api-spinner",
            })
                .css({
                    position: "absolute",
                    left: ev.pageX + 8,
                    top: ev.pageY + 8,
                    zIndex: 99999,
                    pointerEvents: "none",
                })
                .appendTo("body");

            WikiTreeAPI.postToAPI({
                appId: Settings.APP_ID,
                action: "getPeople",
                keys: key,
                nuclear: 1,
                fields: CC7.GET_PEOPLE_FIELDS,
            })
                .then((result) => {
                    // Construct this person so it conforms to the profiles we retrieved previously
                    if (result[0]?.status == "") {
                        const iPerson = PeopleTable.convertToInternal(key, result);
                        PeopleTable.buildAndShowFamilySheet(iPerson, jqClicked);
                    } else {
                        console.log(`Could not obtain relatives for ${key}: ${result[0]?.status}`);
                    }
                })
                .finally(() => {
                    $spinner.remove();
                });
        }
    }

    static convertToInternal(key, result) {
        const rootId = Utils.getProfileId(key, result[0].resultByKey);
        const profiles = result[0].people ? Object.values(result[0].people) : [];
        const peopleMap = new Map();
        // Collect all the family members in a map
        for (const person of profiles) {
            const id = +person.Id;
            if (id < 0) {
                person.Name = `Private${id}`;
                person.DataStatus = { Spouse: "", Gender: "" };
            } else if (!person.Name) {
                // WT seems not to return Name for some private profiles, even though they do
                // return a positive id for them, so we just set Name to Id since WT URLs work for both.
                person.Name = `${id}`;
            }
            if (!peopleMap.has(id)) {
                // This is a new person, add them to the tree
                Utils.setAdjustedDates(person);
                person.Parents = [person.Father, person.Mother];
                person.Hide = person.Id != rootId;
                if (CC7Utils.adoptiveParentIds(person).length > 0) {
                    person.isAdopted = true;
                    if (CC7Utils.bioParentIds(person).includes(rootId)) child.isAdoptedOutByRoot = true;
                }
                // To be filled shortly via populateRelativeArrays()
                person.Parent = [];
                person.AParent = [];
                person.Spouse = [];
                person.Sibling = [];
                person.Child = [];
                person.AChild = [];
                person.Marriage = {};
                peopleMap.set(id, person);
            }
        }
        CC7.populateRelativeArrays(peopleMap);
        return peopleMap.get(rootId);
    }

    static addFamilyToPerson(person) {
        person.Parent = PeopleTable.getRels(person.Parents, "Parent");
        person.Sibling = PeopleTable.getRels(person.Siblings, "Sibling");
        person.Spouse = PeopleTable.getRels(person.Spouses, "Spouse");
        person.Child = PeopleTable.getRels(person.Children, "Child");
        return person;
    }

    static getRels(rel, theRelation = false) {
        const peeps = [];
        if (typeof rel == undefined || rel == null) {
            return peeps;
        }
        const pKeys = Object.keys(rel);
        pKeys.forEach(function (pKey) {
            const aPerson = rel[pKey];
            if (theRelation != false) {
                aPerson.Relation = theRelation;
            }
            peeps.push(aPerson);
        });

        return peeps;
    }

    static displayName(fPerson) {
        let fName1 = "";
        if (typeof fPerson["LongName"] != "undefined") {
            if (fPerson["LongName"] != "") {
                fName1 = fPerson["LongName"].replace(/\s\s/, " ");
            }
        }
        let fName2 = "";
        let fName4 = "";
        if (typeof fPerson["MiddleName"] != "undefined") {
            if (fPerson["MiddleName"] == "" && typeof fPerson["LongNamePrivate"] != "undefined") {
                if (fPerson["LongNamePrivate"] != "") {
                    fName2 = fPerson["LongNamePrivate"].replace(/\s\s/, " ");
                }
            }
        } else {
            if (typeof fPerson["LongNamePrivate"] != "undefined") {
                if (fPerson["LongNamePrivate"] != "") {
                    fName4 = fPerson["LongNamePrivate"].replace(/\s\s/, " ");
                }
            }
        }

        let fName3 = "";
        const checks = [
            "Prefix",
            "FirstName",
            "RealName",
            "MiddleName",
            "Nicknames",
            "LastNameAtBirth",
            "LastNameCurrent",
            "Suffix",
        ];
        checks.forEach(function (dCheck) {
            if (typeof fPerson["" + dCheck + ""] != "undefined") {
                if (fPerson["" + dCheck + ""] != "" && fPerson["" + dCheck + ""] != null) {
                    if (dCheck == "LastNameAtBirth") {
                        if (fPerson["LastNameAtBirth"] != fPerson.LastNameCurrent) {
                            fName3 += "(" + fPerson["LastNameAtBirth"] + ") ";
                        }
                    } else if (dCheck == "RealName") {
                        if (typeof fPerson["FirstName"] != "undefined") {
                        } else {
                            fName3 += fPerson["RealName"] + " ";
                        }
                    } else if (dCheck == "Nicknames") {
                        let nnamesSplit = fPerson.Nicknames.split(/,\s?/);
                        let out = "";
                        nnamesSplit.forEach(function (aNname, index) {
                            nnamesSplit[index] = "“" + aNname + "”";
                        });
                        out += nnamesSplit.join(" ") + " ";
                        fName3 += out;
                    } else {
                        fName3 += fPerson["" + dCheck + ""] + " ";
                    }
                }
            }
        });

        const arr = [fName1, fName2, fName3, fName4];
        var longest = arr.reduce(function (a, b) {
            return a.length > b.length ? a : b;
        });

        const fName = longest;
        let sName = fName;
        if (fPerson["ShortName"]) {
            sName = fPerson["ShortName"];
        }

        return [fName.trim(), sName.trim()];
    }

    static cc7excelOut(fileType) {
        const bioCheck = Settings.current["biocheck_options_biocheckOn"];
        const idMap = new Map();
        const sheetName = PeopleTable.makeSheetname();

        const wb = XLSX.utils.book_new();
        wb.Props = {
            Title: sheetName,
            Subject: sheetName,
            Author: "WikiTree",
            CreatedDate: new Date(),
        };

        wb.SheetNames.push(sheetName);
        const ws_data = [];
        const headings = [
            "WikiTree ID",
            "Degree",
            "Parents",
            "Siblings",
            "Spouses",
            "Children",
            "Given Name(s)",
            "Last name at birth",
            "Current last name",
            "Birth date",
            "Birth place",
            "Death date",
            "Death place",
            "Age",
            "Manager",
            "Created",
            "Modified",
        ];
        if (bioCheck) {
            // Add biocheck column
            headings.splice(1, 0, "Bio Score");
        }

        ws_data.push(headings, []);
        $("#peopleTable > tbody tr").each(function () {
            const row = $(this);
            if (!row.is(":visible")) return;
            const tds = row.find("td");
            let birthdate, birthplace, deathdate, deathplace, deathAge, created, touched, bioIssue, bioScore;
            tds.each(function () {
                if ($(this).hasClass("bioScore")) {
                    bioIssue = $(this).hasClass("bioIssue");
                    bioScore = $(this).text();
                }
                if ($(this).hasClass("birthdate")) {
                    birthdate = $(this).text();
                }
                if ($(this).hasClass("birthlocation")) {
                    birthplace = $(this).text();
                }
                if ($(this).hasClass("deathdate")) {
                    deathdate = $(this).text();
                }
                if ($(this).hasClass("deathlocation")) {
                    deathplace = $(this).text();
                }
                if ($(this).hasClass("age-at-death")) {
                    deathAge = $(this).text();
                }
                if ($(this).hasClass("created")) {
                    created = $(this).text();
                }
                if ($(this).hasClass("touched")) {
                    touched = $(this).text();
                }
            });
            const pData = [
                row.data("name"),
                row.data("degree"),
                row.data("parent"),
                row.data("sibling"),
                row.data("spouse"),
                row.data("child"),
                row.data("firstname"),
                row.data("lnab"),
                row.data("lnc"),
                birthdate,
                birthplace,
                deathdate,
                deathplace,
                deathAge,
                row.data("manager"),
                created,
                touched,
            ];
            if (bioCheck) {
                // Add biocheck column and create id lookup table
                pData.splice(1, 0, bioScore);
                if (bioIssue) idMap.set(row.data("name"), row.data("id"));
            }
            ws_data.push(pData);
        });

        const ws = XLSX.utils.aoa_to_sheet(ws_data);
        Object.getOwnPropertyNames(ws)
            .filter((k) => k.startsWith("A"))
            .forEach((aCell, i) => {
                const bCell = `B${aCell.substring(1)}`;
                const wtId = String(ws[aCell].v).trim();
                if (wtId?.match(/^(?:.+\-\d+|\d+)$/)) {
                    // Add a hyperlink to the WtId cell
                    ws[aCell].l = { Target: `https://www.wikitree.com/wiki/${wtId}` };
                }
                if (bioCheck && i > 0) {
                    // Add the BioCheck report as a comment to the BioCheck score
                    const id = idMap.get(wtId);
                    const person = id ? window.people.get(id) : null;
                    if (person?.bioCheckReport) {
                        ws[bCell].c = [{ a: "WT", t: formCommentFromReport(person.bioCheckReport) }];
                    }
                }
            });

        function formCommentFromReport(bioCheckReport) {
            let comment = "";
            let cnt = 0;
            for (let [msg, subLines] of bioCheckReport) {
                if (subLines && subLines.length > 0) {
                    let subList = "";
                    for (const line of subLines) {
                        subList = subList.concat("\n  * ", line);
                    }
                    msg += subList;
                }
                if (++cnt == 1) {
                    comment += `${cnt}. `;
                } else {
                    comment += `\n${cnt}. `;
                }
                comment += msg;
            }
            return comment;
        }

        wb.Sheets[sheetName] = ws;

        function s2ab(s) {
            const buf = new ArrayBuffer(s.length);
            const view = new Uint8Array(buf);
            for (let i = 0; i < s.length; i++) view[i] = s.charCodeAt(i) & 0xff;
            return buf;
        }

        const wscols = [
            { wch: 20 },
            { wch: 5 },
            { wch: 5 },
            { wch: 5 },
            { wch: 5 },
            { wch: 5 },
            { wch: 25 },
            { wch: 20 },
            { wch: 20 },
            { wch: 10 },
            { wch: 40 },
            { wch: 10 },
            { wch: 40 },
            { wch: 5 },
            { wch: 10 },
            { wch: 10 },
        ];
        if (bioCheck) {
            wscols.splice(1, 0, { wch: 5 });
        }

        ws["!cols"] = wscols;

        const wbout = XLSX.write(wb, { bookType: fileType, type: "binary" });
        saveAs(
            new Blob([s2ab(wbout)], { type: "application/octet-stream" }),
            PeopleTable.makeFilename() + "." + fileType
        );
    }

    static makeFilename() {
        return (
            PeopleTable.makeSheetname() +
            "_" +
            new Date().toISOString().replace("T", "_").replaceAll(":", "-").slice(0, 19) +
            "_" +
            $("#cc7Subset").val().substring(0, 3) +
            (CC7.URL_PARAMS["gender"] ? CC7.URL_PARAMS["gender"] : "") +
            (PeopleTable.anyFilterActive() ? "_filtered" : "")
        );
    }

    static makeSheetname() {
        const prefix = $(`#${CC7Utils.CC7_CONTAINER_ID}`).hasClass("degreeView") ? "CC_Deg" : "CC";
        return `${prefix}${window.cc7Degree}_${wtViewRegistry.getCurrentWtId()}`;
    }

    /**
     * Apply the view-specific URL parameters to the page
     * @param {*} params - URL parameters recevied
     */
    static applyViewParameters(params) {
        // Only apply a valid view parameter, otherwise assume the Table view
        const viewParam = params.cc7View?.toLowerCase();
        const viewsValues = Object.values(CC7.VIEWS);
        const matchedView = viewsValues.find((view) => view.toLowerCase() === viewParam) || CC7.VIEWS.TABLE;
        PeopleTable.ACTIVE_VIEW = matchedView;

        // Check if value is a valid select option (ignoring case) for the select of the given search and if so,
        // return proper cased value, otherwise return null
        function validSelectOption(selectSearch, value) {
            const lowParam = value.toLowerCase();
            let matchedOption = null;
            $(selectSearch).each(function () {
                const optionValue = $(this).val();
                if (optionValue?.toLowerCase() === lowParam) {
                    matchedOption = optionValue;
                    return false; // Exit .each loop early once found
                }
            });
            return matchedOption;
        }

        function setMissingLinkOptions() {
            const hasAnyMLparam = CC7MLParamMap.map((pm) => pm.urlp).some((prop) => params.hasOwnProperty(prop));
            // We only adjust the missing link settings if there is at least one such parameter in the URL
            if (hasAnyMLparam) {
                for (const pm of CC7MLParamMap) {
                    $(`#${pm.id}`).prop("checked", params[pm.urlp] ? true : false);
                }
                $("#saveSettingsChanges").trigger("click");
            }
        }

        switch (matchedView) {
            case CC7.VIEWS.TABLE:
            case CC7.VIEWS.LIST:
            case CC7.VIEWS.STATS:
                // handle the "only" (i.e. subset) and gender parameter(s)
                const matchedOption = validSelectOption("#cc7Subset option", params.only || "all");
                if (matchedOption) {
                    if (matchedOption != $("#cc7Subset").val()) PeopleTable.setSubsetTo(matchedOption);
                    if (matchedOption == "missing-links" && matchedView != CC7.VIEWS.STATS) {
                        setMissingLinkOptions();
                        PeopleTable.showMissingLinksCheckboxes();
                    } else {
                        $("#mlButtons").hide();
                    }
                }
                const urlParam = params.gender?.charAt(0) || "";
                $("#cc7Gender").val(CC7Utils.genderValue(urlParam));
                break;

            case CC7.VIEWS.MISSING_LINKS:
                setMissingLinkOptions();
                break;

            case CC7.VIEWS.CIRCLES:
                const displayParam = params.display?.toLowerCase() || "inits";
                // We only adjust the circles settings if there is at least one such parameter in the URL
                if (
                    params.hasOwnProperty("display") ||
                    CC7CirclesParamMap.map((pm) => pm.urlp).some((prop) => params.hasOwnProperty(prop))
                ) {
                    $('input[name="circlesDisplayType"]').each(function () {
                        if ($(this).val().toLowerCase() === displayParam) {
                            $(this).prop("checked", true);
                            return false;
                        }
                    });
                    for (const pm of CC7CirclesParamMap) {
                        $(`#${pm.id}`).prop("checked", params[pm.urlp] ? true : false);
                    }
                    $("#saveSettingsChanges").trigger("click");
                }
                break;

            case CC7.VIEWS.HIERARCHY:
                break;

            default:
                console.error(`Unknown view: ${theView}`);
                break;
        }
    }

    static resetHeader() {
        $("#degreesTable").show();
        $("#wideTableButton").show();
        $("#savePeople").show();
        $("#loadButton").show();
        $("#cc7csv").show();
        $("#cc7excel").show();
        $("#getExtraDegrees").show();
        $("#getDegreeButton").show();
        if (PeopleTable.PREVIOUS_SUBSET) {
            PeopleTable.setSubsetTo(PeopleTable.PREVIOUS_SUBSET);
            if (PeopleTable.PREVIOUS_SUBSET != "missing-links") {
                $("#mlButtons").hide();
            }
            PeopleTable.PREVIOUS_SUBSET = null;
        }
        $("#cc7Subset").show();
        $("#cc7Gender").show();
        $("#ancReport").show();
        $("label[for='getExtraDegrees']").show();
        $("#ml-count").remove();
        wtViewRegistry.showInfoPanel();
        CC7.updateURL();
    }

    static setSubsetTo(value) {
        $("#cc7Subset").val(value).trigger("change.select2");
    }
}

const showTable = PeopleTable.showTable;
const PRIVACY_LEVELS = PeopleTable.PRIVACY_LEVELS;
const RESEARCH_STATUS = PeopleTable.RESEARCH_STATUS;
