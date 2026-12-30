// the theme of the page: dark or light as the system is, until the switch
// (components/ThemeSwitch.vue) chooses the other one. The page is dark by the
// class of the package on <html>, `gen-vis-dark`, so its charts are, too
import { reactive } from 'vue';

// (github.io has one storage for the pages of all repositories)
const key = 'gen-vis-theme';
const system = globalThis.matchMedia?.('(prefers-color-scheme: dark)');

const stored = () => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null; // no storage, e.g. blocked: the system
    }
};
const isDark = () => stored() ? stored() == 'dark' : (system?.matches ?? false);

export const theme = reactive({ dark: isDark() });

const apply = () => {
    theme.dark = isDark();
    document.documentElement.classList.toggle('gen-vis-dark', theme.dark);
};
// (not at the build, see prerender.js)
if (globalThis.document)
    apply();
system?.addEventListener('change', apply);
// chosen in another tab
globalThis.addEventListener?.('storage', apply);

// the other theme; the one of the system is not kept, the page follows it again
export const switchTheme = () => {
    const dark = !theme.dark;
    try {
        if (dark == (system?.matches ?? false))
            localStorage.removeItem(key);
        else
            localStorage.setItem(key, dark ? 'dark' : 'light');
    } catch {
        // for this page only
    }
    theme.dark = dark;
    document.documentElement.classList.toggle('gen-vis-dark', dark);
};
