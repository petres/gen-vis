// the way in by an AI agent (components/AgentStart.vue): where the skill is and
// the command which installs it in Claude Code, as the plugin of
// .claude-plugin/marketplace.json, which is the directory of the skill; the
// README has the same (tests/site.test.js)
export const skillUrl = 'https://raw.githubusercontent.com/petres/gen-vis/main/skills/gen-vis-charts/SKILL.md';

export const install = 'claude plugin install gen-vis --marketplace petres/gen-vis';
// (the update of the plugin alone does not look for new commits)
export const update = 'claude plugin marketplace update gen-vis && claude plugin update gen-vis@gen-vis';

// a real one: an agent which had only the skill wrote the definition for this
// request, as it is, only the url of the data is relative here
export const request = "Show me how wind and solar overtook coal in the EU's electricity. The data: https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/electricity.csv (Eurostat, nrg_bal_peh)";
export const file = 'basics/wind-solar-coal.json';
