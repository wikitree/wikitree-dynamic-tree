# Allied Families

Several founding families, to see where they intermarry. The same families can be shown five ways (the buttons above the
chart): **Timeline**, **Matrix**, **Streams**, **Connections** and **Report**. **Suggest families** finds
the families yours married into most often.

**Moving and zooming** (Timeline and Connections): drag to move the chart. Pinch on a trackpad or touch screen, or hold
Ctrl (⌘ on a Mac) and scroll, to zoom; or use the **−**, **+** and **Fit** buttons. The scroll wheel alone moves the chart
up and down (with Shift, sideways); at the top or bottom of the chart the page scrolls as usual.

## Choosing the families

The view opens with the start person's family filled in, and draws it straight away. To add the families they married
into, press **Add a family**, give it the WikiTree ID of one of its founders (such as `Wedgwood-16`), then press **Go**
(or Enter in a box). Up to 8 families.

With one person in a family's IDs box, the rest is filled in: their spouse, if they had just one (if they had several,
a list asks which), and the family name, which is the husband's birth surname: the person's own for a man, her
husband's for a woman. A family name you type yourself is kept.

**Suggestions while typing**: type a name (such as `josiah wedg`) or the start of an ID in a family's IDs box, or a
surname in an empty family's name box, and a list offers matching people from your ancestors, your watchlist and the
start person's ancestors (choose with the mouse, or the arrow keys and Enter). These lists are read in the background
when the view opens (your own ancestors and watchlist only when you're signed in with **Apps Login**) and kept in your
browser (IndexedDB), so next time they're there at once; they are read again once a day.

**Suggest families** looks at the people who married into the families drawn, and groups them by birth surname. For each
surname that married in more than once, it reads their ancestors (up to 5 generations) and finds the nearest couple
they all, or most of them, descend from. Press **Add** to put that couple in as a new family, then **Go**. A surname whose in-laws share no ancestor within 5 generations is listed without an Add button.

- **Generations**: how many generations of descendants to read for each founding couple (3 to 10, default 7).
- **From year** and **To year**: the span of the timeline. People born after **To year** (default 1950) are left out,
  which also keeps most living people out. **From year** is worked out from the data when left empty.

Each founder's descendants are read with the API's `getPeople` and its `descendants` option, 1000 profiles a page, then
the spouses who married in are read. Sign in with **Apps Login** to include private profiles you can see.

## Timeline

- A person sits in their father's family band, or their mother's if the father isn't a descendant of a founder. Small
  colour stripes at the start of a bar show any other founding families they descend from.
- Grey bars are in-laws: people who married into a family but don't descend from a founder.
- Marriages are vertical lines at the marriage year. Between two families: a bold two-colour line. Within one family: a
  thin line. An in-law who married into two families: a thinner two-colour line.
- A diamond marks a couple who were related. The side panel names the relationship (first cousins, double first cousins,
  second cousins once removed, ...).
- Dashed outlines and lines are estimated dates. A missing birth year is estimated from children, spouse, marriage or
  parents, and a missing marriage year from the first child's birth.

The side panel lists every marriage that joins two families, in-laws who married into two families, and cousin
marriages within one family. Click an entry to jump to it.

Click a person or a marriage to show only their ancestors, descendants and spouses; click empty space to clear.
Zooming stretches the years: the names keep their size, and the rows are packed afresh when the zoom stops. **Fit**
puts all the years in the width. The years stay along the top as the chart moves. **Find a person** jumps to the first
name that matches. The checkboxes hide the marriages within a family and the parent lines.

## Matrix

Family against family. Each cell is the number of marriages between the two families, with the years of the first and
last, and the more marriages the darker it is. The diagonal counts cousin marriages within one family. Click a cell to
list its couples in the side panel.

## Streams

A Sankey diagram of the families flowing down the generations. Each column is a generation (its heading is when most
of it was born; founders are placed by birth year, so families from different eras line up). Each family is a stream,
as wide as its links from parents to children. Where a child has a parent from another family, that family's colour
flows into the child's family: that is where the families join. Grey streams are people who married in. Hover a stream
or a block for the numbers and the people (with links to their WikiTree profiles when available).

## Connections

Only the lines that join. For each marriage between two families, it shows the line of descent from each spouse's
founders down to the couple, and leaves everyone else out. A related couple also gets the lines up to their common
ancestors. Grey boxes are in-laws. Each couple is a small two-colour dot between the spouses and their children, with
the year of the marriage; a bigger dot is a marriage between two families.

It is laid out with [d3-dag](https://github.com/erikbrinkman/d3-dag), which keeps couples together and lines crossing as
little as possible. d3-dag is loaded from the jsDelivr CDN the first time Connections is opened; if it can't be loaded,
a simpler layout (rows by generation) is used.

It starts with every join. Click a join in the side panel, a marriage line, or a cell in the Matrix (then come back to
Connections) to show just that one; **Show all** goes back to every join.

## Report

Every marriage between the families, each with both spouses' lines from their founders, then in-laws who married into
two families and cousin marriages within one family, with links to the profiles. **Copy for WikiTree** copies it as
WikiTree markup, with links to the profiles, ready to paste into a free-space page or a biography.

## Address options

After a chart is drawn from WikiTree, its families are put in the address, so it can be shared or opened again:

`#name=Wedgwood-16&view=alliedfamilies&families=Wedgwood:Wedgwood-16,Wedgwood-83|Darwin:Darwin-46,Howard-2908&to=1950&generations=7`

- `families`: families separated by `|`; each is `Name:ID,ID`.
- `start`: the profile number of the person the families were drawn for. Pressing **Go** at the top of the page with a
  different person starts afresh from that person's family.
- `from`, `to`: the years of the timeline.
- `generations`: 3 to 10.
- `show`: `matrix`, `streams`, `connections` or `report` (Timeline when left out).
- `example=1`: open with a built-in example (the Darwin, Wedgwood, Allen and Farrer families, typed in from published
  family histories, not WikiTree data), for trying the view out.

## Libraries

d3 (and d3-sankey for Streams) come from the Dynamic Tree page; if d3-sankey isn't there, it is loaded from the jsDelivr
CDN. d3-dag (Connections) is loaded from the jsDelivr CDN when first needed.
