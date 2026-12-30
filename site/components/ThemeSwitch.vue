<template>
    <button class="theme-switch" type="button" :aria-label="name" :title="name" @click="switchTheme">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <template v-if="theme.dark">
                <circle cx="12" cy="12" r="4"/>
                <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>
            </template>
            <path v-else d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>
        </svg>
    </button>
</template>

<script>
import { theme, switchTheme } from '../theme.js';

// the icon and the name are the ones of the theme it changes to
export default {
    data: () => ({ theme }),
    computed: {
        name() { return this.theme.dark ? 'Light page' : 'Dark page' },
    },
    methods: { switchTheme },
};
</script>
