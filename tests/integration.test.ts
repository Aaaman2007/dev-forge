import {POST as readiness} from "../app/api/railway/check/route";
import {test,expect,vi,afterEach} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {strToU8,zipSync,unzipSync,strFromU8} from "fflate";
import {POST as upload} from "../app/api/upload/route";
import {POST as settings} from "../app/api/settings/route";
import {POST as railway} from "../app/api/railway/setup/route";
import {ownsRun,socialCallback,member,workspace,saveRun,updateRun,recordActivity} from "../lib/workspace";
import {validateZip} from "../lib/zip";
import {configured} from "../lib/hosting";

const local={origin:"http://localhost:3000",host:"localhost:3000","sec-fetch-site":"same-origin"};
function zip(files:Record<string,string>){
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([file,body])=>["project/"+file,strToU8(body)]))));
}
function req(fields:Record<string,string>,body:Buffer|object,cookie=""){
  const data=Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body));
  const headers=new Headers({...local,cookie,"content-type":Buffer.isBuffer(body)?"application/zip":"application/json","content-length":String(data.length)});
  for(const [name,value] of Object.entries(fields))headers.set("x-launchpad-"+name,value);
  return new Request(local.origin,{method:"POST",headers,body:new Uint8Array(data)});
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
test("static packages include public assets only and Netlify needs explicit approval",async()=>{
  vi.stubEnv("LAUNCHPAD_NETLIFY","1");vi.stubEnv("NETLIFY_SITE_ID","demo");vi.stubEnv("NETLIFY_AUTH_TOKEN","private");
  let sent:string[]=[];
  const mock=vi.fn().mockImplementationOnce(async (_,init)=>{
    sent=Object.keys(unzipSync(init.body));return Response.json({id:"release",site_id:"demo"});
  });
  vi.stubGlobal("fetch",mock);
  const bytes=zip({"index.html":"hello","assets/main.js":"hello",".env":"no","private.json":"no","README.md":"no",".git/private.js":"no"});
  const r=await upload(req({},bytes));
  const source=r.headers.get("x-launchpad-source")!;
  expect((await r.json()).project.portable.kind).toBe("static");
  const run=async(launch:string,confirm="")=>(await upload(req({source,launch,target:"demo",confirm},bytes))).json();
  expect(await run("simulate")).toEqual({state:"simulated",count:"2"});
  expect((await run("netlify")).state).toBe("blocked");
  expect(mock).not.toHaveBeenCalled();
  expect((await run("netlify","publish-reviewed-files")).state).toBe("building");
  expect(sent).toEqual(["index.html","assets/main.js"]);
});
test.each<[string,Record<string,string>]>([
  ["PHP",{"index.php":"<?php echo 1;"}],
  ["Gradio",{"requirements.txt":"gradio","app.py":"import gradio as gr\ndemo.launch()"}],
  ["Rack",{"Gemfile":"gem 'puma'","Gemfile.lock":"fixture","config.ru":"run App"}],
  ["Django",{"requirements.txt":"django\ngunicorn","config/wsgi.py":"from django.core.wsgi import get_wsgi_application","manage.py":"import django"}],
  ["Go",{"go.mod":"module example","main.go":'http.ListenAndServe(os.Getenv("PORT"),nil)'}],
  ["Streamlit",{"streamlit_app.py":"import streamlit","requirements.txt":"streamlit"}],
  ["Rust",{"Cargo.toml":"[package]","Cargo.lock":"#lock","src/main.rs":'env::var("PORT")'}],
  ["Spring Boot",{"pom.xml":"spring-boot-starter","src/main/java/App.java":"class App {}"}],
])("reviews and packages %s without executing it",async(runtime,files)=>{
  const bytes=zip(files);
  const r=await upload(req({},bytes));
  const source=r.headers.get("x-launchpad-source")!;
  const {project}=await r.json();
  expect(project.portable.runtime).toBe(runtime);
  expect(project.fixes[0].file).toContain("Dockerfile");
  expect((await (await upload(req({source,launch:"simulate"},bytes))).json()).state).toBe("blocked");
  const copy=await upload(req({source,approve:"container"},bytes));
  expect(copy.status).toBe(200);
  const corrected=Buffer.from(await copy.arrayBuffer());
  const output=unzipSync(corrected);
  expect(strFromU8(output["project/.dockerignore"])).toContain(".env");
  expect(strFromU8(output["project/Dockerfile"])).toContain("FROM");
  const checked=await validateZip(corrected,new AbortController().signal);
  expect(checked.project.fixes).toEqual([]);
  expect(checked.project.portable?.runtime).toBe("Docker");
  expect(unzipSync(bytes)["project/Dockerfile"]).toBeUndefined();
});
test("blocks likely embedded secrets before copy or publication without returning values",async()=>{
  const secret="ghp_"+"x".repeat(36);
  const bytes=zip({"index.html":" ".repeat(16377)+secret});
  const r=await upload(req({},bytes));
  const data=await r.json();
  expect(data.project.sensitive).toBe(true);
  expect(JSON.stringify(data)).not.toContain(secret);
  const source=r.headers.get("x-launchpad-source")!;
  expect((await (await upload(req({source,launch:"simulate"},bytes))).json()).state).toBe("blocked");
});
test("private Vercel settings require consent, restrict keys and never echo values",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","private");vi.stubEnv("VERCEL_PROJECT_ID","prj_app");
  const mock=vi.fn().mockResolvedValueOnce(Response.json({id:"prj_app"})).mockResolvedValueOnce(Response.json({key:"SESSION_SECRET"}));
  vi.stubGlobal("fetch",mock);
  const data={key:"SESSION_SECRET",generate:true},fields={confirm:"create-production-setting",target:"prj_app"};
  expect((await (await settings(req({},data))).json()).state).toBe("blocked");
  expect((await (await settings(req(fields,{key:"PATH",value:"a",generate:false}))).json()).state).toBe("blocked");
  expect(mock).not.toHaveBeenCalled();
  const res=await settings(req(fields,data));
  const sent=JSON.parse(mock.mock.calls[1][1].body);
  expect(sent.type).toBe("sensitive");
  expect(sent.value).toMatch(/^[a-f0-9]{64}$/);
  expect(await res.json()).toEqual({state:"created"});
});
test("Railway never writes without separate consent or creates a second volume",async()=>{
  Object.entries({LAUNCHPAD_RAILWAY:"1",RAILWAY_API_TOKEN:"mock",RAILWAY_SERVICE_ID:"svc",RAILWAY_ENVIRONMENT_ID:"env"}).forEach(([k,v])=>vi.stubEnv(k,v));
  const mock=vi.fn();vi.stubGlobal("fetch",mock);
  const fields={target:"svc.env",github:"example/todo"};
  const call=async(confirm:string,data:object={})=>(await railway(req({...fields,confirm},data))).json();
  expect((await call("publish-reviewed-files")).state).toBe("blocked");
  expect(mock).not.toHaveBeenCalled();
  const queue=(...items:object[])=>items.forEach(data=>mock.mockResolvedValueOnce(Response.json({data})));
  const check=()=>queue({serviceInstance:{source:{repo:"example/todo"},rootDirectory:"/"}},{service:{projectId:"p"}});
  check();queue({project:{volumes:{edges:[{node:{id:"x"}}]}}});
  expect((await call("create-volume-accept-charges")).state).toBe("exists");
  check();queue({project:{volumes:{edges:[]}}},{volumeCreate:{id:"new"}});
  expect((await call("create-volume-accept-charges")).state).toBe("created");
  expect(JSON.parse(mock.mock.calls[6][1].body).variables.input.mountPath).toBe("/data");
  check();queue({variables:{}},{variableUpsert:true});
  expect((await call("create-production-setting",{generate:true,key:"SECRET_KEY"})).state).toBe("created");
  expect(JSON.parse(mock.mock.calls[10][1].body).variables.input.skipDeploys).toBe(true);
  check();queue({domains:{serviceDomains:[],customDomains:[{id:"existing"}]}});
  expect((await call("create-public-address-accept-charges")).state).toBe("exists");
  check();queue({domains:{serviceDomains:[],customDomains:[]}},{serviceDomainCreate:{domain:"app.up.railway.app"}});
  expect((await call("create-public-address-accept-charges")).state).toBe("created");
  expect(JSON.parse(mock.mock.calls.at(-1)![1].body).variables.input).toEqual({serviceId:"svc",environmentId:"env"});
});
test("workspace separates users, hides shared tokens and revokes sessions on logout and deletion",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"launchpad-test-"));
  vi.stubEnv("LAUNCHPAD_DATA_DIR",dir);vi.stubEnv("LAUNCHPAD_ACCOUNTS","1");
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","operator");
  const access=(action:string,name="alpha",cookie="")=>workspace(req({action},{name,password:"sample-test-only-passphrase"},cookie));
  const sign=async(action:string,name:string)=>(await access(action,name)).headers.get("set-cookie")!.split(";")[0];
  try{
    expect(configured("vercel")).toBe(false);
    const a=await sign("register","alpha"),b=await sign("register","beta");
    const session=req({}, {},a);
    recordActivity(session,"scan","repo-one");
    saveRun(session,"vercel","dpl_x","repo-one");
    expect(ownsRun(session,"vercel","dpl_x")).toBe(true);
    expect(ownsRun(req({},{},b),"vercel","dpl_x")).toBe(false);
    expect((await access("reset","alpha",a)).status).toBe(403);
    updateRun(session,"vercel","dpl_x","verified","https://site.vercel.app");
    expect((await (await access("current","",a)).json()).runs[0].state).toBe("verified");
    expect(await (await access("current","",b)).text()).not.toContain("repo-one");
    await access("logout","",a);expect(member(session)).toBeUndefined();
    const again=await sign("login","alpha");
    expect((await access("delete","beta",again)).status).toBe(403);
    expect((await access("delete","alpha",again)).status).toBe(200);
    expect(member(req({}, {},again))).toBeUndefined();
    expect(member(req({}, {},b))?.name).toBe("beta");
  }finally{rmSync(dir,{recursive:true,force:true});}
},20000);

test.each(["github","google"])("single use %s login is bound to the linked account and browser",async provider=>{
  const dir=mkdtempSync(join(tmpdir(),"launchpad-login-"));
  vi.stubEnv("LAUNCHPAD_DATA_DIR",dir);vi.stubEnv("LAUNCHPAD_ACCOUNTS","1");
  vi.stubEnv("LAUNCHPAD_LOGIN_ORIGIN",local.origin);
  vi.stubEnv("LAUNCHPAD_"+provider.toUpperCase()+"_ID","client");
  vi.stubEnv("LAUNCHPAD_"+provider.toUpperCase()+"_SECRET","fake-secret");
  const mock=vi.fn().mockImplementation(async(url:string)=>Response.json(url.includes("token")?{access_token:"dummy"}:{id:123,sub:"abc"}));
  vi.stubGlobal("fetch",mock);
  try{
    const register=await workspace(req({action:"register"},{name:"alpha",password:"sample-test-only-passphrase"}));
    const cookie=register.headers.get("set-cookie")!.split(";")[0];
    async function begin(login:string){
      const start=await workspace(req({action:"social",provider},{},login));
      const url=new URL((await start.json()).url);
      expect(url.searchParams.get("code_challenge_method")).toBe("S256");
      const callback=url.searchParams.get("redirect_uri")+"?code=abc&state="+url.searchParams.get("state");
      return new Request(callback,{headers:{...local,cookie:[start.headers.get("set-cookie")!.split(";")[0],login].join("; ")}});
    }
    const first=await begin(cookie);
    expect((await socialCallback(new Request(first.url,{headers:local}))).headers.get("location")).toContain("failed");
    expect(mock).not.toHaveBeenCalled();
    expect((await socialCallback(first)).headers.get("location")).toBe("/");
    expect((await socialCallback(first)).headers.get("location")).toContain("failed");
    await workspace(req({action:"logout"},{},cookie));
    const login=await socialCallback(await begin(""));
    const sid=login.headers.getSetCookie().find(c=>c.startsWith("lp_workspace"))!;
    expect(member(req({}, {},sid))?.name).toBe("alpha");
    const password="fresh-test-only-fixture";
    expect((await workspace(req({action:"reset"},{name:"alpha",password},sid))).status).toBe(200);
    expect(member(req({},{},sid))).toBeUndefined();
    const newSession=await workspace(req({action:"login"},{name:"alpha",password}));
    expect(newSession.status).toBe(200);
    await workspace(req({action:"unlink",provider},{},newSession.headers.get("set-cookie")!.split(";")[0]));
    expect((await socialCallback(await begin(""))).headers.get("location")).toContain("failed");
  }finally{rmSync(dir,{recursive:true,force:true});}
},15000);

test("Node entry syntax is checked statically, including automatic ES module detection",async()=>{
  for(const code of ["const bad = ;","import fs from 'node:fs'; throw Error('never run')"]){
    const bytes=zip({"package.json":JSON.stringify({scripts:{start:"node server.js"}}),"server.js":code});
    const result=await (await upload(req({},bytes))).json();
    expect(result.project.issues.some((i:{code:string})=>i.code==="syntaxError")).toBe(code.startsWith("const"));
  }
});

test("Railway readiness is read-only, scoped to the selected service and never returns private values",async()=>{
  Object.entries({LAUNCHPAD_RAILWAY:"1",RAILWAY_API_TOKEN:"mock",RAILWAY_SERVICE_ID:"svc",RAILWAY_ENVIRONMENT_ID:"env"}).forEach(([k,v])=>vi.stubEnv(k,v));
  const mock=vi.fn();vi.stubGlobal("fetch",mock);
  const fields={target:"svc.env",github:"example/todo",settings:"DATABASE,SECRET_KEY,COOKIE_SECURE,FLASK_DEBUG"};
  const run=async(target=fields.target)=>(await readiness(req({...fields,target},{}))).json();
  const queue=(...items:object[])=>items.forEach(data=>mock.mockResolvedValueOnce(Response.json({data})));
  const service={serviceInstance:{source:{repo:fields.github},rootDirectory:"/"}};
  const setup=(serviceId:string,variables:object)=>queue(service,
    {service:{projectId:"p"},environment:{volumeInstances:{edges:[{node:{serviceId,mountPath:"/data"}}]}}},
    {variables},{domains:{serviceDomains:[{domain:"app.up.railway.app"}],customDomains:[]}});
  expect((await run("svc.other")).state).toBe("blocked");
  expect(mock).not.toHaveBeenCalled();
  queue({serviceInstance:{source:{repo:"wrong/repo"},rootDirectory:"/"}});
  expect((await run()).state).toBe("mismatch");
  const valid={SECRET_KEY:"test-canary",DATABASE:"/data/tasks.db",COOKIE_SECURE:"1"};
  setup("other",valid);
  expect(await run()).toMatchObject({state:"review",checks:{volume:false,database:false}});
  setup("svc",{DATABASE:"/data/../tasks.db",FLASK_DEBUG:"1"});
  expect(await run()).toMatchObject({state:"review",checks:{volume:true,database:false,secret:false,debug:false,cookie:false}});
  setup("svc",valid);
  const ok=await run();
  expect(ok.state).toBe("ready");
  expect(JSON.stringify(ok)).not.toMatch(/test-canary|tasks.db/);
  queue(service,{});
  expect(await run()).toEqual({state:"unknown"});
  for(const [,init] of mock.mock.calls)expect(JSON.parse(init.body).query.trim()).toMatch(/^query/);
});
