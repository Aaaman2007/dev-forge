import {expect,test,vi,afterEach} from "vitest";
import {zipSync,strToU8,unzipSync,strFromU8} from "fflate";
import {POST as upload} from "../app/api/upload/route";
import {POST as status} from "../app/api/launch/route";
import {reachable} from "../lib/publish";

const origin={origin:"http://localhost:3000",host:"localhost:3000","sec-fetch-site":"same-origin"};
function zip(files:Record<string,string>){
  return zipSync(Object.fromEntries(Object.entries(files).map(([name,text])=>["demo/"+name,strToU8(text)])));
}
const server='const http=require("node:http"); const server=http.createServer();server.listen(process.env.PORT);';
const clean=zip({"server.js":server,"package.json":'{"scripts":{"start":"node server.js"}}',".env":"TOKEN=hidden","node_modules/lib/index.js":"hidden",".npmrc":"hidden"});
function send(data:Uint8Array,headers:Record<string,string>={}){
  return upload(new Request("http://localhost:3000/api/upload",{method:"POST",headers:{...origin,"content-type":"application/zip",...headers},body:new Uint8Array(data)}));
}
async function scan(data:Uint8Array){
  const response=await send(data);
  return {project:(await response.json()).project,source:response.headers.get("x-launchpad-source")!};
}
function launch(data:Uint8Array,source:string,mode="simulate",approval=""){
  return send(data,{"x-launchpad-launch":mode,"x-launchpad-source":source,"x-launchpad-confirm":approval});
}
function enable(){
  vi.stubEnv("LAUNCHPAD_VERCEL","1");
  vi.stubEnv("VERCEL_TOKEN","mock");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
test("simulate checks the exact input without calling hosting or returning a URL",async()=>{
  const fetch=enable();
  const {source}=await scan(clean);
  expect(await (await launch(clean,source)).json()).toEqual({state:"simulated",count:"2"});
  expect((await launch(clean,"stale")).status).toBe(409);
  expect(await (await launch(clean,source,"vercel")).json()).toEqual({state:"blocked"});
  expect(fetch).not.toHaveBeenCalled();
});
test("regenerate a missing manifest only after approval and deploy the resulting copy",async()=>{
  const fetch=enable();
  const data=zip({"server.js":server});
  const {project,source}=await scan(data);
  expect(project.fixes[0].id).toBe("manifest");
  expect(await (await launch(data,source)).json()).toEqual({state:"blocked"});
  const response=await send(data,{"x-launchpad-source":source,"x-launchpad-approve":"manifest"});
  const copy=new Uint8Array(await response.arrayBuffer());
  expect(unzipSync(data)["demo/package.json"]).toBeUndefined();
  expect(strFromU8(unzipSync(copy)["demo/package.json"])).toContain("node server.js");
  const checked=await scan(copy);
  expect(checked.project.issues).toEqual([]);
  fetch.mockResolvedValueOnce(Response.json({id:"dpl_demo"}));
  expect(await (await launch(copy,checked.source,"vercel","publish-reviewed-files")).json()).toEqual({state:"building",id:"dpl_demo"});
  const sent=JSON.parse(fetch.mock.calls[0][1].body);
  const pkg=sent.files.find((f:{file:string})=>f.file==="package.json");
  expect(Buffer.from(pkg.data,"base64").toString()).toContain("node server.js");
});
test("undeclared packages and missing local imports block launch",async()=>{
  const data=zip({"server.js":'require("missing-lib");require("./missing");require("fs");'+server,
    "package.json":'{"scripts":{"start":"node server.js"}}'});
  const {project,source}=await scan(data);
  expect(project.issues).toEqual([{code:"dependencyMissing",priority:"fix"},{code:"importMissing",priority:"fix"}]);
  expect(await (await launch(data,source)).json()).toEqual({state:"blocked"});
});
test("private files never cross the hosting boundary and no host key goes to a live page",async()=>{
  const fetch=enable();
  const {source}=await scan(clean);
  fetch.mockResolvedValueOnce(Response.json({id:"dpl_demo"}))
    .mockResolvedValueOnce(Response.json({id:"dpl_demo",readyState:"READY",url:"demo-test.vercel.app"}))
    .mockResolvedValueOnce(new Response("page"));
  await launch(clean,source,"vercel","publish-reviewed-files");
  expect(fetch.mock.calls[0][1].body).not.toMatch(/hidden|node_modules|\.env|\.npmrc/);
  const r=await status(new Request("http://localhost:3000/api/launch",{method:"POST",headers:{...origin,"x-launchpad-id":"dpl_demo"}}));
  expect(await r.json()).toEqual({state:"verified",url:"https://demo-test.vercel.app"});
  expect(fetch.mock.calls[2][1].headers).toBeUndefined();
});
test("redirects, errors and lookalike hosts cannot be presented as live",async()=>{
  const fetch=enable().mockResolvedValueOnce(Response.redirect("https://example.com")).mockResolvedValueOnce(new Response("",{status:503}));
  for (const url of ["https://test.vercel.app.fake","https://example.vercel.app","https://test.onrender.com"])
    expect(await reachable(url,new AbortController().signal)).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
});
test("a missing entry path can be redirected to one known entry after approval",async()=>{
  const original=zip({"app.js":server,"package.json":'{"scripts":{"start":"node index.js"}}'});
  const {project,source}=await scan(original);
  expect(project.fixes[0]).toMatchObject({id:"start",before:'scripts.start = "node index.js"',after:'scripts.start = "node app.js"'});
  const edited=await send(original,{"x-launchpad-source":source,"x-launchpad-approve":"start"});
  expect((await scan(new Uint8Array(await edited.arrayBuffer()))).project.issues).toEqual([]);
});
test("failed deployments expose only a recognized diagnosis",async()=>{
  enable().mockResolvedValueOnce(Response.json({id:"dpl_demo",readyState:"ERROR",errorMessage:"hidden-value Cannot find module file"}));
  const r=await status(new Request("http://localhost:3000/api/launch",{method:"POST",headers:{...origin,"x-launchpad-id":"dpl_demo"}}));
  expect(await r.json()).toEqual({state:"failed",cause:"module"});
});

test("a second approval of the same release cannot issue another provider write within one minute",async()=>{
  enable();
  const mock=vi.fn(async()=>Response.json({id:"dpl_unique"}));
  vi.stubGlobal("fetch",mock);
  const bytes=zip({"index.js":server,"package.json":'{"scripts":{"start":"node index.js"}}'});
  const {source}=await scan(bytes);
  const states=await Promise.all([1,2].map(async()=> (await (await launch(bytes,source,"vercel","publish-reviewed-files")).json()).state));
  expect(states.sort()).toEqual(["building","duplicate"]);
  expect(mock).toHaveBeenCalledTimes(1);
});

test("multiple apps are isolated from siblings and ambiguous paths cannot be selected",async()=>{
  const bytes=zip({"frontend/package.json":'{"scripts":{"start":"node server.js"}}',"frontend/server.js":server,
    "api/app.py":"from flask import Flask\napp = Flask(__name__)","api/requirements.txt":"Flask","README.md":"outside"});
  const {project,source}=await scan(bytes);
  expect(project.folders).toEqual(["demo/api","demo/frontend"]);
  const select=(folder:string,digest=source)=>send(bytes,{"x-launchpad-source":digest,"x-launchpad-folder":folder});
  for(const bad of ["../","-1","2","0.0"])expect((await select(bad)).status).toBe(409);
  expect((await select("1","stale")).status).toBe(409);
  const app=new Uint8Array(await (await select("0")).arrayBuffer());
  expect(Object.keys(unzipSync(app)).sort()).toEqual(["app.py","requirements.txt"]);
  expect((await scan(app)).project.python.framework).toBe("Flask");
  const web=new Uint8Array(await (await select("1")).arrayBuffer());
  expect(Object.keys(unzipSync(web)).sort()).toEqual(["package.json","server.js"]);
});

test("one-time private import keeps the read token off codeload and rejects cross-site requests",async()=>{
  const credential="github_pat_"+"x".repeat(50);
  const request=(site="same-origin")=>new Request(origin.origin+"/api/upload",{method:"POST",body:credential,
    headers:{...origin,"sec-fetch-site":site,"x-launchpad-private-import":"read","x-launchpad-github":"demo/app",
      "content-length":String(credential.length),"content-type":"application/octet-stream"}});
  const fetcher=vi.fn(async(url:string,init:RequestInit)=>{
    const headers=new Headers(init.headers);
    if(url.startsWith("https://api.github.com/")){
      expect(headers.get("Authorization")).toBe("Bearer "+credential);
      return new Response(null,{status:302,headers:{location:"https://codeload.github.com/demo/app/zip/refs/heads/main"}});
    }
    expect(headers.has("Authorization")).toBe(false);
    return new Response(new Uint8Array(clean));
  });
  vi.stubGlobal("fetch",fetcher);
  expect((await upload(request("cross-site"))).status).toBe(403);
  const result=await upload(request());
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(clean);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test("Node SQLite requires a persistent target and never sends a release to Vercel",async()=>{
  enable();
  const mock=vi.fn();vi.stubGlobal("fetch",mock);
  const bytes=zip({"package.json":'{"scripts":{"start":"node app.js"},"dependencies":{"sqlite3":"*"}}',"app.js":"require('sqlite3');"+server});
  const {project,source}=await scan(bytes);
  expect(project.databases[0].value).toBe("SQLite");
  expect((await (await launch(bytes,source,"vercel","publish-reviewed-files")).json()).state).toBe("blocked");
  expect(mock).not.toHaveBeenCalled();
});
test("recognizes NestJS and managed storage clients",async()=>{
  const {project}=await scan(zip({"package.json":JSON.stringify({scripts:{start:"node server.js"},dependencies:{
    "@nestjs/core":"*","@supabase/supabase-js":"*","firebase":"*","@neondatabase/serverless":"*","redis":"*"
  }}),"server.js":server}));
  expect(project.profile.frameworks).toContain("NestJS");
  expect(project.profile.databases).toEqual(expect.arrayContaining(["Supabase","Firebase","Neon","Redis"]));
});
