import {it,expect,vi,afterEach} from "vitest";
import {POST} from "../app/api/live/route";
import {demoHost} from "../lib/live";

async function check(host:string,origin="http://localhost:3000"){
  const r=await POST(new Request("http://localhost:3000/api/live",{method:"POST",headers:{
    origin,host:"localhost:3000","sec-fetch-site":"same-origin","x-launchpad-host":host
  }}));
  return r.json();
}
function setup(){
  vi.stubEnv("VERCEL_PROJECT_ID","prj_test");
  vi.stubEnv("VERCEL_TEAM_ID","team_test");
  vi.stubEnv("LAUNCHPAD_VERCEL","1");
  vi.stubEnv("VERCEL_TOKEN","private");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
const ready={id:"dpl_one",projectId:"prj_test",team:{id:"team_test"},alias:["shop.vercel.app"],readyState:"READY"};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("rejects paths, lookalikes, credentials, and nonlocal callers before fetch",async()=>{
  const fetch=setup();
  for(const host of ["shop.vercel.app.bad","https://u:p@shop.vercel.app","shop.vercel.app/login","shop.vercel.app?x=1"])
    expect((await check(host)).state).toBe("invalid");
  expect((await check(demoHost,"https://example.com")).state).toBe("local");
  expect(fetch).not.toHaveBeenCalled();
});
it("checks the exact cafe marker without credentials and rejects an unrelated success page",async()=>{
  const fetch=setup().mockResolvedValueOnce(new Response("Today’s menu")).mockResolvedValueOnce(new Response("Login"));
  expect(await check(demoHost)).toMatchObject({state:"verified",demo:true,url:"https://"+demoHost});
  expect((await check(demoHost)).state).toBe("unverified");
  expect(fetch.mock.calls[0][1].headers).toBeUndefined();
});
it("restricts requests to connected releases and never follows a homepage redirect",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json({...ready,projectId:"prj_other"}))
    .mockResolvedValueOnce(Response.json({...ready,readyState:"BUILDING"}))
    .mockResolvedValueOnce(Response.json(ready)).mockResolvedValueOnce(Response.redirect("https://example.com"));
  for(const state of ["access","pending","unverified"])expect((await check("shop.vercel.app")).state).toBe(state);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch.mock.calls[3][1]).toMatchObject({redirect:"manual",credentials:"omit"});
});
it("keeps the token on the provider API and returns the verified alias",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json(ready)).mockResolvedValueOnce(new Response("my site"));
  expect(await check("https://shop.vercel.app/")).toMatchObject({state:"verified",url:"https://shop.vercel.app"});
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer private");
  expect(fetch.mock.calls[1][1].headers).toBeUndefined();
});
it("requires sign-in for other projects",async()=>{
  const fetch=setup();vi.stubEnv("LAUNCHPAD_VERCEL","0");
  expect((await check("shop.vercel.app")).state).toBe("connect");
  expect(fetch).not.toHaveBeenCalled();
});
it("allows a browser POST with an empty body stream and zero content length",async()=>{
  const fetch=setup().mockResolvedValueOnce(new Response("Today’s menu"));
  const r=await POST(new Request("http://localhost:3000/api/live",{method:"POST",body:"",headers:{
    origin:"http://localhost:3000",host:"localhost:3000","sec-fetch-site":"same-origin","x-launchpad-host":demoHost,"content-length":"0"
  }}));
  expect((await r.json()).state).toBe("verified");
  expect(fetch).toHaveBeenCalledTimes(1);
});
