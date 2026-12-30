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
