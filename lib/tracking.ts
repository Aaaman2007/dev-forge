import {member,saveRun,updateRun} from "./workspace";
import {withSession} from "./vercel-session";
import {status} from "./monitor";

// No archive, provider key or original request is retained. Poll only for a
// confirmed submission, for at most 15 minutes and only while its login is valid.
const watchers=new Set<string>();
export function follow(req:Request,host:string,id:string,label:string){
  const owner=saveRun(req,host,id,label);
  if(!owner||watchers.size>=12)return;
  const key=[owner,host,id].join("/");
  if(watchers.has(key))return;
  const headers=new Headers({"x-launchpad-provider":host,"x-launchpad-id":id});
  for(const name of ["origin","host","sec-fetch-site"])headers.set(name,req.headers.get(name)??"");
  headers.set("cookie",(req.headers.get("cookie")??"").split(";").map(k=>k.trim()).filter(k=>/^lp_(workspace|railway|host|netlify)=[a-f0-9]{64}$/.test(k)).join("; "));
  watch(key,owner,host,id,new Request(new URL("/api/launch",req.url),{headers,method:"POST"}));
}
function watch(key:string,owner:number,host:string,id:string,req:Request){
  watchers.add(key);
  let count=0;
  async function tick(){
    let scheduled=false;
    try{
      if(member(req)?.id!==owner)return;
      const response=await withSession(req,()=>status(req));
      const info=await response.json();
      const state=info.state==="blocked"?"paused":info.state;
      updateRun(req,host,id,state,info.url);
      if(state==="building" && ++count<60){
        scheduled=true;
        setTimeout(tick,15000).unref();
        return;
      }
    }catch{/* Leave the last observation for manual recovery. */}
    finally{if(!scheduled)watchers.delete(key);}
  }
  setTimeout(tick,15000).unref();
}
