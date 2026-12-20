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
  stacks drawn and the fix (an axis of its own); the draw and the check choose the same dim
  (`drawnStack` of `layout.js`, the one a mark stacks). Drawing the stacks of more than one dim is the large
  item "channels as strings" of [architecture.md](architecture.md) (`axisNames`, `stacksOf`, the rows
  of `start:scaled`).

## Not reproduced, or by design

- `order: {by: "<date dim>"}` of categories compares timestamps, not texts: no bug (a test says so).
- `compareCategories` and mixed keys: one order now (numbers by their value, then texts).
- A reversed `domain` (`[300, 100]`) is a reversed axis; a scheme in lower case is found.
