import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import pkg from './package.json' with { type: 'json' };

// the default font of the package, Inter (OFL, of @fontsource/inter): the
// Latin and Latin Extended subsets of the weights 400 and 600 as woff2 files
// in chunks/fonts/ of the module, with their license;
// a browser loads a face only for texts which use it, so a page of its own
// font (--gen-vis-font-family) loads none
const fontDir = fileURLToPath(new URL('./node_modules/@fontsource/inter/', import.meta.url));
const fontFaces = [...['latin', 'latin-ext'].flatMap(subset => [400, 600].map(weight => {
    const file = `inter-${subset}-${weight}-normal.woff2`;
    const css = readFileSync(`${fontDir}${weight}.css`, 'utf8');
    const range = new RegExp(`inter-${subset}-${weight}-normal\\.woff2[^}]*unicode-range: ([^;]+);`).exec(css)?.[1];
    if (!range)
        throw new Error(`the unicode range of ${file} is missing in @fontsource/inter`);
    return { file, weight, range, source: `${fontDir}files/${file}` };
})),
// the symbols of Inter which these subsets have not, e.g. CO₂, ≤, →, ½,
// subset of the same version by scripts/fonts.sh into assets/fonts/
...[400, 600].map(weight => ({
    file: `inter-symbols-${weight}-normal.woff2`, weight, range: 'U+2070-209F,U+2100-214F,U+2150-218F,U+2190-21FF,U+2200-22FF,U+25A0-25FF',
    source: fileURLToPath(new URL(`./assets/fonts/inter-symbols-${weight}-normal.woff2`, import.meta.url)),
}))];
// the code of the @font-face rules of the fonts, the url of a file of
// `url(file)` (code of an expression), see injectCss
const fontCode = url => `[${fontFaces.map(f => `"@font-face { font-family: 'Inter'; font-style: normal; font-weight: ${f.weight}; font-display: swap; `
    + `src: url(" + ${url(f.file)} + ") format('woff2'); unicode-range: ${f.range}; }"`).join(', ')}].join("\\n")`;

// the styles (src/styles.css) are injected by the script, once, when it is
// loaded, so a single file is enough to use the library (as it was with the
// style-loader of webpack), they are in the cascade layer `gen-vis`, so
// every style of the page overrides them, regardless of its specificity and
// order; they are part of the chunk of the visualisation (src/comp/app.js),
// the entry (gen-vis.js)
const injectCss = () => ({
    name: 'inject-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(options, bundle) {
        const assets = Object.values(bundle).filter(f => f.type == 'asset' && f.fileName.endsWith('.css'));
        const css = assets.length ? `@layer gen-vis {\n${assets.map(f => f.source).join('\n')}\n}` : '';
        assets.forEach(f => delete bundle[f.fileName]);
        if (css) {
            const chunks = Object.values(bundle).filter(f => f.type == 'chunk');
            const entry = chunks.find(f => Object.keys(f.modules).some(id => id.endsWith('/src/comp/app.js')))
                ?? chunks.find(f => f.isEntry && f.name == 'gen-vis');
            // the fonts are files of the module (dist-lib/esm/chunks/fonts/),
            // relative to the chunk of the styles: a literal new URL of
            // import.meta.url, which bundlers of applications copy too, e.g.
            // webpack and vite
            const fonts = 'chunks/fonts';
            fontFaces.forEach(f => this.emitFile({ type: 'asset', fileName: `${fonts}/${f.file}`, source: readFileSync(f.source) }));
            this.emitFile({ type: 'asset', fileName: `${fonts}/LICENSE-Inter.txt`, source: readFileSync(`${fontDir}LICENSE`) });
            // the rules as a stylesheet next to them, e.g. of the print of
            // the PDF of the CLI (bin/export.js) or of a page of its own
            this.emitFile({ type: 'asset', fileName: `${fonts}/inter.css`, source: `${(0, eval)(fontCode(file => JSON.stringify(`./${file}`)))}\n` });
            const dir = posix.relative(posix.dirname(entry.fileName), fonts);
            const url = file => `new URL("./${dir}/${file}", import.meta.url).href`;
            // not on a server, e.g. of server side rendering, only in the
            // browser; marked, so a chart of the prop `nonce` gives it the
            // nonce of a content security policy (see comp/app.js), at once
            // the one of a script of the page, which has the policy's
            entry.code = `(() => { if (typeof document == "undefined") return; const s = document.createElement("style"); s.setAttribute("data-gen-vis", ""); s.nonce = document.querySelector("script[nonce]")?.nonce ?? ""; s.textContent = ${fontCode(url)} + "\\n" + ${JSON.stringify(css)}; document.head.appendChild(s); })();\n${entry.code}`;
        }
    },
});

// the licenses of the code of other packages in the module (their notice is
// a condition of them): the ones of the vendored d3 (src/vendor/d3/LICENSE)
// and of every package of node_modules with a module in the build
const licenses = () => ({
    name: 'licenses',
    apply: 'build',
    generateBundle(options, bundle) {
        const ids = Object.values(bundle).filter(f => f.type == 'chunk').flatMap(f => Object.keys(f.modules));
        const names = [...new Set(ids.map(id => /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1]).filter(Boolean))].sort();
        const texts = names.map(name => {
            const dir = fileURLToPath(new URL(`./node_modules/${name}/`, import.meta.url));
            const file = readdirSync(dir).find(f => /^licen[sc]e/i.test(f));
            if (!file)
                throw new Error(`the package ${name} of the build has no file of its license`);
            const { version, license } = JSON.parse(readFileSync(`${dir}package.json`, 'utf8'));
            return `${name} ${version} (${license}, https://www.npmjs.com/package/${name})\n\n${readFileSync(`${dir}${file}`, 'utf8').trim()}`;
        });
        const vendored = readFileSync(fileURLToPath(new URL('./src/vendor/d3/LICENSE', import.meta.url)), 'utf8').replace(/^.*\n\n/, '').trim();
        this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-LICENSES.txt',
            source: `The code of these packages is part of the files of this directory:\n\n${[vendored, ...texts].join(`\n\n${'-'.repeat(72)}\n\n`)}\n` });
    },
});

// the modules of the module build of the standalone script which a page loads
// at once, the static imports of the entry, in one chunk, the base, so a page
// loads one file and not one for every module shared with a part loaded
// later; the base is the entry itself (gen-vis.js, see
// preserveEntrySignatures), which the parts loaded later import
const atOnce = entry => {
    let reached = null;
    return (id, ctx) => {
        if (!reached) {
            reached = new Set();
            const visit = m => {
                if (reached.has(m))
                    return;
                reached.add(m);
                // not through the index of a package: its files are the ones used
                if (/node_modules\/[^/]+\/src\/index\.js$/.test(m) || /\/src\/vendor\/d3\/[^/]+\/index\.js$/.test(m))
                    return;
                (ctx.getModuleInfo(m)?.importedIds ?? []).forEach(visit);
            };
            visit(entry);
        }
        // files of packages shared by parts loaded later are no files of their
        // own, which those would wait for: the small ones are in the base, e.g.
        // the radial line of polar plots and of the labels inside bands and
        // the functions of d3-array (inlineRuntime checks that there is none)
        if (/\/vendor\/d3\/d3-array\//.test(id) || /\/vendor\/d3\/d3-shape\/(lineRadial|curve\/radial|math|constant|array|path|point)\.js$/.test(id))
            return 'base';
        // the parts of maps are one file: they are loaded together
        if (/\/vendor\/d3\/d3-geo\//.test(id) || /node_modules\/topojson-client\//.test(id) || /\/src\/(coords\/geo-map|utils\/geo)\.js$/.test(id))
            return 'geo-map';
        // the rules of the definitions of 5 (src/v5/) are one file, of the
        // part v5 and of the check (validate), which loads it with it
        if (/\/src\/v5\//.test(id))
            return 'v5';
        return reached.has(id) ? 'base' : null;
    };
};

// the parts loaded later (src/utils/lazy.js, its table): their names and the
// files of their modules, read from its text, see inlineRuntime
export const lazyParts = () => Object.fromEntries([...readFileSync(fileURLToPath(new URL('./src/utils/lazy.js', import.meta.url)), 'utf8')
    .matchAll(/^\s*(\w+): \(\) => import\('@\/([^']+)'\)/gm)].map(([, name, file]) => [name, fileURLToPath(new URL(`./src/${file}`, import.meta.url))]));

// the export page next to the module of the standalone script
// (dist-lib/export.html, it loads esm/export.js), see docs/usage.md ("Static export")
const exportPage = () => ({
    name: 'export-page',
    apply: 'build',
    writeBundle(options) {
        copyFileSync(fileURLToPath(new URL('./src/export.html', import.meta.url)), `${options.dir}/../export.html`);
    },
});

// the helper of the bundler (the object of the exports of a module, of
// `import * as` and of modules loaded later which share a chunk) is a chunk
// of its own (the runtime of rolldown), which the chunks using it import,
// e.g. the colors or the table: one more request they wait for. Its code,
// whatever it looks like, is written into the chunks using it instead, in a
// function of their own; the build fails if the runtime shares its chunk
// with other modules, and if a part loaded later imports a file other than
// the base.
let partFiles = null;
const inlineRuntime = () => ({
    name: 'inline-runtime',
    apply: 'build',
    enforce: 'post',
    generateBundle(options, bundle) {
        const chunks = Object.values(bundle).filter(f => f.type == 'chunk');
        const host = chunks.find(f => Object.keys(f.modules).some(id => /rolldown[/:]runtime/.test(id)));
        if (host) {
            if (Object.keys(host.modules).length != 1)
                throw new Error(`the runtime of the bundler shares ${host.fileName} with other modules, see inlineRuntime`);
            const file = host.fileName.split('/').pop();
            // its code without its exports, and its exports by their names
            const body = host.code.replace(/\/\/#.*$/gm, '').trim();
            const exported = /export\{([^}]*)\};?$/.exec(body);
            if (!exported)
                throw new Error(`the exports of the runtime of the bundler were not found in ${host.fileName}, see inlineRuntime`);
            const exports = Object.fromEntries(exported[1].split(',').map(e => e.trim().split(/\s+as\s+/)).map(([local, name]) => [name ?? local, local]));
            const code = body.slice(0, exported.index);
            const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const statement = new RegExp(`import\\{([^}]*)\\}from"[^"]*${escaped}";?`);
            chunks.filter(f => f !== host && f.imports.includes(host.fileName)).forEach(f => {
                f.code = f.code.replace(statement, (m, names) => {
                    const pairs = names.split(',').map(e => e.trim().split(/\s+as\s+/)).map(([name, as]) => [exports[name], as ?? name]);
                    return `const{${pairs.map(([local, as]) => `${local}:${as}`).join(',')}}=(()=>{${code};return{${pairs.map(([local]) => local).join(',')}}})();`;
                });
                if (f.code.includes(file))
                    throw new Error(`the import of the runtime of the bundler in ${f.fileName} was not replaced, see inlineRuntime`);
                f.imports = f.imports.filter(i => i != host.fileName);
            });
            delete bundle[host.fileName];
        }
        // every part of the table of src/utils/lazy.js is a file of its own
        // (or of its group, see atOnce), not in the first load, e.g. of a
        // static import of its module by the base
        const all = Object.values(bundle).filter(f => f.type == 'chunk');
        const files = Object.fromEntries(Object.entries(lazyParts()).map(([name, id]) => {
            const f = all.find(c => Object.hasOwn(c.modules, id));
            if (!f || f.isEntry)
                throw new Error(`the part '${name}' of src/utils/lazy.js is ${f ? `in ${f.fileName}` : 'in no file'}, not a file loaded later of its own`);
            return [name, f.fileName];
        }));
        // a part loaded later waits for no other file than the base and the
        // parts which it loads with it, e.g. the check the rare scales
        const known = new Set(['gen-vis.js', ...Object.values(files)]);
        all.filter(f => !f.isEntry).forEach(f => f.imports.filter(i => bundle[i] && !known.has(i)).forEach(i => {
            throw new Error(`${f.fileName} imports ${i}: a file shared by parts loaded later, name its modules in atOnce`);
        }));
        partFiles = files;
    },
    // which part is which file, for the size budget and the tests
    // (dist-lib/parts.json, beside the module, not in the package)
    writeBundle(options) {
        writeFileSync(`${options.dir}/../parts.json`, `${JSON.stringify(partFiles, null, 4)}\n`);
    },
});

// the build (`npm run lib`): the package is the module of the browser
// (dist-lib/esm/, with the export page), for pages and for the bundlers of
// applications alike, see docs/usage.md: its entries are the module
// (gen-vis.js), the Vue adapter (vue.js, it imports the vue of the
// application, see src/vue.js), the factories of the component of the Vue of
// a page (vue-adapter.js, which vue.js imports), the rules of the definitions for scripts
// outside the browser (check.js, see src/check.js) and the module of the
// export page (export.js); the Vue plugin is the one of the pages of the dev
// server (src/dev/)
export default defineConfig(({ command }) => {
    return {
        plugins: [vue(), injectCss(), inlineRuntime(), licenses(), exportPage()],
        resolve: {
            alias: [
                { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
            ],
        },
        server: {
            open: '/',
        },
        // the dependencies of the pages of the dev server (index.html, src/dev/),
        // not the ones of every html file of the checkout: the export page
        // (src/export.html) and the site (site/, its own config) import the
        // module of the build
        optimizeDeps: {
            entries: ['index.html'],
        },
        define: {
            // the environment of the dependencies of the module
            ...(command == 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : {}),
        },
        build: {
            // with d3 and the other dependencies, the parts which are loaded
            // when a chart needs them are files of their own next to it, e.g.
            // the ones of maps
            outDir: 'dist-lib/esm',
            emptyOutDir: true,
            lib: {
                entry: { 'gen-vis': 'src/lib.js', vue: 'src/vue.js', 'vue-adapter': 'src/vue-adapter.js', check: 'src/check.js', export: 'src/export.js' },
                formats: ['es'],
                fileName: (format, name) => `${name}.js`,
            },
            rolldownOptions: {
                // the Vue of the page or the application
                external: Object.keys(pkg.peerDependencies),
                // the entry is the base with the names the parts loaded later
                // import of it, not a file of its exports of the base, which a
                // page would load before it (one round trip more)
                preserveEntrySignatures: 'allow-extension',
                output: {
                    // vite keeps the whitespace of es modules of libraries (for the
                    // bundlers of applications), these are loaded by the browser
                    minify: true,
                    chunkFileNames: 'chunks/[name]-[hash].js',
                    codeSplitting: { groups: [{ name: atOnce(fileURLToPath(new URL('./src/lib.js', import.meta.url))) }] },
                },
            },
        },
        test: {
            environment: 'node',
            // the snapshots of the time scales are the ones of Vienna, the positions of
            // the days differ by the changes of the daylight saving time of a zone;
            // TEST_TZ runs the tests in another one, e.g. UTC (npm run test:utc)
            env: { TZ: process.env.TEST_TZ || 'Europe/Vienna' },
            // the page of the tests of jsdom is none of an author, so the check
            // does not run by itself (see localPage of comp/app.js; its tests
            // set the url of a local page)
            environmentOptions: { jsdom: { url: 'http://example.test:3000/' } },
            // the worktrees of agents, e.g. of Claude Code, have tests of their own
            exclude: ['**/node_modules/**', '.claude/**'],
            // npm run test:coverage: the lines of src/ the tests run, without
            // the vendored d3 sources, a summary and coverage/index.html
            coverage: {
                provider: 'v8',
                include: ['src/**/*.js'],
                exclude: ['src/vendor/**'],
                reporter: ['text-summary', 'html', 'json-summary'],
            },
        },
    };
});
