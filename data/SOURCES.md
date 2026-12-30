# Sources of the data of the gallery and the recipes

The data of the examples in `data/recipes/`, `data/panels/`, `data/stats/`,
`data/axis/`, `data/basics/`, `data/facets/`, `data/climate/`,
`data/districts/`, `data/eu/`, `data/classics/`, `data/world/` and `data/large/` are real data, retrieved in
December 2026. Each entry names the
dataset, the filter of the query and what was computed of it; the source line
of the definition names the dataset too.

Licences:

- **Eurostat**: the Eurostat reuse policy (Commission Decision 2011/833/EU),
  equivalent to [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
  "Source: Eurostat". API: `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/<code>?format=JSON&<filter>`.
- **Statistik Austria** (Open Government Data, `https://data.statistik.gv.at`): CC BY 4.0.
- **GeoSphere Austria** (data hub, `https://dataset.api.hub.geosphere.at`): CC BY 4.0.
- **Bundesnetzagentur | SMARD.de** via the Energy-Charts API of Fraunhofer ISE
  (`https://api.energy-charts.info/price?bzn=<zone>&start=…&end=…`): CC BY 4.0
  (the licence information of the API).
- **Federal Ministry of the Interior** (Bundesministerium für Inneres, `https://www.bmi.gv.at/412/`): the
  official results of the elections, public documents of an authority.
- **ParlGov** (Döring, Holger and Philip Manow: Parliaments and governments database, development
  version, `https://www.parlgov.org`): free to use with the reference.
- **Our World in Data** (`https://ourworldindata.org`): its processing CC BY 4.0, the data under the licence of
  the source named beside it, the source line of the chart names both.
- **Voteview** (Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin and Luke Sonnet:
  Voteview: Congressional Roll-Call Votes Database, `https://voteview.com`): free to use with the reference.
- **NSIDC** (Sea Ice Index, doi 10.7265/a98x-0f50) and **NASA GISTEMP**: public data of the United States, with the reference.
- Boundaries of the maps: © EuroGeographics (NUTS), Statistik Austria (districts).

Countries of the EU are the EU-27 (2020).

## data/recipes/

| File | Examples | Source | Transformation |
|---|---|---|---|
| `unemp.csv` | bars | Eurostat `une_rt_a`, `age=Y15-74`, `unit=PC_ACT`, `sex=T` | the unemployment rate of 2025 of the EU countries, sorted |
| `slope.csv` | slope | as `unemp.csv` | 2015 and 2025: the five largest falls, all rises and Austria |
| `employment.csv` | dumbbell | Eurostat `lfsi_emp_a`, `indic_em=EMP_LFS`, `age=Y20-64`, `unit=PC_POP`, `sex=F`, `M` | 2025, sorted by the gap of men and women |
| `rd.csv` | lollipop | Eurostat `rd_e_gerdtot`, `sectperf=TOTAL`, `unit=PC_GDP` | 2024, sorted |
| `pyramid.csv` | pyramid | Eurostat `demo_pjangroup`, `geo=AT` | 1 January 2025, five-year groups, in thousands |
| `states.csv` | map | Eurostat `lfst_r_lfu3rt`, `age=Y15-74`, `sex=T`, `isced11=TOTAL`, NUTS 2 of Austria | 2025 |
| `gdp.csv` | lines, panels | Eurostat `nama_10_gdp`, `na_item=B1GQ`, `unit=CLV20_MEUR`, `CLV_PCH_PRE` | 2015–2025 of six countries, the level in billions |
| `okun.csv` | trend | Eurostat `nama_10_gdp` (`CLV_PCH_PRE`), `une_rt_a` (as above) of AT, DE, ES | 2010–2025: the real growth and the change of the unemployment rate on the year before |
| `contributions.csv` | waterfall | Eurostat `nama_10_gdp`, `unit=CON_PPCH_PRE`, `geo=AT` | 2024: the contributions to the growth of the real GDP; the imports as Eurostat gives them (positive: falling imports add to the growth), so the parts add up to the growth of the GDP |
| `scatter.csv` | bubbles | Eurostat `prc_ppp_ind` (`na_item=VI_PPS_EU27_2020_HAB`, `ppp_cat=GDP`), `nama_10_pc` (`CLV20_EUR_HAB`), `demo_pjan` | the GDP per head 2015 in PPS (EU = 100), the mean yearly growth of the real GDP per head 2015–2025, the population of 2025 in millions |
| `wages.csv` | boxplot | Eurostat `lc_lci_lev`, `lcstruct=D11` (wages and salaries), `unit=EUR`, 2024 | per hour, eight NACE sections, enterprises with 10 or more employees |
| `energy.csv` | donut | Eurostat `nrg_bal_peh`, `nrg_bal=GEP` (gross electricity production), `unit=GWH`, 2024 | shares of the total: coal (incl. lignite), gas, nuclear, hydro without pumped storage, wind, solar; *other* is the rest (bioenergy, oil, waste, pumped storage); shares of 0 are left out |
| `likert.csv` | likert | Eurostat `hlth_silc_10`, `geo=AT`, `age=Y_GE16`, `sex=T`, 2025 | the shares of the five answers by income quintile (EU-SILC) |
| `targets.csv` | bullet | Eurostat `lfsi_emp_a` (20–64, 2025), `edat_lfse_03` (`age=Y25-34`, `isced11=ED5-8`, 2025), `nrg_ind_ren` (`nrg_bal=REN`, 2024) | Austria, the least, the EU-27 and the largest value of the EU countries; the targets are the EU-wide ones for 2030 (78% employment, 45% tertiary, 42.5% renewables), not national ones |
| `population.csv` | band | Eurostat `demo_pjan` (`geo=AT`), EUROPOP2023 `proj_23np` (`BSL`, `LMIGR`, `HMIGR`) | in millions; the outcome to the last year, the projection from its base year 2022, the band from the variant of lower to the one of higher migration |
| `temperature.csv` | errorbars | GeoSphere Austria `klima-v2-1d`, station 105 (Wien Hohe Warte), `tl_mittel` | the monthly mean of the daily means of each year; per month and period (1961–1990, 1996–2025) the mean of the 30 years with its 95% confidence interval (t of 29 degrees of freedom, 2.045) |
| `hot-days.csv` | limits | GeoSphere Austria `klima-v2-1d`, station 105, `tlmax` | the daily maxima of 20 °C or more of the two periods (the chart divides the counts by 30: days per year) |
| `prices.csv` | calendar | Energy-Charts `/price`, `bzn=AT` (day-ahead) | the mean of the hourly (from October 2025 quarter-hourly) prices of each day of 2025, in €/MWh |
| `power.csv` | arrows | as `prices.csv` | the mean of the daily means of each month, 2021-01 to 2026-11 |

## data/panels/, data/stats/, data/axis/

| File | Examples | Source | Transformation |
|---|---|---|---|
| `axis/balance.csv` | balance | Eurostat `demo_gind`, `geo=AT`, `CNMIGRAT`, `NATGROW` | net migration (adjusted) and natural change, 2002–2025, in thousands |
| `panels/inflation.csv` | latest | Eurostat `prc_hicp_minr` (HICP, ECOICOP 2), `unit=RCH_A`, `coicop18=TOTAL`, AT, DE, EA (the euro area of each month) | the annual rate, 2021-01 to 2026-10 (the last month that is not a flash estimate) |
| `panels/prices.csv` | panels-prices | Energy-Charts `/price` (`bzn=AT`, `DE-LU`); Eurostat `nrg_cb_pem` (`siec=RA420`, `unit=GWH`) | the monthly mean of the daily means of the prices; the solar generation of AT and DE in TWh; 2025-01 to 2026-09 (Eurostat has AT monthly solar data from 2025) |
| `panels/districts.csv` | panels-map | Statistik Austria OGD `OGDEXT_AEST_GEMTAB_1` (Abgestimmte Erwerbsstatistik, Gemeinden), 2024 | the share of people aged 15 and over with a tertiary education (`EDU_15_TER`) by political district, Vienna by Bezirk; the Gemeinden weighted by their population of 15 and over |
| `panels/pendler.csv` | marginal | as above, 2024, the Gemeinden without Vienna | jobs at the place of work per 100 inhabitants (`BESCH_AST` / `BEV_ABSOLUT`), the share of out-commuters (`AUSPENDLER`) |
| `stats/gemeinden.csv` | histogram, density, jitter | as above, 2015 and 2024 | the 2,064 Gemeinden without Vienna whose code is the same in 2015 and 2024 (28 of 2024 without a match are left out); the share of people aged 65 and over (`BEV_UEBER65`) of both years, the share with a tertiary education of 2024; growing (`w`) = a population of 2024 at least the one of 2015. Austria as a whole 2024: 65+ 20.2%, tertiary 17.6% (the lines of the charts) |

## data/basics/, data/facets/

| File | Examples | Source | Transformation |
|---|---|---|---|
| `basics/hot-days.csv` | columns | GeoSphere Austria `klima-v2-1d`, station 105 (Wien Hohe Warte), `tlmax`, 1900–2025 (no day missing) | the days of a maximum of 30 °C or more per year; the chart computes the mean of ten years (`rolling`). 1961–1990: 9.6 hot days a year, 2016–2025: 31.3 |
| `basics/electricity.csv` | the chart of the homepage (`wind-solar-coal.json`), area (TWh, or the shares of each year the chart computes), log (`solar-log.json`: wind and solar from 2005, the first year of more than 1 TWh of solar, so the rounding to 0.1 TWh does not bend the log scale) | Eurostat `nrg_bal_peh`, `nrg_bal=GEP` (gross electricity production), `unit=GWH`, `geo=EU27_2020`, 1990–2025 | in TWh: coal (`C0000X0350-0370`), gas (`G3000`), nuclear (`N900H`), hydro without pumped storage (`RA100` less `RA130`), wind (`RA300`), solar (`RA410` and `RA420`); *other* is the rest of the total (bioenergy, oil, waste, geothermal, pumped storage, manufactured gases). 2025: wind and solar 855 TWh, coal and gas 752 |
| `basics/inflation.csv` | heatmap | Eurostat `prc_hicp_minr` (HICP, ECOICOP 2), `unit=RCH_A`, `coicop18=TOTAL`, the EU countries | the annual rate, 2021-01 to 2026-10 (as `panels/inflation.csv`) |
| `facets/unemployment.csv` | grid | Eurostat `une_rt_a`, `unit=PC_ACT`, `age=Y15-24`, `Y25-74`, `sex=F`, `M`, ES, IT, SE, AT | 2009–2025 (the first year of all four) |

## data/climate/, data/districts/, data/eu/

| File | Examples | Source | Transformation |
|---|---|---|---|
| `climate/linz.csv` | gaps | GeoSphere Austria `klima-v2-1y` (annual values), station 56 (Linz Stadt), `tl_mittel` | the annual mean temperature 1896–2025 as GeoSphere gives it; the 14 years without an annual mean (1897, 1938–1942, 1945–1948, 1971, 1973, 1974, 1992) are no rows. 1961–1990: 9.1 °C (27 years), 2016–2025: 11.4 °C, 2024 the warmest year (12.4 °C) |
| `climate/vienna-months.csv` | stripes | GeoSphere Austria `klima-v2-1m` (monthly values), station 105 (Wien Hohe Warte), `tl_mittel` | the monthly mean temperature 1900–2025 (no month missing) and its difference to the mean of the same month of 1961–1990; 106 of the 120 months of 2016–2025 are warmer than it (79 of 1996–2005) |
| `districts/population.csv` | districts | Statistik Austria OGD `OGD_bevstandjbab2002_BevStand_2016` and `_2026` (population at the beginning of the year by Gemeinde, sex and age, on the boundaries of 2025 and 2026, the same 2,114 codes) | the sum of the Gemeinden per political district (the first three digits of the code, Vienna as one district, 900), 1 January 2016 and 2026, the change in %. Austria +5.9%, Vienna +200,688 (+10.9%), 26 of 94 districts smaller |
| `eu/rd.csv` | ranks | Eurostat `rd_e_gerdtot`, `sectperf=TOTAL`, `unit=PC_GDP`, the EU countries, 2004–2024 (2025 is provisional) | as given; the chart ranks the countries per year. Austria 5th in 2004, 2nd in 2024 (3.30%, estimated) |

## data/maps/

Retrieved on 25 December 2026.

| File | Examples | Source | Transformation |
|---|---|---|---|
| `municipalities.csv` | municipalities-map | Statistik Austria OGD `OGD_bevstandjbab2002_BevStand_2016` and `_2026` (as `districts/population.csv`) | the sum per Gemeinde of 2025/2026 (Vienna as its 23 districts, 2,114 rows), 1 January 2016 and 2026, the change in %. 705 of the 2,091 Gemeinden outside of Vienna are smaller, Austria grew from 8,700,471 to 9,215,956 (+5.9%) |
| `power-plants.csv` | symbol-map | [Global Power Plant Database](https://datasets.wri.org/dataset/globalpowerplantdatabase) 1.3.0 of the World Resources Institute (CC BY 4.0) | the 815 power plants of 200 MW and more of Europe: coal, gas, hydro, nuclear, wind and *Other* (every other fuel, e.g. oil); names shortened (without words like "power station") and not in capitals. The database is not maintained since early 2022, some of the plants closed since, e.g. the last nuclear ones of Germany |

## Other examples of the gallery

`bev/` (population by Bundesland, Statistik Austria), `rechtsform/`
(dwellings by legal status: Gebäude- und Wohnungszählungen 1971–2001,
Registerzählung 2011, Mikrozensus 2020), `wc/` (Statistik Austria 2021) and
`energy/emissions/` (Umweltbundesamt, Eurostat) are real data too; their
source lines are in their definitions. So are the copies of other sites, each
with a README of its source:

- `energy/mobility/cars-map.csv` (map of Europe): Eurostat `road_eqr_carpda`
  (new registrations) and `road_eqs_carpda` (stock), the shares of the fuels,
  of the energy dashboard of WIFO (`energy/README.md`).
- `ecad/` (a year around a circle): the daily data of Wien Hohe Warte of
  [ECA&D](https://www.ecad.eu/) (European Climate Assessment & Dataset, Klein
  Tank et al., 2002) via the api of ecad.abteil.org, 1951 to May 2024, under
  the data policy of ECA&D (free for non-commercial research and education,
  with the reference), see `ecad/README.md`. 2023 is the warmest year of the
  series (13.1 °C); its two-week mean is above the mean of the day of all years
  on 288 of 365 days.
- `wifo-radar/` (radar): the percentile ranks of the
  [Radar der Wettbewerbsfähigkeit](https://www.wifo.ac.at/forschung/themenplattformen/wettbewerbsfaehigkeit/radar-der-wettbewerbsfaehigkeit/)
  of WIFO, see `wifo-radar/README.md`.
- `fti/` (rows in groups): the indicators of the
  [FTI Monitor](https://fti-monitor.forwit.at) of FORWIT, see `fti/README.md`.

## data/politics/

The election of the Nationalrat of 29 September 2024 and the ones before it, retrieved on 20 December 2026.

| File | Examples | Source | Transformation |
|---|---|---|---|
| `elections.csv` | elections | ParlGov, `view_election.csv` (Austria, `election_type = parliament`, from 1945 to 2019); 2024: the file of the ministry below (shares) and its "endgültiger Mandatsspiegel" of 24 October 2024 (seats) | the share of the valid votes and the seats of ÖVP, SPÖ, FPÖ, the Greens (from 1986) and NEOS per election; ParlGov counts the VdU/WdU of 1949 and 1953 as the FPÖ, its predecessor |
| `districts-2024.csv` | election-map | Federal Ministry of the Interior, Nationalratswahl 2024, "endgültiges Ergebnis" of 16 October 2024 (`endgueltiges_ergebnis_beschluss_bundeswahlbehoerde_16102024.xlsx`) | the rows of the 116 districts (`GKZ` ending in `00`, the 23 districts of Vienna): the shares of five parties of the valid votes, the party with the most votes (`winner`), its lead over the second one in percentage points (`lead`); the ids are the ones of `geo/austria-districts-wien.json` |
| `municipalities-2024.csv` | municipalities | the same file | the rows of the 2,115 municipalities (Vienna as its 23 districts): the people entitled to vote and the shares of five parties of the valid votes, as the file has them per municipality |
| (in `coalitions.json`) | coalitions | the "endgültiger Mandatsspiegel" of 24 October 2024: FPÖ 57, ÖVP 51, SPÖ 41, NEOS 18, Greens 16 of 183 seats | the sums of the seats of six combinations; the government of March 2025 is ÖVP, SPÖ and NEOS |

Checked against the published result: FPÖ 28.85 %, ÖVP 26.27 %, SPÖ 21.14 %, NEOS 9.14 %, Greens 8.24 %;
the FPÖ is first in 53 districts, the ÖVP in 37, the SPÖ in 26 (19 of Vienna, the cities of Linz, Graz,
Innsbruck, St. Pölten and Steyr, the districts Eisenstadt-Umgebung and Mattersburg). The mean share of the
ÖVP is 36.6 % in the 629 municipalities of fewer than 1,000 people entitled to vote and 21.6 % in the 70
of 10,000 or more, the one of the FPÖ 31.5 % and 25.5 %, of the SPÖ 15.3 % and 24.8 %.

## data/classics/

Famous charts and examples of other libraries, rebuilt; retrieved on 25 December 2026. The numbers of the titles
are checked against the files by `tests/gallery-numbers.test.js`.

| File | Examples | Source | Transformation |
|---|---|---|---|
| `nightingale.csv` | nightingale | Florence Nightingale, Notes on Matters Affecting the Health of the British Army (1858); R package HistData, `Nightingale` | a row per month and cause, the deaths per 1,000 men and year as given. April 1854 to March 1856: 14,476 deaths by disease, 1,758 by wounds |
| `minard.csv`, `minard-cities.csv` | minard | Charles Joseph Minard, Carte figurative (1869); HistData, `Minard.troops`, `Minard.temp`, `Minard.cities` | a row per part of the way (from, to, men; the men of three segments of the retreat by the numbers of the map), the temperatures from °Réaumur to °C (× 1.25) as rows of the same file; without the cities Moiodexno, Tarantino, Bobr and Mojaisk, whose names overlap |
| `gapminder.csv` | gapminder | [Gapminder.org](https://www.gapminder.org), CC BY 4.0; R package gapminder (Jennifer Bryan) | 142 countries, every five years 1952–2007, rounded, the largest countries first |
| `weather.csv` | weather | GeoSphere Austria `klima-v2-1d` (daily values), station 105 (Wien Hohe Warte), `tlmin`, `tlmax` | the days of 2025; the normal range: the mean of 1991–2020 per date, smoothed over 15 days; the records: per date 1872–2024 |
| `measles.csv` | measles | [Project Tycho](https://www.tycho.pitt.edu), CC BY 4.0; R package dslabs, `us_contagious_diseases` | cases per 100,000 people and year, scaled to 52 weeks by the weeks with a report, empty with fewer than ten of them |
| `driving.csv` | driving | Hannah Fairfield, Driving Shifts Into Reverse, The New York Times, 2 May 2010; [vega-datasets](https://github.com/vega/vega-datasets) | as given, `side` only of the years with a label |
| `anscombe.csv` | anscombe | F. J. Anscombe, Graphs in Statistical Analysis (1973); vega-datasets | as given |
| `barley.csv` | barley | Immer, Hayes and Powers, Statistical Determination of Barley Varietal Adaption (1934); vega-datasets | as given |
| `unemployment.csv` | streamgraph | U.S. Bureau of Labor Statistics (public domain); vega-datasets, `unemployment-across-industries` | as given, in thousands, January 2000 to February 2010 |

| `climate-spiral.csv` | climate-spiral | NASA GISS Surface Temperature Analysis (GISTEMP v4), global means of land and ocean; after the spiral of Ed Hawkins (2016) | a row per month, January 1880 to November 2026, in °C to the mean of 1951–1980; `at` the month from 0, the January of the next year once more at 12, so a line closes its circle |

The ridgeline plot reads `large/vienna-days.parquet`.

## data/world/

Politics, economy, health and climate; retrieved on 28 December 2026. The numbers of the titles are checked against the
files by `tests/gallery-numbers.test.js`.

| File | Examples | Source | Transformation |
|---|---|---|---|
| `house.parquet` | house | Voteview, members of the House, 80th to 119th Congress (1947–2025) | a row per member and congress with a score, 17,771: the first year of the congress, the party (others than the two as *Other*), the name, the state, the first dimension of DW-NOMINATE |
| `emissions.csv` | emissions | Global Carbon Project via Our World in Data (`co2-data`) | 2024, 218 countries and territories: the people, tonnes of CO₂ per person (fossil fuels and cement), the region of the World Bank (Afghanistan and Pakistan with South Asia); the world mean of the chart is the one of these rows, without international transport |
| `spending.csv` | spending | OECD (health expenditure), UN World Population Prospects (life expectancy) via Our World in Data | 1970–2023, 22 countries, international dollars; the 31 of 57 countries of the subtitle are counted in all countries of the source with both values in 2023 |
| `regimes.csv` | regimes | V-Dem, Regimes of the World (Lührmann et al.) via Our World in Data | 1900–2025, the people of the world by the regime of their country |
| `deaths.csv` | deaths | Eurostat `demo_r_mwk_ts`, `sex=T`, AT, ES, IT, PL, PT, SE | the weeks 1 to 52 of 2015–2023 with the date of their Monday; the chart compares 2020–2022 with the mean of the week in 2015–2019 |
| `cigarettes.csv` | cigarettes | International Smoking Statistics (Forey et al.) via Our World in Data | cigarettes sold per adult and day since 1900, eight countries |
| `power-day.csv` | power-day | ENTSO-E Transparency Platform, Aggregated Generation Per Type (16.1.B, C) and Actual Total Load (6.1.A), Austria | average GW per season of 2026 (winter: December 2025 to February 2026) and hour of the day, local time; *storage* is reservoirs and pumped storage, *other* everything not named |
| `sea-ice.parquet` | sea-ice | NSIDC Sea Ice Index, version 4, Northern Hemisphere, daily | 1979 to 2026, in million km², every day with a value (every second one until 1987) |

## data/large/

| File | Examples | Source | Transformation |
|---|---|---|---|
| `stars.parquet` | stars | [HYG database](https://github.com/astronexus/HYG-Database) 4.1 (David Nash), **CC BY-SA 4.0**: a chart of these rows has to name it, a copy of the file stays under the same licence | the 67,047 stars within 250 parsecs with a color index of −0.4 to 2.1: color index, absolute magnitude, distance in parsecs, the proper name if there is one |
| `vienna-days.parquet` | vienna-days, ridgeline | GeoSphere Austria `klima-v2-1d`, station 105 (Wien Hohe Warte), `tl_mittel`, `tlmax` | all 56,248 days 1872–2025. Days with a mean of 25 °C or more: 3.2 per year in 1961–1990, 19.2 in 2016–2025 |

## The example of many points of the home page

`site/public/data/`: `earthquakes.parquet` are the 46,460 earthquakes of magnitude 5 or more of 2000 to 2025 of the
[ANSS catalog](https://earthquake.usgs.gov/earthquakes/search/) of the U.S. Geological Survey (public domain), the
longitudes shifted to −30° to 330°, so the Pacific is in one piece; `coast.json` is the coastline 1:110m of
[Natural Earth](https://www.naturalearthdata.com) (public domain), shifted and cut in the same way.
