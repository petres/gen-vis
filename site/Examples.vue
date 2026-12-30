<template>
    <div class="page">
        <header class="hero">
            <SiteHeader current="examples.html"/>
            <h1>Examples</h1>
            <p class="lead">
                Ten charts, each in the look of another page. The definition, the CSS and the data are beside the chart: edit the
                definition or the CSS and the chart follows. The <a href="gallery.html">gallery</a> has more kinds of charts, in the default look.
            </p>
            <nav class="toc" aria-label="Examples">
                <a v-for="e in examples" :key="e.id" :href="`#${e.id}`">{{ e.name }}</a>
            </nav>
        </header>
        <main id="examples">
            <Example v-for="(e, i) in examples" :key="e.id" :example="e" :index="i"/>
        </main>
        <SiteFooter>
            · Data: spritpreisrechner.at, Eurostat, Statistik Austria, ERA5 (Copernicus Climate Change Service), ENTSO-E,
            U.S. Geological Survey · Boundaries © EuroGeographics, Natural Earth
        </SiteFooter>
    </div>
</template>

<script>
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import Example from './components/Example.vue';
import examples from './examples/index.js';

export default {
    components: { SiteHeader, SiteFooter, Example },
    data: () => ({ examples }),
};
</script>
