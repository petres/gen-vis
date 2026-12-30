// the way in by an AI agent (components/AgentStart.vue): where the skill is and
// the command which installs it in Claude Code, as the plugin of
// .claude-plugin/marketplace.json, which is the directory of the skill; the
// README has the same (tests/site.test.js)
export const skillUrl = 'https://raw.githubusercontent.com/petres/gen-vis/main/skills/gen-vis-charts/SKILL.md';

export const install = 'claude plugin install gen-vis --marketplace petres/gen-vis';
// (the update of the plugin alone does not look for new commits)
export const update = 'claude plugin marketplace update gen-vis && claude plugin update gen-vis@gen-vis';

// a real one: an agent which had only the skill wrote the definition for these
// two requests, only the url of the data is relative here
export const requests = [
    'Make me a chart of how much Austria spends on research compared with the other EU countries since 2004. The data is at https://raw.githubusercontent.com/petres/gen-vis/main/data/eu/rd.csv (Eurostat, rd_e_gerdtot, in % of GDP).',
    'Good. The title should fit into one line, and my page also has a dark version, the chart has to be readable there too.',
];
export const file = 'eu/rd-austria.json';
