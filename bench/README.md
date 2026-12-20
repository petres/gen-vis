# The speed benchmark

`bench.js` mounts the examples of `data/` and six generated large cases in headless Chromium with
two or more builds of the browser module and compares them. On a shared machine only a comparison
within one run holds: the builds run interleaved per case (A B, then B A), and the change of a build
is the median of its ratios per pass to the first build. It takes minutes (about 80 s per build and
pass), so it runs before a release and when a change touches the data or the drawing, not in
`npm test`.

```sh
# the working tree against the last commit (the default: HEAD work), 5 passes
taskset -c 5-9,15-19 npm run bench
# a release against the one before, with all numbers in a JSON
taskset -c 5-9,15-19 npm run bench -- --json /tmp/bench.json base=v5.4.0 new=HEAD
# a few cases, quickly (fewer than 5 passes are not judged)
npm run bench -- --passes 2 --only 'line-50k|recipes' --cases examples,large,redraw base=HEAD~1 new=HEAD
```

A build is a directory with `gen-vis.js` (e.g. `dist-lib/esm` of `npm run lib`), a commit of git (built
from `git archive` with the `node_modules` of the checkout) or `work` (the working tree as it is);
`label=build` names it. The builds of commits and of `work` go to a temporary directory.

**The verdict** (with at least 5 passes): the run exits with 1 if a build is slower than the first one by
more than 5 % in a sum of the examples (cold, warm, resize, toggle, hover) or by more than 20 % in a
large case (`large:*`, `shared:*`), each also by more than 1 ms. The same build against itself (an A/A
run, 3 passes, 2026-12-20) moved the sums of the examples by −0.2 to +1.7 % and a large case by up to
±6 % (single passes ±10–20 %), so smaller changes are noise; the page cases and the hover of a large case
(0.2–0.3 ms per move) are not judged. Absolute times change by up to a factor of 2 between runs when
the machine is shared.

The browser is `/usr/bin/chromium`, another one with `--chromium PATH` or `CHROMIUM`. It renders in
software where there is no GPU: the absolute times are not the ones of a laptop.

**Where the time goes**: `--profile DIR` runs one pass per build under the profiler of Chromium and
builds commits and `work` unminified with source maps (`DIR/<build>/esm`); `profile.js` reads them,
e.g. `node bench/profile.js --build DIR/work/esm --matrix 1 DIR/work-*.cpuprofile` (the phases of
all profiles side by side) or without `--matrix` the self and inclusive times per file and function.
`tables.js` writes the Markdown tables of a `--json`.
