import {it,expect,vi,afterEach} from "vitest";
import {zipSync,strToU8,unzipSync,strFromU8} from "fflate";
import {POST} from "../app/api/upload/route";
import {plan} from "../lib/browser-check";
import {recovery} from "../lib/recovery";
import {smoke} from "../lib/publish";

function fixture(override:object={},direct=true){
  const lock={lockfileVersion:3,packages:{"":{name:"demo",dependencies:direct?{express:"^4.0.0"}:{}},
    "node_modules/express":{version:"4.21.0",integrity:"sha512-"+"a".repeat(86)+"==",resolved:"https://registry.npmjs.org/express/-/express-4.21.0.tgz",...override}}};
  return zipSync({"package.json":strToU8('{"name":"demo"}'),"package-lock.json":strToU8(JSON.stringify(lock)),
    "app.js":strToU8('const app=require("express")();app.listen(process.env.PORT)')});
}
function send(body:Uint8Array,h:Record<string,string>={}){
  return POST(new Request("http://localhost/api/upload",{method:"POST",body:new Uint8Array(body),headers:{"content-type":"application/zip",...h}}));
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("combines a locked dependency with a start repair on the approved copy only",async()=>{
  const original=fixture();
  const r=await send(original);
  const {project}=await r.json();
  expect(project.fixes.map((f:{id:string})=>f.id)).toContain("dependencies");
  expect(recovery("module",["start","dependencies"])).toEqual(["dependencies"]);
  const copy=await send(original,{"x-launchpad-approve":"start,dependencies","x-launchpad-source":r.headers.get("x-launchpad-source")!});
  const data=new Uint8Array(await copy.arrayBuffer());
  expect(JSON.parse(strFromU8(unzipSync(data)["package.json"]))).toEqual({name:"demo",dependencies:{express:"^4.0.0"},scripts:{start:"node app.js"}});
  expect((await (await send(data)).json()).project.issues).toEqual([]);
  expect(strFromU8(unzipSync(original)["package.json"])).toBe('{"name":"demo"}');
});
it("rejects transitive, incompatible or untrusted lock entries",async()=>{
  for(const input of [fixture({},false),fixture({resolved:"https://example.com/file"}),fixture({version:"5.0.0"}),fixture({hasInstallScript:true})]){
    const r=await send(input);
    expect((await r.json()).project.fixes.map((f:{id:string})=>f.id)).not.toContain("dependencies");
  }
});
it("rejects arbitrary browser code and cross-site steps",()=>{
  for(const action of [{action:"eval"},{action:"open",path:"//example.org"},{action:"api",path:"/../private",text:"ok"}])
    expect(()=>plan(JSON.stringify([action]))).toThrow();
});
it("blocks release verification when a configured database readiness endpoint fails",async()=>{
  vi.stubEnv("LAUNCHPAD_CHECKS",'[{"path":"/health/database","expected":"connected"}]');
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(new Response("page")).mockResolvedValueOnce(new Response("offline",{status:503})));
  expect((await smoke("https://test.vercel.app",new AbortController().signal)).ok).toBe(false);
});

import {begin,callback,withSession,credentials} from "../lib/vercel-session";
import {bandwidth,railwayUsage,renderUsage} from "../lib/usage";
import {createHash} from "node:crypto";
it("isolates Railway OAuth and verifies the proof key, issuer and one-use login",async()=>{
  const origin="http://127.0.0.1:3000",uri=origin+"/api/railway";
  vi.stubEnv("RAILWAY_CLIENT_ID","client");vi.stubEnv("RAILWAY_CLIENT_SECRET","fake");vi.stubEnv("RAILWAY_REDIRECT_URI",uri);
  const headers={host:"127.0.0.1:3000",origin,"sec-fetch-site":"same-origin"};
  const start=begin(new Request(uri,{headers}),"railway");
  const url=new URL((await start.json()).url);
  expect(url.hostname).toBe("backboard.railway.com");
  const cookie=start.headers.get("set-cookie")!.split(";")[0];
  const req=new Request(uri+"?code=sample&iss=https://backboard.railway.com&state="+url.searchParams.get("state"),{headers:{...headers,cookie}});
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({access_token:"token"}));
  vi.stubGlobal("fetch",fetch);
  const result=await callback(req,"railway");
  expect(result.status).toBe(303);
  const verifier=fetch.mock.calls[0][1].body.get("code_verifier");
  expect(createHash("sha256").update(verifier).digest("base64url")).toBe(url.searchParams.get("code_challenge"));
  const session=result.headers.getSetCookie().find(c=>c.startsWith("lp_railway="))!.split(";")[0];
  withSession(new Request(uri,{headers:{...headers,cookie:session}}),()=>{
    expect(credentials("railway")?.token).toBe("token");
    expect(credentials("vercel")).toBeUndefined();
  });
  expect((await callback(req,"railway")).status).toBe(400);
});
it("keeps measured usage separate from money and rejects bad samples",()=>{
  expect(bandwidth({used:"123",included:456})).toEqual({"Bandwidth used (bytes)":123,"Included (bytes)":456});
  expect(railwayUsage([{measurement:"CPU_USAGE",value:20}])).toEqual({CPU_USAGE:20});
  expect(renderUsage([{unit:"bytes",values:[{timestamp:"2026-01-01",value:123}]}])).toEqual({"Latest bandwidth sample (bytes)":123});
  expect(()=>bandwidth({used:-1})).toThrow();
  expect(()=>railwayUsage([])).toThrow();
});
