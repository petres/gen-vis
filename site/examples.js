import { createSSRApp } from 'vue';
import Examples from './Examples.vue';
import './style.css';

// (the page is written with its texts at the build, see prerender.js)
createSSRApp(Examples).mount('#app');
