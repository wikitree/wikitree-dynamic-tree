# Name Cloud

A word cloud of the names in a person's family, a category or a WikiTree+ search, in the shape of an oak, a heart or a picture
of your own. The more people share a name, the bigger it is drawn. Hover a name to see how many profiles have it, click it to list them (full name, WikiTree ID, and born and died
with places, each a link to the profile), and click a person in the list for a card. Zoom with the scroll wheel, move by
dragging, pinch with two fingers, or use the buttons. Each oak is different: its shape comes from the starting person, and **Shuffle** grows
another. **Save as** gives a picture (PNG or JPG; small, medium or large, small being the default) or a PDF.
A PDF's title and note are real text when they use Western European letters; with other alphabets they are drawn as a picture of the line.
The names can be reached with the Tab key: a name shows its note when it has focus, Enter opens its list, and Esc closes the list.

Created by Azure Robinson (Robinson-27225).

## What the cloud is made of

**Cloud of**: surnames (at birth), first names, middle names, or both given names. A field with several first or middle names,
such as "Mary Ann", is split at the spaces and each name is counted on its own (so a person with two first names is in both
lists, but is one person in the total). "Mary-Ann", with no space, is one name. Initials and "Unknown" or "Private" are left out.

A surname field can hold two surnames, with a space ("Blanco Chavez") or a hyphen ("Diego-Smith"), and each is counted on
its own, so that person is in both. A prefix is kept with its name, so these stay one surname each: O'Brien, van der Berg, de la
Cruz, Di Caprio, Mc Kay, Mac Donald, St John, ben David. The prefixes are van, von, der, den, de, del, della, di, da, do, du, la, le,
el, al, ten, ter, op, ap, ab, ben, bin, fitz, Mc, Mac, O, St, Saint, San and a few more. "Smith van der Berg" is two surnames, SMITH and VAN
DER BERG. The words "y", "and", "und" and "et" between two surnames ("Garcia y Lopez") are not names.

**Reach**: **Ancestors** (parents, grandparents and so on, 2 to 12 generations), **Descendants** (children, grandchildren and so
on, 1 to 10 generations; a very large family is read a page at a time, and the note above the picture says if it was cut short),
**A child of two parents**, or **CC7** (everyone connected within 1 to 10 degrees, where parents, children, siblings and spouses
each count as one degree). The **−** and **+** buttons add or take away generations or degrees.

**Big reaches wait for a click.** The app opens with 5 generations of ancestors. An address that asks for more than about 100 profiles
waits for **Draw the cloud**, and so does any reach that can be a thousand or more when it is chosen. Choosing something else, or leaving the
app, stops the reading. If WikiTree or WikiTree+ cannot finish, nothing is drawn: the note says what went wrong, and offers **Try again**.

**A child of two parents** is for a child who has no profile of their own, such as a young niece, nephew or grandchild. Open the
app on one parent's profile, choose this reach, type the other parent's WikiTree ID (or paste the address of their profile) and
press **Draw**. The cloud is made from the two families, and the parents are generation 1. The child's own name is not in it,
because there is no profile to read it from. If the child was adopted, press **Adopted?** and add the IDs of the other couple, and
say whether they are the child's adoptive parents or birth parents; the Biological and Adoptive boxes then show each family on
its own.

**A category** or **A WikiTree+ search**: instead of a person's family, the cloud is made from everyone in a WikiTree category
(type its name, such as `Mayflower Passengers`, or paste the category's address) or everyone a
[WikiTree+](https://plus.wikitree.com/) search finds (type the search, such as `Surname=Smith Location=Ohio Born=1850..1900`,
or paste the address of a WikiTree+ search page). Press **Draw** (or Enter). WikiTree+ gives the profiles' numbers and WikiTree
the people, so private profiles are left out; one search is sent at a time, and at most 5,000 are read, and the note above the picture says when there were more.
Biological and adoptive family do not apply, so those boxes go away. The profile in the Tree Apps box is not used for these,
but is still needed to open the app.

**Show**: **Biological** and **Adoptive**, together or one at a time. WikiTree marks a parent as not the birth parent
(adoptive, step or foster) with `DataStatus.Father` or `DataStatus.Mother` of 5, and names the birth parent in
`BioFather` or `BioMother`. A person counts as biological family if they can be reached by birth links alone, and as
adoptive family if they can be reached by a path that includes at least one adoptive link (a path may not come back
through the starting person). Someone who can be reached both ways counts as both, so they show whichever of the two is
ticked. Marriages are neither, so they keep whichever kind the path already was.

## Living and private people

What you see in the app is what WikiTree lets you see. **Save as** and **Copy image** make something that can be passed on, so they leave out
everyone who is living or whose profile is not public (WikiTree's `IsLiving` and `Privacy`), and the note says how many. If the cloud is of
such a person, the PDF's title says "a family" and the file name says "family". A screenshot is not covered by this. Nothing is stored: the
people are kept only while the page is open.

In Descendants and CC7, WikiTree gives a private person as a stand-in with no name. They are counted in the note and never drawn, and the
family is followed through them. WikiTree also hides the marriages of living people, so a relative can arrive with no
link to the rest: they are shown whichever of Biological and Adoptive is ticked.

## The look, and your own picture

**Look**: **Shaded** is the oak with gradients, bark, a shadow under the leaves and a patch of ground. **Flat two-tone** is
the crisp silhouette style of word art: a solid pale-green crown over a solid tan trunk, nothing shaded, with the words
packed tight and many more small ones filling the gaps. **Outlined** is a cartoon oak: each puff of leaves and the trunk
have a dark outline, with the words in the palette colours. The look can be changed without loading anything again.

**Shape**: **Oak tree (drawn)**, one of three pictures that come with the app (the **WikiTree logo**, the **WikiTree heart**
and an **oak tree** picture), or **My picture**. For the logo and the heart, **Leave white empty** keeps the white parts of the
design free of words. Choose your own picture (PNG, JPG, GIF, WebP or SVG, under 15 MB) and the words fill
its silhouette, each taking the colour of the picture under it, with the picture faintly behind. The picture is read in your
own browser and is not uploaded anywhere. A picture with transparent parts is cut out by its transparency; any other is cut
out by its background, taken to be the colour along its edges. The **Cut-out** slider says how different from the
background a colour must be to count as part of the shape: raise it to cut more away, lower it to keep more. Colours are
made easy to read as text (never very light or very dark). If no shape can be found, the oak is shown and a note says so.
Shuffle, the names, Reach, zoom, the list and the card, and saving all work in a picture's shape too.

**Wide banner (profile background).** Choose **Wide banner (profile background)** under **Shape** and the names fill a wide, short
picture edge to edge, with no tree shape: the greens of the oak's canopy on a pale green background. **Words** can be the canopy
greens or one colour, and **Background** is any colour. **Save as** then offers 1,280, 1,920 and 2,560 pixel widths (2,560 by 300
at the largest, the default). WikiTree has no set size for a background image: it lays the image from the top left of the page, at its
own size, behind the header of a profile page, and repeats it, so a banner wider than the screen is not repeated sideways, and only about
its top 300 pixels are seen. To
use it, save the picture, upload it to WikiTree, and set it as the background image of your profile (see
[Help:Background Images](https://www.wikitree.com/wiki/Help:Background_Images)).

**Fill the gaps** is off to start with. Every name is placed once, the most common first and sized by how common it is, and the
rarer names go into whatever room is left, in smaller and smaller type and close together, as in a word cloud made by hand. Ticking
**Fill the gaps** then repeats the _rarer_ names in small type until nothing more fits (the commonest names are not repeated).

**A photograph as the shape.** A picture whose edge is mostly one plain colour has a background, and the words fill what is
left. A photograph has scenery to its edges, so there is nothing to cut away: the words fill all of the picture, as big as will let
every name fit, with the picture showing behind them, and **Fill the whole picture** is ticked for you. Untick it to cut a
background away instead (the **Cut-out** slider then works). The pictures that come with the app always have a background.

**Close fitting.** Names are laid out on a fine grid (2 pixels a cell) and take up the room of their letters, not of the box round
them, so a short name can sit inside the O or the D of a long one. A name is tried at sizes down to a very small one before it is
left out, and at most 1,500 names are tried. With a very long list the biggest names are made smaller, so that more of the names
fit, rather than leaving the rare ones out.

**More…** opens a panel of choices:

- **Two surnames in a field** (surnames only): _Count both_ (the usual: "Blanco Chavez" is Blanco and Chavez), _Count the first only_
  ("Lubrano dellaVadera" is Lubrano), or _Keep together_ ("Powys-Lybbe" is one surname). "dit" and "alias" only join two surnames, so
  "Liard dit Brunelle" is Liard and Brunelle.
- **Prefixes** (van, de, da…): _Keep with the name_ (the usual) or _Leave off_ the linking words, so "da Silva" is Silva and "van der Berg"
  is Berg. This also takes off a prefix written onto the name, such as DiCaprio, diMartino or D'Angelo (where a capital marks the name).
  O', Mc, Mac, St, San, Fitz, ap and ben always stay with the name.
- **Feature a name**: that name is the biggest, in the middle. Start typing to choose from the names in the cloud. The counts stay true.
- **Font**: tall (the usual), clean, classic serif, handwriting (shown with a capital only at the start of each name, as capitals are hard to
  read in script) or typewriter. It is the face your computer has; saved pictures and the PDF use the same one.
- **Colours**: spring greens (the usual), autumn, gold, blossom, blue or greys, for the leaves, the names in them and the ground (not for a
  picture, whose words take its own colours).
- **Words on the trunk** (the oak): untick to keep the names in the leaves only.

**Side** (ancestors): both parents (the usual), the father's side, or the mother's side. Only that parent of the person, and everyone beyond
them, is read.

**Wide banner: keep the middle clear.** On a profile page the header (the white card with your name and photo) covers the middle of a
background image, so names there are hidden. Tick **Keep the middle clear** and choose the width of the screen the profile will be seen
on, and the box the header covers is left empty: the names go in the strip above it, the strip below it, and the band either side of it,
and only as far right as the screen is wide (the picture is cropped there). A dashed box shows the covered part in the preview; it is not in
the saved picture. The box comes from WikiTree's own style sheet: the image is laid from the top left of the page at its own size, and the
header is a card with 60 pixels of the image above and below it, about 148 pixels tall, centred in a column that is 1,304 pixels wide on a
screen 1,400 or more wide (1,124 from 1,200, 944 from 992). The banner is 2,560 by 300 pixels, as little more than that shows. A profile with a
taller header, such as one with more lines of details, covers a little more of the strip below it.

**Logging in to the Apps.** At the right end of the controls, **Logged out** with an **Apps** button shows whether you are logged in to
the WikiTree Apps. Click the button to log in (it takes you to WikiTree and back to this page), so that private profiles you are
allowed to see are included. Once you are in, it says **Logged in as** your WikiTree ID. When some profiles could not be read, the
note above the picture says how many, and, if you are logged out, to use the Apps button.

**Names that did not fit.** Every name is tried again in any gap, in smaller type, before it is left out. The note above the picture
says how many were left out: one to three are named in it, and for more there is a **See the list** link, which opens a list of
them with how many profiles each has. Click one in the list to see its people.

## Options in the address

The options can be given after the view, so a link opens the cloud as set:

| Option         | Values                                                   | Default     |
| -------------- | -------------------------------------------------------- | ----------- |
| `names`        | `surname`, `first`, `middle`, `given`                    | `surname`   |
| `scope`        | `ancestors`, `descendants`, `parents`, `cc7`, `category`, `search` | `ancestors` |
| `generations`  | 2 to 12 (1 to 10 for descendants, 1 to 12 for parents)   | 5 (4 for descendants)           |
| `parent2`      | the other parent's WikiTree ID, for `scope=parents`      |             |
| `parent3`, `parent4` | a second couple's IDs, if the child was adopted    |             |
| `secondset`    | `adoptive` or `birth`: what the second couple are        | `adoptive`  |
| `degrees`      | 1 to 10                                                  | 7           |
| `biological`   | `0` or `1`                                               | `1`         |
| `adoptive`     | `0` or `1`                                               | `1`         |
| `fill`         | `0` or `1` (repeat names in small type to fill the gaps) | `0`         |
| `look`         | `shaded`, `flat`, `outlined`                             | `shaded`    |
| `twosurnames`  | `both`, `first`, `together`                              | `both`      |
| `prefixes`     | `keep`, `drop`                                           | `keep`      |
| `feature`      | a name to make the biggest                               |             |
| `font`         | `tall`, `clean`, `classic`, `script`, `typewriter`       | `tall`      |
| `colours`      | `spring`, `autumn`, `gold`, `blossom`, `blue`, `grey`    | `spring`    |
| `trunk`        | `0` or `1` (words on the oak's trunk)                    | `1`         |
| `side`         | `both`, `father`, `mother`                               | `both`      |
| `bannerclear`  | `0` or `1` (keep the banner's middle clear)              | `0`         |
| `bannerscreen` | 1280, 1366, 1440, 1536, 1920 or 2560                     | `1920`      |
| `query`        | the category or search, for `scope=category` or `search` |             |

For example: `#name=Example-42&view=namecloud&names=first&scope=cc7&degrees=5&adoptive=0`

This app was first called Surname Tree, and links made then (`view=surnametree`) still open it.

## Files

| File                   | What it holds                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `name_cloud_view.js`   | The view the Tree Apps page uses: `meta()`, `init()`, `close()`, and the options in the address       |
| `name_cloud_app.js`    | The app: its controls, hover, list, card and saving                                                   |
| `name_cloud_core.js`   | Names, parent links, who is biological or adoptive, dates, the tree's shape, the word layout, colours |
| `name_cloud_data.js`   | The API calls (`WikiTreeAPI.getPeople`) and the WikiTree+ search for a category or search             |
| `name_cloud_svg.js`    | The SVG drawing, and wheel and drag zoom                                                              |
| `name_cloud_zoom.js`   | Zoom and pan arithmetic                                                                               |
| `name_cloud_image.js`  | A picture as the shape: cutting out its silhouette, and the colour of each word                       |
| `images/`              | The WikiTree logo, the WikiTree heart and the oak picture that can be used as the shape               |
| `name_cloud_list.js`   | The HTML for the list and the card                                                                    |
| `name_cloud_draw.js`   | Canvas drawing and text measuring (for pictures)                                                      |
| `name_cloud_export.js` | File types, sizes, drawing at a size, and the PDF writer (no library; one JPEG on one page)           |
| `name_cloud.css`       | Styles (every class starts with `ncloud-`)                                                            |

The code has no dependencies of its own beyond the page's jQuery and the `WikiTreeAPI` global.

## How the tree is made

`buildTree(seed)` grows an oak from the starting person's number: a broad, rounded crown of leafy lobes of uneven size, with
many small bumps round the edge, leaning one way and joined into one mass; a short, stout trunk that is widest at the ground
and flares into roots spreading over it; a central leader rising through the crown, with limbs leaving it at staggered heights
and alternate sides, each curving up to a clump of leaves. Ridges of bark run up the trunk and a soft patch of ground sits at its foot.
`layoutWords()` places words largest first, each spiralling out until it fits wholly inside
the crown or trunk and clear of the others, at any angle (the first few and the biggest stay level so they read easily).
`renderTreeSvg()` draws it, with each clump of leaves lit at its upper left and shadowed at its lower right.

## Tests

The tests are kept in the author's fork, in the `tests/` folder of the
[name-cloud branch](https://github.com/robinson27225/wikitree-dynamic-tree/tree/name-cloud/tests), and are only for development: the Tree Apps
page uses nothing in that folder. They need Node.js. In a copy of that branch:

```
cd tests
npm install
npm test
```
