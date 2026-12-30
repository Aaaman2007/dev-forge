import { expect, test } from "vitest";
import { strToU8, zipSync } from "fflate";
import { validateZip } from "../lib/zip";
import { reviewSteps } from "../lib/checklist";
import { issueText } from "../lib/issue-copy";

async function inspect(scripts: Record<string,string>, files: Record<string,string> = {}) {
  const entries = Object.fromEntries(Object.entries(files).map(([path, body]) => [path, strToU8(body)]));
  const zip = zipSync({...entries, "shop/package.json": strToU8(JSON.stringify({name:"shop", scripts}))});
  return (await validateZip(Buffer.from(zip), new AbortController().signal)).project;
}

async function codes(scripts: Record<string,string>, files?: Record<string,string>) {
  return (await inspect(scripts,files)).issues?.map(i => i.code);
}

test("separates absent and development-only start instructions", async () => {
  expect(await codes({dev:"node app.js"})).toEqual(["startMissing"]);
  expect(await codes({start:"next dev"})).toEqual(["devStart"]);
  expect(await codes({}, {"shop/server.js":"app.listen(process.env.PORT)"})).toEqual([]);
});

test("distinguishes a missing file from generated output", async () => {
  expect(await codes({start:"node missing.js"})).toEqual(["entryMissing"]);
  expect(await codes({start:"node dist/main.js"})).toEqual(["buildMissing"]);
  expect(await codes({start:"node dist/main.js", build:"tsc"})).toEqual([]);
  expect(await codes({start:"node dist/main.js"}, {"shop/dist/main.js":"ok"})).toEqual([]);
  expect(await codes({start:"node ./app.js"}, {"shop/app.js":""})).toEqual([]);
});

test("checks Next.js production builds", async () => {
  expect(await codes({start:"next start"})).toEqual(["buildMissing"]);
  expect(await codes({start:"next start", build:"next build"})).toEqual([]);
  expect(await codes({start:"next start -p 3000 -H localhost", build:"next build"})).toEqual(["fixedPort","localOnly"]);
  expect(await codes({start:"next build && next start"})).toEqual([]);
});

test("config references are checked relative to the selected project only", async () => {
  const commands = {start:"node app.js --config=prod.json"};
  expect(await codes(commands, {"shop/app.js":"", "prod.json":"{}"})).toEqual(["configMissing"]);
  expect(await codes(commands, {"shop/app.js":"", "shop/prod.json":"{}"})).toEqual([]);
});

test.each([
  ["app.listen(3000)", ["fixedPort"]],
  ["const PORT = 8080; server.listen(PORT)", ["fixedPort"]],
  ["app.listen(-1)", ["invalidPort"]],
  ["app.listen(80000)", ["invalidPort"]],
  ["app.listen({port: 0, host:'localhost'})", ["invalidPort","localOnly"]],
  ["app.listen(process.env.PORT || 3000,'127.0.0.1')", ["localOnly"]],
  ["const port = process.env.PORT ?? 8888; app.listen(port)", []],
  ["app.listen(process.env.PORT || 3000)", []],
  ["// app.listen(3000)\nconst info = 'app.listen(7000)';", []],
] as [string,string[]][])("checks %s", async (code, expected) => {
  expect(await codes({start:"node app.js"}, {"shop/app.js":code,
    "other/app.js":"app.listen(1234)", "shop/tests/a.js":"server.listen(42)"})).toEqual(expected);
});

test("does not leak configuration values or claim to know hosting settings", async () => {
  const app = await inspect({start:"node app.js"}, {
    "shop/app.js": "if (!process.env.SECRET) throw Error('hidden-value'); process.env.NEXT_PUBLIC_PASSWORD;",
    "shop/.env": "SECRET=hidden-value",
  });
  expect(app.issues).toContainEqual({name:"SECRET",priority:"review",code:"settingMissing"});
  expect(app.issues).toContainEqual({name:"NEXT_PUBLIC_PASSWORD",priority:"review",code:"publicSecret"});
  expect(JSON.stringify(app)).not.toContain("hidden-value");
  expect(await codes({start:"node app.js"}, {"shop/app.js":"if (!process.env.KEY) throw Error()",
    "shop/.env.example":"KEY="})).toEqual([]);
});

test("prioritizes conflict evidence and keeps the row order across languages", async () => {
  const app = await inspect({}, {"shop/.node-version":"22", "shop/.nvmrc":"24"});
  for (const lang of [0,1,2] as const) {
    const steps = reviewSteps(app,lang);
    expect(steps[0].title).toBe(issueText.nodeConflict[0][lang]);
    expect(steps[0].detail).toContain(".nvmrc (24)");
    expect(steps[1].title).toBe(issueText.startMissing[0][lang]);
    expect(steps).toHaveLength(5);
  }
});

test("does not emit diagnostics for ambiguous uploads", async () => {
  const app = await inspect({}, {"other/package.json":"{}"});
  expect(app.issues).toBeUndefined();
  expect(reviewSteps(app,0)).toEqual([]);
});
