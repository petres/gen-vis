<template>
    <div class="brand">
        <a class="wordmark" href="./">gen-vis</a>
        <span class="version">{{ version }}</span>
        <nav class="links">
            <a v-for="[url, name] in links" :key="url" :href="url" :aria-current="url == current ? 'page' : null">{{ name }}</a>
        </nav>
        <ThemeSwitch/>
    </div>
</template>

<script>
import ThemeSwitch from './ThemeSwitch.vue';
import { repo } from '../docs.js';

// the line at the top of every page: the name, the menu, the same on all of
// them, and the switch of the theme. `current` is the file of the page
export default {
    components: { ThemeSwitch },
    props: { current: { type: String, default: null } },
    data: () => ({
        version: __VERSION__,
        links: [['gallery.html', 'Gallery'], ['playground.html', 'Playground'], ['guide.html', 'Docs'], [repo, 'GitHub']],
    }),
};
</script>
