<template>
    <div ref="el" class="code-editor"/>
</template>

<script>
import { markRaw } from 'vue';
import { EditorView, basicSetup } from 'codemirror';
import { json, jsonLanguage, jsonParseLinter } from '@codemirror/lang-json';
import { css } from '@codemirror/lang-css';
import { Compartment } from '@codemirror/state';
import { HighlightStyle, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { linter, lintGutter } from '@codemirror/lint';
import schema from '@preschen/gen-vis/schema.json';
import { schemaCompletion } from '../editor/schema.js';
import { theme as pageTheme } from '../theme.js';

// the font and the colors of the editor, the second ones are the ones of the dark page
const theme = EditorView.theme({
    '&': { height: '100%', fontSize: '12.5px', backgroundColor: 'var(--card)' },
    '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.55' },
    // the lines wrapped are indented
    '.cm-line': { paddingLeft: 'calc(6px + 6ch)', textIndent: '-6ch' },
    '.cm-gutters': { backgroundColor: 'var(--bar)', color: 'var(--faint)', borderRight: '1px solid light-dark(#EEECE9, #31353D)' },
    '.cm-activeLineGutter': { backgroundColor: 'light-dark(#F1EFEC, #2C3038)' },
    '.cm-activeLine': { backgroundColor: 'light-dark(#F7F6F4, #23272E)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'light-dark(#1F2937, #3B4252)' },
    '.cm-completionInfo': { maxWidth: '360px', whiteSpace: 'normal', fontFamily: 'system-ui, sans-serif', fontSize: '12px', lineHeight: '1.4' },
});

// the default highlighting, its colors on the dark page
const darkColors = {
    '#404740': '#A9B0BA', '#708': '#C792EA', '#219': '#82AAFF', '#164': '#7FD1A5', '#a11': '#F2A38C', '#e40': '#FFB86B',
    '#00f': '#82AAFF', '#30a': '#B7A5FF', '#085': '#5CCFB4', '#167': '#7CC5DB', '#256': '#8AB8DB', '#00c': '#8FB4FF',
    '#940': '#C9A26D', '#f00': '#FF8A80',
};
const highlighting = syntaxHighlighting(HighlightStyle.define(defaultHighlightStyle.specs.map(s =>
    darkColors[s.color] ? { ...s, color: `light-dark(${s.color}, ${darkColors[s.color]})` } : s)));

// a json definition with the completion of the schema, or css
const languages = {
    json: () => [json(), jsonLanguage.data.of({ autocomplete: schemaCompletion(schema) }), linter(jsonParseLinter(), { delay: 300 }), lintGutter()],
    css: () => [css()],
};

export default {
    props: {
        modelValue: { type: String, default: '' },
        lang: { type: String, default: 'json' },
        label: { type: String, default: null },
        // a text shown, not edited, e.g. a definition merged with its parents
        readonly: { type: Boolean, default: false },
    },
    emits: ['update:modelValue'],
    // the editor and its part of the theme, not reactive
    data: () => ({ view: /** @type {EditorView | null} */ (null), pageTheme, dark: markRaw(new Compartment()) }),
    mounted() {
        this.view = markRaw(new EditorView({
            parent: /** @type {HTMLElement} */ (this.$refs.el),
            doc: this.modelValue,
            extensions: [
                basicSetup,
                theme,
                highlighting,
                // the cursor, the selection and the boxes are the ones of the editor, dark or light
                this.dark.of(EditorView.darkTheme.of(this.pageTheme.dark)),
                EditorView.lineWrapping,
                ...languages[this.lang](),
                EditorView.contentAttributes.of(this.label ? { 'aria-label': this.label } : {}),
                EditorView.editable.of(!this.readonly),
                EditorView.updateListener.of(u => {
                    if (u.docChanged)
                        this.$emit('update:modelValue', u.state.doc.toString());
                }),
            ],
        }));
    },
    beforeUnmount() {
        this.view?.destroy();
    },
    watch: {
        'pageTheme.dark'(dark) {
            this.view?.dispatch({ effects: this.dark.reconfigure(EditorView.darkTheme.of(dark)) });
        },
        // a value from outside, e.g. of reset, the own changes come back unchanged
        modelValue(value) {
            if (!this.view)
                return;
            const doc = this.view.state.doc.toString();
            if (value != doc)
                this.view.dispatch({ changes: { from: 0, to: doc.length, insert: value } });
        },
    },
};
</script>

<style>
    .code-editor {
        height: 100%;
        overflow: hidden;
    }
</style>
