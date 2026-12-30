// what the homepage, the README and llms.txt say of the way in by an AI agent:
// where the skill is and the command which installs it in Claude Code, as the
// plugin of .claude-plugin/marketplace.json, which is the directory of the
// skill (tests/site.test.js compares them)
export const headline = 'Charts your agent writes';
export const about = 'Ask your AI agent for a chart of your data. It writes a small JSON file, checks it and draws it as an SVG, PNG or PDF or on a web page. You can change the file and draw it again.';

export const skillUrl = 'https://raw.githubusercontent.com/petres/gen-vis/main/skills/gen-vis-charts/SKILL.md';
export const install = 'claude plugin install gen-vis --marketplace petres/gen-vis';

export const server = 'https://gen-vis.abteil.org';

// a real one: an agent which had only the skill wrote the definition for this
// request, as it is, only the url of the data is relative here
export const request = "Show me how wind and solar overtook coal in the EU's electricity. The data: https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/electricity.csv (Eurostat, nrg_bal_peh)";
export const file = 'basics/wind-solar-coal.json';
