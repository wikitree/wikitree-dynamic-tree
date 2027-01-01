// Application the get the cemeteries where Ancestors are buried and place in a list.
// Created By: Kohn-970

/* 
TODO:
1.  Add function to allow people to select depth of ancestors.
2.  Have app check other areas for information about cemeteries.
*/

window.AncestorsCemeteriesView = class AncestorsCemeteriesView extends View {
    static APP_ID = "Cemeteries";
        
    meta() {
        return {
            title: "Ancestors Cemeteries",
            description: "App to return where ancestors are buried.",
            params: ["ancestors"],
        };
    }

    async init(container_selector, person_id) {        
        const personData = await WikiTreeAPI.getPerson("ancestorsCemeteries", person_id, ["Name"]);                
        const wtId = personData["_data"]["Name"] || person_id;       
        
        getAncestors();       
        
        // Retrieve the ancestors from the api
        function getAncestors() {              
            WikiTreeAPI.postToAPI({
                appId: AncestorsCemeteriesView.APP_ID,
                action: "getAncestors",
                key: person_id,
                depth: 5,
                fields: 'Name,LastNameAtBirth,FirstName,Categories',
                resolveRedirect: 1,                
            }).then(function (data) {                                   
                const tblResult = generateTable(data[0].ancestors);                    
                const container = document.getElementById('view-container');
                container.appendChild(tblResult);

                const dataTable = new DataTable('#cemeteriesTable');
                container.prepend(makeSaveButton(dataTable, wtId));
            })
        }
    }
};

function makeSaveButton(dataTable, wtId) {
    const button = document.createElement("button");
    button.className = "btn btn-secondary btn-sm";
    button.style.margin = "0 0 1em";
    button.textContent = "Save as web page";
    button.title = "Save the table as a web page file, with working links";
    button.addEventListener("click", () => saveAsWebPage(dataTable, wtId, button));
    return button;
}

// Save every row that matches the search, in the order shown, not only the rows on the current page of the table.
// See views/shared/SaveAsWebPage.js.
function saveAsWebPage(dataTable, wtId, button) {
    const table = document.createElement("table");
    table.createCaption().textContent = `Ancestors Cemeteries: ${wtId}`;
    const headerRow = table.createTHead().insertRow();
    dataTable
        .columns()
        .header()
        .each((header) => {
            const th = document.createElement("th");
            th.textContent = header.textContent;
            headerRow.appendChild(th);
        });
    const tbody = table.createTBody();
    dataTable
        .rows({ search: "applied", order: "applied" })
        .nodes()
        .each((row) => {
            const newRow = tbody.insertRow();
            [...row.cells].forEach((cell) => {
                newRow.insertCell().innerHTML = cell.innerHTML;
            });
        });

    SaveAsWebPage.save({
        element: table,
        title: `Ancestors Cemeteries: ${wtId}`,
        fileName: `Ancestors Cemeteries ${wtId}`,
        css: `body { padding: 1em; }
table { border-collapse: collapse; margin: auto; }
caption { font-size: 1.4em; font-weight: bold; padding-bottom: 0.5em; }
th, td { border: 1px solid #999; padding: 0.4em 0.6em; text-align: left; vertical-align: top; }
th { background: #eee; }
tbody tr:nth-child(even) { background: #f7f7f7; }
@media (max-width: 500px) {
    body { padding: 0.5em; }
    table { font-size: 0.85em; }
    th, td { padding: 0.3em; overflow-wrap: anywhere; }
    th:last-child { width: 28%; }
}`,
        button,
    });
}

function findCemetery(data = []) {
    let searchWords = ['burial', 'cemetery', 'memorial', 'gardens', 'park', 'potters', 'field']
    const regex = new RegExp(searchWords.join("|"), "i");  // 'i' for case-insensitive        
    const matchedWords = (data || []).filter(word => regex.test(word)); // Categories is missing for some profiles
    let result = JSON.stringify(matchedWords);
    result = result.replace(/[_]/g, ' ').replace(/[\[\]\'\"]/g, '');

    return result;
}


function generateTable(data) {
    // console.log(data);
    // creates a <table> element and a <tbody> element
    let tbl = document.createElement("table");
    tbl.id = 'cemeteriesTable';
    let caption = tbl.createCaption();
    caption.textContent = "Ancestors Cemeteries";

    const tblBody = document.createElement("tbody");
    
    // create table header
    const thead = document.createElement("thead");
    const headerRow = document.createElement('tr');
    // Use the fields of all the ancestors, not just the first: the API leaves out fields a profile doesn't have
    // (e.g. Categories), and the Cemetery column must always be there.
    const headers = [...new Set(data.flatMap((person) => Object.keys(person)))];
    if (!headers.includes("Categories")) headers.push("Categories");

    headers.forEach(header => {
        const th = document.createElement('th');
        
        if (header == 'Name') {
            header = 'WikiTree ID';
        }
        else if (header == 'LastNameAtBirth') {
            header = 'Last Name';
        } 
        else if (header == 'FirstName') {
            header = 'First Name';
        }
        else if (header == 'Categories') {
            header = 'Cemetery';
        }


        th.textContent = header.charAt(0).toUpperCase() + header.slice(1); // Capitalize the first letter
        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);
    tbl.appendChild(thead);

    data.forEach(item => {
        const row = document.createElement('tr');
               
        headers.forEach(header => {
            const td = document.createElement('td');
            if (header == "Categories") {
                const cemetery = findCemetery(item[header]);
                // console.log(cemetery);
                // console.log(cemetery.length)
                if (cemetery.length > 1) {
                    td.textContent = cemetery;
                }
                else {
                    td.textContent = "NA";
                }
            } else if (header == "Name") {
                const person = item[header];                
                const url = "https://www.wikitree.com/wiki/" + person;
                td.innerHTML = `<a href="${url}">${person}</a>`;                  
            }
            else {
                td.textContent = item[header] ?? "";
            }            
            row.appendChild(td);
        });
        tblBody.appendChild(row);
    });
  
    // put the <tbody> in the <table>
    tbl.appendChild(tblBody);
    // appends <table> into <body>
    document.body.appendChild(tbl);
    // sets the border attribute of tbl to '2'
    tbl.setAttribute("border", "2");  

    return tbl;
}
  
  
