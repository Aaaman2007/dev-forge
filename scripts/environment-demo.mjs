import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

const files = {
  "package.json": strToU8(JSON.stringify({
    name: "settings-demo", scripts: {start: "node server.js"}, engines: {node: "24"},
  })),
  ".env.example": strToU8("SESSION_SECRET=demo-only-hidden\nSUPPORT_EMAIL=example-only-hidden\n"),
  "server.js": strToU8([
    'if (!process.env.SESSION_SECRET) throw new Error("Missing setting");',
    'const port = process.env.PORT || 3000;',
    'const title = process.env.NEXT_PUBLIC_TITLE;',
  ].join("\n")),
  "prisma/schema.prisma": strToU8('datasource db {\n provider = "postgresql"\n url = env("DATABASE_URL")\n}'),
};
try {
  writeFileSync("demo-environment.zip", zipSync(files), {flag: "wx"});
  console.log("Created demo-environment.zip");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("demo-environment.zip already exists. Kept the existing file.");
}
