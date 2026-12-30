import { expect, test, vi, afterEach } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { validateZip } from "../lib/zip";
import { makeTurn, respond, topicFor } from "../lib/chat";
import { rankFixes } from "../lib/rank";

afterEach(()=>vi.unstubAllGlobals());

async function demo() {
  const zip=zipSync({"package.json":strToU8('{"name":"shop","engines":{"node":"24"}}'),
    ".nvmrc":strToU8("20"),".env":strToU8("SECRET=hidden-demo-value"),
    "server.js":strToU8("server.listen(3000, 'localhost')")});
  return (await validateZip(Buffer.from(zip),new AbortController().signal)).project;
}

test("recognizes topics across languages and discards the question",()=>{
  expect(topicFor("Which database should I use?")).toBe("db");
  expect(topicFor("पहले क्या ठीक करूँ?")).toBe("first");
  expect(topicFor("app live kaise karun?")).toBe("live");
  expect(topicFor("kitna kharcha aayega?")).toBe("cost");
  expect(topicFor("what about the meaning of life?")).toBe("help");
  expect(makeTurn(topicFor("password hidden-demo-value"),new Set(),5)).toEqual({topic:"env"});
});

test("answer from the scan in each language without a network call",async()=>{
  const project=await demo();
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  for(const lang of [0,1,2] as const){
    expect(respond(project,{topic:"port"},lang)).toContain("process.env.PORT");
    expect(respond(project,{topic:"node"},lang)).toContain("node -v");
    expect(respond(project,{topic:"env"},lang)).not.toContain("hidden-demo-value");
  }
  expect(respond(project,{topic:"db"},0)).toContain("couldn’t identify");
  expect(respond(project,{topic:"live"},0)).toContain("can’t publish");
  expect(respond(project,{topic:"cost"},0)).toContain("don’t know");
  expect(fetch).not.toHaveBeenCalled();
});

test("next skips reviewed rows without changing their state",()=>{
  const done=new Set([0,2]);
  const first=makeTurn("first",done,4);
  expect(first.index).toBe(1);
  expect(makeTurn("next",done,4,first).index).toBe(3);
  expect([...done]).toEqual([0,2]);
});

test("optional ranking sends fixed categories only and rejects invented answers",async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({recommended:["port"]}))
    .mockResolvedValueOnce(Response.json({recommended:["publish"]}));
  vi.stubGlobal("fetch",fetch);
  const fixes=[{id:"port" as const,file:"private.js",before:"hidden",after:"hidden"}];
  expect(await rankFixes(fixes)).toEqual(["port"]);
  expect(fetch.mock.calls[0]).toEqual(["/api/recommend",{method:"POST",headers:{"x-launchpad-options":"port"}}]);
  await expect(rankFixes(fixes)).rejects.toThrow();
});

test("pre-upload chat explains preparation and never invents findings",()=>{
  expect(topicFor("How do I upload?")).toBe("zip");
  expect(topicFor("GitHub कैसे इस्तेमाल करूँ?")).toBe("github");
  expect(topicFor("Is this safe?")).toBe("privacy");
  for (const lang of [0,1,2] as const) {
    expect(respond(undefined,{topic:"zip"},lang)).toContain("package.json");
    expect(respond(undefined,{topic:"privacy"},lang)).toContain(".env");
    expect(respond(undefined,{topic:"github"},lang)).toContain("GitHub");
  }
  for (const topic of ["first","fix","db","port"] as const)
    expect(respond(undefined,{topic},0)).toContain("I need a project");
});
