import {needsStorage} from "./workflow";
import {selected} from "./vercel-session";
import { createHash, createHmac } from "node:crypto";
import type { ProjectResult } from "./project";
import { repositoryId } from "./repository";

export function renderConfig() {
  const s=selected("render");
  if(s)return s.project?{id:s.project,key:s.token,owner:undefined}:undefined;
  if(process.env.LAUNCHPAD_ACCOUNTS==="1")return;
  const id=process.env.RENDER_SERVICE_ID;
  const key=process.env.RENDER_API_KEY;
  const owner=process.env.RENDER_OWNER_ID;
  if (process.env.LAUNCHPAD_RENDER!=="1" || !key) return;
  if (id) return /^srv-[a-z0-9]+$/.test(id) ? {id,key,owner:undefined} : undefined;
  if (owner && /^(tea|usr|own|wsp)-[a-z0-9]+$/.test(owner))
    return {id:undefined,key,owner};
}

// This single-developer feature is for a local server bound to loopback only.
export function localBrowser(request:Request) {
  const origin=request.headers.get("origin");
  const host=request.headers.get("host");
  return !!host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    origin==="http://"+host && request.headers.get("sec-fetch-site")==="same-origin";
}

export async function headCommit(repo:string,signal:AbortSignal) {
  if (repositoryId("https://github.com/"+repo)!==repo) return;
  const r=await fetch("https://api.github.com/repos/"+repo+"/commits/HEAD",{
    headers:{Accept:"application/vnd.github.sha","User-Agent":"Launchpad-Project-Check"},
    cache:"no-store",redirect:"error",signal,
  });
  if (!r.ok) return;
  const commit=(await r.text()).trim();
  if (/^[0-9a-f]{40}$/.test(commit)) return commit;
}

export function canCreate(project:ProjectResult) {
  return !needsStorage(project) && project.status==="found" && project.root && !project.root.includes("/") &&
    project.runtime?.start.status==="Detected" && project.runtime.start.value==="npm start" &&
    !project.issues?.some(issue=>issue.priority==="fix" || issue.code==="publicSecret");
}

// Proof that the server checked a supported GitHub snapshot. No project storage.
export function scanProof(repo:string,commit:string) {
  const config=renderConfig();
  if (!config?.owner) return;
  return createHmac("sha256",config.key).update(JSON.stringify(["create-v1",config.owner,repo,commit])).digest("hex");
}

export function serviceName(repo:string,owner:string) {
  const suffix=createHash("sha256").update(owner+"/"+repo.toLowerCase()).digest("hex").slice(0,12);
  return "launchpad-"+suffix;
}

async function api(path:string,signal:AbortSignal,body?:object) {
  const config=renderConfig();
  if (!config) throw new Error();
  const r=await fetch("https://api.render.com/v1/services"+path,{
    method:body?"POST":"GET",signal,redirect:"error",cache:"no-store",
    headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined,
  });
  if (!r.ok) throw new Error();
  return r.json();
}

export async function render(path:string,signal:AbortSignal,commitId?:string,id=renderConfig()?.id) {
  if (!id || !/^srv-[a-z0-9]+$/.test(id)) throw new Error();
  return api("/"+id+path,signal,commitId?{commitId}:undefined);
}

export async function createService(repo:string,commit:string,owner:string,signal:AbortSignal) {
  if (owner!==renderConfig()?.owner || !/^[0-9a-f]{40}$/.test(commit)) throw new Error();
  const name=serviceName(repo,owner);
  const result=await api("",signal,{
    type:"web_service",name,ownerId:owner,repo:"https://github.com/"+repo,autoDeployTrigger:"off",
    envVars:[{key:"BIND_HOST",value:"0.0.0.0"}],
    serviceDetails:{runtime:"node",plan:"free",envSpecificDetails:{
      buildCommand:'test "$RENDER_GIT_COMMIT" = "'+commit+'" && npm install && npm run build --if-present',
      startCommand:"npm start",
    }},
  });
  const data=result?.service;
  if (typeof data?.id!=="string" || !/^srv-[a-z0-9]+$/.test(data.id) ||
      data.name!==name || data.ownerId!==owner || data.serviceDetails?.plan!=="free") throw new Error();
  const url=serviceUrl(data,repo,data.id);
  if (!url) throw new Error();
  return {id:result.deployId,serviceId:data.id as string,url};
}

export async function service(repo:string,signal:AbortSignal,id=renderConfig()?.id) {
  return serviceUrl(await render("",signal,undefined,id),repo,id);
}

function serviceUrl(data:{id?:string;type?:string;repo?:string;serviceDetails?:{url?:string}},repo:string,id?:string):string|undefined {
  if (data.id!==id || data.type!=="web_service" ||
      typeof data.repo!=="string" || repositoryId(data.repo)?.toLowerCase()!==repo.toLowerCase())
    return;
  const url=data.serviceDetails?.url;
  if (typeof url!=="string" || !/^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/.test(url)) return;
  return url;
}
