# To do: bugs and surprises which are left

From the outside review of 2026-11-12 and from the agents which fixed its findings. What was fixed is
in the CHANGELOG.

## Wrong results

- **A part which only a combination of two controls needs is not loaded**, see "the variants of the
  controls" of [architecture.md](architecture.md).
- **A dim of `type: "date"` with a band scale** is an error; a band per date works only as
  categories (without the type), which the check says now. A real band scale of dates touches the
  normalization, the language, the scales, the formats and the hover. (Medium, a design question.)
- **A second stacked dim draws nothing** (one stacked dim per chart): the check warns, naming the
  stacks drawn and the fix (an axis of its own). Drawing the stacks of more than one dim is the large
  item "channels as strings" of [architecture.md](architecture.md) (`axisNames`, `stacksOf`, the rows
  of `start:scaled`).
- **A stacked arc of an untyped `x` of names** is a pie of names: nothing is drawn; the check warns of
  the rows, the browser does not. Pie or rose after the types are known needs the prepare to rewrite
  the arc. (Small to medium; review of 2026-12-06)
- **`labels.at: "axis"` of a category of bars on both sides** (diverging stacks) keeps its label under
  the bars; the bottom margin stays reserved for labels moved into the plot. (Small; review of 2026-12-06)

- **Facets of a chart of two value dims draw both axes in every facet** (2026-12-13, seen in the
  study of subplots): the axes and the margins are of all dims with an axis (`axes` of
  `coords/cartesian.js`, `autoMargins`), not of the dims the marks of a facet use. With marks per
  facet (`facet`) a facet of prices draws the axis of the volumes on top of its own. The first step of
  [subplots](../features/subplots.md) too. (Small to medium.)
- **A dim named like a CSS color** (`gold`, `red`) turns `"stroke": "gold"` into the colors of its
  categories, without a warning (2026-12-13, reproduced): the paint attributes and `r`, `opacity`,
  `stroke-width`, `font-size` take bare dim names (`language.js`). A warning of the check of such a
  name. (Small.)

## Live behaviour

- **The group of the labels of the annotations is made anew at every draw**, so a raised axis still
  moves once per draw in a chart of labels of annotations. (Small, little gain; review of 2026-12-06)

## Not reproduced, or by design

- `order: {by: "<date dim>"}` of categories compares timestamps, not texts: no bug (a test says so).
- `compareCategories` and mixed keys: one order now (numbers by their value, then texts).
- A reversed `domain` (`[300, 100]`) is a reversed axis; a scheme in lower case is found.
