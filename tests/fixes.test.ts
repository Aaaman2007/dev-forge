import { expect, test, vi } from "vitest";
import { strToU8, zipSync, unzipSync, strFromU8 } from "fflate";
import { POST } from "../app/api/upload/route";
import { POST as recommend } from "../app/api/recommend/route";

function archive(extra: Record<string,string> = {}) {
  const files = {"package.json":'{"name":"shop","engines":{"node":"24"},"scripts":{"dev":"node app.js"}}',
    ".nvmrc":"20\n", "app.js": 'if (!process.env.SESSION_SECRET) throw Error("hidden-value");\nserver.listen(3000, "localhost");',
    ...extra};
  return zipSync({...Object.fromEntries(Object.entries(files).map(([name,text]) => ["shop/"+name,strToU8(text)])),
    "shop/assets/logo.bin":new Uint8Array([255,0,77])});
}

async function send(data: Uint8Array, ids?: string, source="") {
  const headers = new Headers({"content-type":"application/zip"});
  if (ids !== undefined) {
    headers.set("x-launchpad-approve",ids);
    headers.set("x-launchpad-source",source);
  }
  return POST(new Request("http://localhost/api/upload",{method:"POST",headers,body:new Uint8Array(data)}));
}

test("previews only safe snippets, applies all five choices and rechecks the copy", async () => {
  const data = archive();
  const before = data.slice();
  const preview = await send(data);
  const report = await preview.json();
  expect(JSON.stringify(report)).not.toContain("hidden-value");
  expect(report.project.fixes.map((f:{id:string})=>f.id)).toEqual(["start","version","port","host","example"]);
  const copy = await send(data,"start,version,port,host,example",preview.headers.get("x-launchpad-source")!);
  expect(copy.status).toBe(200);
  expect(copy.headers.get("x-launchpad-remaining")).toBe("0");
  const zip = new Uint8Array(await copy.arrayBuffer());
  const files = unzipSync(zip);
  expect(strFromU8(files["shop/.env.example"])).toBe("SESSION_SECRET=\n");
  expect(strFromU8(files["shop/app.js"])).toContain("hidden-value");
  expect(files["shop/assets/logo.bin"]).toEqual(new Uint8Array([255,0,77]));
  expect(JSON.parse(strFromU8(files["shop/package.json"])).scripts.start).toBe("node app.js");
  expect((await (await send(zip)).json()).project.issues).toEqual([]);
  expect(data).toEqual(before);
});

test("applies just one edit, preserving unapproved files and settings", async () => {
  const data = archive();
  const preview = await send(data);
  const response = await send(data,"port",preview.headers.get("x-launchpad-source")!);
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const original = unzipSync(data);
  expect(Object.keys(files)).toEqual(Object.keys(original));
  for (const name in files) if (name !== "shop/app.js") expect(files[name]).toEqual(original[name]);
  expect(strFromU8(files["shop/app.js"])).toContain('Number(process.env.PORT || 3000), "localhost"');
  expect(response.headers.get("x-launchpad-remaining")).toBe("4");
});

test("rejects changed inputs, unsupported edits, duplicate ids and invented paths", async () => {
  const data = archive();
  const source = (await send(data)).headers.get("x-launchpad-source")!;
  for (const selection of ["", "build","port,port","../../other","port,build"]) {
    expect((await send(data,selection,source)).status).toBe(409);
  }
  expect((await send(archive({"new":"file"}),"port",source)).status).toBe(409);
});

test("never overwrites existing example files or guesses between entry points", async () => {
  const res = await send(archive({"index.js":"", ".env.example":"OTHER=hidden-value"}));
  expect((await res.json()).project.fixes.map((f:{id:string})=>f.id)).toEqual(["version"]);
});

test("adds a Next.js build script without changing the start script", async () => {
  const data = archive({"package.json":'{"scripts":{"start":"next start"}}'});
  const res = await send(data);
  const copy = await send(data,"build",res.headers.get("x-launchpad-source")!);
  const files = unzipSync(new Uint8Array(await copy.arrayBuffer()));
  expect(JSON.parse(strFromU8(files["shop/package.json"])).scripts).toEqual({start:"next start",build:"next build"});
});

function ai(ids:string) {
  return recommend(new Request("http://localhost/api/recommend",{method:"POST",headers:{"x-launchpad-options":ids}}));
}

test("AI only receives known labels, rejects fabricated edits and stays off by default", async () => {
  const mock = vi.fn().mockImplementation(async () => Response.json({choices:[{
    message:{content:JSON.stringify({recommended:["port"]})},finish_reason:"stop"}]}));
  vi.stubGlobal("fetch",mock);
  try {
    vi.stubEnv("LAUNCHPAD_AI","0");
    expect((await ai("port")).status).toBe(503);
    vi.stubEnv("LAUNCHPAD_AI","1");
    vi.stubEnv("OPENAI_API_KEY","dummy");
    expect((await ai("port,hidden-value")).status).toBe(400);
    await send(archive());
    expect(mock).not.toHaveBeenCalled();
    expect(await (await ai("port,host")).json()).toEqual({recommended:["port"]});
    expect(JSON.parse(mock.mock.calls[0][1].body).messages[1].content).toBe('["host","port"]');
    expect((await ai("build")).status).toBe(502);
    mock.mockRejectedValueOnce(new Error("hidden-value"));
    expect(await (await ai("start")).text()).not.toContain("hidden-value");
  } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
});

test("manual review remains available without promising risky script overwrites", async () => {
  const data = archive({"package.json":'{"name":"demo","scripts":{"start":"next dev","build":"existing"}}'});
  const report = await (await send(data)).json();
  expect(report.project.fixes.map((item:{id:string}) => item.id)).not.toContain("start");
});

test("an invalid source and tampered ZIP cannot be approved", async () => {
  const data = archive({"app.js":"server.listen(3000); {"});
  const preview = await send(data);
  expect((await preview.json()).project.fixes).toEqual([]);
  expect((await send(data,"port",preview.headers.get("x-launchpad-source")!)).status).toBe(409);
  expect((await send(new Uint8Array([1,2,3]),"port","changed")).status).toBe(409);
});

test("unsupported archive paths never enter the copy stage", async () => {
  const data = archive({"../bad.js":"hidden-value"});
  expect((await send(data)).status).toBe(400);
});
