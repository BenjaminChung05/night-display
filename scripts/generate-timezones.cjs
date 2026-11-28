const fs = require("node:fs");
const path = require("node:path");

function parseCoordinates(value) {
  const match = value.match(/^([+-])(\d{2})(\d{2})(\d{2})?([+-])(\d{3})(\d{2})(\d{2})?$/);
  if (!match) throw new Error(`Invalid IANA coordinates: ${value}`);
  const latitude = (Number(match[2]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * (match[1] === "-" ? -1 : 1);
  const longitude = (Number(match[6]) + Number(match[7]) / 60 + Number(match[8] || 0) / 3600) * (match[5] === "-" ? -1 : 1);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || [match[3], match[4], match[7], match[8]].some(part => Number(part || 0) >= 60)) {
    throw new Error(`Out-of-range IANA coordinates: ${value}`);
  }
  return [Number(latitude.toFixed(5)), Number(longitude.toFixed(5))];
}

function parseZoneTable(text) {
  return text.split(/\r?\n/).filter(line => line && !line.startsWith("#")).map(line => {
    const [country, coordinates, zone, region = ""] = line.split("\t");
    if (!/^[A-Z]{2}$/.test(country) || !zone) throw new Error(`Invalid zone.tab row: ${line}`);
    return [country, zone, ...parseCoordinates(coordinates), region];
  });
}

if (require.main === module) {
  const input = process.argv[2] || "/usr/share/zoneinfo/zone.tab";
  const rows = parseZoneTable(fs.readFileSync(input, "utf8"));
  const output = path.join(__dirname, "..", "index.html");
  const html = fs.readFileSync(output, "utf8");
  const start = "  <!-- country-timezones:start -->";
  const end = "  <!-- country-timezones:end -->";
  const first = html.indexOf(start);
  const last = html.indexOf(end, first);
  if (first < 0 || last < 0) throw new Error("Country timezone data markers not found");
  // zone.tab is public-domain IANA data; embedding keeps direct-file use offline.
  const data = `${start}\n  <script type="application/json" id="countryTimezoneData">\n[\n${rows.map(row => JSON.stringify(row).replace(/</g, "\\u003c")).join(",\n")}\n]\n  </script>\n${end}`;
  fs.writeFileSync(output, html.slice(0, first) + data + html.slice(last + end.length));
  console.log(`Embedded ${rows.length} timezones across ${new Set(rows.map(row => row[0])).size} countries and territories.`);
}

module.exports = { parseCoordinates, parseZoneTable };
