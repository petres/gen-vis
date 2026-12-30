import { createSSRApp } from 'vue';
import Guide from './Guide.vue';
import './style.css';

// (the page is written with its texts at the build, see prerender.js)
createSSRApp(Guide).mount('#app');
