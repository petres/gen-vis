<template>
    <div class="page gallery">
        <header class="hero">
            <SiteHeader current="gallery.html"/>
            <h1>Gallery</h1>
            <p class="lead">
                Charts of real data, each with its definition beside it. Edit the definition and the chart follows. The first three
                have the look of a page of their own by a little CSS, all others the default look.
            </p>
            <nav class="toc" aria-label="Contents">
                <div class="toc-group">
                    <a class="toc-group-name" href="#section-looks">Three looks</a>
                    <a v-for="e in examples" :key="e.id" :href="`#${e.id}`">{{ e.name }}</a>
                </div>
                <div v-for="s in sections" :key="s.id" class="toc-group">
                    <a class="toc-group-name" :href="`#section-${s.id}`">{{ s.name }}</a>
                    <a v-for="e in s.entries" :key="e.id" :href="`#${e.id}`">{{ e.name }}</a>
                </div>
            </nav>
        </header>

        <main>
            <section class="gallery-group" aria-labelledby="section-looks-name">
                <header id="section-looks" class="gallery-group-head">
                    <h2 id="section-looks-name">Three looks</h2>
                    <p>The same language, another CSS: the definition says what is drawn, the CSS of the page how it looks. Both can be edited.</p>
                </header>
                <Example v-for="e in examples" :key="e.id" :example="e"/>
            </section>
            <p v-if="error" class="intro">{{ error }}</p>
            <template v-if="texts">
                <section v-for="s in sections" :key="s.id" class="gallery-group" :aria-labelledby="`section-${s.id}-name`">
                    <header :id="`section-${s.id}`" class="gallery-group-head">
                        <h2 :id="`section-${s.id}-name`">{{ s.name }}</h2>
                        <p>{{ s.description }}</p>
                    </header>
                    <GalleryItem v-for="e in s.entries" :key="e.id" :entry="e" :index="e.index" :text="texts[e.file]"/>
                </section>
            </template>
            <p v-else-if="!error" class="intro">Loading the definitions ...</p>
        </main>

        <SiteFooter> · The definitions and the sources of their data are in <a :href="`${repo}/tree/${branch}/data`">data/</a> · Data of the first three: spritpreisrechner.at, ERA5 (Copernicus Climate Change Service), U.S. Geological Survey, Natural Earth</SiteFooter>
    </div>
</template>

<script>
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import Example from './components/Example.vue';
import GalleryItem from './components/GalleryItem.vue';
import examples from './examples/index.js';
import gallery, { groups } from './gallery/index.js';

const repo = 'https://github.com/petres/gen-vis';

export default {
    components: { SiteHeader, SiteFooter, Example, GalleryItem },
    data: () => ({
        examples,
        gallery,
        // the groups of the page with their entries, numbered through
        sections: groups.map(g => ({ ...g, entries: gallery.map((e, index) => ({ ...e, index })).filter(e => e.group == g.id) })),
        repo,
        branch: __BRANCH__,
        texts: null,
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
