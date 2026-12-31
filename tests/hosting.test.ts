import { expect, it, vi, afterEach } from "vitest";
import { unzipSync, zipSync, strToU8 } from "fflate";
import { POST as hosting } from "../app/api/hosting/route";
import { POST as launch } from "../app/api/launch/route";
import { POST as deploy } from "../app/api/deploy/route";
import { POST as upload } from "../app/api/upload/route";
import { POST as chat } from "../app/api/chat/route";
import { reachable } from "../lib/publish";

const local = { origin: "http://localhost:3000", host: "localhost:3000", "sec-fetch-site": "same-origin" };
function req(fields: Record<string, string> = {}, body?: Uint8Array) {
  const headers = new Headers(local);
  for (const [k, v] of Object.entries(fields)) headers.set("x-launchpad-" + k, v);
  if (body) headers.set("content-type", "application/zip");
  return new Request(local.origin, { method: "POST", headers, body: body ? new Uint8Array(body) : undefined });
}
const setup = (host: string, values: Record<string, string>) => {
  vi.stubEnv("LAUNCHPAD_" + host, "1");
  for (const [k, v] of Object.entries(values)) vi.stubEnv(k, v);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const zip = zipSync({
  "app/package.json": strToU8('{"scripts":{"start":"node server.js"}}'),
  "app/server.js": strToU8('require("node:http").createServer().listen(process.env.PORT);'),
  "app/dist/index.html": strToU8("hello"),
  "app/dist/.env": strToU8("private"),
  "app/secret.txt": strToU8("private"),
});
it("checks server credentials from localhost and returns only public metadata", async () => {
  const fetch = setup("VERCEL", { VERCEL_TOKEN: "private" });
  const bad = req();
  bad.headers.set("origin", "https://example.org");
  expect((await hosting(bad)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(
    Response.json({
      user: { id: "id", username: "demo", email: "private", billing: { plan: "hobby", card: "private" } },
    }),
  );
  const accounts = await (await hosting(req())).json();
  expect(accounts[0]).toEqual({ host: "vercel", state: "connected", account: "demo", plan: "hobby" });
  expect(JSON.stringify(accounts)).not.toContain("private");
});
it("requires site-specific consent and only sends static assets", async () => {
  const fetch = setup("NETLIFY", { NETLIFY_AUTH_TOKEN: "private", NETLIFY_SITE_ID: "site" });
  const source = (await upload(req({}, zip))).headers.get("x-launchpad-source")!;
  const fields = { source, launch: "netlify", confirm: "publish-reviewed-files", target: "site" };
  for (const wrong of [{ confirm: "" }, { target: "other" }])
    expect(await (await upload(req({ ...fields, ...wrong }, zip))).json()).toEqual({ state: "blocked" });
  expect(fetch).not.toHaveBeenCalled();
  let sent: string[] = [];
  fetch.mockImplementationOnce(async (_, init) => {
    sent = Object.keys(unzipSync(init.body));
    return Response.json({ id: "release", site_id: "site" });
  });
  expect(await (await upload(req(fields, zip))).json()).toEqual({ state: "building", id: "release" });
  expect(sent).toEqual(["index.html"]);
  expect(fetch.mock.calls[0][1].body.every((byte: number) => byte === 0)).toBe(true);
});
it("monitors Vercel events without forwarding log lines or client credentials", async () => {
  const fetch = setup("VERCEL", { VERCEL_TOKEN: "private" });
  fetch
    .mockResolvedValueOnce(Response.json({ id: "dpl_abc", readyState: "BUILDING" }))
    .mockResolvedValueOnce(
      Response.json([
        { text: "Installing dependencies TOKEN=private" },
        { payload: { text: "Cannot find module private" } },
      ]),
    );
  expect(await (await launch(req({ id: "dpl_abc", dashboard: "1" }))).json()).toEqual({
    state: "building",
    phase: "BUILDING",
    logs: ["install", "error-module"],
  });
});
it("only cancels an approved scoped job", async () => {
  const fetch = setup("VERCEL", { VERCEL_TOKEN: "private", VERCEL_PROJECT_ID: "prj_test" });
  const fields = { action: "cancel", id: "dpl_abc" };
  await launch(req(fields));
  expect(fetch).not.toHaveBeenCalled();
  const ok = { ...fields, confirm: "cancel-dpl_abc" };
  fetch.mockResolvedValueOnce(Response.json({ id: "dpl_abc", projectId: "other" }));
  await launch(req(ok));
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch
    .mockResolvedValueOnce(Response.json({ id: "dpl_abc", projectId: "prj_test" }))
    .mockResolvedValueOnce(Response.json({}));
  expect(await (await launch(req(ok))).json()).toEqual({ state: "requested" });
  expect(fetch.mock.calls[2][1].method).toBe("PATCH");
});
it("only restores a verified deploy on the configured Netlify site", async () => {
  const fetch = setup("NETLIFY", { NETLIFY_AUTH_TOKEN: "private", NETLIFY_SITE_ID: "site" });
  const fields = { provider: "netlify", id: "abc", action: "rollback", confirm: "rollback-abc" };
  fetch.mockResolvedValueOnce(Response.json({ id: "abc", site_id: "other", state: "ready" }));
  expect(await (await launch(req(fields))).json()).toEqual({ state: "blocked" });
  fetch
    .mockResolvedValueOnce(Response.json({ id: "abc", site_id: "site", state: "ready" }))
    .mockResolvedValueOnce(Response.json({}));
  expect(await (await launch(req(fields))).json()).toEqual({ state: "requested" });
  expect(String(fetch.mock.calls[2][0])).toMatch(/sites\/site\/deploys\/abc\/restore$/);
});
it("deploys the exact GitHub commit to Railway and checks the service before exposing the URL", async () => {
  const fetch = setup("RAILWAY", {
    RAILWAY_API_TOKEN: "private",
    RAILWAY_SERVICE_ID: "service",
    RAILWAY_ENVIRONMENT_ID: "env",
  });
  const sha = "a".repeat(40),
    github = "example/shop";
  function archive() {
    fetch
      .mockResolvedValueOnce(new Response(sha))
      .mockResolvedValueOnce(Response.redirect("https://codeload.github.com/example/shop/zip/" + sha))
      .mockResolvedValueOnce(new Response(new Uint8Array(zip)));
  }
  archive();
  const source = (await upload(req({ github }))).headers.get("x-launchpad-source")!;
  archive();
  fetch
    .mockResolvedValueOnce(
      Response.json({ data: { serviceInstance: { source: { repo: github }, rootDirectory: "/" } } }),
    )
    .mockResolvedValueOnce(Response.json({ data: { serviceInstanceDeployV2: "release" } }));
  const response = await upload(
    req({ github, source, launch: "railway", confirm: "publish-reviewed-files", target: "service.env" }),
  );
  expect(await response.json()).toEqual({ state: "building", id: "release" });
  expect(JSON.parse(fetch.mock.calls[7][1].body).variables.commitSha).toBe(sha);
  fetch
    .mockResolvedValueOnce(
      Response.json({
        data: {
          deployment: {
            id: "release",
            serviceId: "service",
            environmentId: "env",
            status: "SUCCESS",
            staticUrl: "test.up.railway.app",
          },
        },
      }),
    )
    .mockResolvedValueOnce(Response.json({ data: { buildLogs: [] } }))
    .mockResolvedValueOnce(new Response("ok"));
  expect(await (await launch(req({ id: "release", provider: "railway" }))).json()).toEqual({
    state: "verified",
    url: "https://test.up.railway.app",
  });
  expect(fetch.mock.calls.at(-1)![1].headers).toBeUndefined();
});
it("requires Render rollback confirmation and scopes it to the configured service", async () => {
  const fetch = setup("RENDER", { RENDER_API_KEY: "private", RENDER_SERVICE_ID: "srv-test" });
  const fields = { action: "rollback", id: "dep-test" };
  expect((await deploy(req(fields))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
  fetch
    .mockResolvedValueOnce(Response.json({ id: "dep-test", status: "deactivated" }))
    .mockResolvedValueOnce(Response.json({}));
  expect(await (await deploy(req({ ...fields, confirm: "rollback-dep-test" }))).json()).toEqual({
    state: "requested",
  });
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ deployId: "dep-test" });
});
it("rejects empty homepages and lookalike domains", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(""));
  vi.stubGlobal("fetch", fetch);
  for (const url of ["https://app.netlify.app", "https://app.up.railway.app.evil.com"])
    expect(await reachable(url, new AbortController().signal)).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("only allows a known failure category to reach the optional AI", async () => {
  const fetch = setup("AI", { OPENAI_API_KEY: "mock" });
  expect((await chat(req({ failure: "secret", language: "0" }))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(
    Response.json({ choices: [{ finish_reason: "stop", message: { content: "Check your packages." } }] }),
  );
  expect((await chat(req({ failure: "module", language: "1" }))).status).toBe(200);
  expect(JSON.parse(fetch.mock.calls[0][1].body).messages[1].content).toContain('"category":"module"');
});
