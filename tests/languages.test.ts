import {expect,test,vi,afterEach} from "vitest";
import {zipSync,strToU8} from "fflate";
import * as catalog from "linguist-languages";
import {LanguageScan} from "../lib/languages";
import {validateZip} from "../lib/zip";
import {respond} from "../lib/chat";
import {POST} from "../app/api/upload/route";
import {guidance} from "../lib/guidance";

const zip=(files:Record<string,string>)=>Buffer.from(zipSync(Object.fromEntries(
  Object.entries(files).map(([path,contents])=>["repo/"+path,strToU8(contents)]))));
async function scan(files:Record<string,string>){
  return (await validateZip(zip(files),new AbortController().signal)).project;
}
const flask={"app.py":'from flask import Flask\nimport sqlite3\nimport os\npassword=os.getenv("SECRET_KEY","never-display")\nraise Exception("never run")',
  "requirements.txt":"Flask==3.1.0",".env":"PASSWORD=never-display",".env.example":"SECRET_KEY=never-display","templates/index.html":"hello"};
afterEach(()=>vi.unstubAllGlobals());

test("checks all catalog programming languages with file or interpreter evidence",()=>{
  const unsupported:string[]=[];
  let checked=0;
  for(const lang of Object.values(catalog) as catalog.Language[]){
    if(lang.type!=="programming")continue;
    const candidates=[...(lang.extensions??[]).map(ext=>["sample"+ext,""]),
      ...(lang.filenames??[]).map(name=>[name,""]),...(lang.interpreters??[]).map(cmd=>["run","#!/usr/bin/env "+cmd])];
    if(!candidates.length)continue;
    checked++;
    if(!candidates.some(([name,text])=>{
      const detector=new LanguageScan();
      detector.begin(name,text.length)?.(Buffer.from(text));
      const matches=detector.result(0).languages.some(label=>label.replace(/ \?$/,"").split(" / ").includes(lang.name));
      detector.clear();
      return matches;
    }))unsupported.push(lang.name);
  }
  expect(unsupported).toEqual([]);
  expect(checked).toBeGreaterThanOrEqual(586);
});

test.each([
  ["api.py","from fastapi import FastAPI","FastAPI"],
  ["dashboard.py","import streamlit as st","Streamlit"],
  ["manage.py","from django.core.management import execute_from_command_line","Django"],
  ["pom.xml","<artifactId>spring-boot-starter</artifactId>","Spring Boot"],
  ["build.gradle.kts",'id("org.springframework.boot")',"Spring Boot"],
  ["composer.json",'{"require":{"laravel/framework":"*"}}',"Laravel"],
  ["Gemfile",'gem "rails"',"Rails"],
  ["server.csproj",'<Project Sdk="Microsoft.NET.Sdk.Web"/>',"ASP.NET Core"],
  ["go.mod","require github.com/gin-gonic/gin","Gin"],
  ["Cargo.toml",'actix-web = "4"',"Actix Web"],
  ["pubspec.yaml","flutter:","Flutter"],
])("detects framework in %s",async(name,text,framework)=>{
  const p=await scan({[name]:text});
  expect(p.status).toBe("analysis");
  expect(p.profile?.frameworks).toContain(framework);
});
test("Flask, SQLite and settings are explained without returning secrets",async()=>{
  const p=await scan(flask);
  expect(p.profile).toMatchObject({kind:"python",frameworks:["Flask"],databases:["SQLite"],settings:true,missing:[]});
  expect(JSON.stringify(p)).not.toMatch(/never-display|SECRET_KEY|PASSWORD|never run/);
  for(const lang of [0,1,2] as const){
    expect(respond(p,{topic:"db"},lang)).toContain("SQLite");
    expect(respond(p,{topic:"live"},lang)).toContain("WSGI");
    expect(guidance(p.profile!,lang).host).not.toContain("Node.js");
  }
});
test("recognizes missing declarations and partial reads",async()=>{
  const p=await scan({"app.py":"from flask import Flask","requirements.txt":"requests","big.py":" ".repeat(140000)});
  expect(p.profile).toMatchObject({partial:true,missing:["Flask"]});
});
test("ignores third-party environments and test apps",async()=>{
  const p=await scan({".venv/lib/flask.py":"import flask","tests/app.py":"import django","index.html":"hi","style.css":"body{}","README.md":"# My site"});
  expect(p.profile).toMatchObject({kind:"static",frameworks:[]});
});
test("docker and mixed apps do not enter Node deployment",async()=>{
  expect((await scan({Dockerfile:"FROM scratch"})).profile?.kind).toBe("container");
  const mixed=await scan({"backend/app.py":"import flask","web/package.json":'{"name":"web"}'});
  expect(mixed.profile?.kind).toBe("mixed");
  expect(mixed.status).toBe("analysis");
  expect(mixed.fixes).toBeUndefined();
});
test("retains Node support and identifies frontend packages",async()=>{
  const p=await scan({"package.json":'{"dependencies":{"react":"*","next":"*","vite":"*"}}'});
  expect(p.status).toBe("found");
  expect(p.profile?.frameworks).toEqual(["Next.js","React","Vite"]);
});
test("unknown files do not ask for a Node manifest",async()=>{
  const p=await scan({"unknown.zzzqqq":"nothing"});
  expect(p.status).toBe("missing");
  expect(p.title+p.next).not.toContain("package.json");
});
test("public GitHub import returns the same analysis and refuses launch and edits",async()=>{
  const bytes=zip(flask);
  const fetch=vi.fn().mockResolvedValueOnce(Response.redirect("https://codeload.github.com/example/todo/zip/main",302))
    .mockResolvedValueOnce(new Response(new Uint8Array(bytes)));
  vi.stubGlobal("fetch",fetch);
  const url="http://localhost/api/upload";
  const response=await POST(new Request(url,{method:"POST",headers:{"x-launchpad-github":"example/todo"}}));
  expect((await response.json()).project.profile.kind).toBe("python");
  const send=(headers:Record<string,string>)=>POST(new Request(url,{method:"POST",body:new Uint8Array(bytes),headers:{
    "content-type":"application/zip","x-launchpad-source":response.headers.get("x-launchpad-source")!,...headers}}));
  expect(await (await send({"x-launchpad-launch":"simulate"})).json()).toEqual({state:"blocked"});
  expect((await send({"x-launchpad-approve":"manifest"})).status).toBe(409);
  expect(fetch).toHaveBeenCalledTimes(2);
});


test.each([
  ["src/Main.java","Java"],["main.go","Go"],["Cargo.toml","Rust"],["app.csproj","C#"],
  ["composer.json","PHP"],["Gemfile","Ruby"],["pyproject.toml","Python"],["main.cpp","C++"],
  ["kernel.cu","Cuda"],["lib/main.dart","Dart"],["source.swift","Swift"],["src/Main.kt","Kotlin"],
])("routes %s to a language report without a Node requirement",async(file,label)=>{
  const p=await scan({[file]:""});
  expect(p.status).toBe("analysis");
  expect(p.profile?.languages).toContain(label);
  expect(p.next).not.toContain("package.json");
});
