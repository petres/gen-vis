// the helpers of the tests of the Vue component (src/vue.js)
import { createApp } from 'vue';
import { rendered, nextTick } from '../dom.js';

// an application of `render` (with the refs of `setup`) in a new element of
// the page, drawn, returns the element and the application
export const mountApp = async (render, setup = {}) => {
    const el = document.body.appendChild(document.createElement('div'));
    const app = createApp({ setup: () => setup, render });
    app.mount(el);
    await rendered(el);
    await nextTick();
    return { el, app };
};
