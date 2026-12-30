<template>
    <footer class="footer">
        <p>For agents: <a :href="skillUrl">SKILL.md</a>, <a href="llms.txt">llms.txt</a>, <a href="docs/index.md">docs as Markdown</a></p>
        <p>gen-vis {{ version }} · MIT licence · <a :href="`${repo}/blob/${branch}/CHANGELOG.md`">Changelog</a> · <a href="https://www.npmjs.com/package/@preschen/gen-vis">npm</a><slot/></p>
    </footer>
</template>

<script>
import { skillUrl } from '../agent.js';
import { repo } from '../docs.js';

// the end of every page, the slot has the sources of its data
export default {
    data: () => ({ skillUrl, repo, version: __VERSION__, branch: __BRANCH__ }),
};
</script>
