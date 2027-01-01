import {it,expect,vi,afterEach} from "vitest";
import {POST as list} from "../app/api/releases/route";
import {POST as check} from "../app/api/live/route";

function setup(){
  vi.stubEnv("VERCEL_PROJECT_ID","prj_test");
  vi.stubEnv("VERCEL_TEAM_ID","team_test");
  vi.stubEnv("LAUNCHPAD_VERCEL","1");
  vi.stubEnv("VERCEL_TOKEN","private");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
function request(id?:string){
  return new Request("http://localhost:3000/api/"+(id?"live":"releases"),{method:"POST",headers:{
    origin:"http://localhost:3000",host:"localhost:3000","sec-fetch-site":"same-origin",
    ...(id?{"x-launchpad-deployment":id}:{})
  }});
}
const ready={id:"dpl_one",project:{id:"prj_test"},team:{id:"team_test"},name:"shop",target:"production",
  alias:["bad.example.org","shop.vercel.app"],readyState:"READY",created:1234};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("limits history to the connected project and returns only display fields",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json({deployments:[
    {...ready,uid:"dpl_new",creator:{email:"private"},meta:{secret:"private"}},
    {...ready,teamId:"other"},{...ready,projectId:"other"},{...ready,id:"../bad"}
  ]}));
  const response=await list(request());
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({state:"ok",items:[
    {id:"dpl_new",name:"shop",production:true,phase:"READY",created:1234}
  ]});
  const [url,options]=fetch.mock.calls[0];
  expect(options.method).toBe("GET");
  expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({projectId:"prj_test",teamId:"team_test",limit:"10"});
});
it("requires a connection and keeps provider errors private",async()=>{
  const fetch=setup().mockResolvedValueOnce(new Response("private",{status:403}));
  expect(await (await list(request())).json()).toEqual({state:"access",items:[]});
  vi.stubEnv("VERCEL_TOKEN","");
  expect((await (await list(request())).json()).state).toBe("connect");
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("rechecks the selected release before a credential-free public request",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json(ready)).mockResolvedValueOnce(new Response("shop"));
  expect(await (await check(request(ready.id))).json()).toMatchObject({state:"verified",id:ready.id,url:"https://shop.vercel.app"});
  expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/v13/deployments/dpl_one");
  expect(fetch.mock.calls[1][1].headers).toBeUndefined();
  expect(fetch.mock.calls[1][1].credentials).toBe("omit");
});
it("never probes invalid, mismatched, out-of-scope or failed selections",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json({...ready,id:"dpl_two"}))
    .mockResolvedValueOnce(Response.json({...ready,project:{id:"other"}}))
    .mockResolvedValueOnce(Response.json({...ready,readyState:"ERROR"}));
  expect((await (await check(request("../invalid"))).json()).state).toBe("invalid");
  for(const state of ["access","access","failed"])
    expect((await (await check(request(ready.id))).json()).state).toBe(state);
  expect(fetch).toHaveBeenCalledTimes(3);
});
