#!/bin/sh
# Bettet web/unsaver.js als Swift-String in die App ein.
set -e
cd "$(dirname "$0")/.."
node -e '
const fs = require("fs");
const js = fs.readFileSync("web/unsaver.js", "utf8");
if (js.includes("\"\"\"#")) {
  console.error("JS enthält \"\"\"# und lässt sich so nicht einbetten.");
  process.exit(1);
}
const out = "// Erzeugt von scripts/embed.sh aus web/unsaver.js - nicht direkt bearbeiten.\n\nenum TikToken {\n    static let script = #\"\"\"\n" + js + "\"\"\"#\n}\n";
fs.writeFileSync("Sources/TikTokUnsaver/TikToken.swift", out);
console.log("Sources/TikTokUnsaver/TikToken.swift geschrieben");
'
