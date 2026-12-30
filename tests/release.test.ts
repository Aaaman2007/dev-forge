import { test, expect, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { POST } from "../app/api/upload/route";
import { uploadBudget } from "../lib/admission";
import { ProjectDetector } from "../lib/project";
import { validateZip } from "../lib/zip";

const headers = {"Content-Type": "application/zip"};
const url = "http://localhost/api/upload";
const pkg = strToU8('{"name":"sample"}');
const good = zipSync({"package.json": pkg});
function send(data = good, extra: Record<string,string> = {}) {
  return POST(new Request(url, {method:"POST", headers:{...headers,...extra}, body:new Uint8Array(data)}));
}
function stalled(signal: AbortSignal) {
  const body = new ReadableStream<Uint8Array>({start(c) { c.enqueue(new Uint8Array([80])); }});
  return POST(new Request(url, {method:"POST", headers:{...headers, "content-length":"32"}, body,
    duplex:"half", signal} as RequestInit));
}

test("rolling budget recovers without storing client identifiers", () => {
  const admit = uploadBudget(2, 1000);
  expect([0, 100, 999, 1000, 1000, 1100].map(admit)).toEqual([true,true,false,true,false,true]);
});

test("two slow requests occupy both slots and cancellation releases them", async () => {
  const controller = new AbortController();
  const pending = [stalled(controller.signal), stalled(controller.signal)];
  try {
    expect((await send()).status).toBe(503);
  } finally { controller.abort(); }
  expect((await Promise.all(pending)).map(r => r.status)).toEqual([408,408]);
  expect((await send()).status).toBe(200);
});

test("timeout cancels a pending read", async () => {
  const clock = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(clock.signal);
  try {
    const pending = stalled(new AbortController().signal);
    clock.abort();
    expect((await pending).status).toBe(408);
  } finally { timeout.mockRestore(); }
});

test("rejects cross-site and encoded requests and inconsistent lengths", async () => {
  expect((await send(good, {"sec-fetch-site":"cross-site"})).status).toBe(403);
  expect((await send(good, {"content-encoding":"gzip"})).status).toBe(415);
  expect((await send(good, {"content-length":"2"})).status).toBe(413);
  expect((await send(good, {"content-length":"1024"})).status).toBe(400);
});

test.each(["CON.txt","a/NUL","src/COM1.js","a/\u202efake.js","a/".repeat(65)+"b"])("rejects ambiguous names %s", async path => {
  expect((await send(zipSync({[path]:pkg}))).status).toBe(400);
});

test.each([["src", "src/package.json"],["src/package.json","SRC"],["A","a"]])("rejects path collisions", async (a,b) => {
  expect((await send(zipSync({[a]:pkg,[b]:pkg}))).status).toBe(400);
});

test("clears detector state on success and on early rejection", async () => {
  const clear = vi.spyOn(ProjectDetector.prototype,"clear");
  try {
    const signal = new AbortController().signal;
    await validateZip(Buffer.from(good),signal);
    await expect(validateZip(Buffer.from(zipSync({"package.json":pkg,"../bad":pkg})),signal)).rejects.toThrow();
    expect(clear).toHaveBeenCalledTimes(2);
  } finally { clear.mockRestore(); }
});

test("sensitive folder metadata stays out of the report and cache", async () => {
  const response = await send(zipSync({"password=fake-private-value/package.json":pkg}));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).not.toContain("fake-private-value");
});
