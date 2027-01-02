import {afterEach,expect,test,vi} from "vitest";
import {zipSync,strToU8,strFromU8,unzipSync} from "fflate";
import {POST} from "../app/api/upload/route";
import {launch,packageApp} from "../lib/publish";
import {validateZip} from "../lib/zip";
import {respond} from "../lib/chat";

const flask="from flask import Flask\napp = Flask(__name__)\n";
const todo=flask+"import sqlite3\nfrom dotenv import load_dotenv\npassword = os.getenv('SECRET_KEY','never-print')\n";
const requirements="Flask==3.1.2\ngunicorn==23.0.0\npython-dotenv==1.0.1\n";
const proc="web: gunicorn app:app --bind 0.0.0.0:${PORT:-5000} --workers 1 --threads 8 --timeout 60 --access-logfile - --error-logfile -\n";
function zip(files:Record<string,string>){
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>["demo/"+k,strToU8(v)]))));
}
const signal=new AbortController().signal;
function req(fields:Record<string,string>,bytes?:Buffer){
  const headers=new Headers({origin:"http://localhost:3000",host:"localhost:3000","sec-fetch-site":"same-origin"});
  for(const [field,value] of Object.entries(fields))headers.set("x-launchpad-"+field,value);
  if(bytes)headers.set("content-type","application/zip");
  return new Request("http://localhost:3000/api/upload",{method:"POST",headers,body:bytes?new Uint8Array(bytes):undefined});
}
async function scan(bytes:Buffer){
  const r=await POST(req({},bytes));
  return {source:r.headers.get("x-launchpad-source")!,project:(await r.json()).project};
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
test("Flask factory, SQLite and an existing production server skip repairs",async()=>{
  const input=zip({"app.py":todo.replace("app = Flask(__name__)","def create_app():\n    return Flask(__name__)\napp = create_app()"),"requirements.txt":requirements,"requirements-dev.txt":"-r requirements.txt\npytest",Procfile:proc});
  const {source,project}=await scan(input);
  expect(project.python).toMatchObject({sqlite:true,settings:["SECRET_KEY"],entry:"app:app",missing:[],badStart:false});
  expect(project.fixes).toEqual([]);
  expect(JSON.stringify(project)).not.toContain("never-print");
  expect(respond(project,{topic:"live"},0)).toContain("simulation");
  expect(await (await POST(req({source,launch:"simulate"},input))).json()).toEqual({state:"simulated",count:"4"});
});
test("only approved edits are applied and rechecked, preserving original bytes and existing pins",async()=>{
  const bytes=zip({"app.py":flask,"requirements.txt":"Flask==3.1.2","Procfile":"web: python app.py"});
  const {source,project}=await scan(bytes);
  expect(project.fixes.map((f:{id:string})=>f.id)).toEqual(["pythonDeps","pythonStart"]);
  expect((await POST(req({source:"changed",approve:"pythonDeps"},bytes))).status).toBe(409);
  expect((await POST(req({source,approve:"start"},bytes))).status).toBe(409);
  for(const approve of ["pythonDeps","pythonStart,pythonDeps"]){
    const r=await POST(req({source,approve},bytes));
    expect(r.status).toBe(200);
    const copy=Buffer.from(await r.arrayBuffer()), files=unzipSync(copy);
    expect(strFromU8(files["demo/requirements.txt"])).toBe("Flask==3.1.2\ngunicorn\n");
    expect(strFromU8(files["demo/Procfile"])).toBe(approve.includes(",")?"web: gunicorn app:app --bind 0.0.0.0:$PORT\n":"web: python app.py");
    expect((await scan(copy)).project.issues.length).toBe(approve.includes(",")?0:1);
  }
  expect(strFromU8(unzipSync(bytes)["demo/requirements.txt"])).toBe("Flask==3.1.2");
});
test("FastAPI creates missing files from known packages only",async()=>{
  const bytes=zip({"main.py":"from fastapi import FastAPI\nimport unknown_name\napp=FastAPI()"});
  const {source,project}=await scan(bytes);
  expect(project.python.missing).toEqual(["FastAPI","uvicorn"]);
  const r=await POST(req({source,approve:"pythonStart,pythonDeps"},bytes));
  const copy=Buffer.from(await r.arrayBuffer());
  expect(strFromU8(unzipSync(copy)["demo/Procfile"])).toContain("uvicorn main:app");
  expect((await scan(copy)).project.issues).toEqual([]);
});
test("complex files remain private and block submission",async()=>{
  const bytes=zip({"app.py":flask,"requirements.txt":"-r private-file.txt","Procfile":"web: echo never-print"});
  const {project,source}=await scan(bytes);
  expect(project.python.unsafeList).toBe(true);
  expect(project.fixes).toEqual([]);
  expect(JSON.stringify(project)).not.toMatch(/never-print|private-file/);
  expect(await (await POST(req({source,launch:"simulate"},bytes))).json()).toEqual({state:"blocked"});
});
test("ambiguous or unsupported projects stay in analysis",async()=>{
  for(const files of [{"main.py":flask},{"pyproject.toml":"flask"},{Dockerfile:"FROM python"},{"Requirements.txt":"Flask"}] as Record<string,string>[]){
    expect((await scan(zip({"app.py":flask,...files}))).project.status).toBe("analysis");
  }
});
test("Vercel sends Python sources only after consent and omits private data and Node settings",async()=>{
  vi.stubEnv("LAUNCHPAD_VERCEL","1");vi.stubEnv("VERCEL_TOKEN","mock");vi.stubEnv("VERCEL_PROJECT_ID","");
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({id:"dpl_example"}));
  vi.stubGlobal("fetch",fetch);
  const bytes=zip({"app.py":flask,"requirements.txt":requirements,Procfile:proc,".env":"private",".venv/file":"private","instance/config.py":"private"});
  const {source}=await scan(bytes);
  expect((await (await POST(req({source,launch:"vercel"},bytes))).json()).state).toBe("blocked");
  expect(fetch).not.toHaveBeenCalled();
  const r=await POST(req({source,launch:"vercel",confirm:"publish-reviewed-files"},bytes));
  expect((await r.json()).state).toBe("building");
  const sent=JSON.parse(fetch.mock.calls[0][1].body);
  expect(sent.projectSettings).toBeUndefined();
  expect(sent.files.map((f:{file:string})=>f.file)).toEqual(["app.py","requirements.txt","Procfile"]);
});
test("SQLite requires matching Railway GitHub service, private settings and storage approval",async()=>{
  for(const [key,value] of Object.entries({LAUNCHPAD_RAILWAY:"1",RAILWAY_SERVICE_ID:"service",RAILWAY_ENVIRONMENT_ID:"env",RAILWAY_API_TOKEN:"mock",LAUNCHPAD_VERCEL:"1",VERCEL_TOKEN:"mock"}))vi.stubEnv(key,value);
  const github="example/todo",sha="a".repeat(40);
  const bytes=zip({"app.py":todo,"requirements.txt":requirements,Procfile:proc,"todo.sqlite3":"never"});
  const {project}=await validateZip(bytes,signal);
  expect((await packageApp(bytes,project,signal)).length).toBe(3);
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({data:{serviceInstance:{rootDirectory:"/",source:{repo:github}}}}))
    .mockResolvedValueOnce(Response.json({data:{serviceInstanceDeployV2:"release"}}));
  vi.stubGlobal("fetch",fetch);
  const run=async(fields:Record<string,string>)=>(await launch(req({github,launch:"railway",target:"service.env",confirm:"publish-reviewed-files",...fields}),bytes,project,signal,sha)).json();
  expect((await run({launch:"vercel"})).state).toBe("blocked");
  expect((await run({})).state).toBe("blocked");
  expect((await run({storage:"persistent-confirmed"})).state).toBe("settings");
  expect(fetch).not.toHaveBeenCalled();
  expect((await run({storage:"persistent-confirmed",private:"confirmed"})).state).toBe("building");
  expect(JSON.parse(fetch.mock.calls[1][1].body).variables.commitSha).toBe(sha);
});

test("Flask publishing rechecks DATABASE storage before requesting deployment",async()=>{
  for(const [key,value] of Object.entries({LAUNCHPAD_RAILWAY:"1",RAILWAY_SERVICE_ID:"service",RAILWAY_ENVIRONMENT_ID:"env",RAILWAY_API_TOKEN:"mock"}))vi.stubEnv(key,value);
  const github="example/storage-test",sha="b".repeat(40);
  const bytes=zip({"app.py":todo+"database = os.getenv('DATABASE')\n","requirements.txt":requirements,Procfile:proc});
  const {project}=await validateZip(bytes,signal);
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  const run=async()=>(await launch(req({github,launch:"railway",target:"service.env",confirm:"publish-reviewed-files",storage:"persistent-confirmed",private:"confirmed"}),bytes,project,signal,sha)).json();
  const queue=(path:string)=>{
    for(const data of [{serviceInstance:{rootDirectory:"/",source:{repo:github}}},
      {service:{projectId:"p"},environment:{volumeInstances:{edges:[{node:{serviceId:"service",mountPath:"/data"}}]}}},
      {variables:{DATABASE:path,SECRET_KEY:"private"}},{domains:{serviceDomains:[{domain:"demo.up.railway.app"}],customDomains:[]}}])
      fetch.mockResolvedValueOnce(Response.json({data}));
  };
  queue("/tmp/app.db");
  expect((await run()).state).toBe("settings");
  expect(fetch).toHaveBeenCalledTimes(4);
  queue("/data/app.db");
  fetch.mockResolvedValueOnce(Response.json({data:{serviceInstanceDeployV2:"release"}}));
  expect((await run()).state).toBe("building");
  expect(JSON.parse(fetch.mock.calls[8][1].body).variables.commitSha).toBe(sha);
});
