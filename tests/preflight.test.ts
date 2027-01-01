import {it,expect,vi,afterEach} from "vitest";
import {GET} from "../app/api/demo/route";
import {POST as upload} from "../app/api/upload/route";
import {POST as account} from "../app/api/hosting/route";
const origin="http://localhost:3000";
const local={origin,host:"localhost:3000","sec-fetch-site":"same-origin"};
function check(extra:Record<string,string>={}){
  return account(new Request(origin+"/api/hosting",{method:"POST",headers:{...local,"x-launchpad-action":"preflight",...extra}}));
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("checks only the intended Vercel team with a GET, without exposing credentials or promising a price",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","hidden");vi.stubEnv("VERCEL_TEAM_ID","team_demo");
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({id:"team_demo",slug:"demo",billing:{plan:"hobby",secret:"hidden"}}));
  vi.stubGlobal("fetch",fetch);
  expect((await (await check({"x-launchpad-account":"old"})).json()).state).toBe("changed");
  expect((await (await check()).json())).toEqual({state:"hobby",account:"demo",plan:"hobby",existing:false});
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]).toMatchObject({method:"GET",body:undefined});
});
it("does not assume a team plan for an individual token",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","mock");
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json({user:{id:"demo",billing:{plan:"hobby"}}})));
  expect((await (await check()).json()).state).toBe("unknown");
});
it("repairs the sample and simulates without provider requests even with a token",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","mock");
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  function send(body:ArrayBuffer,headers:Record<string,string>={}){
    return upload(new Request(origin+"/api/upload",{method:"POST",body,headers:{...local,"content-type":"application/zip",...headers}}));
  }
  const zip=await GET().arrayBuffer();
  const r=await send(zip);
  const fixes=(await r.json()).project.fixes.map((f:{id:string})=>f.id);
  expect(fixes.sort()).toEqual(["port","start","version"]);
  const copy=await send(zip,{"x-launchpad-source":r.headers.get("x-launchpad-source")!,"x-launchpad-approve":fixes.join(",")});
  const bytes=await copy.arrayBuffer();
  const scan=await send(bytes);
  expect((await scan.json()).project.issues).toEqual([]);
  const simulation=await send(bytes,{"x-launchpad-source":scan.headers.get("x-launchpad-source")!,"x-launchpad-launch":"simulate"});
  expect(await simulation.json()).toEqual({state:"simulated",count:"3"});
  expect(fetch).not.toHaveBeenCalled();
});
