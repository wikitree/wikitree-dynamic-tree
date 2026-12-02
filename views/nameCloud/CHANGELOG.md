# Changes to Name Cloud

The version is shown under the picture, and is `VERSION` in `name_cloud_core.js`. A new feature or choice raises the second number, a fix
the third, and a change that stops older links or saved choices working the first.

## 1.1.0 (1 December 2026)

**New reaches**
- **Descendants**: a person's children, grandchildren and so on, 1 to 10 generations (the WikiTree API's own limit is 10). A very large
  family is read a page at a time, and the note under the picture says if it was cut short. A child adopted by the person or by one of
  their descendants counts as adoptive family, so the Biological and Adoptive boxes work as they do for ancestors.
  Asked for by Bob Keniston (Keniston-36) on G2G, 1 November 2026.
- **A child of two parents**, for a child who has no WikiTree profile (a young niece, nephew or grandchild). Open the app on one parent's
  profile, choose this reach, and type the other parent's WikiTree ID (or paste their profile's address). The cloud is made from the
  two families, and the parents are generation 1. The child's own name is not in it, because there is no profile to read it from. If the
  child was adopted, **Adopted?** adds a second couple, which are either the adoptive parents or the birth parents; the Biological and
  Adoptive boxes then show each family on its own. Asked for by Michelle Ketcham (Ketcham-879) on G2G, 31 October 2026, who would like
  it in other Tree Apps too (Notable Relatives and Genealogy Report could do the same later).
- New options in the address: `scope=descendants`, `scope=parents`, `parent2`, `parent3`, `parent4` and `secondset`.

**Also**
- A PDF's title and note keep real text when they use Western European letters. A title with other alphabets (Greek, Cyrillic, Chinese,
  Polish letters outside Latin-1 and so on) is drawn as a picture of the line, in the fonts your computer has, instead of showing `?`.
- Keyboard use: a name shows its note and highlight when it takes focus; Enter on a name moves focus into the list, and Esc closes the list
  and puts focus back on the name; the "See the list" popup gives focus back to its button when it closes.

**Planned for the next version (1.2.0)**
- Lay out the names in a background worker, so that the page stays responsive while a big cloud is placed.
- Combine similar spellings, as an option (Neely and Neeley, Stifel and Stiefel, Brunel and Brunelle).
- Choose the surname at birth, the current surname, or both, so that people who changed their surname are counted where you expect.

## 1.0.0 (23 October 2026)

The first release under the name Name Cloud. It was first called Surname Tree, and was tested under that name from 5 to 22 October 2026
(links with `view=surnametree` still open it).

**What it does**
- A word cloud of the names in a person's ancestors (2 to 12 generations, both sides or the paternal or maternal side) or CC7 (1 to 10 degrees),
  or in a WikiTree category or a WikiTree+ search; surnames, first names, middle names or both given names; biological, adoptive or both.
- Hover a name for its count, click it for the list of its profiles, click a person for a card; zoom, full screen, shuffle, copy the image,
  save as PNG, JPG or PDF.
- Looks: shaded, flat two-tone, outlined. Shapes: a drawn oak, the WikiTree logo, the WikiTree heart, an oak picture, a picture of your own
  (a photograph fills the whole picture), or a wide banner for a profile background (with the header's box kept clear if you like).
- Choices: two surnames in a field (both, the first only, together), prefixes (keep or leave off), a name to feature, five fonts, six colour
  palettes, words on the trunk or not, fill the gaps.
- Names are placed once each, most common first, close together and inside the letters of bigger names; a list shows any that did not fit.
- An Apps login button, and a note when profiles could not be read.
- Options in the address: names, scope, generations, degrees, biological, adoptive, fill, look, query, twosurnames, prefixes, feature, font,
  colours, trunk, side, bannerclear, bannerscreen.
