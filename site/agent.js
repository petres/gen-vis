// what the homepage, the README and llms.txt say of the way in by an AI agent:
// where the skill is and the command which installs it in Claude Code, as the
// plugin of .claude-plugin/marketplace.json, which is the directory of the
// skill (tests/site.test.js compares them)
export const headline = 'Charts as data, not code';
export const about = 'A chart is a small JSON file beside its data. Your AI agent writes it, a check finds its mistakes, and it is drawn on a web page or as an image.';

export const skillUrl = 'https://raw.githubusercontent.com/petres/gen-vis/main/skills/gen-vis-charts/SKILL.md';
export const install = 'claude plugin install gen-vis --marketplace petres/gen-vis';

export const server = 'https://gen-vis.abteil.org';

// a real one: an agent which had only the skill wrote the definition for this
// request, as it is, only the url of the data is relative here
export const request = "Show me how wind and solar overtook coal in the EU's electricity. The data: https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/electricity.csv (Eurostat, nrg_bal_peh)";
export const file = 'basics/wind-solar-coal.json';
