#!/bin/sh
# Builds europe.json (see README.md) from the countries of Eurostat GISCO
# (2020, 1:20 million), clipped to a circle of 60° around 10° E, 52° N (the
# centre of the azimuthal maps of Europe): any frame of such a map, also a
# tall one of a phone, shows whole countries around the ones of its data,
# not an edge of the file. The Canary Islands are left out, so a map fitted
# to the countries of Europe ("fit": "data") is as large as before. Needs
# curl and node (npx fetches mapshaper).
#
#   data/geo/europe.sh [<CNTR_RG_20M_2020_4326.geojson>]
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
src=${1:-}
if [ -z "$src" ]; then
    src=$tmp/countries.geojson
    curl -sfo "$src" https://gisco-services.ec.europa.eu/distribution/v2/countries/geojson/CNTR_RG_20M_2020_4326.geojson
fi

# the circle as a polygon of longitude and latitude: it holds the pole, so
# every meridian is inside from the pole down to the latitude g(lon) with
# sin(lat) sin(52°) + cos(lat) cos(52°) cos(lon - 10°) = cos(60°)
node -e '
const r = Math.PI / 180, a = Math.sin(52 * r), c = Math.cos(60 * r), ring = [];
for (let lon = -180; lon <= 180; lon += 0.5) {
    const b = Math.cos(52 * r) * Math.cos((lon - 10) * r), h = Math.hypot(a, b), t = Math.atan2(b, a);
    const s = Math.asin(c / h), lat = Math.min(s - t, Math.PI - s - t) / r;
    ring.push([lon, Math.max(-90, +lat.toFixed(3))]);
}
ring.push([180, 90], [-180, 90], ring[0]);
console.log(JSON.stringify({ type: "Polygon", coordinates: [ring.reverse()] }));
' > "$tmp/circle.json"

npx -y mapshaper@0.6 -i "$src" \
    -clip "$tmp/circle.json" remove-slivers \
    -each 'id = CNTR_ID == "EL" ? "GR" : CNTR_ID; name = NAME_ENGL' \
    -filter-fields id,name \
    -explode \
    -filter '!(id == "ES" && this.centroidY < 30)' \
    -dissolve id copy-fields=name \
    -simplify 40% keep-shapes \
    -rename-layers countries \
    -o "$here/europe.json" format=topojson id-field=id quantization=20000 force
