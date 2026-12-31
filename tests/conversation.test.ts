import { test, expect, vi, afterEach } from "vitest";
import { GET, POST } from "../app/api/chat/route";
import { context, decodeContext, interpret } from "../lib/conversation";
import { topicFor } from "../lib/chat";

afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

const question=context(undefined,0,[],{topic:"port"});
function send(value=question,body?:string) {
  return POST(new Request("http://localhost/api/chat",{method:"POST",body,headers:{"x-launchpad-chat":value}}));
}
function setup() {
  vi.stubEnv("OPENAI_API_KEY","mock-key");
  vi.stubEnv("LAUNCHPAD_AI","1");
  const fetch=vi.fn();
  vi.stubGlobal("fetch",fetch);
  return fetch;
}
function reply(content:string) {
  return Response.json({choices:[{finish_reason:"stop",message:{content}}]});
}

test("disabled by default and no provider request",async()=>{
  const fetch=setup();
  vi.stubEnv("LAUNCHPAD_AI","0");
  expect(await GET().json()).toEqual({enabled:false});
  expect((await send()).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});

test("follow-ups retain topic and use language without retaining raw prior output",()=>{
  const prev={topic:"port",answer:"hidden-previous"} as const;
  expect(interpret("क्यों?",prev)).toEqual({topic:"port",style:"why"});
  expect(interpret("example do",prev)).toEqual({topic:"port",style:"example"});
  expect(interpret("make it simpler",prev).style).toBe("simpler");
  expect(topicFor("How much does GitHub cost?")).toBe("cost");
  const input=context({status:"found",title:"hidden-title",next:"hidden-step",root:"hidden-name",
    issues:[{code:"settingMissing",priority:"review",name:"hidden-setting"}]},2,[prev],interpret("example do",prev));
  expect(input).not.toContain("hidden");
  expect(decodeContext(input)).toMatchObject({language:"Hinglish in Latin script",scan:["scanned","settingMissing"],
    previous:[{question:"What about the port?"}],current:{request:"Show an example"}});
});

test("rejects manufactured prompts, arbitrary fields and request bodies",async()=>{
  const fetch=setup();
  for(const raw of ["invalid",'[0,["scanned","private"],[["port","answer"]]]','[0,["scanned"],[["port","private"]]]',
    '[0,["scanned"],[["private","answer"]]]','[0,["scanned"],[["cost","answer"]]]','[0,["scanned"],[["port","answer"]],"extra"]'])
    expect((await send(raw)).status).toBe(400);
  expect((await send(question,"private")).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

test("only server-approved context reaches the model",async()=>{
  const fetch=setup().mockResolvedValue(reply("A port lets the server listen for requests."));
  const raw=context(undefined,1,[],interpret("why port hidden-demo-value"));
  expect(await (await send(raw)).json()).toEqual({answer:"A port lets the server listen for requests."});
  const body=fetch.mock.calls[0][1].body;
  expect(body).not.toContain("hidden-demo-value");
  expect(JSON.parse(body).store).toBe(false);
  expect(JSON.parse(body).messages[1].content).toContain("Hindi in Devanagari");
});

test("errors, apparent prices and credential-like answers stay out of replies",async()=>{
  const fetch=setup().mockRejectedValueOnce(new Error("private"))
    .mockResolvedValueOnce(reply("It costs ₹500")).mockResolvedValueOnce(reply("password=hidden"))
    .mockResolvedValueOnce(reply(" "));
  for(let i=0;i<4;i++) {
    const r=await send();
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({});
  }
  expect(fetch).toHaveBeenCalledTimes(4);
});
