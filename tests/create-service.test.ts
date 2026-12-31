import {afterEach,expect,test,vi} from "vitest";
import {zipSync,strToU8} from "fflate";
import {POST as upload} from "../app/api/upload/route";
import {POST as deploy} from "../app/api/deploy/route";
import {renderConfig,serviceName} from "../lib/render";

const sha="c".repeat(40);
const repo="demo/shop";
const owner="tea-test";
const headers={"sec-fetch-site":"same-origin",host:"localhost:3000",origin:"http://localhost:3000","x-launchpad-github":repo};
const url="https://example.onrender.com";
const service={name:serviceName(repo,owner),ownerId:owner,repo:"https://github.com/"+repo,
  type:"web_service",id:"srv-test",serviceDetails:{url,plan:"free"}};
function setup() {
  vi.stubEnv("LAUNCHPAD_RENDER","1");
  vi.stubEnv("RENDER_API_KEY","mock-only");
  vi.stubEnv("RENDER_OWNER_ID",owner);
  vi.stubEnv("RENDER_SERVICE_ID","");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
async function scan(fetch:ReturnType<typeof vi.fn>,root="shop/") {
  const archive=zipSync({
    [root+"package.json"]:strToU8('{"name":"demo","scripts":{"start":"node server.js"}}'),
    [root+"server.js"]:strToU8("server.listen(process.env.PORT)"),
  });
  fetch.mockResolvedValueOnce(new Response(sha))
    .mockResolvedValueOnce(Response.redirect("https://codeload.github.com/demo/shop/legacy.zip/"+sha))
    .mockResolvedValueOnce(new Response(new Uint8Array(archive)));
  const r=await upload(new Request("http://localhost:3000/api/upload",{method:"POST",headers}));
  expect(r.status).toBe(200);
  return r.headers.get("x-launchpad-create")!;
}
async function send(action:string,token="",proof="",confirm="create-free-public",commit=sha) {
  const r=await deploy(new Request("http://localhost:3000/api/deploy",{method:"POST",headers:{...headers,
    "x-launchpad-commit":commit,"x-launchpad-action":action,"x-launchpad-ticket":token,
    "x-launchpad-create":proof,"x-launchpad-confirm":confirm}}));
  return r.json();
}
test("an existing service takes precedence and a typo never falls back to creation",()=>{
  setup();
  vi.stubEnv("RENDER_SERVICE_ID","srv-existing");
  expect(renderConfig()?.id).toBe("srv-existing");
  vi.stubEnv("RENDER_SERVICE_ID","oops");
  expect(renderConfig()).toBeUndefined();
});
test("review requires a checked root project and matching commit",async()=>{
  const fetch=setup();
  expect(await scan(fetch,"demo/sub/")).toBe("unsupported");
  const proof=await scan(fetch);
  expect((await send("preview","","unsupported")).state).toBe("invalid");
  expect((await send("preview","",proof,"","a".repeat(40))).state).toBe("invalid");
  expect(fetch).toHaveBeenCalledTimes(6);
});
test("approval creates one Free service and follows its initial deploy",async()=>{
  const fetch=setup();
  const proof=await scan(fetch);
  const preview=await send("preview","",proof);
  expect(preview).toMatchObject({state:"review",owner,target:service.name});
  expect((await send("publish",preview.token,"","publish-publicly")).state).toBe("invalid");
  expect(fetch).toHaveBeenCalledTimes(3);
  fetch.mockResolvedValueOnce(new Response(sha))
    .mockResolvedValueOnce(Response.json({service,deployId:"dep-new"},{status:201}))
    .mockResolvedValueOnce(Response.json({id:"dep-new",commit:{id:sha},status:"live"}))
    .mockResolvedValueOnce(Response.json(service)).mockResolvedValueOnce(new Response("OK"));
  expect(await send("publish",preview.token)).toEqual({state:"building"});
  expect((await send("publish",preview.token)).state).toBe("uncertain");
  expect(await send("status",preview.token)).toEqual({state:"live",url});
  const writes=fetch.mock.calls.filter(([,o])=>o.method==="POST");
  expect(writes).toHaveLength(1);
  expect(writes[0][0]).toBe("https://api.render.com/v1/services");
  const body=JSON.parse(writes[0][1].body);
  expect(body).toMatchObject({autoDeployTrigger:"off",ownerId:owner,repo:service.repo,
    serviceDetails:{runtime:"node",plan:"free",envSpecificDetails:{startCommand:"npm start"}}});
  expect(body.serviceDetails.envSpecificDetails.buildCommand).toContain(sha);
  expect(writes[0][1].body).not.toContain("mock-only");
  expect(fetch.mock.calls[5][0]).toBe("https://api.render.com/v1/services/srv-test/deploys/dep-new");
});
test("an unavailable plan never causes a second attempt or upgrade",async()=>{
  const fetch=setup();
  const preview=await send("preview","",await scan(fetch));
  fetch.mockResolvedValueOnce(new Response(sha)).mockResolvedValueOnce(new Response("internal",{status:402}));
  expect(await send("publish",preview.token)).toEqual({state:"uncertain"});
  expect(fetch).toHaveBeenCalledTimes(5);
});
