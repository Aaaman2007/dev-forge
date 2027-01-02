import {afterEach,test,expect,vi} from "vitest";
import {POST} from "../app/api/hosting/destinations/route";
import {POST as start,GET as finish} from "../app/api/netlify/route";
import {instance,siteId,configured} from "../lib/hosting";
import {renderConfig} from "../lib/render";
import {withSession,sessionBinding} from "../lib/vercel-session";

const origin="http://127.0.0.1:3000",local={host:"127.0.0.1:3000",origin,"sec-fetch-site":"same-origin"};
const token="fixture-only-private-token";
function req(host:string,action:string,data:object={},cookie=""){
  const body=JSON.stringify(data);
  return new Request(origin,{method:"POST",headers:{...local,cookie,"content-type":"application/json","content-length":String(body.length),
    "x-launchpad-provider":host,"x-launchpad-action":action},body});
}
const cookie=(res:Response)=>res.headers.getSetCookie()[0].split(";")[0];
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const edges=(node:object)=>({edges:[{node}]});
const project={name:"Demo",services:edges({name:"api",id:"srv1"}),environments:edges({name:"prod",id:"env1"})};
test.each(["netlify","railway","render"] as const)("discover and bind %s without writing provider resources",async host=>{
  const data=host==="railway"?{data:{projects:edges(project)}}:host==="render"?[{service:{type:"web_service",name:"site",id:"srv-abc123"}}]:[{name:"web",id:"site1"}];
  const fetcher=vi.fn(async()=>Response.json(data));
  vi.stubGlobal("fetch",fetcher);
  const scan=await POST(req(host,"list",{token}));
  const result=await scan.json();
  expect(result.choices).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain(token);
  const pick=cookie(scan);
  const body={index:0,ticket:result.ticket};
  expect((await POST(req(host,"select",body))).status).toBe(409);
  expect((await POST(req(host,"select",{...body,ticket:"different-tab"},pick))).status).toBe(409);
  const session=cookie(await POST(req(host,"select",body,pick)));
  expect((await POST(req(host,"select",body,pick))).status).toBe(409);
  expect(session).not.toContain(token);
  const saved=req(host,"disconnect",{},session);
  withSession(saved,()=>{
    expect(configured(host)).toBe(true);
    if(host==="railway")expect(instance()).toEqual({serviceId:"srv1",environmentId:"env1"});
    if(host==="render")expect(renderConfig()?.id).toBe("srv-abc123");
    if(host==="netlify")expect(siteId()).toBe("site1");
  });
  expect(sessionBinding(host)).toBe("");
  await POST(saved);
  expect(withSession(saved,()=>sessionBinding(host))).toBe("");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
test("invalid credentials and cross-origin requests never expose provider output",async()=>{
  const mock=vi.fn(async()=>Response.json({error:token},{status:401}));
  vi.stubGlobal("fetch",mock);
  const request=req("render","list",{token});
  request.headers.set("origin","https://example.org");
  expect((await POST(request)).status).toBe(403);
  expect(mock).not.toHaveBeenCalled();
  const res=await POST(req("render","list",{token}));
  expect(res.status).toBe(422);
  expect(await res.text()).not.toContain(token);
});
test("Netlify OAuth binds state to browser and requires a separate site choice",async()=>{
  vi.stubEnv("NETLIFY_CLIENT_ID","fixture");vi.stubEnv("NETLIFY_CLIENT_SECRET",token);
  vi.stubEnv("NETLIFY_REDIRECT_URI",origin+"/api/netlify");
  const res=await start(req("netlify","connect"));
  const url=new URL((await res.json()).url);
  expect(url.origin).toBe("https://app.netlify.com");
  expect(url.href).not.toContain(token);
  const cb=origin+"/api/netlify?code=test&state="+url.searchParams.get("state");
  const mock=vi.fn(async()=>Response.json({access_token:token}));
  vi.stubGlobal("fetch",mock);
  expect((await finish(new Request(cb,{headers:local}))).status).toBe(400);
  const callback=new Request(cb,{headers:{...local,cookie:cookie(res)}});
  const result=await finish(callback);
  const sid=result.headers.getSetCookie().find(c=>c.startsWith("lp_netlify="))!;
  expect(result.status).toBe(303);
  withSession(req("netlify","list",{},sid),()=>{
    expect(sessionBinding("netlify")).toBeTruthy();
    expect(siteId()).toBeUndefined();
  });
  expect((await finish(callback)).status).toBe(400);
  expect(mock).toHaveBeenCalledTimes(1);
});
