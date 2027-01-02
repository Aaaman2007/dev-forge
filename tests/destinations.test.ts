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
const project={name:"Demo",environments:edges({name:"prod",id:"env1",serviceInstances:edges({serviceName:"api",serviceId:"srv1"})})};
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

test("Railway lists only actual service instances and respects dashboard link filters",async()=>{
  const id="00000000-0000-4000-8000-000000000001";
  const serviceId=id.slice(0,-1)+"2",env=id.slice(0,-1)+"3";
  const link="https://railway.com/project/"+id+"/service/"+serviceId+"?environmentId="+env;
  const api={serviceId,serviceName:"api"};
  const sample={id,name:"Demo",environments:{edges:[
    {node:{id:env,name:"prod",serviceInstances:{edges:[{node:api},{node:api}]}}},
    {node:{id:"dev",name:"dev",serviceInstances:edges({serviceId:"worker",serviceName:"jobs"})}},
    {node:{id:"empty",name:"empty",serviceInstances:{edges:[]}}}
  ]}};
  const mock=vi.fn(async(_url:string,init:RequestInit)=>{
    const {query,variables}=JSON.parse(String(init.body));
    expect(query).toContain("serviceInstances");
    if(variables)expect(variables).toEqual({id});
    return Response.json({data:{project:sample,projects:edges(sample)}});
  });
  vi.stubGlobal("fetch",mock);
  const list=(project?:string)=>POST(req("railway","list",{token,project}));
  expect((await list(link.replace("railway.com","railway.com.example.org"))).status).toBe(400);
  expect((await list(link+"&environmentId="+env)).status).toBe(400);
  expect(mock).not.toHaveBeenCalled();
  expect((await (await list()).json()).choices).toEqual(["Demo / api / prod","Demo / jobs / dev"]);
  expect((await list(link.replace(env,id))).status).toBe(404);
  const result=await list(link);
  const {choices,ticket}=await result.json();
  expect(choices).toEqual(["Demo / api / prod"]);
  const picked=await POST(req("railway","select",{ticket,index:0},cookie(result)));
  const saved=req("railway","disconnect",{},cookie(picked));
  withSession(saved,()=>expect(instance()).toEqual({serviceId,environmentId:env}));
  await POST(saved);
});
