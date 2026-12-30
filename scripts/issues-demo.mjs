import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

for (const fixed of [false, true]) {
  const name = fixed ? "demo-reviewed.zip" : "demo-issues.zip";
  const files = {
    "package.json": strToU8(JSON.stringify({
      name: "sample-app", engines: {node: "24"},
      scripts: fixed ? {start: "node app.js"} : {dev: "node app.js"},
    })),
    ".nvmrc": strToU8(fixed ? "24" : "20"),
    "app.js": strToU8([
      'const http = require("node:http");',
      'if (!process.env.SESSION_SECRET) throw Error("Missing setting");',
      'const server = http.createServer((req, res) => res.end("Hello"));',
      fixed ? "server.listen(process.env.PORT || 3000);" : 'server.listen(3000, "localhost");',
    ].join("\n")),
  };
  if (fixed) files[".env.example"] = strToU8("SESSION_SECRET=\n");
  try {
    writeFileSync(name, zipSync(files), {flag: "wx"});
    console.log("Created", name);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Already exists, skipped", name);
  }
}
