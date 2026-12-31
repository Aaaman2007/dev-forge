import {events} from "./hosting";
import { diagnose, type Cause } from "./diagnosis";
import { render, renderConfig } from "./render";

const cap=512*1024;
async function messages(response:Response) {
  const reader=response.body?.getReader();
  if (!reader) throw new Error();
  const bytes=Buffer.alloc(cap);
  let used=0;
  try {
    if (!response.ok || Number(response.headers.get("content-length"))>cap) throw new Error();
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      if (used+value.length>cap) throw new Error();
      bytes.set(value,used);
      used+=value.length;
    }
    const {logs}=JSON.parse(bytes.toString("utf8",0,used));
    if (!Array.isArray(logs)) throw new Error();
    return logs.slice(0,100).map(row=>typeof row?.message==="string"?row.message.slice(0,2400):"").join("\n");
  } finally {
    bytes.fill(0);
    await reader.cancel().catch(()=>{});
  }
}

type Failure={status:string;startedAt?:string;finishedAt?:string;buildId?:string};
export async function diagnoseFailure(id:string,deploy:Failure,signal:AbortSignal):Promise<Cause> {
  const text=await readLogs(id,deploy,signal);
  return text===undefined?"unavailable":text===null?"stopped":diagnose(text);
}
export async function buildEvents(id:string,deploy:Failure,signal:AbortSignal){
  const text=await readLogs(id,{...deploy,status:"build_failed",finishedAt:deploy.finishedAt??new Date().toISOString()},signal);
  return events(text?.split("\n")??[]);
}
async function readLogs(id:string,deploy:Failure,signal:AbortSignal) {
  if (["canceled","deactivated"].includes(deploy.status)) return null;
  const start=Date.parse(deploy.startedAt??"");
  const end=Date.parse(deploy.finishedAt??"");
  const config=renderConfig();
  if (!config || !Number.isFinite(start) || !Number.isFinite(end) || end<=start || end-start>86400000)
    return undefined;
  try {
    const data=await render("",signal,undefined,id);
    if (data.id!==id || typeof data.ownerId!=="string" || !/^[a-z]+-[a-z0-9]+$/.test(data.ownerId) ||
        (config.owner && data.ownerId!==config.owner)) return undefined;
    const query=new URLSearchParams({resource:id,ownerId:data.ownerId,startTime:new Date(start).toISOString(),
      endTime:new Date(end).toISOString(),limit:"100",direction:"backward",
      type:deploy.status==="build_failed"?"build":"app"});
    if (deploy.status==="build_failed" && typeof deploy.buildId==="string" && /^[a-z]+-[a-z0-9]+$/.test(deploy.buildId))
      query.set("build",deploy.buildId);
    const response=await fetch("https://api.render.com/v1/logs?"+query,{
      signal,redirect:"error",cache:"no-store",headers:{Authorization:"Bearer "+config.key},
    });
    return messages(response).catch(()=>undefined);
  } catch {return undefined;}
}
