// the rows of a text of delimited values (CSV, TSV): the values of a line
// between the delimiters, a value in quotes may have the delimiter, line
// breaks and quotes written twice (RFC 4180), as parseRows of d3-dsv (the
// same rows, also of text after a closing quote), without the rest of it;
// `f(row, i)` gives the row which is kept, none of null, see parseText of
// utils/data.js
export const dsvFormat = delimiter => ({ parseRows: (text, f) => parseRows(text, delimiter.charCodeAt(0), f) });

const [EOL, EOF] = [{}, {}];
const [NEWLINE, RETURN, QUOTE] = [10, 13, 34];

const parseRows = (text, delimiter, f) => {
    const rows = [];
    let end = text.length, i = 0, n = 0, eof = end <= 0, eol = false;
    // without the line break at the end
    if (text.charCodeAt(end - 1) === NEWLINE)
        --end;
    if (text.charCodeAt(end - 1) === RETURN)
        --end;
    // true of the code of the character before i which ends a value (a
    // delimiter or a line break, of \r\n both)
    const ends = c => {
        if (c === NEWLINE || c === RETURN) {
            eol = true;
            if (c === RETURN && text.charCodeAt(i) === NEWLINE)
                ++i;
            return true;
        }
        return c === delimiter;
    };
    const token = () => {
        if (eof)
            return EOF;
        if (eol)
            return eol = false, EOL;
        const j = i;
        if (text.charCodeAt(j) === QUOTE) {
            // to the closing quote, not one of two
            while (i++ < end && text.charCodeAt(i) !== QUOTE || text.charCodeAt(++i) === QUOTE);
            const k = i;
            if (k >= end)
                eof = true;
            else
                ends(text.charCodeAt(i++));
            return text.slice(j + 1, k - 1).replace(/""/g, '"');
        }
        while (i < end) {
            const k = i;
            if (ends(text.charCodeAt(i++)))
                return text.slice(j, k);
        }
        eof = true;
        return text.slice(j, end);
    };
    for (let t = token(); t !== EOF; t = token()) {
        let row = [];
        for (; t !== EOL && t !== EOF; t = token())
            row.push(t);
        if (!f || (row = f(row, n++)) != null)
            rows.push(row);
    }
    return rows;
};
