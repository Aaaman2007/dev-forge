import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

// Small upload fixtures only. No database account, packages or credentials needed.
const examples = {
  "mongodb": { dependencies: { mongoose: "*" } },
  "postgresql": { provider: "postgresql" },
  "mysql": { source: 'import mysql from "mysql2/promise";' },
  "sqlite": { provider: "sqlite" },
  "unknown": {},
};
for (const [name, example] of Object.entries(examples)) {
  const files = {
    "package.json": strToU8(JSON.stringify({ name, dependencies: example.dependencies })),
  };
  if (example.provider) files["prisma/schema.prisma"] = strToU8(
    'datasource db {\n  provider = "' + example.provider + '"\n}\n'
  );
  if (example.source) files["index.js"] = strToU8(example.source);
  const file = "demo-" + name + ".zip";
  try {
    writeFileSync(file, zipSync(files), { flag: "wx" });
    console.log("Created", file);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Already exists, skipped", file);
  }
}
