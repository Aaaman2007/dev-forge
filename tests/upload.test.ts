import { expect, test } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { POST } from "../app/api/upload/route";
import { MiB, uploadLimit } from "../lib/limits";

const zip = (name: string, bytes = strToU8("test-secret")) =>
  Buffer.from(zipSync({ [name]: bytes }, { level: 0 }));

function send(data: Uint8Array, type = "application/zip", length = true) {
  return POST(new Request("http://localhost/api/upload", {
    method: "POST", body: new Uint8Array(data),
    headers: { "content-type": type, ...(length ? { "content-length": String(data.length) } : {}) },
  }));
}

test("accepts a nested project without exposing names or values", async () => {
  const response = await send(zipSync({
    "app/.env": strToU8("KEY=test-secret"),
    "app/server.js": strToU8("throw Error('never run')"),
  }), "application/zip", false);
  expect(response.status).toBe(200);
  const result = await response.text();
  expect(result).toContain("2 files");
  expect(result).not.toMatch(/test-secret|server.js|\.env/);
});

test.each(["../bad", "/bad", "a/../bad", "C:/bad", "a\\bad", "a//bad", "a/./bad", "a\0bad"])("rejects %j", async name => {
  const r = await send(zip(name));
  expect(r.status).toBe(400);
  expect(await r.text()).not.toContain("bad");
});

test("rejects links, devices and encrypted entries", async () => {
  for (const mode of [0xa000, 0x6000, 0]) {
    const data = zip("item");
    const at = data.indexOf(Buffer.from("PK\x01\x02"));
    if (mode) data.writeUInt16LE(mode, at + 40);
    else data[at + 8] |= 1;
    expect((await send(data)).status).toBe(400);
  }
});

test("rejects corrupted data, empty archives and wrong content types", async () => {
  const broken = zip("file");
  broken[34] ^= 1;
  for (const data of [broken, zipSync({}), strToU8("fake"), zip("file").subarray(0, 21)])
    expect((await send(data)).status).toBe(400);
  expect((await send(zip("file"), "text/plain")).status).toBe(415);
});

test("limits both declared and streamed upload size", async () => {
  for (const length of [true, false])
    expect((await send(new Uint8Array(uploadLimit + 1), "application/zip", length)).status).toBe(413);
});

test("rejects excessive file counts and unpacked sizes", async () => {
  const many = Object.fromEntries(Array.from({length: 2001}, (_, i) => [String(i), new Uint8Array()]));
  expect((await send(zipSync(many, {level: 0}))).status).toBe(413);
  expect((await send(zipSync({large: new Uint8Array(10 * MiB + 1)}))).status).toBe(413);
  const block = new Uint8Array(10 * MiB);
  const large = Object.fromEntries(Array.from({length: 11}, (_, i) => [String(i), block]));
  expect((await send(zipSync(large, {level: 1}))).status).toBe(413);
}, 15000);

const manifest = strToU8('{"name":"private-value","scripts":{"install":"never-execute"}}');

test.each([
  ["package.json", "."],
  ["archive/site/package.json", "archive/site"],
  ["वेब/package.json", "वेब"],
])("locates %s and skips dependencies and generated files", async (path, root) => {
  const response = await send(zipSync({
    [path]: manifest,
    "src/node_modules/demo/package.json": manifest,
    "dist/package.json": manifest,
    ".next/package.json": manifest,
    "__MACOSX/package.json": manifest,
    ".env": strToU8("KEY=private-value"),
  }));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.project).toMatchObject({status: "found", root});
  expect(JSON.stringify(result)).not.toMatch(/private-value|never-execute/);
});

test.each([
  ["missing", {"node_modules/lib/package.json": manifest}],
  ["missing", {"app/package.json.bak": manifest}],
  ["multiple", {"api/package.json": manifest, "web/package.json": manifest}],
  ["multiple", {"package.json": manifest, "web/package.json": manifest}],
  ["multiple", {"package.json": strToU8('{"workspaces":["apps/*"]}')}],
  ["invalid", {"package.json": strToU8("{private-value")}],
  ["invalid", {"package.json": strToU8("[]")}],
  ["invalid", {"package.json": new Uint8Array([255])}],
  ["uncertain", {"package.json": strToU8("{}")}],
  ["uncertain", {"package.json": strToU8('{"name":null,"dependencies":42}')}],
  ["oversized", {"package.json": new Uint8Array(MiB + 1)}],
] as [string, Record<string, Uint8Array>][])("explains %s without choosing a root", async (status, entries) => {
  const response = await send(zipSync(entries));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.project.status).toBe(status);
  expect(result.project.next).toBeTruthy();
  expect(result.project.root).toBeUndefined();
  expect(JSON.stringify(result)).not.toContain("private-value");
});

test("rejects a bad path even after a valid manifest", async () => {
  const response = await send(zipSync({"package.json": manifest, "../bad": manifest}));
  expect(response.status).toBe(400);
  expect((await response.json()).project).toBeUndefined();
});

async function detect(fields: object, extras: Record<string, string> = {}) {
  const entries = Object.fromEntries(Object.entries(extras).map(([path, value]) => [path, strToU8(value)]));
  const response = await send(zipSync({
    ...entries, "site/package.json": strToU8(JSON.stringify(fields)),
  }));
  expect(response.status).toBe(200);
  return (await response.json()).project.runtime;
}

test("reports a standard launcher without exposing script bodies or version comments", async () => {
  const result = await detect({ scripts: { start: "API_KEY=secret-value node app.js" } },
    {"site/.nvmrc": "24 # secret-value"});
  expect(result.start).toMatchObject({status: "Detected", value: "npm start"});
  expect(result.node.status).toBe("Unknown");
  expect(JSON.stringify(result)).not.toContain("secret-value");
});

test.each([
  ["yarn.lock", "yarn start"], ["pnpm-lock.yaml", "pnpm start"],
  ["package-lock.json", "npm start"], ["bun.lock", "bun run start"],
])("uses the local %s for Next.js", async (lock, expected) => {
  const result = await detect({ scripts: { start: "next start" } }, {["site/" + lock]: "", "other/yarn.lock": ""});
  expect(result.start.value).toBe(expected);
});

test("checks packageManager against lock files", async () => {
  const fields = { packageManager: "pnpm@10", scripts: {start: "node index.js"} };
  expect((await detect(fields)).start.value).toBe("pnpm start");
  expect((await detect(fields, {"site/yarn.lock": ""})).start.status).toBe("Conflicting");
});

test("treats a local server.js as a clue, not proof", async () => {
  const fields = {name: "express-site", main: "index.js"};
  expect((await detect(fields, {"site/server.js": ""})).start.status).toBe("Likely");
  expect((await detect(fields, {"server.js": ""})).start.status).toBe("Unknown");
});

test.each([{dev: "next dev"}, {start: "   "}, {start: "vite --host"}, {start: "nodemon app.js"}, {start: 123}])("avoids recommending development or invalid scripts", async scripts => {
  const result = await detect({scripts});
  expect(result.start.status).toBe("Unknown");
  expect(result.start.value).toBeUndefined();
});

test.each([
  [">=20 <23", "v22.4.0", "Detected", "22.4.0"],
  ["18 || 22", "22", "Detected", "22"],
  ["^20.1.0", "22", "Conflicting", undefined],
  [">=22.5", "22.3.0", "Conflicting", undefined],
  [">=20", "lts/*", "Unknown", undefined],
  ["secret-value", "24", "Unknown", undefined],
])("compares %s with .nvmrc %s", async (range, pin, status, value) => {
  const result = await detect({engines: {node: range}}, {"site/.nvmrc": pin});
  expect(result.node.status).toBe(status);
  expect(result.node.value).toBe(value);
  expect(JSON.stringify(result)).not.toContain("secret-value");
});

test("uses only sibling version files, including when they appear after package.json", async () => {
  const response = await send(zipSync({
    ".nvmrc": strToU8("16"),
    "site/package.json": strToU8('{"name":"app"}'),
    "site/.node-version": strToU8("24\n"),
    "site/node_modules/other/.nvmrc": strToU8("18"),
  }));
  expect((await response.json()).project.runtime.node.value).toBe("24");
});

test("flags incompatible pins even when both are allowed by the app", async () => {
  const result = await detect({engines: {node: ">=18"}}, {"site/.nvmrc": "20", "site/.node-version": "22"});
  expect(result.node.status).toBe("Conflicting");
});

test("supports a declared range, a Volta pin and absent settings", async () => {
  expect((await detect({engines: {node: ">=20"}})).node.value).toBe(">=20");
  expect((await detect({name: "app", volta: {node: "22.1.0"}})).node.value).toBe("22.1.0");
  expect((await detect({name: "app"})).node.status).toBe("Unknown");
});

test("does not report settings from ambiguous projects", async () => {
  expect(await detect({scripts: {start: "node index.js"}}, {"other/package.json": "{}"})).toBeUndefined();
});

async function databaseReport(fields: object, extra: Record<string, string> = {}) {
  const files = Object.fromEntries(Object.entries(extra).map(([name, text]) => [name, strToU8(text)]));
  const response = await send(zipSync({
    ...files, "site/package.json": strToU8(JSON.stringify({ name: "demo", ...fields })),
  }));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(JSON.stringify(result)).not.toMatch(/fake-password|private-host|private-user|private-source/);
  return result.project.databases;
}

test.each([
  ["mongoose", "MongoDB"], ["mongodb", "MongoDB"], ["pg", "PostgreSQL"],
  ["postgres", "PostgreSQL"], ["mysql2", "MySQL"], ["better-sqlite3", "SQLite"],
])("treats a listed %s dependency as a clue", async (pkg, engine) => {
  const report = await databaseReport({dependencies: {[pkg]: "1.0.0"}});
  expect(report).toEqual([expect.objectContaining({status: "Likely", value: engine})]);
  expect(report[0].reason).toContain("lists");
});

test.each([
  ["const db = require('mysql2/promise');", "MySQL"],
  ["import { Pool } from 'pg';", "PostgreSQL"],
  ["await import('mongoose');", "MongoDB"],
  ["import { DatabaseSync } from 'node:sqlite';", "SQLite"],
])("checks a source import without returning its contents", async (code, engine) => {
  const result = await databaseReport({}, {
    "site/src/private-source.ts": code + " const url='postgres://private-user:fake-password@private-host/db';",
  });
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({value: engine, status: "Likely"});
  expect(result[0].reason).toContain("loads");
});

test("prefers a Prisma setting over repeated package hints", async () => {
  const report = await databaseReport({dependencies: {pg: "*", postgres: "*"}}, {
    "site/prisma/schema.prisma": 'datasource db {\n provider = "postgresql"\n url = "postgres://private-user:fake-password@private-host/db"\n}',
    "site/db.js": "require('pg')",
  });
  expect(report).toEqual([expect.objectContaining({status: "Detected", value: "PostgreSQL"})]);
});

test("keeps multiple possible databases separate", async () => {
  const report = await databaseReport({devDependencies: {sqlite3: "*"}}, {
    "site/config.js": "const options = { dialect: 'mysql' };",
  });
  expect(report).toHaveLength(2);
  expect(report[0]).toMatchObject({status: "Detected", value: "MySQL"});
  expect(report[1]).toMatchObject({status: "Likely", value: "SQLite"});
});

test("avoids guesses from generic tools, comments, examples and unrelated files", async () => {
  const report = await databaseReport({dependencies: {sequelize: "*", "@prisma/client": "*"}}, {
    "site/db.js": "// require('mysql')\n/* import db from 'pg' */\nconst tip = \"require('mongodb')\";",
    "site/examples/demo.js": "require('pg')",
    "site/tests/app.js": "require('sqlite3')",
    "site/db.spec.js": "require('pg')",
    "site/.env": "DATABASE_URL=postgres://private-user:fake-password@private-host/db",
    "site/node_modules/demo/db.js": "require('mongoose')",
    "site/dist/index.js": "require('mysql')",
    "site2/db.js": "require('sqlite3')",
    "site/schema.prisma": 'generator client { provider = "mysql" }',
  });
  expect(report).toEqual([expect.objectContaining({status: "Unknown"})]);
});

test("marks an incomplete scan when a source file exceeds the limit", async () => {
  const report = await databaseReport({}, {"site/app.js": " ".repeat(256 * 1024 + 1)});
  expect(report[0].reason).toContain("incomplete");
});

test("does not guess a database when the root is ambiguous", async () => {
  expect(await databaseReport({dependencies: {mongoose: "*"}}, {"other/package.json": "{}"})).toBeUndefined();
});

test("explains SQLite storage without exposing file paths", async () => {
  const report = await databaseReport({}, {
    "site/schema.prisma": 'datasource db { provider = "sqlite"\n url = "file:private-source.db" }',
  });
  expect(report[0]).toMatchObject({value: "SQLite", status: "Detected"});
  expect(report[0].next).toContain("restarts");
});
