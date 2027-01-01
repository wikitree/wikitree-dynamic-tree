window.DescendantsView = class DescendantsView extends View {
    meta() {
        return {
            title: "Descendants",
            description: "Show descendants.",
            docs: "",
        };
    }

    close() {
        // Another view is about to be activated, retore the original overflow value of view-container
        $("#view-container").css("overflow", "");
        $("body").removeClass("descendants report-mode");

        function removeEventListeners() {
            const container_selector = "#view-container";
            for (let key of ["Childless", "WTID", "Aboville", "Dates", "Spouses"]) {
                $(container_selector).off("click", `#show${key}`);
            }
            $(container_selector).off("click", "#showBios");
            $(container_selector).off("click", "#checkboxIndicator");
            $(container_selector).off("click", "#showHelp,#closeHelp");
            $(container_selector).off("click", "li");
            $(document).off("click", ".profileLink");
            $(container_selector).off("click", ".load-more");
            $(container_selector).off("change click", "#generationSelect");
            $(container_selector).off("click", "#excelOut");
            $(container_selector).off("click", "#showPlaces");
            $(container_selector).off("click", ".collapse");
            $(container_selector).off("click", "a.switch");
            $(container_selector).off("click", "#xButton");
            $(container_selector).off("click", "#yButton");
            $(container_selector).off("click", "#mtButton");
            $(container_selector).off("click", ".moreDetailsEye");
            $(container_selector).off("click", "#downloadCSV");
            $(container_selector).off("click", ".highlightCheckbox");
            $(container_selector).off("change", "#dateFormatSelect,#dateDataStatusSelect");
            $("#remove").off("click");
        }

        removeEventListeners();
    }

    init(container_selector, person_id) {
        const sharedFormatId = window.DateFormatOptions ? window.DateFormatOptions.getStoredFormatId() : null;
        const sharedFormatValue = window.DateFormatOptions
            ? window.DateFormatOptions.getFormatValue(sharedFormatId, "descendants")
            : null;
        const sharedStatusFormat = window.DateFormatOptions ? window.DateFormatOptions.getStoredStatusFormat() : null;
        window.descendantsSettings = {
            dateFormat: sharedFormatValue || localStorage.getItem("descendantsDateFormat") || "ISO",
            dateFormatId:
                sharedFormatId ||
                (window.DateFormatOptions
                    ? window.DateFormatOptions.getFormatIdFromDescendants(
                          localStorage.getItem("descendantsDateFormat") || "ISO"
                      )
                    : null) ||
                "iso",
            dateDataStatusFormat:
                sharedStatusFormat || localStorage.getItem("descendantsDateDataStatusFormat") || "abbreviations",
            showWTID:
                localStorage.getItem("descendantsShowWTID") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowWTID"))
                    : false,
            showPlaces:
                localStorage.getItem("descendantsShowPlaces") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowPlaces"))
                    : true,
            showAboville:
                localStorage.getItem("descendantsShowAboville") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowAboville"))
                    : false,
            showDates:
                localStorage.getItem("descendantsShowDates") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowDates"))
                    : true,
            showSpouses:
                localStorage.getItem("descendantsShowSpouses") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowSpouses"))
                    : false,
            showChildless:
                localStorage.getItem("descendantsShowChildless") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowChildless"))
                    : true,
            showBios:
                localStorage.getItem("descendantsShowBios") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowBios"))
                    : true,
            showPhotos:
                localStorage.getItem("descendantsShowPhotos") !== null
                    ? JSON.parse(localStorage.getItem("descendantsShowPhotos"))
                    : false,
        };

        if (window.DateFormatOptions) {
            window.DateFormatOptions.setStoredFormatId(window.descendantsSettings.dateFormatId);
            window.DateFormatOptions.setStoredStatusFormat(window.descendantsSettings.dateDataStatusFormat);
        }

        $("body").removeClass("report-mode").addClass("descendants");
        const help = $(
            `<div id='descendantsHelp'>
            <h2>Descendants</h2><button class="x small" id="closeHelp">x</button>
                <ul>
                    <li>Descendants are loaded 4 generations at a time.</li>
                    <li>Click on the profile link to open the profile in a new tab.</li>
                    <li>Click on the arrow (▶) (or most of the rest of the box) to expand or collapse a person's child list.  
                        No arrow means no children and therefore no descendants.</li>   
                    <li>The "Show to Generation [x]" box shows all the descendants who have been loaded up to that generation. 
                        You may need to expand a lot more lines to see all the descendants. 
                        Clicking the box shows up to the current number of generations; changing it changes it.</li>
                    <li><span class='btn btn-secondary btn-sm'>X</span> shows only the descendants who may have an X chromosome from the primary person.</li>
                    <li id="yExplanation"><span class='btn btn-secondary btn-sm'>Y</span> shows only the descendants who may have a Y chromosome from the primary person.</li>
                    <li id="mtExplanation"><span class='btn btn-secondary btn-sm'>MT</span> shows only the descendants who may have mitochondrial DNA from the primary person. 
                        Clicking MT twice removes all deceased males.</li>
                    <li><label><input type="checkbox">Spouses</label> shows or hides all spouses.</li>
                    <li><label><input type="checkbox">Childless</label> Shows or hides any descendants who have/had no children.</li>
                    <li><label><input type="checkbox">Dates:</label> shows or hides dates.</li>
                    <li>The two dropdown boxes after the Dates checkbox control the date format.</li>
                    <li><label><input type="checkbox">Places</label> shows or hides birth and death places.</li>
                    <li><label><input type="checkbox">WT ID</label> shows or hides WikiTree IDs.</li>
                    <li><label><input type="checkbox">Aboville #</label> shows or hides Aboville numbers. <br>
                    e.g. 1.3.4 = primary person's 1st child's 3rd child's 4th child.</li>
                    <li><span class='btn btn-secondary btn-sm'>CSV</span> downloads a CSV file of the descendants. This is formatted in a special way.</li>
                    <li><span class='btn btn-secondary btn-sm'>Excel</span> downloads an Excel file of the descendants. 
                    This lists each of the currently loaded descendants in the order shown on this page, 
                    with their Aboville number and spouse data.</li>
                    <li><span class='btn btn-secondary btn-sm'>Save as web page</span> (in Report View) saves the finished report as a single file which opens in any browser, 
                    with working links. Use this on an iPhone or iPad, where saving as a PDF removes the links.</li>
                    <li>📝 shows the person's biography and sources. This reveals the <label><input type="checkbox">Biographies</label> checkbox. This can show or hide all bios which have been loaded.</li>
                    <li>The small checkbox after the biography button highlights the person. 
                    This is useful when you're looking up and down the page and you're likely to forget which Jean or Marie you were looking at.</li>
                    <li>The small button in the top right of each person's box hides or shows that person and their line.</li>
                    <li>The colour on the left border of each person shows which of their parent's spouses was their other parent.  
                    1st: Green; 2nd: Red; 3rd: Gold; etc.</li>
                </ul>
            </div>`
        );

        $(container_selector).append(help);

        const $descendantsHelp = $("#descendantsHelp");

        $descendantsHelp.draggable();

        const dateFormatOptionsHtml = window.DateFormatOptions
            ? window.DateFormatOptions.buildFormatOptionsHtml(window.descendantsSettings.dateFormatId)
            : "";
        const dateStatusOptionsHtml = window.DateFormatOptions
            ? window.DateFormatOptions.buildStatusOptionsHtml(window.descendantsSettings.dateDataStatusFormat)
            : "";
        $(`<div id='descendantsButtons'>
        <fieldset id="helpEtc">
        <span id="viewSwitcher">
            <button class='btn btn-sm active' id='viewTree' title="Switch to Tree View">Tree View</button>
            <button class='btn btn-sm' id='viewReport' title="Switch to Report View">Report View</button>
        </span>
        <button class='btn btn-secondary btn-sm download' id='downloadCSV' title="Download data as CSV">CSV</button>
        <button class='btn btn-secondary btn-sm download' id='excelOut' title="Download data as Excel">Excel</button>
        <button class='btn btn-secondary btn-sm' id='printReport' title="Print the current view">Print</button>
        <button class='btn btn-secondary btn-sm' id='showHelp' title="Show help">?</button>
        </fieldset>

        <fieldset id="treeViewControls">
            <button class='btn btn-secondary btn-sm' id='remove' style='display:none' title="Remove selected item"></button>
            <button class='btn btn-secondary btn-sm dna off' id='xButton' title="Toggle people with a possible X chromosome from the primary person">X</button>
            <button class='btn btn-secondary btn-sm dna off' id='yButton' title="Toggle people with a Y chromosome from the primary person">Y</button>
            <button class='btn btn-secondary btn-sm dna off' id='mtButton' title="Click to show only descendants with mtDNA from the primary person">MT</button>
            <select id="generationSelect" title="Select generation"></select>
            <label title="Show spouses"><input type="checkbox" id="showSpouses">Spouses</label>
            <label title="Show childless"><input type="checkbox" id="showChildless">Childless</label>
            <label title="Show birth and death places"><input type="checkbox" id="showPlaces">Places</label>
            <label title="Show WikiTree IDs"><input type="checkbox" id="showWTID">WikiTree ID</label>
            <label title="Show biographies" id="showBiosLabel"><input type="checkbox" id="showBios"><span id="checkboxIndicator"></span>Biographies</label>
        </fieldset>
        <fieldset id="sharedControls">
            <label><input type="checkbox" id="showDates" title="Show dates">Show:</label>
            <select id="dateDataStatusSelect" title="Select date data status format">
                ${dateStatusOptionsHtml}
            </select>
            <select id="dateFormatSelect" title="Select date format">
                ${dateFormatOptionsHtml}
            </select>
            <label title="Show Aboville numbers"><input type="checkbox" id="showAboville">Aboville #</label>
            <label title="Show images"><input type="checkbox" id="showPhotos">Images</label>
        </fieldset>
        <fieldset id="reportControls">
            <select id="reportGenerationSelect" title="Max generations for report"></select>
            <button class='btn btn-secondary btn-sm' id='buildReport' title="Generate a Family Tree Maker–style report">Build report</button>
            <button class='btn btn-secondary btn-sm' id='cancelReport' disabled title="Cancel report generation">Cancel</button>
            <button class='btn btn-secondary btn-sm' id='saveReportHtml' disabled title="Save the report as a web page file, with working links">Save as web page</button>
            <label id="reportSpouseFilterLabel" title="Limit report to descendants with one spouse">Spouse filter:
                <select id="reportSpouseFilter">
                    <option value="all">All spouses</option>
                </select>
            </label>
            <span id='reportStatusText'></span>
        </fieldset>

        </div>`).appendTo($(container_selector));

        const $reportWrapper = $("#descendantsReportWrapper");
        if ($reportWrapper.length === 0) {
            $(
                `<div id='descendantsReportWrapper' class='hidden'><div id='descendantsReportStatus'></div><div id='descendantsReport'></div></div>`
            ).insertAfter("#descendantsButtons");
        } else {
            $reportWrapper.insertAfter("#descendantsButtons");
        }

        // Sync report wrapper classes with current settings
        $("#descendantsReportWrapper")
            .toggleClass("aboville-mode", !!window.descendantsSettings.showAboville)
            .toggleClass("show-photos", !!window.descendantsSettings.showPhotos);

        //Set up the checkboxes
        const settings = [
            {
                key: "Childless",
                style: "hideChildlessStyle",
                selector: '[data-haschildren="0"]',
                variable: window.descendantsSettings.showChildless,
            },
            {
                key: "WTID",
                style: "hideWTIDStyle",
                selector: " .wtid",
                variable: window.descendantsSettings.showWTID,
            },
            {
                key: "Aboville",
                style: "hideAbovilleStyle",
                selector: " .aboville",
                variable: window.descendantsSettings.showAboville,
            },
            {
                key: "Dates",
                style: "hideDatesStyle",
                selector: " .datesOnly, #descendants li.person .birthDeathDate, #descendants li.person .spouseDates",
                variable: window.descendantsSettings.showDates,
            },
            {
                key: "Spouses",
                style: "hideSpousesStyle",
                selector: " .spouse",
                variable: window.descendantsSettings.showSpouses,
            },
            {
                key: "Photos",
                style: "hidePhotosStyle",
                selector: " .tree-photo",
                variable: window.descendantsSettings.showPhotos,
            },
        ];

        settings.forEach(({ key, style, selector, variable }) => {
            // Initialize visibility toggle
            if (variable == true) {
                $(`#show${key}`).prop("checked", true).addClass("on");
            }
            toggleVisibility(style, selector, `show${key}`);

            // Register click handler
            $(container_selector).off("click", `#show${key}`);
            $(container_selector).on("click", `#show${key}`, function (e) {
                const isChecked = $(this).prop("checked");
                toggleVisibility(style, selector, `show${key}`);
                window.descendantsSettings[`show${key}`] = isChecked; // Update the actual variable value
                localStorage.setItem(`descendantsShow${key}`, isChecked); // Store the value in local storage
                if ($(this).prop("id") == "showDates") {
                    toggleDateVisibility();
                }
                if ($(this).prop("id") == "showAboville") {
                    $("#descendantsReportWrapper").toggleClass("aboville-mode", isChecked);
                }
                if ($(this).prop("id") == "showPhotos") {
                    $("#descendantsReportWrapper").toggleClass("show-photos", isChecked);
                }
            });
        });

        // Initialize visibility toggle for biographies
        if (window.descendantsSettings.showBios == true) {
            $("#showBios").prop("checked", true);
        } else {
            $("#showBios").prop("checked", false);
        }

        $(container_selector).off("click", "#showBios");
        $(container_selector).on("click", "#showBios", function (e) {
            // If this is checked, show all bios; if unchecked, hide all bios
            if ($(this).prop("checked")) {
                $(".biography").addClass("visible");
            } else {
                $(".biography").removeClass("visible");
            }
            $(this).removeClass("half-checked");
            window.descendantsSettings.showBios = $(this).prop("checked"); // Update the actual variable value
            localStorage.setItem("descendantsShowBios", $(this).prop("checked")); // Store the value in local storage
        });

        $(container_selector).off("click", "#checkboxIndicator");
        // Initialize visibility toggle for biographies
        $(container_selector).on("click", "#checkboxIndicator", function (e) {
            const $checkbox = $(this).prev("#showBios");
            const isChecked = $checkbox.prop("checked");
            const isHalfChecked = $checkbox.hasClass("half-checked");

            if (isHalfChecked || isChecked) {
                $checkbox.prop("checked", false);
            } else {
                $checkbox.prop("checked", true);
            }

            $checkbox.removeClass("half-checked");

            // Trigger the original checkbox's click event
            $checkbox.click();
        });

        if (window.descendantsSettings.showPlaces == true) {
            $("#showPlaces").prop("checked", true).addClass("on");
        }
        toggleDateVisibility();

        // View Switcher Handlers
        $(container_selector).off("click", "#viewTree");
        $(container_selector).on("click", "#viewTree", function (e) {
            e.preventDefault();
            setDescendantsDisplayMode(false);
        });

        $(container_selector).off("click", "#viewReport");
        $(container_selector).on("click", "#viewReport", function (e) {
            e.preventDefault();
            setDescendantsDisplayMode(true);

            // Build report if empty (first run)
            // Use a check length to ensure we don't rebuild if satisfied.
            if ($("#descendantsReport").children().length === 0) {
                startReportBuild();
            }
            refreshReportSpouseFilterOptions();
        });

        $(container_selector).off("click", "#showHelp,#closeHelp");
        $(container_selector).on("click", "#showHelp,#closeHelp", function (e) {
            $("#descendantsHelp").toggle();
        });

        // Attach click event listener to 'li' elements
        $(container_selector).off("click", "li");
        $(container_selector).on("click", "li", function (e) {
            e.stopImmediatePropagation(); // Stop the event from bubbling up to parent 'li' elements
            const $childrenUl = $(this).children("ul.personList");
            if ($childrenUl.children().length == 0 && $(this).children(".load-more").length == 0) {
                return;
            }
            const $arrow = $(this).children(".arrow");
            const wasExpanded = $childrenUl.hasClass("expanded");
            $childrenUl.toggleClass("expanded");
            $arrow.toggleClass("rotated");
            if (
                !wasExpanded &&
                $(this).attr("data-directchildrenloaded") !== "1" &&
                $(this).children(".load-more").length > 0
            ) {
                $(this).children(".load-more").trigger("click");
            }
        });
        $(container_selector).append(
            $("<img src='https://apps.wikitree.com/apps/beacall6/images/tree.gif' id='shakyTree'>")
        );
        fetchDescendants(person_id, 1);
        $("#shakyTree").show();

        $(document).off("click", ".profileLink");
        $(document).on("click", ".profileLink", function (e) {
            e.preventDefault();
            e.stopPropagation();
            window.open($(this).attr("href"), "_blank");
        });

        $(container_selector).off("click", ".load-more");
        $(container_selector).on("click", ".load-more", function (e) {
            loadMore(e);
        });

        $(container_selector).off("change click", "#generationSelect");
        $(container_selector).on("change click", "#generationSelect", function (e) {
            showUpToGeneration();
        });

        $(container_selector).off("click", "#reportModeToggle");
        $(container_selector).on("click", "#reportModeToggle", function () {
            const isOn = $(this).prop("checked");
            setDescendantsDisplayMode(isOn);
            $("#printReport").prop("disabled", !isOn);
        });

        $(container_selector).off("click", "#buildReport");
        $(container_selector).on("click", "#buildReport", function (e) {
            e.preventDefault();
            startReportBuild();
        });

        $(container_selector).off("click", "#cancelReport");
        $(container_selector).on("click", "#cancelReport", function (e) {
            e.preventDefault();
            cancelReportBuild();
        });

        $(container_selector).off("change", "#reportSpouseFilter");
        $(container_selector).on("change", "#reportSpouseFilter", function () {
            const restart = () => startReportBuild();
            if (reportState.running) {
                updateReportStatus("Restarting report with spouse filter...");
                reportState.cancel = true;
                const interval = setInterval(() => {
                    if (!reportState.running) {
                        clearInterval(interval);
                        restart();
                    }
                }, 150);
            } else {
                restart();
            }
        });

        $(container_selector).off("click", "#saveReportHtml");
        $(container_selector).on("click", "#saveReportHtml", function (e) {
            e.preventDefault();
            saveReportAsHtml();
        });

        $(container_selector).off("click", "#printReport");
        $(container_selector).on("click", "#printReport", function (e) {
            e.preventDefault();
            refreshReportSpouseFilterOptions();
            window.print();
        });

        $(container_selector).off("click", "#excelOut");
        $(container_selector).on("click", "#excelOut", function (e) {
            descendantsExcelOut();
        });

        $(container_selector).off("click", "#showPlaces");
        $(container_selector).on("click", "#showPlaces", function (e) {
            localStorage.setItem("descendantsShowPlaces", $(this).prop("checked"));
            toggleDateVisibility();
        });

        $(container_selector).off("click", ".collapse");
        $(container_selector).on("click", ".collapse", function (e) {
            e.preventDefault();
            e.stopPropagation();
            collapseThis(e);
        });

        $(container_selector).off("click", "a.switch");
        $(container_selector).on("click", "a.switch", function (e) {
            e.preventDefault();
            e.stopPropagation();
            // Open the link in a new tab
            // The link is window.location.href with #name=[wtid] changed to #name=${$this).data("name")}
            const link = window.location.href.replace(/#name=.*?&/, `#name=${$(this).data("name")}&`);
            window.open(link, "_blank");
        });

        $(container_selector).off("click", "#xButton");
        $(container_selector).on("click", "#xButton", function (e) {
            if ($(this).hasClass("off")) {
                turnOffOtherButtons();
                $("li.person").addClass("hidden");

                // Initialize and store the initial state of li.person elements
                var initialXState = {};
                $("li.person").each(function (i, el) {
                    initialXState[i] = $(el).is(":visible");
                });

                $("[data-x='1']").show();
                $("[data-x='0']").hide();
                $(this).toggleClass("off");
                $(this).toggleClass("on");

                // Store the initial state in the button's data attribute
                $(this).data("initialXState", initialXState);
            } else {
                // Retrieve the initial state from the button's data attribute
                var initialXState = $(this).data("initialXState");

                // Restore the initial state of li.person elements
                $("li.person").each(function (i, el) {
                    if (initialXState[i]) {
                        $(el).show();
                    } else {
                        $(el).hide();
                    }
                });

                $("[data-x='1']").show();
                $("[data-x='0']").show();
                $(this).toggleClass("off");
                $(this).toggleClass("on");
                showUpToGeneration();
            }
        });

        $(container_selector).off("click", "#yButton");
        $(container_selector).on("click", "#yButton", function (e) {
            if ($(this).hasClass("off")) {
                turnOffOtherButtons();
                $("li.person").addClass("hidden");

                // Initialize and store the initial state of li.person elements
                var initialYState = {};
                $("li.person").each(function (i, el) {
                    initialYState[i] = $(el).is(":visible");
                });

                $("[data-ydna='1']").show();
                $("[data-ydna='0']").hide();
                $(this).toggleClass("off");
                $(this).toggleClass("on");

                // Store the initial state in the button's data attribute
                $(this).data("initialYState", initialYState);
            } else {
                // Retrieve the initial state from the button's data attribute
                var initialYState = $(this).data("initialYState");

                // Restore the initial state of li.person elements
                $("li.person").each(function (i, el) {
                    if (initialYState[i]) {
                        $(el).show();
                    } else {
                        $(el).hide();
                    }
                });

                $("[data-ydna='1']").show();
                $("[data-ydna='0']").show();
                $(this).toggleClass("off");
                $(this).toggleClass("on");
                showUpToGeneration();
            }
        });

        $("#dateFormatSelect").val(window.descendantsSettings.dateFormatId);
        $("#dateDataStatusSelect").val(window.descendantsSettings.dateDataStatusFormat);

        // Variable to keep track of the initial state of ul.personList elements
        let initialPersonListState = {};

        $(container_selector).off("click", "#mtButton");
        $(container_selector).on("click", "#mtButton", function () {
            $("#shakyTree").show();
            if ($(this).hasClass("off")) {
                turnOffOtherButtons();
                $("li.person").addClass("hidden");

                // Store the initial state of ul.personList elements
                initialPersonListState = {};
                $("ul.personList").each(function (i, el) {
                    initialPersonListState[i] = $(el).hasClass("expanded");
                });

                $("[data-mtdna='1']").each((i, el) => {
                    $(el).show();
                    const parent_li = $(el).parents("li").first();
                    const parent_ul = parent_li.find("ul.personList");
                    if (!parent_ul.hasClass("expanded")) {
                        // Only click if the ul.personList is hidden
                        parent_li.click();
                    }
                });

                $("#mtButton").removeClass("off");
                $("#mtButton").addClass("on");
                $("#mtButton").attr("title", "Click again to remove deceased males");
            } else if ($(this).hasClass("on")) {
                // hide dead males
                $("[data-mtdna='1']").each((i, el) => {
                    if ($(el).attr("data-gender") == "Male" && !isAlive($(el))) {
                        $(el).hide();
                    } else {
                        $(el).show();
                    }
                });
                $("#mtButton").addClass("hideMales");
                $("#mtButton").removeClass("on");
                $("#mtButton").attr("title", "Click again to return to the former state");
            } else {
                $("li.person").removeClass("hidden");
                $("[data-mtdna='1']").show();
                $("[data-mtdna='0']").show();

                // Restore the initial state of ul.personList elements
                $("ul.personList").each(function (i, el) {
                    if (initialPersonListState[i]) {
                        $(el).show().addClass("expanded");
                    } else {
                        $(el).hide().removeClass("expanded");
                    }
                });

                $("#mtButton").addClass("off");
                $("#mtButton").removeClass("hideMales");
                showUpToGeneration();
                $("#mtButton").attr("title", "Click to show only descendants with mtDNA from the primary person");
            }
            $("#shakyTree").hide();
        });

        $(container_selector).off("click", ".moreDetailsEye");
        $(container_selector).on("click", ".moreDetailsEye", function (e) {
            e.stopImmediatePropagation();
            const $biography = $(this).closest("li").children(".biography");
            if ($biography.length > 0) {
                $biography.toggleClass("visible");
                updateShowBiosState();
            } else {
                addBio($(this).data("name")).then(() => {
                    updateShowBiosState();
                });
            }
        });

        $(container_selector).off("click", "#downloadCSV");
        $(container_selector).on("click", "#downloadCSV", function (e) {
            e.stopImmediatePropagation();
            makeCSVFile();
        });

        $(container_selector).off("click", ".highlightCheckbox");
        $(container_selector).on("click", ".highlightCheckbox", function (e) {
            e.stopImmediatePropagation();
            if ($(this).is(":checked")) {
                $(this).closest("li").addClass("highlighted");
            } else {
                $(this).closest("li").removeClass("highlighted");
            }
        });

        $(container_selector).off("change", "#dateFormatSelect,#dateDataStatusSelect");
        $(container_selector).on("change", "#dateFormatSelect,#dateDataStatusSelect", function (e) {
            e.stopImmediatePropagation();
            const formatId = $("#dateFormatSelect").val();
            const statusFormat = $("#dateDataStatusSelect").val();
            const mappedFormat = window.DateFormatOptions
                ? window.DateFormatOptions.getFormatValue(formatId, "descendants")
                : {
                      iso: "ISO",
                      mdy: "MDY",
                      smdy: "sMDY",
                      dmy: "DMY",
                      dsmy: "DsMY",
                      y: "Y",
                  }[formatId] || formatId;

            if (window.DateFormatOptions) {
                window.DateFormatOptions.setStoredFormatId(formatId);
                window.DateFormatOptions.setStoredStatusFormat(statusFormat);
            }

            localStorage.setItem("descendantsDateFormat", mappedFormat);
            localStorage.setItem("descendantsDateDataStatusFormat", statusFormat);
            window.descendantsSettings.dateFormatId = formatId;
            window.descendantsSettings.dateDataStatusFormat = statusFormat;
            window.descendantsSettings.dateFormat = mappedFormat;
            changeDateFormat(window.descendantsSettings.dateFormat);
        });

        $("#view-container").css("overflow", "inherit");
    }
};

// Normalize WikiTree asset URLs (images are served from the main www host)
const WIKITREE_BASE_URL = "https://www.wikitree.com";

function buildWikiTreeUrl(path = "") {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) {
        return path;
    }
    if (path.startsWith("//")) {
        return `https:${path}`;
    }
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${WIKITREE_BASE_URL}${normalizedPath}`;
}

// Prefer API-provided photo URLs; if only a bare filename is present, skip to avoid bad paths
function getPhotoUrl(primary, fallback) {
    const candidate = primary || fallback || "";
    if (!candidate) return "";
    const trimmed = String(candidate).trim();

    // Already absolute or protocol-relative
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("//")) {
        return buildWikiTreeUrl(trimmed);
    }

    // Relative paths that include at least one slash can be safely prefixed
    if (trimmed.includes("/")) {
        return buildWikiTreeUrl(trimmed);
    }

    // Bare filenames (e.g., Adams-12-3.jpg) cannot be resolved without hash path; return empty
    return "";
}

function turnOffOtherButtons() {
    $("#xButton").addClass("off");
    $("#xButton").removeClass("on");
    $("#yButton").addClass("off");
    $("#yButton").removeClass("on");
    $("#mtButton").addClass("off");
    $("#mtButton").removeClass("on");
}

function isAlive(person) {
    const currentYear = new Date().getFullYear();

    if (person.data("death-year")) {
        return false;
    }

    if (person.data("birth-year")) {
        const birthYear = parseInt(person.data("birth-year"));
        if (birthYear < currentYear - 100) {
            return false;
        }
    }
}

function assignGenerationAndAboville() {
    rows = [];
    visited = new Set();
    // Initial call on root li
    const rootLi = document.querySelector("li#primaryPerson");
    if (!rootLi) {
        console.warn("[Descendants] No #primaryPerson node found; skipping generation/Aboville assignment.");
        return;
    }
    processLi(rootLi, 0);
    const uls = $("ul.personList");
    uls.each(function () {
        $(this)
            .children()
            .each(function (index) {
                $(this).attr("data-birth-order", parseInt(index + 1));
            });
    });
    $("li.person").each(function () {
        if ($(this).data("aboville") == undefined && $(this).prop("id") !== "primaryPerson") {
            let el = $(this);
            let aboville = el.data("birth-order") || "1"; // Start with current element's birth-order

            // Find the closest ancestor that's a 'li.person' or '#primaryPerson'
            let parentPerson = el.closest("ul.personList").closest("li.person");

            while (parentPerson.length > 0 && parentPerson.prop("id") !== "primaryPerson") {
                let newNum = parentPerson.data("birth-order");
                if (typeof newNum === "undefined") {
                    newNum = 1;
                }
                aboville = newNum + "." + aboville;

                // Move to the next ancestor
                parentPerson = parentPerson.closest("ul.personList").closest("li.person");
            }

            el.data("aboville", aboville).attr("data-aboville", aboville);
            el.find(".nameAndBio").children(".aboville").text(aboville);
        }
    });

    $("#primaryPerson").data("aboville", 0).children(".aboville").text("0");
}

function changeDateFormat(format) {
    $("span.birthDeathDetails,span.datesOnly,dl.spouse").each(function () {
        const theLi = $(this).closest("li");

        const birthDateSpan = $(this).children("span.birthDate");
        const birthStatus = theLi.data("birth-date-status") || "";
        const birthDate = theLi.data("birth-date") || "";
        let newBirthDate = convertDate(birthDate, format, birthStatus);
        if (newBirthDate) {
            newBirthDate = newBirthDate.trim();
        }
        if (newBirthDate == 0) {
            newBirthDate = "";
        }
        birthDateSpan.text(newBirthDate);

        // marriage date
        const marriageDateSpan = $(this).children("dt.marriageDate");
        marriageDateSpan.each(function () {
            let marriageDate = $(this).data("marriage-date") || "";
            if (marriageDate) {
                marriageDate = marriageDate.toString().replace(/^(\d{4})(\d{2})(\d{2})/, "$1-$2-$3");
                let newMarriageDate = convertDate(marriageDate, format, "");
                if (newMarriageDate) {
                    newMarriageDate = newMarriageDate.trim();
                }
                if (newMarriageDate == 0) {
                    newMarriageDate = "";
                }
                $(this).text(newMarriageDate);
            }
        });
        // death date
        const deathDateSpan = $(this).children("span.deathDate");
        const deathStatus = theLi.data("death-date-status") || "";
        const deathDate = theLi.data("death-date") || "";
        let newDeathDate = convertDate(deathDate, format, deathStatus);
        if (newDeathDate) {
            newDeathDate = newDeathDate.trim();
        }
        if (newDeathDate == 0) {
            newDeathDate = "";
        }
        deathDateSpan.text(newDeathDate);
    });
}

function loadMore(e) {
    e.stopPropagation(); // Prevent the click from triggering the li click event
    let target = $(e.target);
    // if e.target is an img, then target is the parent button tag
    if (target.is("img")) {
        target = $(target).parent();
    }
    target.prop("disabled", true).addClass("loading");
    const theLI = target.closest("li");
    const $childrenUl = theLI.children("ul.personList");
    const $arrow = theLI.children(".arrow");
    if (!$childrenUl.hasClass("expanded")) {
        $childrenUl.addClass("expanded");
        $arrow.addClass("rotated");
    }

    // Show a loading gif so it's clear that more descendants are being fetched, but
    // only when there's nothing to see yet: if the next generation is already
    // displayed (the fetch is just completing/deepening in the background) we don't
    // need the gif. We also delay it slightly so fast loads never flash it.
    const nextGenerationAlreadyShown = $childrenUl.children("li").length > 0;
    const $spinner = $(
        "<img class='loadingDescendants' src='https://apps.wikitree.com/apps/beacall6/images/tree.gif' alt='Loading' title='Loading descendants…'>"
    );
    const spinnerTimer = nextGenerationAlreadyShown
        ? null
        : setTimeout(() => {
              target.after($spinner);
          }, 400);

    let person_id = target.parent().data("id");
    let generation = target.parent().children("ul.personList").data("generation");
    fetchDescendants(person_id, generation)
        .catch((error) => {
            console.error(error);
        })
        .finally(() => {
            clearTimeout(spinnerTimer);
            $spinner.remove();
            if (target[0]?.isConnected) {
                target.prop("disabled", false).removeClass("loading");
            }
        });
}

function showUpToGeneration() {
    // Show all generations up to the selected generation and hide the rest
    const selectedGeneration = $("#generationSelect").val();
    $("#descendants ul.personList").each(function () {
        var generation = $(this).data("generation");
        if (generation <= selectedGeneration) {
            $(this).addClass("expanded");
            $(this).closest("li").children(".arrow").addClass("rotated");
        } else {
            $(this).removeClass("expanded");
            $(this).closest("li").children(".arrow").removeClass("rotated");
        }
    });
}

const fields = [
    "BirthDate",
    "BirthDateDecade",
    "BirthLocation",
    "DataStatus",
    "DeathDate",
    "DeathDateDecade",
    "DeathLocation",
    "Derived.BirthName",
    "Derived.BirthNamePrivate",
    "Father",
    "FirstName",
    "Gender",
    "HasChildren",
    "Id",
    "IsRedirect",
    "LastNameAtBirth",
    "LastNameCurrent",
    "LastNameOther",
    "MiddleName",
    "Mother",
    "Name",
    "Nicknames",
    "Photo",
    "PhotoData",
    "Prefix",
    "RealName",
    "Suffix",
    "Spouses",
];

const reportFields = [...fields, "Bio", "bioHTML", "PhotoData", "Photo", "BurialLocation", "Occupation"];
const LOAD_MORE_BUTTON_HTML =
    "<button class='load-more small'><img src='https://www.wikitree.com/images/icons/descendant-link.gif'></button>";

function countDirectChildren(peopleById, personId) {
    return Object.values(peopleById || {}).filter((child) => child.Father == personId || child.Mother == personId)
        .length;
}

// The WikiTree descendants API returns any profile it treats as possibly-living
// (including public profiles with an unknown death date) as an anonymised node
// with a NEGATIVE Id and no Name. Those negative Ids are assigned per-response
// during traversal, so the *same* real person comes back as e.g. -3 from one
// query root and -46 from another. The old code re-keyed them as
// `${fetchRoot}_${negativeId}`, which produced a DIFFERENT synthetic Id on every
// fetch. Deduplication (which keys off the Id) then failed, so each overlapping
// descendants call re-added the same private person as a brand-new child — the
// cause of the same "Private" person appearing many times under one parent.
//
// Instead we build a STABLE synthetic Id from data the API returns consistently:
// the person's lineage anchored at its nearest real (positive) ancestor, plus
// gender and birth decade. The same private person therefore gets the same Id in
// every response and deduplicates correctly. `rootId` is no longer needed for the
// Id itself, but is kept in the signature for call-site compatibility.
function normalizeNegativePersonIds(rootId, peopleById) {
    if (!peopleById) {
        return;
    }

    const negativeKeys = Object.keys(peopleById).filter((key) => Number(key) < 0);
    if (negativeKeys.length === 0) {
        return;
    }

    const stableIdByNeg = {}; // original negative id (as string) -> stable "PVT-…" id
    const resolving = new Set(); // guard against malformed cyclic Father/Mother data

    // A stable token for a Father/Mother reference: the real ancestor id when the
    // parent is public, or the parent's own stable id when the parent is itself an
    // anonymised (negative) node present in this response.
    function refFor(parentId) {
        if (parentId === undefined || parentId === null || parentId === 0 || parentId === "0") {
            return "x";
        }
        const numeric = Number(parentId);
        if (!Number.isNaN(numeric) && numeric < 0) {
            return peopleById[parentId] ? stableFor(parentId) : "x";
        }
        return "R" + parentId; // real ancestor id, stable across responses
    }

    function stableFor(negId) {
        const negKey = String(negId);
        if (stableIdByNeg[negKey]) {
            return stableIdByNeg[negKey];
        }
        if (resolving.has(negKey)) {
            return "cyc"; // cyclic data: stop recursing
        }
        resolving.add(negKey);
        const person = peopleById[negKey] || {};
        const fatherRef = refFor(person.Father);
        const motherRef = refFor(person.Mother);
        const gender = (person.Gender || "").charAt(0);
        const decade =
            person.BirthDateDecade ||
            (person.BirthDate && person.BirthDate !== "0000-00-00" ? String(person.BirthDate).slice(0, 4) : "") ||
            "";
        const signature = `PVT-${fatherRef}|${motherRef}|${gender}|${decade}`.replace(/[^A-Za-z0-9_-]+/g, "_");
        resolving.delete(negKey);
        stableIdByNeg[negKey] = signature;
        return signature;
    }

    negativeKeys.forEach((key) => stableFor(key));

    // Distinct private siblings can share an identical signature (same parents,
    // gender and birth decade — e.g. two siblings both born in the 1990s). Append
    // a deterministic ordinal so they don't collapse into a single node within a
    // response, ordered by the (traversal-assigned) negative id for stability.
    const bySignature = {};
    negativeKeys.forEach((key) => {
        const sig = stableIdByNeg[key];
        (bySignature[sig] = bySignature[sig] || []).push(key);
    });
    Object.values(bySignature).forEach((keys) => {
        if (keys.length > 1) {
            keys.sort((a, b) => Number(b) - Number(a));
            keys.forEach((key, index) => {
                stableIdByNeg[key] = `${stableIdByNeg[key]}_${index}`;
            });
        }
    });

    // Re-key each anonymised person under its stable id. Two negatives that map to
    // the same stable id are indistinguishable private profiles and merge here.
    negativeKeys.forEach((key) => {
        const stableId = stableIdByNeg[key];
        const person = peopleById[key];
        person.Id = stableId;
        peopleById[stableId] = person;
        delete peopleById[key];
    });

    // Rewrite every Father/Mother reference that pointed at an original negative id.
    Object.values(peopleById).forEach((person) => {
        if (person.Father !== undefined && stableIdByNeg[String(person.Father)] !== undefined) {
            person.Father = stableIdByNeg[String(person.Father)];
        }
        if (person.Mother !== undefined && stableIdByNeg[String(person.Mother)] !== undefined) {
            person.Mother = stableIdByNeg[String(person.Mother)];
        }
    });
}

function initializeDirectChildrenState(peopleById) {
    Object.values(peopleById || {}).forEach((person) => {
        if (person && typeof person.DirectChildrenLoaded === "undefined") {
            person.DirectChildrenLoaded = false;
        }
    });
}

async function ensureCompleteDirectChildren(personId, peopleById) {
    const person = peopleById?.[personId];
    if (!person) {
        return;
    }

    if (!person.HasChildren) {
        person.DirectChildrenLoaded = true;
        return;
    }

    const initialDirectChildCount = countDirectChildren(peopleById, personId);
    const directChildren = await getPeopleWithRetry("test", personId, fields, {
        descendants: 1,
        resolveRedirect: 1,
    });
    const directChildrenById = directChildren?.[2] || {};

    normalizeNegativePersonIds(personId, directChildrenById);
    initializeDirectChildrenState(directChildrenById);

    Object.entries(directChildrenById).forEach(([id, directPerson]) => {
        const existingPerson = peopleById[id] || {};
        const mergedPerson = { ...existingPerson, ...directPerson };
        if (existingPerson.DirectChildrenLoaded === true) {
            mergedPerson.DirectChildrenLoaded = true;
        }
        peopleById[id] = mergedPerson;
    });

    peopleById[personId].DirectChildrenLoaded = true;

    const mergedDirectChildCount = countDirectChildren(peopleById, personId);
    if (mergedDirectChildCount > initialDirectChildCount) {
        console.info(
            `[Descendants] Added ${mergedDirectChildCount - initialDirectChildCount} missing direct child records for ${personId}.`
        );
    }
}

// Parent template
function createParentTemplate(parentData) {
    let marriageDate = convertDate(parentData.marriage_date, window.descendantsSettings.dateFormat) || "";
    return `
    <dt class='marriageDate'>${marriageDate}</dt>
    <dd data-id='${parentData.Id}' data-name="${parentData.Name}" data-fullname="${parentData.FullName}" data-dates="${parentData.Dates}">
      m. <a data-gender="${parentData.Gender}" href="https://www.wikitree.com/wiki/${parentData.Name}">${parentData.FullName}</a>
      ${parentData.Dates}
      <a class='switch' title="Switch to ${parentData.FullName}" data-name="${parentData.Name}">
        ↔️
      </a>
    </dd>  
  `;
}

function addParentToDOM(parent) {
    const $childLi = $(`li[data-father='${parent.Id}'],li[data-mother='${parent.Id}']`);

    const $childUl = $childLi.closest("ul.personList");

    // Create DL
    const $dl = $('<dl class="bdDatesLocations spouse"></dl>');

    parent.FullName = new PersonName(parent).withParts(["FullName"]);
    // Generate HTML from template
    parent.Dates = getDatesString(parent);
    const parentHtml = createParentTemplate(parent);

    $dl.append(parentHtml);

    // Insert before UL
    if ($childUl.prop("id") != "descendants") {
        $childUl.before($dl);
    }
}

function getDataStatus(person) {
    if (person.DataStatus) {
        keys = Object.keys(person.DataStatus);
        for (var i = 0; i < keys.length; i++) {
            if (person.DataStatus[keys[i]] == "uncertain" || person.DataStatus[keys[i]] == "guess") {
                person.DataStatus[keys[i]] = "~";
            } else if (person.DataStatus[keys[i]] == "certain") {
                person.DataStatus[keys[i]] = "";
            } else if (person.DataStatus[keys[i]] == "before") {
                person.DataStatus[keys[i]] = "<";
            } else if (person.DataStatus[keys[i]] == "after") {
                person.DataStatus[keys[i]] = ">";
            }
        }
    }
    return person.DataStatus;
}

function getDatesString(person) {
    let datesStr = "";
    const birthDate = getDatePart(person, "BirthDate");
    const deathDate = getDatePart(person, "DeathDate");
    if (birthDate) {
        datesStr += `(${birthDate}`;
    }
    if (deathDate) {
        datesStr += `–${deathDate})`;
    }
    return datesStr;
}

function getDatePart(person, part) {
    if (person[part]) {
        return person[part].split("-")[0];
    } else if (person[part + "Decade"]) {
        return person[part + "Decade"];
    }

    return "";
}

function getLineage($li) {
    let lineage = "";

    if ($li.parent().is("li")) {
        // Recursively get parent lineage
        lineage = getLineage($li.parent("li"));

        // Add gender of direct parent
        const gender = $li.parent().data("gender");
        let spouseGender = "x";
        if ($li.parent().children("dl").length) {
            spouseGender = $li.parent().children("dl").find("dd a").data("gender");
        }
        lineage += "; " + gender + ";" + spouseGender;
    }

    return lineage;
}

function makeCSVFile() {
    const rows = [];

    $("#descendants > li").each(function () {
        processLi($(this), "", false);
    });

    function processLi($li, lineage, isSpouse) {
        const id = $li.data("id");
        const name = $li.data("name");
        const fullName = $li.find("a.profileLink").first().text().trim();
        const dates = "(" + $li.data("birth-year") + "–" + $li.data("death-year") + ")";
        let generation = parseInt($li.closest("ul.personList").data("generation"));
        if ($li.closest("ul.personList").prop("id") == "descendants") {
            generation = 0;
        }

        const separator = "; ";
        const lineageSpaces = separator.repeat(generation * 2);
        generation += ":";

        let row = generation + "; " + lineageSpaces + ` [${name}|${fullName} ${dates}]`;

        // Check for spouse
        const $spouse = $li.children("dl").children("dd").first();
        if ($spouse.length) {
            const spouseId = $spouse.data("id");
            const spouseName = $spouse.data("name");
            const spouseFullName = $spouse.data("fullname");
            const spouseDates = $spouse.data("dates");
            if (spouseId && spouseName && spouseFullName) {
                row += `; [${spouseName}|${spouseFullName} ${spouseDates}]`;
            }
        }

        rows.push(row);

        // Process children
        $li.children("ul.personList")
            .children("li")
            .each(function () {
                const gender = $li.data("gender").toLowerCase().startsWith("m") ? "m" : "f";
                processLi($(this), lineage ? `${lineage}; ${gender}` : gender, false);
            });
    }

    const csv = rows.join("\n");
    downloadCsv(csv);
}

function downloadCsv(csv) {
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "data.csv";
    link.click();
}

// Save the finished report as a web page file (see views/shared/SaveAsWebPage.js).
function saveReportAsHtml() {
    const $wrapper = $("#descendantsReportWrapper");
    const $report = $wrapper.find("#descendantsReport");
    if (!$report.children().length) {
        updateReportStatus("Build the report first.");
        return;
    }

    const wtid = $report.find(".report-person").first().data("wtid") || "report";
    SaveAsWebPage.save({
        element: $wrapper[0],
        title: $report.find(".report-main-title").text().trim() || "Descendants report",
        fileName: `Descendants ${wtid}`,
        stylesheet: "views/descendants/descendants.css",
        // Only the rules that style the report itself: not the controls, and not the print rules.
        keepRule: (rule) => /\.report-(?!mode)|#descendantsReportWrapper/.test(rule.selectorText || ""),
        remove: "#descendantsReportStatus",
        button: document.getElementById("saveReportHtml"),
        css: "#descendantsReportWrapper { display: block; margin: 0; border: 0; }",
    });
}

async function mergeSpouseDetails(people, fields) {
    const spouseIds = [];
    const obj = people[2];
    const obj1 = obj;

    // Extracting spouse Ids and building a lookup object for easy merging later
    const spouseDetailsLookup = Object.entries(obj1).reduce((lookup, [personId, personData]) => {
        if (personData.Spouses) {
            // Changing the Spouses array into an object
            const spouseObj = {};
            personData.Spouses.forEach((spouse) => {
                const spouseId = spouse.Id ? String(spouse.Id) : null;
                if (spouseId) {
                    spouseIds.push(spouseId);
                    spouseObj[spouseId] = spouse;
                    lookup[spouseId] = { personId, spouse };
                }
            });
            personData.Spouses = spouseObj;
        }
        return lookup;
    }, {});

    if (spouseIds.length > 0) {
        $("#shakyTree").show();
        const spouses = await getPeopleWithRetry("TA_Descendants", spouseIds.join(","), fields, {
            resolveRedirect: 1,
        });
        const obj2 = spouses;

        // Merging spouse details in obj1 with corresponding details from obj2
        obj2.forEach((item) => {
            if (typeof item === "object") {
                Object.entries(item).forEach(([spouseId, spouseData]) => {
                    const lookupItem = spouseDetailsLookup[spouseId];
                    if (lookupItem) {
                        // Merging the existing spouse data with the new data from obj2
                        Object.assign(lookupItem.spouse, spouseData);
                    }
                });
            }
        });
        $("#shakyTree").hide();
    }

    return obj1; // Returning the merged object
}

// Wrapper around WikiTreeAPI.getPeople that retries transient network failures
// (e.g. ERR_CONNECTION_RESET, which surfaces as a rejected "Failed to fetch").
// The WikiTree API drops connections now and then; a short retry usually
// recovers without the user noticing. Note that a resolved response carrying a
// status string (e.g. "Limit exceeded.") is NOT a network error, so it is
// returned as-is rather than retried.
async function getPeopleWithRetry(appId, ids, fields, options = {}, attempts = 3) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            return await WikiTreeAPI.getPeople(appId, ids, fields, options);
        } catch (error) {
            lastError = error;
            console.warn(
                `[Descendants] getPeople attempt ${attempt} of ${attempts} failed: ${error}. ${
                    attempt < attempts ? "Retrying…" : "Giving up."
                }`
            );
            if (attempt < attempts) {
                // Simple linear backoff: 600ms, 1200ms, …
                await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
            }
        }
    }
    throw lastError;
}

// Make sure the root person's own record is present in people[2]. The descendants
// query can omit it when the profile cap is reached, so fetch it directly and add
// it back if it's missing.
async function ensureRootPerson(person_id, people) {
    if (!people || typeof people[2] !== "object" || people[2] === null) {
        return;
    }
    if (people[2][person_id]) {
        return;
    }

    const rootResult = await getPeopleWithRetry("test", person_id, fields, {
        resolveRedirect: 1,
    });
    const rootById = rootResult?.[2];
    if (rootById && rootById[person_id]) {
        people[2][person_id] = rootById[person_id];
        console.info(
            `[Descendants] Root profile ${person_id} was missing from the descendants results and was re-added.`
        );
    }
}

async function fetchDescendants(person_id, generation) {
    const people = await getPeopleWithRetry("test", person_id, fields, {
        descendants: 10,
        resolveRedirect: 1,
    });

    // For very large descendant trees the API caps the returned profiles (e.g. at
    // 1025) and can drop the root person from people[2]. Without the root record
    // breadthFirstDescent() never builds the #primaryPerson node, which then
    // crashes assignGenerationAndAboville() with a null li. Fetch the root on its
    // own and merge it back in when it's missing.
    await ensureRootPerson(person_id, people);

    normalizeNegativePersonIds(person_id, people[2]);
    initializeDirectChildrenState(people[2]);
    await ensureCompleteDirectChildren(person_id, people[2]);

    $("#shakyTree").hide();
    obj = await mergeSpouseDetails(people, fields);
    breadthFirstDescent(person_id, obj, generation);
}

function setUpRemoveButton() {
    const rootPersonGender = $("#descendants li:first-child").data("gender");
    if (rootPersonGender) {
        if (rootPersonGender == "Male") {
            $("#remove").text("Hide Females");
            $("#remove").data("gender", "Female");
            $("#remove").addClass("Female");
        } else if (rootPersonGender == "Female") {
            $("#remove").text("Hide Males");
            $("#remove").data("gender", "Male");
            $("#remove").addClass("Male");
        }
        $("#descendantsButtons").show();
        $("#remove").on("click", function () {
            var genderToRemove = $(this).data("gender");
            if ($(this).hasClass("Male")) {
                genderToRemove = "Male";
            } else {
                genderToRemove = "Female";
            }
            $("#descendants").toggleClass("hide-" + genderToRemove);

            // Toggle arrow visibility
            $("#descendants li").each(function () {
                var $arrow = $(this).children(".arrow");
                const thisGender = $(this).data("gender");
                const childUL = $(this).children("ul.personList");
                $arrow.hide();
                childUL.children("li").each(function () {
                    if ($(this).hasClass(thisGender)) {
                        $arrow.show();
                    }
                });
            });

            // Toggle button text
            var btn = $(this);
            btn.text() == "Hide Females"
                ? btn.text("Show Females")
                : btn.text() == "Show Females"
                  ? btn.text("Hide Females")
                  : btn.text() == "Hide Males"
                    ? btn.text("Show Males")
                    : btn.text("Hide Males");
        });

        // Expand the root person's children and rotate the arrow on page load
        $("#descendants > li > ul.personList").addClass("expanded");
        $("#descendants > li > .arrow").addClass("rotated");
    }
}

function breadthFirstDescent(rootId, people, generation) {
    // Add a generation property for each item in the toProcess queue
    let toProcess = [{ id: rootId, generation: generation }];
    while (toProcess.length > 0) {
        let currentItem = toProcess.shift();
        let currentId = currentItem.id;
        let currentGeneration = currentItem.generation;
        let person = people[currentId];

        if (person) {
            let children = Object.values(people).filter(
                (child) => child.Father == currentId || child.Mother == currentId
            );
            if (children.length > 0 && !person.HasChildren) {
                person.HasChildren = true;
            }
            for (let child of children) {
                // Add child to the queue with generation increased by 1
                toProcess.push({ id: child.Id, generation: currentGeneration + 1 });
            }
            displayPerson(currentId, people, currentGeneration);
        }
    }
    assignGenerationAndAboville();
}

function displayPerson(id, people, generation) {
    const person = people[id];
    if (!person) {
        return;
    }
    if ($("#descendants").length == 0) {
        $("#view-container").append("<ul id='descendants'></ul>");
    }

    const directChildrenLoaded = person.DirectChildrenLoaded === true;
    const hasUnloadedChildren = person.HasChildren && !directChildrenLoaded;
    const $existingItems = $(`li[data-id="${person.Id}"]`);

    syncExistingPersonChildrenState($existingItems, person, hasUnloadedChildren);

    if ($existingItems.length == 0) {
        const personName = new PersonName(person);
        const fullName = personName.withParts(["FullName"]);
        let birthYear = "";
        if (person.BirthDate && !["0000-00-00", "unknown"].includes(person.BirthDate)) {
            birthYear = person.BirthDate.split("-")[0];
        } else if (person.BirthDateDecade && person.BirthDateDecade != "unknown") {
            birthYear = person.BirthDateDecade;
        }
        let deathYear = "";
        if (person.DeathDate && !["0000-00-00", "unknown"].includes(person.DeathDate)) {
            deathYear = person.DeathDate.split("-")[0];
        } else if (person.DeathDateDecade && person.DeathDateDecade != "unknown") {
            deathYear = person.DeathDateDecade;
        }
        const theGender = person.Gender;
        let nameLink = `<a class='profileLink' href="https://www.wikitree.com/wiki/${person.Name}" target='_blank'>${fullName}</a>`;

        const loadMoreButton = hasUnloadedChildren ? LOAD_MORE_BUTTON_HTML : "";
        let moreDetailsEye =
            '<span data-name="' + person.Name + '" title="Show/hide biography" class="moreDetailsEye">📝</span>';
        // if person.Id is nan, it's a private profile
        if (isNaN(person.Id)) {
            nameLink = `<a class="profileLink">Private</a>`;
            moreDetailsEye = "";
        }
        let deathLocation = "";
        if (person.DeathLocation) {
            deathLocation = " " + person.DeathLocation;
        }

        let birthDate = "";
        if (person.BirthDate) {
            birthDate =
                convertDate(person.BirthDate, window.descendantsSettings.dateFormat, person?.DataStatus?.BirthDate) ||
                "";
            if (birthDate) {
                birthDate = birthDate.trim();
            }
        } else if (person.BirthDateDecade) {
            birthDate = person.BirthDateDecade;
        }
        let deathDate = "";
        if (person.DeathDate) {
            deathDate =
                convertDate(person.DeathDate, window.descendantsSettings.dateFormat, person?.DataStatus?.DeathDate) ||
                "";
            if (deathDate) {
                deathDate = deathDate.trim();
            }
        } else if (person.deathDateDecade) {
            deathDate = person.DeathDateDecade;
        }
        const wtidSpan = person.Name ? `<span class='wtid'>(${person.Name})</span>` : "";
        const datesOnly = `<span class='datesOnly'>(<span class="birthDeathDate birthDate">${birthDate}</span> – <span class="birthDeathDate deathDate">${deathDate}</span>)</span>`;
        const highlightCheckbox = `<input type='checkbox' class='highlightCheckbox' data-id='${person.Id}' title='Highlight this person' />`;
        const abovilleSpan = `<span class='aboville'></span>`;
        const photoUrl = getPhotoUrl(person.PhotoData?.url, person.Photo);
        const treePhoto = photoUrl ? `<img class="tree-photo" src="${photoUrl}" alt="${fullName}">` : "";
        const birthPin = person.BirthLocation
            ? `<a href="https://maps.google.com/maps?q=${person.BirthLocation}" class="mapsLink" target="_map" title="Google Maps"><img src="https://www.wikitree.com/images/icons/map.gif" alt="map"></a>`
            : "";
        const deathPin = person.DeathLocation
            ? `<a href="https://maps.google.com/maps?q=${person.DeathLocation}" class="mapsLink" target="_map" title="Google Maps"><img src="https://www.wikitree.com/images/icons/map.gif" alt="map"></a>`
            : "";

        // New item
        const listItemContent = `${treePhoto}<span class="nameAndBio">${nameLink} ${wtidSpan} 
        ${datesOnly} ${moreDetailsEye} ${highlightCheckbox} ${abovilleSpan}</span><span class='birthDeathDetails'><span class='birthDeathDate birthDate'>${birthDate}</span><span class='birthDeathPlace birthPlace'>${
            person.BirthLocation || ""
        } ${birthPin}</span><span class='birthDeathDate deathDate'>${deathDate}</span><span class='birthDeathPlace deathPlace'>${
            deathLocation || ""
        } ${deathPin}</span></span> ${loadMoreButton}`;
        const parent = $("li[data-id='" + person.Father + "'], li[data-id='" + person.Mother + "']");
        let childIndicator = person.HasChildren ? "<span class='arrow'>▶</span>" : "";
        let ulState = "";
        if ($("#generationSelect").val() >= generation) {
            ulState = "expanded";
            if (childIndicator) {
                childIndicator = "<span class='arrow rotated'>▶</span>";
            }
        }

        const collapseButton = `<button title="Hide this person and their descendants" class='collapse small'></button>`;
        const newItem = $(
            `<li data-id='${person.Id}' data-father="${person.Father}" data-mother="${person.Mother}" data-name="${
                person.Name
            }" 
            data-birth-year="${birthYear}"  data-death-year="${deathYear}" data-birth-date="${person.BirthDate}" 
            data-birth-date-status="${person?.DataStatus?.BirthDate}" data-death-date="${person.DeathDate}" 
            data-death-date-status="${person?.DataStatus?.DeathDate}" data-birth-place="${
                person.BirthLocation || ""
            }" data-death-place="${person.DeathLocation || ""}" data-gender='${person.Gender}' 
            data-x='0' data-ydna='0' data-mtdna='0' class='${theGender} person' data-haschildren="${
                person.HasChildren
            }" data-directchildrenloaded="${directChildrenLoaded ? 1 : 0}">
            ${childIndicator} ${listItemContent}<ul data-generation='${generation}' class='${ulState} personList'>
            </ul>${collapseButton}</li>`
        );

        const ydnaImage = $(
            "<img class='ydna dna' title='Inherited a Y chromosome from the primary person' src='https://www.wikitree.com/images/icons/dna/Y.gif'>"
        );
        if (
            (parent.data("ydna") == 1 ||
                parent.attr("ydna") == 1 ||
                parent.length == 0 ||
                $("li.person[data-id='" + person.Father + "']").data("ydna") == 1) &&
            person.Gender == "Male"
        ) {
            newItem.data("ydna", 1).attr("data-ydna", 1);
            newItem.find(".datesOnly").after(ydnaImage);
        }

        const mtdnaImage = $(
            "<img class='mtdna dna' title='Inherited mitochondrial DNA from the primary person.' src='https://www.wikitree.com/images/icons/dna/mt.gif'>"
        );
        if (
            ((parent.data("gender") == "Female" || parent.attr("data-gender") == "Female") &&
                (parent.data("mtdna") == 1 || parent.attr("data-mtdna") == 1)) ||
            (parent.length == 0 && person.Gender == "Female") ||
            // Find mother
            $("li.person[data-id='" + person.Mother + "']").data("mtdna") == 1
        ) {
            newItem.data("mtdna", 1).attr("data-mtdna", 1);
            newItem.find(".datesOnly").after(mtdnaImage);
        }

        const xImage = $(
            `<img class='x dna' title="Inherited portions of the X chromosome from the primary person" src='https://www.wikitree.com/images/icons/dna/X.gif'>`
        );
        if (
            ((parent.data("x") == 1 || parent.attr("data-x") == 1) &&
                (parent.data("gender") == "Female" ||
                    parent.attr("data-gender") == "Female" ||
                    ((parent.data("gender") == "Male" || parent.attr("data-gender") == "Male") &&
                        person.Gender == "Female"))) ||
            parent.length == 0 ||
            $("li.person[data-id='" + person.Mother + "']").data("x") == 1
        ) {
            newItem.data("x", 1).attr("data-x", 1);
            newItem.find(".datesOnly").after(xImage);
        }

        if (parent.length == 0) {
            $("#descendants").append(newItem);
            newItem.prop("id", "primaryPerson");
            setUpRemoveButton();
            if (person.Gender == "Male") {
                $("#mtButton,#mtExplanation").remove();
            } else {
                $("#yButton,#yExplanation").remove();
            }
        } else {
            parent.each(function () {
                const aParent = $(this);
                const newItemClone = newItem.clone();
                if (aParent.children("ul.personList").length == 0) {
                    aParent.append($("<ul class='personList'></ul>").append(newItemClone));
                } else {
                    let siblings = aParent.children("ul.personList").children("li");
                    let inserted = false;
                    for (let i = 0; i < siblings.length; i++) {
                        let siblingBirthYear = $(siblings[i]).data("birth-year");
                        siblingBirthYear = siblingBirthYear.toString().endsWith("s")
                            ? parseInt(siblingBirthYear.replace("s", "")) + 5
                            : parseInt(siblingBirthYear);

                        let comparisonBirthYear = birthYear.toString().endsWith("s")
                            ? parseInt(birthYear.replace("s", "")) + 5
                            : parseInt(birthYear);

                        if (siblingBirthYear > comparisonBirthYear) {
                            newItemClone.insertBefore(siblings[i]);
                            inserted = true;
                            break;
                        }
                    }

                    if (!inserted) {
                        aParent.children("ul.personList").append(newItemClone);
                    }
                }
            });
        }

        addSpouses(person);

        $("#descendants .birthPlace, #descendants .deathPlace").each(function () {
            if ($(this).text().trim() === "") {
                $(this).addClass("is-empty");
            }
        });
    }

    // Add child of class
    $(`li[data-id="${person.Id}"]`).each(function () {
        thisPerson = $(this);
        const parentSpouses = thisPerson.parent().closest("li").children("dl.spouse");
        parentSpouses.children("dd").each(function (index) {
            const thisSpouse = $(this);
            if ([thisPerson.data("father"), thisPerson.data("mother")].includes(thisSpouse.data("id"))) {
                thisPerson.addClass("childOfSpouse_" + index);
            }
        });
    });

    fillUpToGenerationSelect();
}

function syncExistingPersonChildrenState($items, person, hasUnloadedChildren) {
    if ($items.length === 0) {
        return;
    }

    $items
        .attr("data-haschildren", person.HasChildren ? 1 : 0)
        .attr("data-directchildrenloaded", person.DirectChildrenLoaded ? 1 : 0);

    $items.each(function () {
        const $item = $(this);
        const $childrenList = $item.children("ul.personList");
        let $arrow = $item.children(".arrow");

        if (person.HasChildren && $arrow.length === 0) {
            $arrow = $('<span class="arrow">▶</span>');
            if ($childrenList.hasClass("expanded")) {
                $arrow.addClass("rotated");
            }
            $item.prepend($arrow);
        } else if (!person.HasChildren) {
            $arrow.remove();
        }

        if (hasUnloadedChildren) {
            if ($item.children(".load-more").length === 0) {
                const $details = $item.children(".birthDeathDetails");
                if ($details.length > 0) {
                    $details.after(LOAD_MORE_BUTTON_HTML);
                } else {
                    $item.append(LOAD_MORE_BUTTON_HTML);
                }
            }
        } else {
            $item.children(".load-more").remove();
        }
    });
}

function findHighestGeneration() {
    let highestGeneration = 0;
    $("#descendants ul.personList").each(function () {
        let generation = parseInt($(this).attr("data-generation"));
        if (generation > highestGeneration) {
            highestGeneration = generation;
        }
    });
    return highestGeneration - 1;
}

function fillUpToGenerationSelect() {
    const highestGeneration = findHighestGeneration();
    // Fill up to generation select
    // If an option is in the box, don't add it again
    const generationSelect = $("#generationSelect");
    for (let i = 1; i <= highestGeneration; i++) {
        if (generationSelect.find(`option[value='${i}']`).length == 0) {
            generationSelect.append(`<option value='${i}'>Show up to Generation ${i}</option>`);
        }
    }
    // Remove any that are higher than the highest generation
    generationSelect.find("option").each(function () {
        if (parseInt($(this).val()) > highestGeneration) {
            $(this).remove();
        }
    });

    fillReportGenerationSelect(highestGeneration);
}

function fillReportGenerationSelect(highestGeneration) {
    const reportSelect = $("#reportGenerationSelect");
    if (reportSelect.length === 0) {
        return;
    }
    reportSelect.empty();
    const maxGen = Math.max(10, Math.max(1, highestGeneration || 1));
    const defaultMax = Math.min(3, maxGen);
    for (let i = 1; i <= maxGen; i++) {
        reportSelect.append(`<option value='${i}'>Report up to Generation ${i}</option>`);
    }
    reportSelect.val(defaultMax);
}

async function getMoreDetails(wtid) {
    try {
        const result = await $.ajax({
            url: API_URL,
            type: "POST",
            crossDomain: true,
            xhrFields: {
                withCredentials: true,
            },
            dataType: "json",
            data: {
                action: "getRelatives",
                keys: wtid,
                getSpouses: 1,
                format: "json",
                fields: `${fields.join(",")},Bio,PhotoData,Photo`,
                bioFormat: "html",
                appId: "TA_Descendants",
            },
            success: function (data) {
                // console.log(data);
            },
        });
        return result;
    } catch (error) {
        console.error(error);
    }
}

async function addBio(id) {
    const data = await getMoreDetails(id);
    if (!data) {
        return;
    }

    const person = data?.[0]?.["items"]?.[0]?.person;
    if (!person) {
        return;
    }

    // Find all instances of the person on the page
    const personElements = $('li[data-id="' + person.Id + '"]');

    personElements.each(function () {
        const currentPersonElement = $(this);

        // Ensure we don't add the biography multiple times to the same instance
        if (currentPersonElement.children(".biography").length) {
            return true; // Continue to the next iteration
        }

        const bioDiv = $("<div class='biography visible'></div>");
        currentPersonElement.children("ul.personList").before(bioDiv);
        bioDiv.append($(person.bioHTML)).addClass("biography");

        let aPhoto = "";
        const bioPhotoUrl = getPhotoUrl(person.PhotoData?.url, person.Photo);
        if (bioPhotoUrl) {
            aPhoto = '<img class="profilePicture" src="' + bioPhotoUrl + '">';
        }
        bioDiv.prepend(aPhoto);

        let sections = [];
        count = 1;
        if (bioDiv.find("section").length == 0) {
            let aSection = $("<section></section>");
            bioDiv.children().each(function (index, element) {
                if (element.tagName == "H2") {
                    if (
                        $(element).children(
                            ".mw-headline:contains(Biography),.mw-headline:contains(Research),.mw-headline:contains(Sources),.mw-headline:contains(Acknowledg)"
                        ).length ||
                        $(element).text() == "Contents"
                    ) {
                        if (aSection.children().length) {
                            addClassToSection(aSection);
                            sections.push(aSection);
                            aSection = $("<section></section>");
                        }
                    }
                }
                aSection.append(element);
            });
            addClassToSection(aSection);
            sections.push(aSection);
            bioDiv.append(sections);
            bioDiv.find("a:link").each(function () {
                if ($(this).attr("href").match("http") == null) {
                    if ($(this).parent().hasClass("reference")) {
                        $(this).attr(
                            "href",
                            $(this)
                                .attr("href")
                                .replace("#", "#_" + person.Id + "_")
                        );
                        $(this)
                            .parent()
                            .prop("id", "_" + person.Id + "_" + $(this).parent().prop("id"));
                        $(this).on("click", function (e) {
                            e.preventDefault();
                            const element = document.querySelector($(this).attr("href"));
                            element.scrollIntoView({ behavior: "smooth" });
                        });
                    } else if ($(this).attr("href").match("#_ref")) {
                        $(this).attr(
                            "href",
                            $(this)
                                .attr("href")
                                .replace("#", "#_" + person.Id + "_")
                        );
                        $(this)
                            .parent()
                            .prop("id", "_" + person.Id + "_" + $(this).parent().prop("id"));
                        $(this).on("click", function (e) {
                            e.preventDefault();
                            const element = document.querySelector($(this).attr("href"));
                            element.scrollIntoView({ behavior: "smooth" });
                        });
                    } else {
                        $(this).attr("href", "https://www.wikitree.com" + $(this).attr("href"));
                    }
                }
                $(this).attr("target", "_blank");
            });
            bioDiv.find("img").each(function () {
                if (
                    $(this).attr("src").match("https://www.") == null &&
                    $(this).closest(".bdDatesLocations").length == 0
                ) {
                    $(this).attr("src", "https://www.wikitree.com" + $(this).attr("src"));
                }
            });
            bioDiv.find("a[name]").remove();
        }

        bioDiv.find("div.status").addClass("hidden");
        bioDiv.find("p:contains( is empty. What can you add?)").remove();
        bioDiv
            .find(
                "i:contains(This is a retired sticker),i:contains(This profile is a collaborative work-in-progress. Can you contribute information or sources)"
            )
            .remove();
        bioDiv.find("div.SMALL").each(function () {
            if ($(this).parent().css("width") == "250px") {
                $(this).parent().addClass("sticker");
                $("#toggleStickers").removeClass("hidden");
            }
        });
        bioDiv.find("a[href$='gif'].external.free").each(function () {
            if (
                $(this)
                    .text()
                    .match(/^http.*gif$/) &&
                !$(this).hasClass("hidden")
            ) {
                let gif = $("<img src='" + $(this).text() + "' class='gif'>");
                $(this).after(gif);
                $(this).addClass("hidden");
            }
        });
        bioDiv.find(".aSources h2").on("click", function () {
            $(this).attr("title", "Click to show/hide sources");
            $(this).siblings().toggleClass("hidden");
        });
    });
    $("#showBiosLabel").css("visibility", "visible");
}

function addClassToSection(aSection) {
    if (aSection.find("h2").eq(0).text() == "Contents") {
        aSection.addClass("aContents");
    } else if (aSection.find(".mw-headline:contains(Biography)").length) {
        aSection.addClass("aBiography");
        $("#toggleBioText").show();
    } else if (aSection.find(".mw-headline:contains(Research)").length) {
        aSection.addClass("aResearchNotes");
        $("#toggleResearchNotes").show();
    } else if (aSection.find(".mw-headline:contains(Sources)").length) {
        aSection.addClass("aSources");
    } else if (aSection.find(".mw-headline:contains(Acknowledg)").length) {
        aSection.addClass("aAcknowledgements");
        $("#toggleAcknowledgements").show();
    }
    $("#showBios").show();
}

function addSpouses(mPerson) {
    if (!mPerson.Spouses) return; // If no spouses, exit early

    const spouseKeys = Object.keys(mPerson.Spouses);
    if (!spouseKeys.length) return; // If no spouse keys, exit early

    // Find all instances of the person on the page
    const personElements = $("li[data-id='" + mPerson.Id + "']");

    personElements.each(function () {
        const personElement = $(this);
        let bdDatesTable = personElement.find("dl.bdDatesLocations.spouse");

        if (bdDatesTable.length === 0) {
            personElement
                .children(".birthDeathDetails")
                .after($(`<dl class="bdDatesLocations spouse" data-id="${mPerson.Id}"></dl>`));
            bdDatesTable = personElement.find("dl.bdDatesLocations.spouse");
        }

        const spousesInfo = spouseKeys.map(function (aKey, index) {
            const aSpouse = mPerson.Spouses[aKey];
            aSpouse.FullName = new PersonName(aSpouse).withParts(["FullName"]);
            aSpouse.Dates = displayDates(aSpouse);

            const marriageDate = convertDate(aSpouse.marriage_date, window.descendantsSettings.dateFormat, "") || "";
            const marriageLocation = aSpouse.marriage_location;
            let marriageDate8 = aSpouse.marriage_date ? aSpouse.marriage_date.replaceAll(/\-/g, "") : "";
            const title = "Married " + marriageDate + (marriageLocation ? " in " + marriageLocation : "");
            const marriageLocationSpan = marriageLocation
                ? `<span class="marriageLocation">in ${marriageLocation}</span>`
                : "";

            return {
                date: marriageDate8,
                info: $(
                    `<dt class='marriageDate birthDeathDate' title="${title}" data-marriage-location="${marriageLocation}" data-marriage-date='${marriageDate8}'>${marriageDate}</dt>
                    <dd data-dates="${aSpouse.Dates}"  data-fullname="${aSpouse.FullName}" data-id='${
                        aSpouse.Id
                    }' data-name='${aSpouse.Name}'>m. <a class="spouseProfileLink" data-gender='${
                        aSpouse.Gender
                    }' href="https://www.wikitree.com/wiki/${htmlEntities(aSpouse.Name).replaceAll(
                        /\s/g,
                        "_"
                    )}">${aSpouse.FullName.trim()}</a> <span class="spouseDates">${
                        aSpouse.Dates
                    }</span> ${marriageLocationSpan} <a class='switch' title='Switch to ${
                        aSpouse.FirstName
                    }' data-name="${aSpouse.Name}">↔️</a></dd>`
                ),
            };
        });

        // Sort by date
        spousesInfo.sort((a, b) => parseInt(a.date) - parseInt(b.date));

        // Append to bdDatesTable and assign classes
        spousesInfo.forEach((spouse, index) => {
            // Assign class "spouse_0", "spouse_1", etc.
            spouse.info.filter("dt").addClass(`spouse_${index}`);
            bdDatesTable.append(spouse.info);
        });
    });
}

function htmlEntities(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function displayDates(fPerson) {
    var birthDateStatus = dateStatus(fPerson["BirthDate"], fPerson["BirthDateDecade"], "BirthDate");
    var deathDateStatus = dateStatus(fPerson["DeathDate"], fPerson["DeathDateDecade"], "DeathDate");

    var birthDate = "";
    var deathDate = "";

    if (birthDateStatus == "unknown") {
        birthDate = "";
    } else if (birthDateStatus == "living") {
        birthDate = "living";
    } else {
        birthDate = birthDateStatus;
    }

    if (deathDateStatus == "unknown") {
        deathDate = "";
    } else if (deathDateStatus == "living") {
        deathDate = "living";
    } else {
        deathDate = deathDateStatus;
    }

    var dates = "(" + birthDate + " - " + deathDate + ")";

    return dates;
}

function dateStatus(date, decade, type) {
    var dateStatus;

    if (date != "" && date != "0000-00-00" && typeof date != "undefined" && date != "unknown") {
        dateStatus = date.split("-")[0];
    } else if (typeof decade != "undefined" && decade != "unknown") {
        dateStatus = decade;
    } else {
        dateStatus = "unknown";
    }

    return dateStatus;
}

function padNumberStart(number) {
    // Add leading zeros to a single-digit number
    return (number < 10 ? "0" : "") + number.toString();
}

function convertMonth(monthString, outputFormat = "short") {
    // Convert a month string to a numeric month value
    var shortNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    var longNames = [
        "january",
        "february",
        "march",
        "april",
        "may",
        "june",
        "july",
        "august",
        "september",
        "october",
        "november",
        "december",
    ];
    let index;
    if (!isNaN(monthString)) {
        index = monthString - 1;
        let month = shortNames[index];
        if (outputFormat == "long") {
            month = longNames[index];
        }
        return capitalizeFirstLetter(month);
    } else {
        index = shortNames.indexOf(monthString.toLowerCase());
        if (index == -1) {
            index = longNames.indexOf(monthString.toLowerCase());
        }
        return index + 1;
    }
}

function capitalizeFirstLetter(string) {
    return `${string.charAt(0).toUpperCase()}${string.slice(1)}`;
}

/**
 * Converts a date string from various formats to the specified output format.
 *
 * @param {string} dateString - The date string to be converted. Supported formats include year-only (e.g. "2023"), short month and year (e.g. "Jul 2023"), long month and year (e.g. "July 2023"), long month, day, and year (e.g. "July 23, 2023"), and more.
 * @param {string} outputFormat - The desired output format. Supported values include: "Y", "MY", "MDY", "DMY", "sMDY", "DsMY", "YMD", and "ISO".
 * @param {string} [status=""] - An optional status that provides context to the date (e.g. "before", "after", "guess", "certain", etc.).
 *
 * @returns {string|null} The converted date string in the specified output format or null if there's an error or invalid format.
 *
 * @throws Will log an error if there's an issue during the conversion process.
 */
function convertDate(dateString, outputFormat, status = "") {
    // Split the input date string into components
    if (!dateString) {
        return "";
    }
    dateString = dateString.replaceAll(/-00/g, "");
    let components = dateString.split(/[\s,-]+/);

    // Determine the format of the input date string
    let inputFormat;
    if (components.length == 1 && /^\d{4}$/.test(components[0])) {
        // Year-only format (e.g. "2023")
        inputFormat = "Y";
    } else if (components.length == 2 && /^[A-Za-z]{3}$/.test(components[0]) && !/^[A-Za-z]{4,}$/.test(components[0])) {
        // Short month and year format (e.g. "Jul 2023")
        inputFormat = "MY";
    } else if (components.length == 2 && /^[A-Za-z]+/.test(components[0])) {
        // Long month and year format (e.g. "July 2023")
        inputFormat = "MDY";
    } else if (components.length == 3 && /^[A-Za-z]+/.test(components[0])) {
        // Long month, day, and year format (e.g. "July 23, 2023")
        inputFormat = "MDY";
    } else if (components.length == 3 && /^[A-Za-z]{3}$/.test(components[1]) && !/^[A-Za-z]{4,}$/.test(components[1])) {
        // Short month, day, and year format (e.g. "23 Jul 2023")
        inputFormat = "DMY";
    } else if (components.length == 3 && /^[A-Za-z]+/.test(components[1])) {
        // Day, long month, and year format (e.g. "10 July 1936")
        inputFormat = "DMY";
    } else if (components.length == 3 && /^\d{2}$/.test(components[1]) && /^\d{2}$/.test(components[2])) {
        // ISO format with no day (e.g. "2023-07-23")
        inputFormat = "ISO";
    } else if (components.length == 2 && /^\d{4}$/.test(components[0]) && /^\d{2}$/.test(components[1])) {
        // NEW: Year and month format with no day (e.g. "1910-10")
        inputFormat = "ISO";
        components.push("00");
    } else {
        // Invalid input format
        return null;
    }

    // Convert the input date components to a standard format (YYYY-MM-DD)
    let year,
        month = 0,
        day = 0;
    try {
        if (inputFormat == "Y") {
            year = parseInt(components[0]);
            outputFormat = "Y";
        } else if (inputFormat == "MY") {
            year = parseInt(components[1]);
            month = convertMonth(components[0]);
            if (!outputFormat) {
                outputFormat = "MY";
            }
        } else if (inputFormat == "MDY") {
            year = parseInt(components[components.length - 1]);
            month = convertMonth(components[0]) || "";
            day = parseInt(components[1]);
        } else if (inputFormat == "DMY") {
            year = parseInt(components[2]);
            month = convertMonth(components[1]) || "";
            day = parseInt(components[0]);
        } else if (inputFormat == "ISO") {
            year = parseInt(components[0]);
            month = parseInt(components[1]) || "";
            day = parseInt(components[2]);
        }
    } catch (err) {
        console.error("Error during conversion:", err);
        return null;
    }

    // Convert the date components to the output format
    let outputDate;

    const ISOdate = year.toString() + "-" + padNumberStart(month || 0) + "-" + padNumberStart(day || 0);

    if (outputFormat == "Y") {
        outputDate = year.toString();
    } else if (outputFormat == "MY") {
        outputDate = convertMonth(month) + " " + year.toString();
    } else if (outputFormat == "MDY") {
        outputDate = convertMonth(month, "long") + " " + day + ", " + year.toString();
    } else if (outputFormat == "DMY") {
        outputDate = day + " " + convertMonth(month, "long") + " " + year.toString();
    } else if (outputFormat == "sMDY") {
        outputDate = convertMonth(month, "short");
        if (day !== 0) {
            outputDate += " " + day + ",";
        }
        outputDate += " " + year.toString();
    } else if (outputFormat == "DsMY") {
        outputDate = day + " " + convertMonth(month).slice(0, 3) + " " + year.toString();
    } else if (outputFormat == "YMD" || outputFormat == "ISO") {
        outputDate = ISOdate;
    } else {
        // Invalid output format
        return null;
    }

    if (!outputDate || outputDate == "0") {
        return null;
    }

    if (status) {
        let onlyYears = false;
        if (outputFormat == "Y") {
            onlyYears = true;
        }
        let statusOut = "";
        try {
            statusOut = dataStatusWord(status, ISOdate, { needInOn: false, onlyYears: onlyYears });
            // Check if the statusOut is a symbol, and if so, don't add space
        } catch (error) {
            console.log("dataStatusWord error:", error);
        }
        if (["<", ">", "~"].includes(statusOut.trim())) {
            outputDate = statusOut + outputDate.trim();
        } else {
            outputDate = statusOut + " " + outputDate;
        }
    }

    function processDate(outputDate) {
        return outputDate.includes(",") && !/\b\d{1,2}\b/.test(outputDate) ? outputDate.replace(",", "") : outputDate;
    }

    outputDate = outputDate.replace(/\s?\b-?00?\b/, ""); // Remove 00 or 0 as a day or month
    outputDate = processDate(outputDate);

    return outputDate;
}

function dataStatusWord(status, ISOdate) {
    const day = ISOdate.slice(8, 10);

    let statusOut = "";
    switch (status) {
        case "before":
            statusOut = "before";
            break;
        case "after":
            statusOut = "after";
            break;
        case "guess":
            statusOut = "about";
            break;
        case "certain":
        case "on":
        case undefined:
        case "":
            statusOut = day !== "00" ? "" : "";
            break;
    }

    const statusFormat = window.descendantsSettings.dateDataStatusFormat || "abbreviations";

    if (window.DateFormatOptions) {
        return window.DateFormatOptions.formatStatus(status, statusFormat);
    }

    if (statusFormat === "abbreviations") {
        statusOut = statusOut.replace("before", "bef.").replace("after", "aft.").replace("about", "abt.");
    } else if (statusFormat === "symbols") {
        statusOut = statusOut.replace("before", "<").replace("after", ">").replace("about", "~");
    }

    return statusOut;
}

// Recursively process li and descendants
let rows = [];
let visited = new Set();

// This function processes a person's information in a list item (li), and their descendants
function processLi(li, generation = 0, visited = new Set()) {
    // If this person has already been processed, return
    if (visited.has(li)) return;

    visited.add(li);

    // Get data for this person
    try {
        let personData = extractPersonData(li);
        personData.generation = generation;
        li.dataset.generation = generation;

        // Add row for this person
        rows.push(personData);

        // Process children
        processChildren(li, generation, visited);
    } catch (error) {
        console.error(`Failed to process person: ${error}`);
    }
}

// This function extracts a person's information from a list item (li)
function extractPersonData(li) {
    const id = li.getAttribute("data-id");
    const wtid = li.getAttribute("data-name");
    const aboville = li.dataset.aboville;
    const name = li.querySelector("a.profileLink")?.textContent;
    let birthDate = formatBirthOrDeathDate(li.querySelector("span.birthDate")?.textContent);
    let deathDate = formatBirthOrDeathDate(li.querySelector("span.deathDate")?.textContent);
    const birthPlace = li.querySelector("span.birthPlace")?.textContent.trim();
    const deathPlace = li.querySelector("span.deathPlace")?.textContent.trim();
    let spouseDLs = li.querySelectorAll(":scope > dl.spouse");
    const spouseText = extractSpouseData(spouseDLs);

    return { id, wtid, aboville, name, birthDate, deathDate, birthPlace, deathPlace, spouseText };
}

// This function formats a birth or death date
function formatBirthOrDeathDate(date) {
    return date?.match(/^\d{4}-\d{2}$/) ? date + "-00" : date;
}

// This function extracts a person's spouse information from a list item (li)
function extractSpouseData(spouses) {
    if (spouses.length > 0) {
        let spouseText = ``;
        spouses?.forEach((spouse) => {
            const dt = spouse.querySelector("dt.marriageDate");
            const dd = spouse.querySelector("dd");
            if (!dd) return;

            const name = dd.dataset.fullname;
            const wtid = dd.dataset.name;
            const dates = dd.dataset.dates;
            const marriageDate = dt?.textContent.trim() || "";
            const marriageLoc = dt?.dataset.marriageLocation || "";

            spouseText += `${name} (${wtid}) ${dates}`;
            if (marriageDate || marriageLoc) {
                spouseText += `, m. ${marriageDate}`;
                if (marriageLoc) spouseText += ` in ${marriageLoc}`;
            }
            spouseText += `; `;
        });
        return spouseText;
    } else {
        return "";
    }
}

// This function processes the children of a person
function processChildren(li, generation, visited) {
    const children = li.querySelector("ul.personList");
    if (children) {
        generation++; // Increment generation
        const childLis = children.querySelectorAll("li.person");
        childLis.forEach((childLi) => {
            processLi(childLi, generation, visited);
        });
    }
}

function descendantsExcelOut() {
    rows = [];
    visited = new Set();
    // Initial call on root li
    const rootLi = document.querySelector("li#primaryPerson");
    processLi(rootLi, 0);

    function makeFilename() {
        return makeSheetname() + "_" + new Date().toISOString().replace("T", "_").replaceAll(":", "-").slice(0, 19);
    }

    function makeSheetname() {
        const person_id = $("#wt-id-text").val();
        let sheetName = `Descendants_of_${person_id}`;
        return sheetName;
    }

    const sheetName = makeSheetname();

    const wb = XLSX.utils.book_new();
    wb.Props = {
        Title: sheetName,
        Subject: sheetName,
        Author: "WikiTree",
        CreatedDate: new Date(),
    };
    wb.SheetNames.push(sheetName);
    const ws_data = [];
    const headings = ["Aboville", "ID", "Name", "Birth Date", "Birth Place", "Death Date", "Death Place", "Spouses"];
    ws_data.push(headings, []);
    rows.forEach((row) => {
        let data = [
            row.aboville,
            row.wtid,
            row.name,
            row.birthDate,
            row.birthPlace,
            row.deathDate,
            row.deathPlace,
            row.spouseText,
        ];
        ws_data.push(data);
    });

    const ws = XLSX.utils.aoa_to_sheet(ws_data);
    wb.Sheets[sheetName] = ws;

    function s2ab(s) {
        const buf = new ArrayBuffer(s.length);
        const view = new Uint8Array(buf);
        for (let i = 0; i < s.length; i++) view[i] = s.charCodeAt(i) & 0xff;
        return buf;
    }

    const wscols = [
        { wch: 8 },
        { wch: 20 },
        { wch: 30 },
        { wch: 20 },
        { wch: 60 },
        { wch: 20 },
        { wch: 60 },
        { wch: 70 },
    ];

    ws["!cols"] = wscols;

    var wbout = XLSX.write(wb, { bookType: "xlsx", type: "binary" });
    saveAs(new Blob([s2ab(wbout)], { type: "application/octet-stream" }), makeFilename() + ".xlsx");
}

function toggleVisibility(styleId, cssSelector, toggleClassId) {
    const style = document.createElement("style");
    if ($("#" + styleId).length == 0) {
        style.id = styleId;
        document.head.appendChild(style);
    }
    if ($("#" + toggleClassId).prop("checked") == false || $("#" + toggleClassId).hasClass("on") == false) {
        style.innerHTML = `
    #descendants li.person${cssSelector} {
        display: none !important;
    }
    `;

        $("#" + toggleClassId).addClass("on");
    } else {
        $("#" + styleId).remove();
        $("#" + toggleClassId).removeClass("on");
    }
}

function collapseThis(e) {
    $(e.target).parent().toggleClass("collapsed");
    if ($(e.target).parent().hasClass("collapsed")) {
        e.target.setAttribute("title", "Show this person and their descendants");
    } else {
        e.target.setAttribute("title", "Hide this person and their descendants");
    }
}

function toggleDateVisibility() {
    const isShowPlacesChecked = $("#showPlaces").is(":checked");
    const isShowDatesChecked = $("#showDates").is(":checked");
    const toggleElement = $("#toggleDateVisibility");
    let rules;

    let bdDatesLocationsRule = "";
    if (!isShowDatesChecked) {
        bdDatesLocationsRule = `
            #descendants dl.bdDatesLocations.spouse {
             display:block; 
            }`;
    }

    if (isShowPlacesChecked) {
        let birthDeathDetailsStyle = "grid-template-columns: 17em 1fr 17em 1fr; display: grid;";
        let hideDates = ``;

        // If #showPlaces is checked but #showDates isn't, change the CSS
        if (!isShowDatesChecked) {
            birthDeathDetailsStyle = "grid-template-columns: 1fr 1fr; display: grid;";
            hideDates = `#descendants li.person span.birthDate,
            #descendants li.person span.deathDate{
                display:none;
            }
            #descendants .birthPlace:not(.is-empty)::before {
                content: "b. ";
            }
            #descendants .deathPlace:not(.is-empty)::before {
                content: "d. ";
            }
            `;
        }

        rules = `
        #descendants li.person span.datesOnly {
            display: none;
        }
        #descendants li.person span.birthDeathDetails {
            ${birthDeathDetailsStyle}
        }
        ${bdDatesLocationsRule}
        ${hideDates}
    `;

        // If #showPlaces is checked, hide 'datesOnly' and show 'birthDeathDetails'
        if ($("#toggleDateVisibilityStyle").length === 0) {
            const style = document.createElement("style");
            style.id = "toggleDateVisibilityStyle";
            style.innerHTML = rules;
            document.head.appendChild(style);
        } else {
            $("#toggleDateVisibilityStyle").html(rules);
        }
        toggleElement.addClass("on");
    } else {
        // If #showPlaces is not checked, hide 'birthDeathDetails' and show 'datesOnly'

        rules = `
        #descendants li.person span.birthDeathDetails, 
        #descendants li.person span.marriageLocation {
            display: none;
        }
        #descendants li.person span.datesOnly {
            display: inline;
        }
        ${bdDatesLocationsRule}
    `;

        if ($("#toggleDateVisibilityStyle").length === 0) {
            const style = document.createElement("style");
            style.id = "toggleDateVisibilityStyle";
            style.innerHTML = rules;
            document.head.appendChild(style);
        } else {
            $("#toggleDateVisibilityStyle").html(rules);
        }

        toggleElement.removeClass("on");
    }
}

function updateShowBiosState() {
    const $biographies = $(".biography");
    const visibleCount = $biographies.filter(".visible").length;
    const $mainCheckbox = $("#showBios");

    if (visibleCount === 0) {
        $mainCheckbox.prop("checked", false);
        $mainCheckbox.removeClass("half-checked");
    } else if (visibleCount === $biographies.length) {
        $mainCheckbox.prop("checked", true);
        $mainCheckbox.removeClass("half-checked");
    } else {
        $mainCheckbox.addClass("half-checked");
    }
}

// ---------------------
// Report mode helpers
// ---------------------

const REPORT_LIMITS = {
    batchSize: 100, // API allows up to ~100 with relatives; maximize per-call payload
    batchDelayMs: 400,
    perBioChars: 400000,
    totalChars: 3000000,
};

const API_RETRY = {
    retries: 3,
    baseDelayMs: 800,
};

let reportState = {
    running: false,
    cancel: false,
    total: 0,
    done: 0,
    skipped: 0,
    errors: 0,
    bytes: 0,
};

window.descendantsReportCache = window.descendantsReportCache || {};

function resetReportState() {
    // Keep descendantsReportCache so report rebuilds (e.g., spouse filter changes) can reuse fetched data
    reportState = {
        running: false,
        cancel: false,
        total: 0,
        done: 0,
        skipped: 0,
        errors: 0,
        bytes: 0,
        lastReportNumber: 0,
        reportNumberMap: new Map(),
        currentGeneration: 0,
    };
}

async function callWithRetry(fn) {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (err) {
            attempt++;
            const status = err?.response?.status || err?.status;
            const shouldRetry = status === 429 || status >= 500;
            if (!shouldRetry || attempt > API_RETRY.retries) {
                throw err;
            }
            const jitter = Math.random() * 200;
            const delay = API_RETRY.baseDelayMs * attempt + jitter;
            await new Promise((res) => setTimeout(res, delay));
        }
    }
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function joinWithAnd(parts) {
    if (!parts || parts.length === 0) return "";
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
    return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function getPreferredName(person = {}, { uppercase = false } = {}) {
    if (!person) return uppercase ? "UNKNOWN" : "Unknown";
    const primary = person.FullName || person.RealName || person.LongName;

    const rawBirthName = person.Derived?.BirthName || person.BirthName || person.BirthNamePrivate || "";
    const parseLastToken = (str) => {
        if (!str) return "";
        const parts = str.trim().split(/\s+/);
        return parts.length ? parts[parts.length - 1] : "";
    };

    const fn = person.FirstName || (rawBirthName || "").split(/\s+/)[0] || "";
    const mn = person.MiddleName || "";
    const lnBirth = person.LastNameAtBirth || parseLastToken(rawBirthName) || "";
    const ln = lnBirth;

    const fallbackName = person.Name || "";
    const combined = [fn, mn, ln].filter(Boolean).join(" ") || primary || fallbackName;
    const trimmed = (combined || "").trim();
    if (!trimmed) return uppercase ? "UNKNOWN" : "Unknown";
    return uppercase ? trimmed.toUpperCase() : trimmed;
}

function refreshReportSpouseFilterOptions() {
    const $filter = $("#reportSpouseFilter");
    if ($filter.length === 0) return;

    const previous = $filter.val();
    $filter.empty();
    $filter.append('<option value="all">All spouses</option>');

    const $root = $("#descendants > li.person").first();
    const seen = new Set();
    if ($root.length) {
        $root
            .children("dl.spouse")
            .find("dd")
            .each(function () {
                const $dd = $(this);
                const id = $dd.data("id");
                const name = (
                    $dd.data("fullname") ||
                    $dd
                        .find("a")
                        .filter(function () {
                            return !$(this).hasClass("switch");
                        })
                        .first()
                        .text() ||
                    ""
                ).trim();
                if (!id || seen.has(id)) return;
                seen.add(id);
                $filter.append(`<option value="${id}">${name || id}</option>`);
            });
    }

    if (previous && $filter.find(`option[value='${previous}']`).length) {
        $filter.val(previous);
    }

    let shouldShow = seen.size > 1;
    if (seen.size === 1) {
        const spouseId = String(Array.from(seen)[0]);
        const rootId = String($root.data("id"));
        const $children = $root.children("ul.personList").children("li.person");

        if ($children.length === 0) {
            shouldShow = false;
        } else {
            // Check if any child has a different parent
            const hasOtherParentage = Array.from($children).some((child) => {
                const $child = $(child);
                const f = String($child.data("father"));
                const m = String($child.data("mother"));
                if (f === rootId) return m !== spouseId;
                if (m === rootId) return f !== spouseId;
                return true;
            });
            if (hasOtherParentage) {
                shouldShow = true;
            }
        }
    }

    $("#reportSpouseFilterLabel").toggle(shouldShow);
}

function getRomanNumeral(num) {
    if (num <= 0) return "";
    const romanLookup = [
        { v: 1000, r: "m" },
        { v: 900, r: "cm" },
        { v: 500, r: "d" },
        { v: 400, r: "cd" },
        { v: 100, r: "c" },
        { v: 90, r: "xc" },
        { v: 50, r: "l" },
        { v: 40, r: "xl" },
        { v: 10, r: "x" },
        { v: 9, r: "ix" },
        { v: 5, r: "v" },
        { v: 4, r: "iv" },
        { v: 1, r: "i" },
    ];
    let result = "";
    for (const { v, r } of romanLookup) {
        while (num >= v) {
            result += r;
            num -= v;
        }
    }
    return result;
}

function setReportUiState({ busy }) {
    $("#buildReport").prop("disabled", busy);
    $("#cancelReport").prop("disabled", !busy);
    $("#printReport").prop("disabled", busy);
    $("#saveReportHtml").prop("disabled", busy);
}

function setDescendantsDisplayMode(isReportMode) {
    $("body").toggleClass("report-mode", isReportMode);
    $("#viewTree").toggleClass("active", !isReportMode);
    $("#viewReport").toggleClass("active", isReportMode);
    $("#descendantsReportWrapper").toggleClass("hidden", !isReportMode);
    $("#descendants").toggleClass("hidden", isReportMode);
}

function startReportBuild() {
    if (reportState.running) {
        return;
    }

    refreshReportSpouseFilterOptions();
    const spouseFilterId = $("#reportSpouseFilter").val() || "all";

    const maxGeneration = parseInt($("#reportGenerationSelect").val() || 1);
    const people = collectReportPeople(maxGeneration, spouseFilterId);
    if (people.length === 0) {
        updateReportStatus("No people are loaded for the selected generations.");
        return;
    }

    $("#reportModeToggle").prop("checked", true);
    $("#reportModeToggleLabel").show();
    setDescendantsDisplayMode(true);
    $("#descendantsReportWrapper").toggleClass("show-photos", $("#showPhotos").prop("checked"));
    $("#printReport").prop("disabled", true);

    resetReportState();
    reportState.running = true;
    reportState.total = people.length;
    updateReportStatus(`Initializing report for ${people.length} profiles...`);
    setReportUiState({ busy: true });

    buildReportShell(people[0], spouseFilterId);
    processReportQueue(people).catch((error) => {
        console.error("Report build failed", error);
        updateReportStatus("Report build failed. See console for details.");
        finishReportBuild();
    });
}

function cancelReportBuild() {
    if (!reportState.running) {
        return;
    }
    reportState.cancel = true;
    updateReportStatus("Cancelling...");
}

function finishReportBuild() {
    setReportUiState({ busy: false });
    reportState.running = false;

    const maxGeneration = parseInt($("#reportGenerationSelect").val() || 1, 10);
    const generationLabel = Number.isNaN(maxGeneration)
        ? ""
        : ` (${maxGeneration} generation${maxGeneration === 1 ? "" : "s"})`;
    let doneMsg = `Report ready: ${reportState.done}/${reportState.total} profiles${generationLabel}`;
    if (reportState.cancel) doneMsg = `Report cancelled: ${reportState.done} profiles ready${generationLabel}`;

    const skippedMsg = reportState.skipped ? `, skipped ${reportState.skipped}` : "";
    const errorMsg = reportState.errors ? `, errors ${reportState.errors}` : "";
    updateReportStatus(doneMsg + skippedMsg + errorMsg);

    // Ensure print is enabled at the end even if partial
    $("#printReport").prop("disabled", false);
}

function buildReportShell(rootPerson, spouseFilterId = "all") {
    const $report = $("#descendantsReport");
    $report.empty();

    if (rootPerson && rootPerson.$el) {
        const name = rootPerson.$el.find("a.profileLink").first().text().trim();
        // Spouses in the tree use .spouseProfileLink (exclude switch links)
        let $spouses = rootPerson.$el
            .children("dl.spouse")
            .find("a")
            .filter(function () {
                return !$(this).hasClass("switch");
            });

        if (spouseFilterId && spouseFilterId !== "all") {
            const filtered = $spouses.filter(function () {
                const $dd = $(this).closest("dd");
                return String($dd.data("id")) === String(spouseFilterId);
            });
            if (filtered.length) {
                $spouses = filtered;
            }
        }

        const spouseNames = $spouses
            .map(function () {
                return $(this).text().trim();
            })
            .get()
            .filter(Boolean);

        const spouseName = spouseNames.length ? " and " + joinWithAnd(spouseNames) : "";
        if (name) {
            $report.append(`<h1 class="report-main-title">Descendants of ${name}${spouseName}</h1>`);
        }
    }
}

function collectReportPeople(maxGeneration, spouseFilterId = "all") {
    const spouseFilter = spouseFilterId && spouseFilterId !== "all" ? String(spouseFilterId) : null;
    let allowedIds = null;
    if (spouseFilter) {
        const $root = $("#descendants > li.person").first();
        if ($root.length) {
            const rootId = String($root.data("id"));
            allowedIds = new Set([rootId]);
            const stack = [];

            $root
                .children("ul.personList")
                .children("li.person")
                .each(function () {
                    const $child = $(this);
                    const fatherId = $child.data("father") ? String($child.data("father")) : "";
                    const motherId = $child.data("mother") ? String($child.data("mother")) : "";
                    const otherParentId = fatherId === rootId ? motherId : motherId === rootId ? fatherId : "";
                    if (otherParentId && otherParentId === spouseFilter) {
                        stack.push($child);
                    }
                });

            while (stack.length) {
                const $node = stack.pop();
                const nodeId = String($node.data("id"));
                if (nodeId && !allowedIds.has(nodeId)) {
                    allowedIds.add(nodeId);
                    $node
                        .children("ul.personList")
                        .children("li.person")
                        .each(function () {
                            stack.push($(this));
                        });
                }
            }
        }
    }

    const people = [];
    $("#descendants li.person").each(function () {
        const $li = $(this);
        const personIdStr = String($li.data("id"));
        if (allowedIds && !allowedIds.has(personIdStr)) {
            return; // Skip branches not matching the spouse filter
        }
        const generation = parseInt($li.closest("ul.personList").data("generation")) || 0;
        if (generation <= maxGeneration) {
            people.push({
                id: $li.data("id"),
                wtid: $li.data("name"),
                aboville: $li.data("aboville"),
                $el: $li,
                generation: generation,
            });
        }
    });
    // Keep existing order (as displayed) which is already breadth-first
    return people;
}

async function processReportQueue(queue) {
    reportState.expandedSet = new Set(queue.map((p) => String(p.id)));
    // Root person is always #1
    if (queue.length > 0) {
        reportState.lastReportNumber = 1;
        reportState.reportNumberMap.set(String(queue[0].id), 1);
    }

    while (queue.length && !reportState.cancel) {
        const batch = queue.splice(0, REPORT_LIMITS.batchSize);

        const cachedPeople = batch.filter(
            (p) => window.descendantsReportCache[p.id] || window.descendantsReportCache[p.wtid]
        );
        const toFetch = batch.filter((p) => !cachedPeople.includes(p));

        // Render cached items immediately without refetching
        cachedPeople.forEach((person) => {
            if (reportState.cancel) return;
            const data = processReportPersonData(null, person, {});
            renderReportPerson(person, data);
        });

        if (!toFetch.length) {
            continue;
        }

        // Update status with what we are doing
        const wtidList = toFetch.map((p) => p.wtid).join(", ");
        updateReportStatus(`Fetching bios for: ${wtidList}...`);

        const batchMap = await fetchReportBatch(toFetch);

        // Fetch spouses for this batch to get their vitals and parents
        const spouseIds = new Set();
        Object.values(batchMap).forEach((p) => {
            if (p.Spouses) {
                Object.values(p.Spouses).forEach((s) => {
                    if (s.Id) spouseIds.add(s.Id);
                });
            }
        });

        let spouseMap = {};
        if (spouseIds.size > 0) {
            updateReportStatus(`Fetching spouse details for: ${wtidList}...`);
            const spouseIdList = Array.from(spouseIds).join(",");
            const [, , spouses] =
                (await callWithRetry(() =>
                    WikiTreeAPI.getPeople("TA_DescReportSpouses", spouseIdList, reportFields, { resolveRedirect: 1 })
                )) || [];
            spouseMap = spouses || {};
        }

        toFetch.forEach((person) => {
            if (reportState.cancel) return;
            const apiPerson = batchMap[String(person.id)] || batchMap[person.wtid];
            const data = processReportPersonData(apiPerson, person, spouseMap);
            renderReportPerson(person, data);
        });

        if (!reportState.cancel && REPORT_LIMITS.batchDelayMs > 0 && queue.length > 0) {
            await wait(REPORT_LIMITS.batchDelayMs);
        }

        if (reportState.bytes >= REPORT_LIMITS.totalChars) {
            updateReportStatus(`Stopped: reached size cap (${Math.round(reportState.bytes / 1000)} KB).`);
            break;
        }
    }

    finishReportBuild();
    refreshReportSpouseFilterOptions();
}

async function fetchReportBatch(batch) {
    const keys = batch.map((p) => p.id).filter(Boolean);
    if (!keys.length) {
        return {};
    }
    try {
        const [, , people] =
            (await callWithRetry(() =>
                WikiTreeAPI.getPeople("TA_DescReport", keys, reportFields, {
                    bioFormat: "both",
                    resolveRedirect: 1,
                    getRelatives: 1, // Fallback to ensure Spouses are always fetched
                })
            )) || [];
        return people || {};
    } catch (error) {
        console.error("getPeople batch failed", error);
        reportState.errors += batch.length;
        return {};
    }
}

function processReportPersonData(apiPerson, person, spouseMap) {
    const cacheKey = person.id || person.wtid;
    const cached = window.descendantsReportCache[cacheKey];
    if (cached) {
        reportState.done++;
        reportState.bytes += cached.bioHtml?.length || 0;
        return cached;
    }

    if (!apiPerson) {
        reportState.skipped++;
        return { bioHtml: "", endnotes: [], skipped: true };
    }

    const bioHtml = apiPerson?.bioHTML || apiPerson?.Bio;
    if (!bioHtml) {
        reportState.skipped++;
        return { bioHtml: "", endnotes: [], skipped: true };
    }

    if (bioHtml.length > REPORT_LIMITS.perBioChars) {
        reportState.skipped++;
        return { bioHtml: "", endnotes: [], skipped: true, reason: "bio too large" };
    }

    const sanitized = sanitizeBioHtml(bioHtml);
    const processed = extractEndnotesFromBio(sanitized, person.id);

    const totalSize = reportState.bytes + processed.bioHtml.length;
    if (totalSize > REPORT_LIMITS.totalChars) {
        reportState.cancel = true;
        reportState.skipped++;
        return { bioHtml: processed.bioHtml, endnotes: processed.endnotes, partial: true };
    }

    reportState.done++;
    reportState.bytes += processed.bioHtml.length;
    processed.photoUrl = getPhotoUrl(apiPerson?.PhotoData?.url, apiPerson?.Photo);

    // Attach rich spouse data
    processed.spouses = [];
    if (apiPerson.Spouses) {
        Object.values(apiPerson.Spouses).forEach((sRef) => {
            const sFull = spouseMap[String(sRef.Id)];
            // Merge reference (marriage date/loc) with full profile (vitals/parents)
            const merged = sFull ? Object.assign({}, sRef, sFull) : sRef;
            processed.spouses.push(merged);
        });
    }

    window.descendantsReportCache[cacheKey] = processed;
    return processed;
}

function sanitizeBioHtml(bioHtml) {
    const $wrapper = $("<div></div>").append(bioHtml);

    // Remove known-bad elements but keep tables if they might be used for layout/images
    $wrapper.find("script,style").remove();
    $wrapper.find(".aContents,.status,.sticker,.toc").remove();
    $wrapper.find("div.status, div.sticker, #toc").remove(); // Remove status, stickers, and TOC

    // Fix relative URLs and open external links in new tabs
    $wrapper.find("a").each(function () {
        const $a = $(this);
        const href = $a.attr("href") || "";
        if (href && !href.startsWith("#") && !/^[a-z]+:/i.test(href)) {
            $a.attr("href", buildWikiTreeUrl(href));
        }
        if (href && !href.startsWith("#")) {
            $a.attr("target", "_blank");
        }
    });

    $wrapper.find("img").each(function () {
        const $img = $(this);
        const src = $img.attr("src") || "";
        if (src && !/^https?:\/\//i.test(src) && !src.startsWith("data:")) {
            $img.attr("src", buildWikiTreeUrl(src));
        }
        $img.addClass("report-bio-image");
    });

    // Strip empty paragraphs, paragraphs containing only <br>, or containing only whitespace
    $wrapper.find("p").each(function () {
        const text = $(this).text().trim();
        const hasBr = $(this).find("br").length > 0;
        const hasOtherStuff = $(this).children().not("br").length > 0;
        if (!text && !hasOtherStuff) {
            $(this).remove();
        }
    });

    // Remove bare <br> tags that are direct children of wrapper (often cluttering the end/start)
    $wrapper.children("br").remove();

    // Ensure paragraphs exist for readability; wrap bare text nodes in paragraphs
    $wrapper
        .contents()
        .filter(function () {
            return this.nodeType === 3 && this.textContent.trim().length > 0;
        })
        .each(function () {
            const $p = $("<p></p>").text(this.textContent);
            $(this).replaceWith($p);
        });
    return $wrapper;
}

function extractEndnotesFromBio($wrapper, personId) {
    const notes = [];
    const seenRefs = new Map();

    $wrapper.find("sup.reference").each(function () {
        const $sup = $(this);
        const href = $sup.find("a").attr("href") || "";

        let num;
        if (href && seenRefs.has(href)) {
            num = seenRefs.get(href);
        } else {
            num = notes.length + 1;
            let noteHtml = "";
            if (href.startsWith("#")) {
                const target = $wrapper.find(href);
                if (target.length) {
                    noteHtml = target.html();
                    target.remove();
                }
            }
            if (!noteHtml) {
                noteHtml = $sup.text() || "Citation";
            }
            notes.push(noteHtml);
            if (href) {
                seenRefs.set(href, num);
            }
        }
        $sup.replaceWith(`<sup class="report-citation">[${num}]</sup>`);
    });

    return { bioHtml: $wrapper.html(), endnotes: notes };
}

function getAncestryTrace($personLi) {
    const ancestors = [];
    let $current = $personLi.parents("li.person").first();
    while ($current.length) {
        const nameText = $current.find("a.profileLink").first().text().trim();
        const firstName = nameText.split(" ")[0] || nameText;
        const parentGen = (parseInt($current.closest("ul.personList").data("generation")) || 0) + 1;
        ancestors.push(`${firstName}<sup>${parentGen}</sup>`);
        $current = $current.parents("li.person").first();
    }
    if (ancestors.length === 0) return "";
    return `<span class="report-ancestry-trace">(${ancestors.join(", ")})</span>`;
}

function formatSpouseNarrative(spouses, personGender) {
    if (!spouses || spouses.length === 0) return "";

    const results = spouses.map((s) => {
        const name = getPreferredName(s, { uppercase: true });
        const mDate = formatDateForReport(s.MarriageDate || s.marriage_date);
        const mLoc = formatPlaceForReport(s.MarriageLocation || s.marriage_location);
        const bDate = formatDateForReport(s.BirthDate);
        const bLoc = formatPlaceForReport(s.BirthLocation);
        const dDate = formatDateForReport(s.DeathDate);
        const dLoc = formatPlaceForReport(s.DeathLocation);

        let parentStr = "";
        const father = s.Father ? s.Father.FullName || s.Father.Name : "";
        const mother = s.Mother ? s.Mother.FullName || s.Mother.Name : "";
        if (father || mother) {
            const rel = s.Gender === "Male" ? "son" : s.Gender === "Female" ? "daughter" : "child";
            parentStr = `, ${rel} of ${father || "unknown"}${father && mother ? " and " : ""}${mother || ""}`;
        }

        let vitalsStr = "";
        if (bDate || bLoc || dDate || dLoc) {
            const subj = s.Gender === "Male" ? "He" : s.Gender === "Female" ? "She" : "They";
            vitalsStr = ` ${subj} was born ${bDate || ""}${bLoc ? " in " + bLoc : ""}${
                dDate ? " and died " + dDate + (dLoc ? " in " + dLoc : "") : ""
            }.`;
        }

        const g = personGender ? personGender.toLowerCase() : "";
        const action =
            g === "male" || g === "m" ? "He married" : g === "female" || g === "f" ? "She married" : "They married";
        return `${action} ${name}${mDate ? " " + mDate : ""}${mLoc ? " in " + mLoc : ""}${parentStr}.${vitalsStr}`;
    });

    return results.join(" ");
}

function renderReportPerson(person, data) {
    const $el = person.$el;
    const wtid = person.wtid || "";
    const name = $el.find("a.profileLink").first().text() || wtid;
    const { birthDate, birthPlace, deathDate, deathPlace } = getReportVitalData($el);
    const personGender = $el.data("gender");
    // Register reports always show spouses regardless of tree view toggle
    const spousesNarrative = formatSpouseNarrative(data.spouses, personGender);
    const { listHtml: childrenList, count: childrenCount } = buildChildrenList($el, data.spouses, person.id);

    const reportNumber = reportState.reportNumberMap.get(String(person.id)) || "";
    const generation = person.generation + 1;

    // Generation Header
    if (generation > reportState.currentGeneration) {
        reportState.currentGeneration = generation;
        $("#descendantsReport").append(`<h2 class="report-generation-header">Generation No. ${generation}</h2>`);
    }

    const ancestryTrace = getAncestryTrace($el);

    const endnoteList = data?.endnotes?.length
        ? `<ol class="report-endnotes">${data.endnotes.map((n) => `<li>${n}</li>`).join("")}</ol>`
        : "";

    const bioHtml = data?.bioHtml ? data.bioHtml : "<em>Biography not loaded or skipped for this profile.</em>";

    let photoHtml = "";
    if (data?.photoUrl) {
        photoHtml = `<img class="report-photo" src="${data.photoUrl}" alt="${name}">`;
    }

    let birthHtml = "";
    if (birthDate || birthPlace) {
        birthHtml = `<div class="report-vital-line">b. ${birthDate}${
            birthDate && birthPlace ? ", " : ""
        }${birthPlace}</div>`;
    }

    let deathHtml = "";
    if (deathDate || deathPlace) {
        deathHtml = `<div class="report-vital-line">d. ${deathDate}${
            deathDate && deathPlace ? ", " : ""
        }${deathPlace}</div>`;
    }

    const nameDisplay = name.toUpperCase();

    // Extract sections from bio
    const $tempBio = $("<div></div>").append(bioHtml);
    let notesHtml = "";
    $tempBio.find("h2").each(function () {
        const $h2 = $(this);
        if ($h2.text().toLowerCase().includes("research notes")) {
            const $notes = $h2.nextUntil("h2");
            const $notesWrapper = $("<div></div>").append($notes.clone());
            notesHtml = `<div class="report-notes"><span class="report-section-label">Notes for ${nameDisplay}:</span>${$notesWrapper.html()}</div>`;
            $h2.remove();
            $notes.remove();
        }
    });
    const finalBioHtml = $tempBio.html();

    const reportBlock = $(`
        <article class="report-person" data-wtid="${wtid}">
            <header class="report-person-header">
                <div class="report-person-title">
                    <span class="report-id-num">${reportNumber ? reportNumber + ". " : ""}</span>
                    <span class="report-name">${nameDisplay}<sup>${generation}</sup></span>
                    ${ancestryTrace}
                    <span class="report-aboville-inline">${person.aboville}</span>
                </div>
                ${photoHtml}
                <div class="report-vitals">
                    <span class="report-name-inline">${nameDisplay}</span> was born ${birthDate}${
                        birthPlace ? " in " + birthPlace : ""
                    }${deathDate ? " and died " + deathDate + (deathPlace ? " in " + deathPlace : "") : ""}. ${spousesNarrative}
                </div>
            </header>
            
            <div class="report-bio">${finalBioHtml}</div>
            
            ${notesHtml}

            ${endnoteList}

            ${
                childrenList
                    ? `<div class="report-children"><span class="report-section-label">Children of ${nameDisplay} are:</span>${childrenList}</div>`
                    : ""
            }
        </article>
    `);

    $("#descendantsReport").append(reportBlock);
}

function formatPlaceForReport(place) {
    if (!place) return "";
    const parts = place
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
    return parts.slice(0, 3).join(", ");
}

function formatDateForReport(rawDate, status) {
    if (!rawDate) return "";
    const converted = convertDate(rawDate, window.descendantsSettings.dateFormat, status || "");
    return converted ? converted.trim() : "";
}

function getReportVitalData($el) {
    const birthDate = formatDateForReport($el.data("birth-date"), $el.data("birth-date-status"));
    const deathDate = formatDateForReport($el.data("death-date"), $el.data("death-date-status"));

    let birthPlace = "";
    let deathPlace = "";

    if (window.descendantsSettings.showPlaces) {
        const birthDom = $el.find(":scope > .birthDeathDetails .birthPlace").first().text().trim();
        const deathDom = $el.find(":scope > .birthDeathDetails .deathPlace").first().text().trim();
        const birthData = ($el.data("birth-place") || "").toString().trim();
        const deathData = ($el.data("death-place") || "").toString().trim();
        birthPlace = formatPlaceForReport(birthDom || birthData);
        deathPlace = formatPlaceForReport(deathDom || deathData);
    }

    return { birthDate, birthPlace, deathDate, deathPlace };
}

function buildChildrenList($li, spouses = [], personId) {
    const children = $li.children("ul.personList").children("li.person");
    if (!children.length) {
        return { listHtml: "", count: 0 };
    }
    const personIdStr = personId ? String(personId) : String($li.data("id"));

    const spouseById = new Map();
    spouses.forEach((s) => {
        if (s?.Id) {
            spouseById.set(String(s.Id), s);
        }
    });

    const lookupSpouseNameFromDom = (spouseId) => {
        if (!spouseId) return "";
        const $dd = $li.children("dl.spouse").find(`dd[data-id='${spouseId}']`).first();
        const domName = (
            $dd.data("fullname") ||
            $dd
                .find("a")
                .filter(function () {
                    return !$(this).hasClass("switch");
                })
                .first()
                .text() ||
            $dd.text() ||
            ""
        ).trim();
        return domName;
    };

    const grouped = new Map();
    const groupOrder = [];
    const items = [];
    let childIndex = 1;
    children.each(function () {
        const $child = $(this);
        const childId = String($child.data("id"));
        const name = $child.find("a.profileLink").first().text() || $child.data("name");
        const birthDate = formatDateForReport($child.data("birth-date"), $child.data("birth-date-status"));
        const deathDate = formatDateForReport($child.data("death-date"), $child.data("death-date-status"));
        const birthPlace = $child.find(".birthPlace").first().text().trim();

        const roman = getRomanNumeral(childIndex++);
        let arabic = "";

        // If this child is in the expanded set, assign them the next report number
        if (reportState.expandedSet && reportState.expandedSet.has(childId)) {
            if (!reportState.reportNumberMap.has(childId)) {
                reportState.lastReportNumber++;
                reportState.reportNumberMap.set(childId, reportState.lastReportNumber);
            }
            arabic = reportState.reportNumberMap.get(childId) + ".";
        }

        let dates = "";
        if (birthDate || deathDate) {
            const separator = birthDate && deathDate ? " – " : "";
            dates = ` (${birthDate || ""}${separator}${deathDate || ""})`;
        }

        let place = "";
        if (birthPlace) {
            place = `, b. ${formatPlaceForReport(birthPlace)}`;
        }

        const fatherId = $child.data("father") ? String($child.data("father")) : "";
        const motherId = $child.data("mother") ? String($child.data("mother")) : "";
        let otherParentId = "";
        if (fatherId && fatherId === personIdStr) {
            otherParentId = motherId;
        } else if (motherId && motherId === personIdStr) {
            otherParentId = fatherId;
        }

        const groupKey = otherParentId || "unknown";
        if (!grouped.has(groupKey)) {
            grouped.set(groupKey, { spouse: spouseById.get(groupKey), items: [] });
            groupOrder.push(groupKey);
        }

        const abovilleHtml = `<span class="report-aboville-inline">${$child.data("aboville")}</span>`;
        const arabicNum = `<span class="report-arabic-num">${arabic}</span>`;
        const romanNum = `<span class="report-roman-num">${roman}.</span>`;

        const itemHtml = `<li><span class="report-child-prefix">${arabicNum}${romanNum}${abovilleHtml}</span><span class="report-child-content">${name}${dates}${place}</span></li>`;
        grouped.get(groupKey).items.push(itemHtml);
        items.push(itemHtml);
    });

    if (grouped.size <= 1) {
        return { listHtml: `<ul class="report-children-list">${items.join("")}</ul>`, count: children.length };
    }

    const escapeHtml = (txt) =>
        $("<div></div>")
            .text(txt || "")
            .html();

    const groupsHtml = groupOrder
        .map((key) => {
            const group = grouped.get(key);
            const spouseName = group.spouse
                ? getPreferredName(group.spouse, { uppercase: false })
                : key !== "unknown" && key
                  ? lookupSpouseNameFromDom(key) || getPreferredName({ Name: key }, { uppercase: false })
                  : "Unknown spouse";
            const safeLabel = escapeHtml(spouseName);
            return `<div class="report-children-group"><div class="report-children-spouse">Children with ${safeLabel}</div><ul class="report-children-list">${group.items.join(
                ""
            )}</ul></div>`;
        })
        .join("");

    return { listHtml: groupsHtml, count: children.length };
}

function updateReportStatus(message) {
    const $status = $("#descendantsReportStatus");
    const $controlStatus = $("#reportStatusText");

    if (reportState?.running) {
        $controlStatus.text("");
        if ($status.find("#descendantsReportTree").length === 0) {
            $status
                .empty()
                .append(
                    "<img id='descendantsReportTree' src='./views/cc7/images/tree.gif' alt='Loading' title='Working'>"
                );
            $("#descendantsReportTree").css({
                display: "block",
                margin: "6px auto",
                height: "100px",
                width: "100px",
                borderRadius: "50%",
                border: "4px solid forestgreen",
            });
        }
        return;
    }

    $status.find("#descendantsReportTree").remove();
    $status.text(message || "");
    $controlStatus.text("");
}
