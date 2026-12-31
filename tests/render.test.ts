import { test,expect,vi,afterEach } from "vitest";
import { POST } from "../app/api/deploy/route";

const sha="a".repeat(40);
const url="https://example-test.onrender.com";
const service={id:"srv-test",type:"web_service",repo:"https://github.com/demo/shop.git",serviceDetails:{url}};
const approve={"x-launchpad-confirm":"publish-publicly"};
function setup() {
  vi.stubEnv("LAUNCHPAD_RENDER","1");
  vi.stubEnv("RENDER_SERVICE_ID","srv-test");
  vi.stubEnv("RENDER_API_KEY","private-mock");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
afterEach(()=>vi.unstubAllGlobals());
afterEach(()=>vi.unstubAllEnvs());
async function send(action:string,token="",extra:Record<string,string>={}) {
  const headers={host:"localhost:3000",origin:"http://localhost:3000","sec-fetch-site":"same-origin",
    "x-launchpad-action":action,"x-launchpad-ticket":token,
    "x-launchpad-github":"demo/shop","x-launchpad-commit":sha,...extra};
  const response=await POST(new Request("http://localhost:3000/api/deploy",{method:"POST",headers}));
  return response.json();
}
test("only enabled local requests from the same origin can start a review",async()=>{
  const fetch=setup();
  expect((await send("preview","",{origin:"https://example.com"})).state).toBe("off");
  expect((await send("preview","",{host:"example.com",origin:"http://example.com"})).state).toBe("off");
  vi.stubEnv("LAUNCHPAD_RENDER","0");
  expect((await send("preview")).state).toBe("off");
  expect(fetch).not.toHaveBeenCalled();
});
test("review binds the repository, commit and trusted URL",async()=>{
  const fetch=setup();
  fetch.mockResolvedValueOnce(Response.json({...service,repo:"https://github.com/other/repo"}))
    .mockResolvedValueOnce(Response.json({...service,serviceDetails:{url:"https://app.onrender.com.invalid"}}));
  expect((await send("preview")).state).toBe("mismatch");
  expect((await send("preview")).state).toBe("mismatch");
  expect(fetch.mock.calls.every(([,init])=>init.method==="GET")).toBe(true);
});
test("approval deploys once, waits for matching live status and keeps credentials private",async()=>{
  const fetch=setup();
  const d={id:"dep-abc",commit:{id:sha}};
  fetch.mockResolvedValueOnce(Response.json(service)).mockResolvedValueOnce(Response.json(service))
    .mockResolvedValueOnce(new Response(sha)).mockResolvedValueOnce(Response.json(d))
    .mockResolvedValueOnce(Response.json({...d,status:"build_in_progress"}))
    .mockResolvedValueOnce(Response.json({...d,status:"live",commit:{id:"b".repeat(40)}}))
    .mockResolvedValueOnce(Response.json({...d,status:"live"})).mockResolvedValueOnce(Response.json(service)).mockResolvedValueOnce(new Response("OK"));
  const preview=await send("preview");
  expect(preview.state).toBe("review");
  expect((await send("publish",preview.token)).state).toBe("invalid");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect((await send("publish",preview.token,approve)).state).toBe("building");
  expect((await send("publish",preview.token,approve)).state).toBe("uncertain");
  expect(await send("status",preview.token)).toEqual({state:"building"});
  expect(await send("status",preview.token)).toEqual({state:"mismatch"});
  expect(await send("status",preview.token)).toEqual({state:"live",url});
  const writes=fetch.mock.calls.filter(([,init])=>init.method==="POST");
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0][1].body)).toEqual({commitId:sha});
  expect(JSON.stringify(fetch.mock.calls[2])).not.toContain("private-mock");
  expect(JSON.stringify(preview)).not.toContain("private-mock");
});
test("a changed default branch blocks publication",async()=>{
  const fetch=setup().mockResolvedValueOnce(Response.json(service))
    .mockResolvedValueOnce(Response.json(service)).mockResolvedValueOnce(new Response("b".repeat(40)));
  const preview=await send("preview");
  expect((await send("publish",preview.token,approve)).state).toBe("changed");
  expect(fetch).toHaveBeenCalledTimes(3);
});
test("failed build and failed status check never return a link",async()=>{
  setup().mockResolvedValueOnce(Response.json(service)).mockResolvedValueOnce(Response.json(service))
    .mockResolvedValueOnce(new Response(sha)).mockResolvedValueOnce(Response.json({id:"dep-test"}))
    .mockRejectedValueOnce(new Error("hidden")).mockResolvedValueOnce(Response.json({id:"dep-test",status:"build_failed"}));
  const preview=await send("preview");
  await send("publish",preview.token,approve);
  expect(await send("status",preview.token)).toEqual({state:"paused"});
  expect(await send("status",preview.token)).toEqual({state:"failed"});
});
