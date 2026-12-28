<template>
    <div class="page gallery">
        <header class="hero">
            <div class="brand">
                <a class="wordmark" href="./">gen-vis</a>
                <span class="version">{{ version }}</span>
                <nav class="links">
                    <a href="./">Examples</a>
                    <a href="guide.html">How it works</a>
                    <a :href="readme">Readme</a>
                    <a :href="`${repo}/blob/${branch}/docs/definition.md`">Definition language</a>
                    <a :href="repo">GitHub</a>
                </nav>
            </div>
            <h1>Gallery</h1>
            <p class="lead">
                The charts the library draws, of real data, each with what it shows in its title: the basic
                charts first, then the advanced ones by kind. They are the definitions of the repository as
                they are (<code>data/</code>, the charts the tests draw) with the look of the package. The
                definition of every chart is beside it, edit it and the chart follows; a chart with parents
                shows the merged definition as well, and its data.
            </p>
            <nav class="toc" aria-label="Contents">
                <div v-for="s in sections" :key="s.id" class="toc-group">
                    <a class="toc-group-name" :href="`#section-${s.id}`">{{ s.name }}</a>
                    <a v-for="e in s.entries" :key="e.id" :href="`#${e.id}`">
                        <span>{{ String(e.index + 1).padStart(2, '0') }}</span> {{ e.name }}
                    </a>
                </div>
            </nav>
        </header>

        <main>
            <p v-if="error" class="intro">{{ error }}</p>
            <template v-if="texts">
                <section v-for="s in sections" :key="s.id" class="gallery-group" :aria-labelledby="`section-${s.id}-name`">
                    <header :id="`section-${s.id}`" class="gallery-group-head">
                        <h2 :id="`section-${s.id}-name`">{{ s.name }}</h2>
                        <p>{{ s.description }}</p>
                    </header>
                    <GalleryItem v-for="e in s.entries" :key="e.id" :entry="e" :index="e.index" :text="texts[e.file]" :dark="dark"/>
                </section>
            </template>
            <p v-else-if="!error" class="intro">Loading the definitions ...</p>
        </main>

        <p class="theme" title="the class gen-vis-dark around the charts">
            <label><input v-model="dark" type="checkbox"> Dark charts</label>
        </p>

        <footer class="footer">
            <p>
                The definitions are the ones of <a :href="`${repo}/tree/${branch}/data`">data/</a> of the
                repository, drawn by the tests of every version; the <a href="./">examples</a> show the library
                in the looks of pages.
            </p>
        </footer>
    </div>
</template>

<script>
import GalleryItem from './components/GalleryItem.vue';
import gallery, { groups } from './gallery/index.js';

const repo = 'https://github.com/petres/gen-vis';

export default {
    components: { GalleryItem },
    data: () => ({
        gallery,
        // the groups of the page with their entries, numbered through
        sections: groups.map(g => ({ ...g, entries: gallery.map((e, index) => ({ ...e, index })).filter(e => e.group == g.id) })),
        repo,
        version: __VERSION__,
        branch: __BRANCH__,
        readme: `${repo}/blob/${__BRANCH__}/README.md`,
        texts: null,
        // the charts in the dark theme, as the system is at first
        dark: globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
        error: null,
    }),
    // the texts of the definitions as they are in their files, for the editors
    async mounted() {
        try {
            const entries = await Promise.all(gallery.map(async e => {
                const response = await fetch(`gallery-data/${e.file}`);
                if (!response.ok)
                    throw new Error(`${e.file}: ${response.status} ${response.statusText}`);
                return [e.file, await response.text()];
            }));
            this.texts = Object.fromEntries(entries);
            // the entry or the section of the link to the page, the browser looked for it before it was there
            // (the sections had no prefix before, e.g. #time)
            await this.$nextTick();
            const id = decodeURIComponent(location.hash.slice(1));
            (document.getElementById(id) ?? document.getElementById(`section-${id}`))?.scrollIntoView();
        } catch (e) {
            this.error = `The definitions could not be loaded: ${e.message}`;
        }
    },
};
</script>
