export { numberSpecifier, timeFormat, wholeNumber, thousandsNumber, thousandsOf };

/**
 * The patterns of formats and of the texts of numbers, of the data and of
 * the check (see utils/data.js and utils/validate.js).
 */

// a d3 number format, e.g. ",.1f" or ".0%", its parts, the type the 10th
// (not an empty one), see formatSpecifier of d3-format
const numberSpecifier = /^(?:(.)?([<>=^]))?([+\-( ])?([$#])?(0)?(\d+)?(,)?(\.\d+)?(~)?([a-z%])?$/i;

// a d3 time format, e.g. "%b %Y", not a number format, e.g. ".0%"
const timeFormat = /%[-_0]?[a-zA-Z]/;

// a whole number, e.g. "950"
const wholeNumber = /^\s*[+-]?\d+(?:e[+-]?\d+)?\s*$/i;

// a number of a separator of thousands (the first part) and maybe decimals
// (the second one), e.g. "1.234,5", "1,234.5" or "1'234"
const thousandsNumber = /^\s*[+-]?\d{1,3}([.,'   ])\d{3}(?:\1\d{3})*([.,]\d*)?\s*$/;

// the separator of thousands of a text of a number, e.g. "." of "1.234,5",
// undefined of other texts
const thousandsOf = v => thousandsNumber.exec(v)?.[1];
