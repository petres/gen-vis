// the pages with their texts in the HTML, for agents, search engines and
// before the scripts are loaded: Vue writes them at the build of the same
// components as in the browser, which goes on with them (createSSRApp).
// The charts are drawn in the browser
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

const pages = { 'index.html': 'App', 'gallery.html': 'Gallery', 'guide.html': 'Guide', 'playground.html': 'Playground' };
const empty = '<div id="app"></div>';

/** The plugin of the build, `config` is the root, the aliases and the constants of it. */
export const prerender = config => {
    let server = null;
    const load = async file => {
        server ??= await createServer({ ...config, configFile: false, logLevel: 'error', plugins: [vue()], appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
        return server.ssrLoadModule(file);
    };
    return {
        name: 'prerender',
        transformIndexHtml: {
            order: 'post',
            async handler(html, { path, server: dev }) {
                const page = pages[path.split('/').pop() || 'index.html'];
                if (!page || !html.includes(empty))
                    return html;
                const { default: App } = await (dev ? dev.ssrLoadModule(`/${page}.vue`) : load(`/${page}.vue`));
                const app = createSSRApp(App);
                // (Vue only prints an error of a component otherwise, e.g. of one which needs the browser)
                app.config.throwUnhandledErrorInProduction = true;
                const text = await renderToString(app);
                return html.replace(empty, () => `<div id="app">${text}</div>`);
            },
        },
        async closeBundle() {
            await server?.close();
            server = null;
        },
    };
};
