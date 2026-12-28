<template>
    <button class="theme-switch" type="button" @click="switchTheme">{{ theme.dark ? 'Light page' : 'Dark page' }}</button>
</template>

<script>
import { theme, switchTheme } from '../theme.js';

export default {
    data: () => ({ theme }),
    methods: { switchTheme },
};
</script>
