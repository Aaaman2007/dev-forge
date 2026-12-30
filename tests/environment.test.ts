import { expect, test, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import { POST } from "../app/api/upload/route";
import type { EnvironmentReport } from "../lib/environment";

async function upload(files: Record<string, string>) {
  const entries = Object.fromEntries(Object.entries(files).map(([p, s]) => [p, strToU8(s)]));
  const bytes = zipSync({...entries, "shop/package.json": strToU8('{"name":"shop"}')});
  const response = await POST(new Request("http://localhost/api/upload", {
    method: "POST", body: new Uint8Array(bytes), headers: {"content-type": "application/zip"},
  }));
  expect(response.status).toBe(200);
  const body = await response.text();
  expect(body).not.toMatch(/hidden-value|fake-user|fake-pass|ghp_|INNER_KEY|PRIVATE_FILE/);
  return JSON.parse(body).project.environment as EnvironmentReport;
}

async function scan(code: string) {
  return upload({"shop/src/app.ts": code});
}

test("example files contribute names only, even with quotes and multiple lines", async () => {
  const report = await upload({
    "shop/.env.example": 'export DATABASE_URL="postgres://fake-user:fake-pass@host"\n# COMMENT=0\nMULTI="hidden-value\nINNER_KEY=0\n"\nEMPTY=',
    "shop/.env.production.sample": "OPTION=hidden-value",
    "shop/.env.template": "OTHER=hidden-value",
    "shop/.env": "PRIVATE_FILE=hidden-value",
    "shop/.env.local": "PRIVATE_FILE=hidden-value",
  });
  expect(report.items.map(item => item.name)).toEqual(["DATABASE_URL", "EMPTY", "MULTI", "OPTION", "OTHER"]);
  expect(report.items.every(item => item.status === "Check")).toBe(true);
});

test("merges evidence without returning duplicates", async () => {
  const report = await upload({
    "shop/.env.example": "KEY=hidden-value",
    "shop/index.js": 'process.env.KEY; if (!process.env["KEY"]) { throw Error("hidden-value"); }',
  });
  expect(report.items).toHaveLength(1);
  expect(report.items[0]).toMatchObject({name: "KEY", status: "Likely required"});
});

test.each([
  ["const x = process.env.PORT || 3000", "PORT", "Likely optional"],
  ['const x = process.env["HOST"] ?? "hidden-value"', "HOST", "Likely optional"],
  ["process.env?.TOKEN", "TOKEN", "Check"],
  ["process.env?.['TOKEN']", "TOKEN", "Check"],
  ["process.env.A || process.env.A", "A", "Check"],
  ["if (!process.env.SECRET) throw Error()", "SECRET", "Likely required"],
  ["const value = import.meta.env.VITE_MODE", "VITE_MODE", "Check"],
  ["const { DATABASE_URL: db } = process.env", "DATABASE_URL", "Check"],
])("scans %s", async (code, name, status) => {
  expect((await scan(code)).items).toEqual([expect.objectContaining({name, status})]);
});

test("flags values that could become public", async () => {
  const result = await scan("const { NEXT_PUBLIC_TITLE, PORT = 3000 } = process.env;");
  expect(result.items[0].next).toContain("visible to visitors");
  expect(result.items[1].status).toBe("Likely optional");
});

test("uses Prisma env calls without returning connection details", async () => {
  const report = await upload({"shop/prisma/schema.prisma": 'datasource db { url = env("DATABASE_URL") }'});
  expect(report.items[0]).toMatchObject({name:"DATABASE_URL", status:"Likely required"});
});

test("ignores comments, strings, simple writes, tests, generated files and other folders", async () => {
  const report = await upload({
    "shop/index.js": '// process.env.A\n/* process.env.B */ const text = "process.env.C"; process.env.X = "hidden-value";',
    "shop/tests/a.js": "process.env.D",
    "shop/node_modules/app/index.js": "process.env.E",
    "shop/dist/index.js": "process.env.F",
    "shop2/src/index.js": "process.env.G",
    ".env.example": "OTHER_APP=hidden-value",
  });
  expect(report).toEqual({items: [], partial: false});
});

test("does not output dynamic expressions or suspicious identifiers", async () => {
  const result = await scan('process.env[name]; process.env["hidden-value"]; process.env.ghp_faketoken;');
  expect(result).toEqual({items: [], partial: true});
});

test("does not assume all uses have a fallback", async () => {
  const result = await scan("process.env.X ?? 1; process.env.X;");
  expect(result.items[0].status).toBe("Check");
});

test("bounds output and marks incomplete results", async () => {
  const names = Array.from({length: 110}, (_, i) => "process.env.KEY_" + i).join(";");
  const report = await scan(names);
  expect(report.items).toHaveLength(100);
  expect(report.partial).toBe(true);
  expect((await scan(" ".repeat(256 * 1024 + 1))).partial).toBe(true);
});

test("keeps example values out of console logs and responses", async () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map(method =>
    vi.spyOn(console, method).mockImplementation(() => {}));
  try {
    await upload({"shop/.env.example": "SECRET=hidden-value", "shop/.env": "PRIVATE_FILE=fake-pass"});
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  } finally { vi.restoreAllMocks(); }
});

test("reads simple substitutions without showing the surrounding template", async () => {
  const result = await scan('const url = `https://fake-user:fake-pass@${process.env.HOST}/hidden-value`;');
  expect(result.items.map(item => item.name)).toEqual(["HOST"]);
});

test("does not mix environment names from multiple projects", async () => {
  const report = await upload({"other/package.json": "{}", "shop/.env.example": "KEY=hidden-value"});
  expect(report).toBeUndefined();
});
