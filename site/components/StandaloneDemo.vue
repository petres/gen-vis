<template>
    <iframe ref="frame" class="demo-live" src="standalone.html" title="A page with the browser module" loading="lazy" @load="apply"/>
</template>

<script>
import { theme } from '../theme.js';

// the page without a bundler in the theme of this one, its source stays without
export default {
    data: () => ({ theme }),
    watch: { 'theme.dark'() { this.apply() } },
    methods: {
        apply() {
            const frame = /** @type {HTMLIFrameElement} */ (this.$refs.frame);
            frame.contentDocument?.documentElement.classList.toggle('gen-vis-dark', this.theme.dark);
        },
    },
};
</script>
