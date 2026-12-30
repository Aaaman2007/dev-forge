import { afterEach, expect, test, vi } from "vitest";
import { strToU8, zipSync, unzipSync, strFromU8 } from "fflate";
import { POST } from "../app/api/upload/route";
import { archiveRequest, repositoryId } from "../lib/repository";
import { uploadLimit } from "../lib/limits";

afterEach(() => vi.unstubAllGlobals());
function check(id="demo/shop", headers:Record<string,string>={}) {
  return POST(new Request("http://localhost/api/upload", archiveRequest(id,headers)));
}
const cdn = "https://codeload.github.com/demo/shop/legacy.zip/refs/heads/main";
function stub() {
  const fetch = vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
function project(version="20") {
  return new Response(new Uint8Array(zipSync({
    "demo-shop-123/package.json":strToU8('{"name":"shop","engines":{"node":"24"}}'),
    "demo-shop-123/.nvmrc":strToU8(version),
  })));
}

test("accepts only public repository page syntax", async () => {
  const fetch=stub();
  expect(repositoryId(" https://github.com/demo/shop.git/ ")).toBe("demo/shop");
  for (const link of ["https://github.com.evil/demo/shop","https://key@github.com/demo/shop","https://github.com/demo/shop?token=123","https://github.com/demo/shop/tree/main","http://localhost/demo/shop"])
    expect(repositoryId(link)).toBeUndefined();
  for (const id of ["../shop","demo/..","demo/shop?token=1","demo/shop/extra","demo%2fshop","demo/shop#abc"])
    expect((await check(id)).status).toBe(400);
  expect((await check(undefined,{"sec-fetch-site":"cross-site"})).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});

test("import, re-fetch and approve only the same snapshot", async () => {
  const fetch = stub();
  for (const version of ["20","22","20"])
    fetch.mockResolvedValueOnce(Response.redirect(cdn)).mockResolvedValueOnce(project(version));
  const result = await check();
  expect(result.status).toBe(200);
  expect((await result.json()).project.status).toBe("found");
  expect(fetch.mock.calls[0][0]).toBe("https://api.github.com/repos/demo/shop/zipball");
  expect(fetch.mock.calls[1][0]).toBe(cdn);
  const headers={"x-launchpad-source":result.headers.get("x-launchpad-source")!, "x-launchpad-approve":"version"};
  expect((await check(undefined,headers)).status).toBe(409);
  const fixed=await check(undefined,headers);
  expect(fixed.status).toBe(200);
  expect(strFromU8(unzipSync(new Uint8Array(await fixed.arrayBuffer()))["demo-shop-123/.nvmrc"]).trim()).toBe("24");
  for (const [,options] of fetch.mock.calls) {
    expect(options.redirect).toBe("manual");
    expect(options.headers).not.toHaveProperty("Authorization");
  }
});

test("rejects unexpected redirects and upstream failures", async () => {
  const fetch=stub();
  for (const url of ["https://evil.example/demo/shop/file","https://codeload.github.com/other/shop/file","http://codeload.github.com/demo/shop/file"]) {
    fetch.mockResolvedValueOnce(Response.redirect(url));
    expect((await check()).status).toBe(502);
  }
  expect(fetch).toHaveBeenCalledTimes(3);
  for (const [status,code] of [[404,"repoMissing"],[429,"repoLimit"],[500,"repoUnavailable"]] as const) {
    fetch.mockResolvedValueOnce(new Response("internal data",{status}));
    expect((await (await check()).json()).code).toBe(code);
  }
  fetch.mockResolvedValueOnce(Response.redirect(cdn)).mockResolvedValueOnce(Response.redirect("https://evil.example"));
  expect((await check()).status).toBe(502);
});

test("the same size and path checks apply to downloads", async () => {
  const fetch=stub();
  for (const response of [new Response("x",{headers:{"content-length":String(uploadLimit+1)}}),new Response(new Uint8Array(uploadLimit+1))]) {
    fetch.mockResolvedValueOnce(Response.redirect(cdn)).mockResolvedValueOnce(response);
    expect((await check()).status).toBe(413);
  }
  fetch.mockResolvedValueOnce(Response.redirect(cdn)).mockResolvedValueOnce(new Response(new Uint8Array(zipSync({"../bad":strToU8("x")}))));
  expect((await check()).status).toBe(400);
});
