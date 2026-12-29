# The image server

Draws a definition as an image, for the places which show an image but run no
script: a README, a wiki, a document, a chat. It is the static export
([usage](../docs/usage.md#static-export)) behind http, a public one is
<https://gen-vis.abteil.org>, the [playground](https://petres.github.io/gen-vis/playground.html)
writes its addresses. For agents there is a [skill](../skills/gen-vis-charts/SKILL.md) which uses it.

```md
![Electricity](https://gen-vis.abteil.org/chart.svg?def=https://github.com/petres/gen-vis/blob/main/data/world/power-day.json)
```

## Endpoints

`GET /chart.svg`, `/chart.png` and `/chart.pdf` with one definition:

| Parameter | |
|---|---|
| `def` | the url of the definition, its data and parents are relative to it; also the page of a file on GitHub |
| `json` | the definition itself |
| `z` | the definition packed: deflate-raw, base64url (the playground writes it) |
| `base` | the url of the relative urls of `json` and `z` |

`POST` takes the definition as the body instead, with the same options as parameters:

| Option | |
|---|---|
| `width` | 100 to 4000 pixels, default 800 or the one of the definition, also `16cm`, `6in` |
| `theme` | `light` (default) or `dark` |
| `scale` | pixels of a PNG per pixel of the chart, 0.25 to 4, default 2 |
| `background` | a color or `none` |
| `font-size`, `padding`, `parts`, `globals` | as of `gen-vis export`, `globals` is a JSON object |

`/check` (`GET` with `def`, `json` or `z`, or `POST`, with the options of an image) checks a definition as `gen-vis check` does, with its parents and
its data, and draws it: the findings name the texts which overlap or are cut in the image of this `width` (its SVG is kept for
the next request), `drawn` is its size. `draw=0` only checks: `{"ok": false, "findings": [{"severity": "warning", "path": "marks[0].strok", "message": "unknown key ...", ...}]}`, `ok` is
without errors and warnings, notes are only to be read, e.g. the countries of a map which its geometry has not. An image does not show a misspelt key, so check first. The status is 200 also of a definition with errors.

`GET /health` is `{"ok":true,...}`, `/` leads to the playground. The status is
200, 304 (unchanged), 400 (a wrong request), 422 (the definition is not drawn, the
text has the message of gen-vis), 429 (the bytes of the day are used up, or `PER_MINUTE`) or 503 (too many at once),
the last two with `Retry-After`. The [limits](#the-limits) are below.
An image is kept for 10 minutes, here and by its reader (`Cache-Control`), so
a change of the data shows after at most twice that.

A README with an image per theme of its reader:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://gen-vis.abteil.org/chart.svg?theme=dark&def=...">
  <img src="https://gen-vis.abteil.org/chart.svg?def=..." alt="...">
</picture>
```

## The limits

It is a small service for charts of small data. What it loads is counted twice, as it comes over the wire (mostly
packed) and unpacked, the larger one counts:

| | At most | Beyond it |
|---|---|---|
| a file: the definition (also of a `POST`, `json` or `z`), its parents, data, geometries | 512 kB (`FILE_KB`) | 422, of the definition of the request 400 |
| all files of a chart together | 2 MB (`CHART_KB`) | 422 |
| all files of all visitors in a day, only what comes over the wire | 500 MB (`DAY_MB`) | 429 |

A kB is 1024 bytes, a MB 1024 kB. A file is refused before it is loaded if its `Content-Length` is too large, else the load
stops at the limit. `/check` has the first two as a finding (`error`).

**A file is too large**: the text says which limit it is. Make the file smaller (only the rows and columns of the chart, totals instead of
single values, a coarser geometry), or draw the chart on your own computer, where there is no such limit (Node 22 and a Chromium,
Chrome or Edge):

```sh
npx -y @preschen/gen-vis@6 export def.json chart.svg --allow-net   # --allow-net: the data is a url
```

**429**: `Retry-After` has the seconds to wait. The day is the one of UTC, so the bytes are free again at 0:00 UTC. They count for all
visitors together, also the ones of downloads which were stopped or failed; `/check` loads the files once for the check and once for
the drawing (`draw=0` only checks). Until then images which are still kept are served, and definitions with their data in
them (no url) are drawn; everything else can be drawn on your own computer. The count is only in memory: **a restart of the server
sets it back to 0**.

## Run it

`docker compose up -d --build` in this directory ([compose.yml](compose.yml)), or the
image of `docker build -f server/Dockerfile -t gen-vis-server .` in the root of the
repository. A proxy in front of it has the TLS. Without Docker: `npm ci && npm run lib`,
then `node server/index.js` with a Chromium of the system.

| Variable | Default | |
|---|---|---|
| `PORT`, `HOST` | `8080`, `0.0.0.0` | |
| `DENY` | | addresses, ranges and names which are not loaded, with commas, e.g. `203.0.113.7,example.org` (a name with all below it): the ones of the host itself, whose other sites may trust its address |
| `WORKERS` | `2` | the browsers, each draws one chart at a time (about 300 MB each, more of large data) |
| `WAITING` | `20` | the requests which wait for a browser, at most 15 s, more are a 503 |
| `TIMEOUT` | `10` | the seconds of a chart; a page which still computes is ended 5 s later |
| `CACHE_SECONDS` | `600` | |
| `FILE_KB` | `512` | the kB (1024 bytes) of a file and of a definition, see [the limits](#the-limits) |
| `CHART_KB` | `2048` | the kB of all files of a chart |
| `DAY_MB` | `500` | the MB (1024 kB) which all charts load in a day of UTC, only in memory: a restart sets it back; `0` loads nothing |
| `PER_MINUTE` | `0` | new charts per address and minute, 0 is no limit |
| `PROXIED` | `0` | `1`: the address is the last one of `X-Forwarded-For`; only behind a proxy which sets it to the address of the reader, else all readers are one |
| `HOME_URL` | the playground | where `/` leads |
| `NO_SANDBOX` | `0` | `1` runs Chromium without its sandbox, see below |

An answer takes at most about 30 s (15 s of waiting, 15 s of drawing).

## What it protects

Anyone may send a definition, and a definition names urls and may compute without end:

- **Requests.** Only the server loads files, never the browser (its own network leads
  nowhere). http(s) at the ports 80 and 443, public addresses of IPv4, checked after the lookup of
  the name and used for the connection, again at every redirect, at most 3; at most 10 s and the bytes of
  [the limits](#the-limits). No private, loopback, link-local or carrier addresses, none
  of `DENY`. No headers or cookies go along.
- **Files.** None of the server but the ones of the package.
- **Scripts.** A definition has none; the pages allow only the ones of the package, and an
  SVG is sent with a policy under which it runs and loads nothing.
- **The check** runs in a thread without files and network, ended after `TIMEOUT` seconds.
- **Load.** Workers, queue, time, pixels (40 million a PNG) and the limits of the container. The same
  request at the same time is drawn once, one which failed is not tried again for 20 s.
- **The log** has a line per request with the hosts it loaded from and their bytes over the wire, e.g.
  `200 GET /chart.svg 812 ms, loaded raw.githubusercontent.com 87 kB`, no urls, paths or definitions.

### The sandbox

Chromium has a sandbox of its own, a user namespace, which the default seccomp profile of
Docker forbids. [seccomp.json](seccomp.json) is that profile (moby/profiles) which also allows
`clone` with namespaces, `unshare` and `chroot`; no capability and no
`seccomp=unconfined` is needed. The host has to allow unprivileged user namespaces
(`sysctl kernel.unprivileged_userns_clone`, `kernel.apparmor_restrict_unprivileged_userns`).

The server does not start if the sandbox does not, and says so. The way out is
`NO_SANDBOX=1`: what is left are the container and the policy of the pages. The log of the start
names which one runs: `the sandbox of the browser is on`.

## Checks

```sh
B=http://127.0.0.1:8080
D=https://raw.githubusercontent.com/petres/gen-vis/main/data/world/power-day.json
curl -s -w '%{http_code}\n' $B/health                                                       # {"ok":true,...} 200
curl -s -o a.svg -w '%{http_code} %{content_type}\n' "$B/chart.svg?def=$D"                  # 200 image/svg+xml
curl -s -o a.png -w '%{http_code} %{content_type}\n' "$B/chart.png?def=$D&theme=dark"       # 200 image/png
curl -s -w '%{http_code}\n' "$B/check?def=$D"                                                # {"ok": true, ...} 200
curl -s -w '%{http_code}\n' "$B/chart.svg?def=http://169.254.169.254/"                      # 422, no address of the public internet
curl -s -w '%{http_code}\n' "$B/chart.svg?def=http://localtest.me/x.json"                   # 422, a name of 127.0.0.1
curl -s -w '%{http_code}\n' "$B/chart.svg"                                                  # 400, no definition
```
