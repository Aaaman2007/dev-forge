import {afterEach,expect,it,vi} from "vitest";
import {POST,GET} from "../app/api/vercel/route";
import {POST as check} from "../app/api/hosting/route";
import {POST as plan} from "../app/api/recommend/route";
import {totals} from "../lib/billing";
import {smoke} from "../lib/publish";

const origin="http://localhost:3000",uri=origin+"/api/vercel";
function req(cookie="",action="connect"){
  return new Request(uri,{method:"POST",headers:{origin,host:"localhost:3000","sec-fetch-site":"same-origin",cookie,"x-launchpad-action":action}});
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
it("binds the OAuth code to one local browser and drops access on disconnect",async()=>{
  vi.stubEnv("VERCEL_CLIENT_ID","example");vi.stubEnv("VERCEL_CLIENT_SECRET","private");
  vi.stubEnv("VERCEL_INTEGRATION_SLUG","launchpad");vi.stubEnv("VERCEL_REDIRECT_URI",uri);
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  const start=POST(req());
  const state=new URL((await start.json()).url).searchParams.get("state");
  const binding=start.headers.get("set-cookie")!.split(";")[0];
  const callback=(cookie:string)=>GET(new Request(uri+"?state="+state+"&code=sample",{headers:{host:"localhost:3000",cookie}}));
  expect((await callback("")).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(Response.json({access_token:"private",team_id:"team_example"}));
  const done=await callback(binding);
  expect(done.status).toBe(303);
  expect((await callback(binding)).status).toBe(400);
  const session=done.headers.getSetCookie().find(c=>c.startsWith("lp_host="))!;
  expect(session).toContain("HttpOnly");expect(session).not.toContain("private");
  const cookie=session.split(";")[0];
  fetch.mockResolvedValueOnce(Response.json({id:"team_example",slug:"sample"})).mockResolvedValueOnce(new Response(JSON.stringify({BilledCost:"0.75",BillingCurrency:"USD",ChargeCategory:"Usage",ConsumedUnit:"Requests",ConsumedQuantity:"30",ProjectName:"private"})));
  const response=await check(req(cookie));
  const account=(await response.json())[0];
  expect(account.billing).toMatchObject({total:0.75,usage:{Requests:30}});
  expect(JSON.stringify(account)).not.toContain("private");
  expect((await (await check(req())).json())[0].state).toBe("off");
  POST(req(cookie,"disconnect"));
  expect((await (await check(req(cookie))).json())[0].state).toBe("off");
});
it("does not report partial charges or mix currencies",async()=>{
  for(const text of ["","bad",['USD','EUR'].map(BillingCurrency=>JSON.stringify({BillingCurrency,BilledCost:1})).join("\n")])
    expect(await totals(new Response(text))).toBeUndefined();
});
it("requires expected text and never follows a redirect to a different site",async()=>{
  vi.stubEnv("LAUNCHPAD_CHECKS",JSON.stringify([{path:"/health",expected:"healthy"}]));
  const fetch=vi.fn().mockResolvedValueOnce(new Response("home")).mockResolvedValueOnce(new Response("failed"));
  vi.stubGlobal("fetch",fetch);
  expect(await smoke("https://example.vercel.app",new AbortController().signal)).toEqual({ok:false,checks:[true,false]});
  expect(fetch.mock.calls[1][1].redirect).toBe("manual");
  vi.stubEnv("LAUNCHPAD_CHECKS",'[{"path":"//example.org","expected":"hello"}]');
  expect((await smoke("https://example.vercel.app",new AbortController().signal)).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("only sends matching repair categories for a known failure",async()=>{
  vi.stubEnv("LAUNCHPAD_AI","1");vi.stubEnv("OPENAI_API_KEY","fake");
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({choices:[{finish_reason:"stop",message:{content:'{"recommended":["port"]}'}}]}));
  vi.stubGlobal("fetch",fetch);
  const r=req();r.headers.set("x-launchpad-options","port,version");r.headers.set("x-launchpad-failure","port");
  expect(await (await plan(r)).json()).toEqual({recommended:["port"]});
  expect(JSON.parse(JSON.parse(fetch.mock.calls[0][1].body).messages[1].content)).toEqual({failureCategory:"port",available:["port"]});
});
