import { createSSRApp } from 'vue';
import Gallery from './Gallery.vue';
import './style.css';

// (the page is written with its texts at the build, see prerender.js)
createSSRApp(Gallery).mount('#app');
