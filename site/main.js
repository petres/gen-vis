import { createSSRApp } from 'vue';
import App from './App.vue';
import './style.css';

// (the page is written with its texts at the build, see prerender.js)
createSSRApp(App).mount('#app');
