import {diagnose} from "./diagnosis";
import { fromBufferPromise } from "yauzl";
import { randomUUID } from "node:crypto";
import type { ProjectResult } from "./project";
import { blockers,nodeTarget } from "./workflow";
import { localBrowser } from "./render";

export function directEnabled(request:Request) {
  return localBrowser(request) && process.env.LAUNCHPAD_VERCEL==="1" && !!process.env.VERCEL_TOKEN;
}

function api(path:string,signal:AbortSignal,body?:object) {
  const url=new URL("https://api.vercel.com/v13/deployments"+path);
  const team=process.env.VERCEL_TEAM_ID;
  if(team) url.searchParams.set("teamId",team);
  return fetch(url,{signal,method:body?"POST":"GET",redirect:"error",cache:"no-store",
    headers:{Authorization:"Bearer "+process.env.VERCEL_TOKEN,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined});
}

// Input has just passed full ZIP validation, including path, size, link and CRC checks.
export async function packageApp(input:Buffer,project:ProjectResult,signal:AbortSignal) {
  if (!project.root || project.status!=="found" || blockers(project).length) throw new Error();
  const prefix=project.root==="."?"":project.root+"/";
  const zip=await fromBufferPromise(input,{lazyEntries:true,strictFileNames:true});
  const files:{file:string;encoding:"base64";data:string}[]=[];
  let total=0;
  try {
    for await (const entry of zip.eachEntry()) {
      signal.throwIfAborted();
      if(entry.fileName.endsWith("/") || !entry.fileName.startsWith(prefix)) continue;
      const file=entry.fileName.slice(prefix.length);
      if(/(^|\/)(?:node_modules|\.git|\.vercel|\.next|\.env(?:\..*)?|\.npmrc|\.yarnrc(?:\.yml)?|\.ssh|\.aws|\.netrc|\.pypirc|id_rsa|id_ed25519|credentials(?:\.json)?)(?:\/|$)|\.(pem|key|pfx|p12|sqlite|db|log|zip)$/i.test(file)) continue;
      total+=entry.uncompressedSize;
      if(total>12*1024*1024 || files.length>=1000) throw new Error();
      const stream=await zip.openReadStreamPromise(entry);
      const data=Buffer.alloc(entry.uncompressedSize);
      try {
        let offset=0;
        for await(const chunk of stream) {
          signal.throwIfAborted();
          data.set(chunk,offset);
          offset+=chunk.length;
        }
        if(offset!==data.length) throw new Error();
        files.push({file,encoding:"base64",data:data.toString("base64")});
      } finally {data.fill(0);}
    }
    if (!files.some(f=>f.file==="package.json")) throw new Error();
    return files;
  } finally {zip.close();}
}

const reply=(state:string,extra:Record<string,string>={})=>
  Response.json({state,...extra},{headers:{"Cache-Control":"no-store"}});
export async function launch(request:Request,input:Buffer,project:ProjectResult,signal:AbortSignal) {
  const mode=request.headers.get("x-launchpad-launch");
  const real=mode==="vercel";
  if (mode!=="simulate" && (!real || !directEnabled(request) ||
      request.headers.get("x-launchpad-confirm")!=="publish-reviewed-files")) return reply("blocked");
  if (project.status!=="found" || blockers(project).length) return reply("blocked");
  if (real && project.environment?.items.some(i=>i.status==="Likely required" && !["PORT","BIND_HOST"].includes(i.name)))
    return reply("settings");
  let files;
  try {files=await packageApp(input,project,signal);} catch {return reply("packageError");}
  if (!real) return reply("simulated",{count:String(files.length)});
  try {
    const result=await api("",signal,{name:"launchpad-"+randomUUID().slice(0,12),target:"production",files,
      projectSettings:{nodeVersion:nodeTarget(project)}});
    if (!result.ok) return reply(result.status>=500?"uncertain":"rejected");
    const data=await result.json();
    if (typeof data.id!=="string" || !/^dpl_[a-zA-Z0-9]+$/.test(data.id)) return reply("uncertain");
    return reply("building",{id:data.id});
  } catch {return reply("uncertain");}
  finally {files.length=0;}
}

export async function reachable(url:string,signal:AbortSignal) {
  if(!/^https:\/\/[a-z0-9-]+\.(?:vercel\.app|onrender\.com)\/?$/.test(url)) return false;
  try {
    const response=await fetch(url,{redirect:"manual",cache:"no-store",credentials:"omit",
      signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])});
    await response.body?.cancel();
    return response.ok && !response.headers.has("x-vercel-error");
  } catch {return false;}
}

export async function status(request:Request) {
  const id=request.headers.get("x-launchpad-id");
  if (!directEnabled(request) || !id || !/^dpl_[a-zA-Z0-9]{1,100}$/.test(id)) return reply("blocked");
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);
  try {
    const response=await api("/"+id,signal);
    if (!response.ok) return reply("paused");
    const data=await response.json();
    if (data.id!==id) return reply("paused");
    if (data.readyState==="READY") {
      const url="https://"+data.url;
      return await reachable(url,signal)?reply("verified",{url}):reply("unverified");
    }
    if (["ERROR","CANCELED"].includes(data.readyState)) {
      const message=typeof data.errorMessage==="string" ? data.errorMessage : "";
      return reply("failed",{cause:data.readyState==="CANCELED"?"stopped":diagnose(message)});
    }
    return reply("building");
  } catch {return reply("paused");}
}
