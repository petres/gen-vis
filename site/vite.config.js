import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import pkg from '../package.json' with { type: 'json' };
import gallery from './gallery/index.js';
import { file as agentFile } from './agent.js';
import { galleryFiles } from './gallery/files.js';
import overview from './overview.js';
import { llmsText } from './docs.js';
import { prerender } from './prerender.js';
import { topicFiles } from './topics.js';

// the standalone script as a module (`npm run lib` first) in lib/esm/ of the
// page, of its example without a bundler (public/standalone.html)
const esm = fileURLToPath(new URL('../dist-lib/esm', import.meta.url));
const files = dir => readdirSync(dir).flatMap(f => statSync(path.join(dir, f)).isDirectory() ? files(path.join(dir, f)) : [path.join(dir, f)]);
const standalone = () => ({
    name: 'standalone',
    configureServer(server) {
        server.middlewares.use('/lib/esm', (req, res, next) => {
            const file = path.join(esm, decodeURIComponent(req.url.split('?')[0]));
            if (!file.startsWith(esm) || !existsSync(file) || !statSync(file).isFile())
                return next();
            res.setHeader('Content-Type', 'text/javascript');
            res.end(readFileSync(file));
        });
    },
    generateBundle() {
        if (!existsSync(esm))
            this.error('dist-lib/esm is missing, `npm run lib` builds it');
        files(esm).forEach(f => this.emitFile({ type: 'asset', fileName: `lib/esm/${path.relative(esm, f)}`, source: readFileSync(f) }));
    },
});

// the definitions of data/ of the gallery (gallery.html) and of the homepage
// (agent.js) and the files they need, served as gallery-data/ of the page, see site/gallery/index.js
const dataDir = fileURLToPath(new URL('../data', import.meta.url));
const galleryData = () => ({
    name: 'gallery-data',
    configureServer(server) {
        server.middlewares.use('/gallery-data', (req, res, next) => {
            const file = path.join(dataDir, decodeURIComponent(req.url.split('?')[0]));
            if (!file.startsWith(dataDir) || !existsSync(file) || !statSync(file).isFile())
                return next();
            res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8');
            res.end(readFileSync(file));
        });
    },
    generateBundle() {
        galleryFiles(dataDir, [...gallery.map(e => e.file), agentFile, ...overview.map(e => e.defFile.replace('gallery-data/', ''))]).forEach(f =>
            this.emitFile({ type: 'asset', fileName: `gallery-data/${f}`, source: readFileSync(path.join(dataDir, f)) }));
    },
});

// the definition language as a file per topic (docs/index.md, docs/maps.md, ...)
// and the recipes (docs/recipes/index.md, ...), for agents, written of
// docs/definition.md and docs/recipes.md, see topics.js, and llms.txt, see docs.js
const topics = () => ({
    name: 'topics',
    configureServer(server) {
        server.middlewares.use('/llms.txt', (req, res) => {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(llmsText());
        });
        server.middlewares.use('/docs', (req, res, next) => {
            const text = documents()[req.url.split('?')[0].slice(1)];
            if (!text)
                return next();
            res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
            res.end(text);
        });
    },
    generateBundle() {
        Object.entries(documents()).forEach(([name, source]) => this.emitFile({ type: 'asset', fileName: `docs/${name}`, source }));
        this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsText() });
    },
});
const documents = () => topicFiles(...['definition', 'recipes'].map(f => readFileSync(new URL(`../docs/${f}.md`, import.meta.url), 'utf8')));

// what the pages in the browser and the ones written at the build share
const common = {
    root: fileURLToPath(new URL('.', import.meta.url)),
    resolve: {
        alias: {
            '@preschen/gen-vis/schema.json': fileURLToPath(new URL('../schema.json', import.meta.url)),
            '@preschen/gen-vis/check': fileURLToPath(new URL('../dist-lib/esm/check.js', import.meta.url)),
            '@preschen/gen-vis/vue': fileURLToPath(new URL('../dist-lib/esm/vue.js', import.meta.url)),
            '@preschen/gen-vis': fileURLToPath(new URL('../dist-lib/esm/gen-vis.js', import.meta.url)),
        },
    },
    define: {
        __VERSION__: JSON.stringify(pkg.version),
        // the links to the readme and docs/ are the ones of the branch built
        __BRANCH__: JSON.stringify(process.env.GITHUB_REF_NAME || 'main'),
    },
};

// the pages (GitHub Pages), see docs/development.md, they use the
// package as it is published, the module of dist-lib/esm/ (`npm run lib` first),
// so its styles are in the cascade layer `gen-vis` as in the applications
export default defineConfig({
    ...common,
    // relative urls, the page is at /gen-vis/ of github.io
    base: './',
    plugins: [vue(), standalone(), galleryData(), topics(), prerender(common)],
    // the worker of the playground loads parts of the package
    worker: { format: 'es' },
    build: {
        outDir: fileURLToPath(new URL('../dist-site', import.meta.url)),
        emptyOutDir: true,
        // the editor (codemirror) and the check of the schema (ajv) are part of the page
        chunkSizeWarningLimit: 1200,
        rollupOptions: {
            input: {
                examples: fileURLToPath(new URL('examples.html', import.meta.url)),
                index: fileURLToPath(new URL('index.html', import.meta.url)),
                guide: fileURLToPath(new URL('guide.html', import.meta.url)),
                gallery: fileURLToPath(new URL('gallery.html', import.meta.url)),
                playground: fileURLToPath(new URL('playground.html', import.meta.url)),
            },
        },
    },
});
