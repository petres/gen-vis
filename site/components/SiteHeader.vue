<template>
    <div class="brand">
        <span v-if="home" class="wordmark">gen-vis</span>
        <a v-else class="wordmark" href="./">gen-vis</a>
        <span class="version">{{ version }}</span>
        <nav class="links"><slot/></nav>
        <ThemeSwitch/>
    </div>
</template>

<script>
import ThemeSwitch from './ThemeSwitch.vue';

// the line at the top of every page: the name, the links of the page (the
// slot) and the switch of the theme. `home`: the name is no link
export default {
    components: { ThemeSwitch },
    props: { home: Boolean },
    data: () => ({ version: __VERSION__ }),
};
</script>
