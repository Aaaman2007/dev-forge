import {it,expect,vi,afterEach} from "vitest";
import {POST} from "../app/api/vercel/local/route";
import {begin,withSession,credentials,vercelProject} from "../lib/vercel-session";
const origin="http://127.0.0.1:3000";
const token="test-only-local-credential";
function request(extra:Record<string,string>={}){
  return new Request(origin+"/api/vercel/local",{method:"POST",headers:{
    origin,host:"127.0.0.1:3000","sec-fetch-site":"same-origin","content-type":"application/octet-stream",
    "content-length":String(token.length),...extra},body:token});
}
const team={id:"team_example",slug:"test-team"};
function mock(plan="hobby"){
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({teams:[team]}))
    .mockResolvedValueOnce(Response.json({...team,billing:{plan}}));
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("rejects external requests and oversized input before contacting Vercel",async()=>{
  const fetch=mock();
  const cases:Record<string,string>[]=[{origin:"https://example.org"},{"content-length":"9999"},{"sec-fetch-site":"cross-site"}];
  for(const headers of cases){
    expect((await POST(request(headers))).ok).toBe(false);
  }
  expect(fetch).not.toHaveBeenCalled();
});
it("rejects invalid tokens and ambiguous teams",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(new Response(token,{status:401}))
    .mockResolvedValueOnce(Response.json({teams:[team,{id:"team_two",slug:"other"}]})));
  expect(await (await POST(request())).json()).toEqual({reason:"invalid"});
  expect(await (await POST(request())).json()).toEqual({reason:"team"});
});
it("never authorizes a paid plan or an unrelated project",async()=>{
  mock("pro");
  expect(await (await POST(request())).json()).toEqual({reason:"plan"});
  mock().mockResolvedValueOnce(Response.json({id:"prj_one",name:"demo",accountId:"team_other"}));
  expect(await (await POST(request({"x-launchpad-project":"demo"}))).json()).toEqual({reason:"project"});
});
it("scopes credentials to the user session and forgets them on disconnect",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","0");vi.stubEnv("VERCEL_PROJECT_ID","prj_other");
  const fetch=mock().mockResolvedValueOnce(Response.json({id:"prj_demo",name:"demo",accountId:team.id}));
  const r=await POST(request({"x-launchpad-team":"test-team","x-launchpad-project":"demo"}));
  expect(await r.json()).toEqual({ok:true});
  const cookie=r.headers.get("set-cookie")!;
  expect(cookie).toContain("HttpOnly");expect(cookie).not.toContain(token);
  const req=request({cookie:cookie.split(";")[0],"x-launchpad-action":"disconnect"});
  expect(fetch.mock.calls.every(([,init])=>init.method==="GET" && init.redirect==="error")).toBe(true);
  withSession(req,()=>{
    expect(credentials()?.team).toBe(team.id);
    expect(vercelProject()).toBe("prj_demo");
  });
  withSession(request(),()=>expect(credentials()).toBeUndefined());
  begin(req);
  withSession(req,()=>expect(credentials()).toBeUndefined());
});
it("does not silently inherit an existing project for a new target",async()=>{
  vi.stubEnv("VERCEL_PROJECT_ID","prj_default");
  mock();
  const res=await POST(request());
  const cookie=res.headers.get("set-cookie")!.split(";")[0];
  withSession(request({cookie}),()=>expect(vercelProject()).toBeUndefined());
});
