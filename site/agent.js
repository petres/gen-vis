// the way in by an AI agent (components/AgentStart.vue): where the skill is
// and the command which installs it, the README has the same (tests/site.test.js)
export const skillUrl = 'https://raw.githubusercontent.com/petres/gen-vis/main/skills/gen-vis-charts/SKILL.md';

export const install = `mkdir -p ~/.claude/skills/gen-vis-charts
curl -fsSo ~/.claude/skills/gen-vis-charts/SKILL.md \\
  ${skillUrl}`;

// a real one: an agent which had only the skill wrote the definition for these
// two requests, only the url of the data is relative here
export const requests = [
    'Make me a chart of how much Austria spends on research compared with the other EU countries since 2004. The data is at https://raw.githubusercontent.com/petres/gen-vis/main/data/eu/rd.csv (Eurostat, rd_e_gerdtot, in % of GDP).',
    'Good. The title should fit into one line, and my page also has a dark version, the chart has to be readable there too.',
];
export const file = 'eu/rd-austria.json';
