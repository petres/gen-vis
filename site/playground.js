import { createSSRApp } from 'vue';
import Playground from './Playground.vue';
import './style.css';

// (the page is written with its texts at the build, see prerender.js)
createSSRApp(Playground).mount('#app');
