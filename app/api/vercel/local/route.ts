import {uploadBudget} from "../../../../lib/admission";
import {localBrowser} from "../../../../lib/render";
import {connectLocal} from "../../../../lib/vercel-session";

export const runtime="nodejs";
const admit=uploadBudget(10);
const fail=(reason:string,status=400)=>Response.json({reason},{status,headers:{"Cache-Control":"no-store"}});

export async function POST(req:Request){
  if(!localBrowser(req))return fail("local",403);
  if(!admit(Date.now()))return fail("limit",429);
  if(req.headers.get("content-type")!=="application/octet-stream" || req.headers.has("content-encoding") ||
    !req.body || !/^\d{1,4}$/.test(req.headers.get("content-length")??"") ||
    Number(req.headers.get("content-length"))>512)return fail("invalid");
  const slug=req.headers.get("x-launchpad-team")??"";
  const name=req.headers.get("x-launchpad-project")??"";
  if(slug && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug))return fail("team");
  if(name && !/^[a-z0-9][a-z0-9._-]{0,99}$/.test(name))return fail("project");
  const reader=req.body.getReader();
  const buffer=new Uint8Array(512);
  let size=0;
  try{
    while(true){
      const chunk=await reader.read();
      if(chunk.done)break;
      if(size+chunk.value.length>buffer.length)return fail("invalid");
      buffer.set(chunk.value,size);
      size+=chunk.value.length;
    }
    const token=new TextDecoder().decode(buffer.subarray(0,size));
    if(size!==Number(req.headers.get("content-length")) || !/^[A-Za-z0-9._~-]{16,512}$/.test(token))return fail("invalid");
    const signal=AbortSignal.any([req.signal,AbortSignal.timeout(12000)]);
    const read=async(path:string)=>{
      const r=await fetch("https://api.vercel.com"+path,{method:"GET",signal,redirect:"error",cache:"no-store",
        headers:{Authorization:"Bearer "+token}});
      if(!r.ok){await r.body?.cancel();return null;}
      return r.json();
    };
    const data=await read("/v2/teams?limit=20");
    if(!Array.isArray(data?.teams))return fail("invalid");
    const teams=data.teams.filter((t:{slug?:string})=>!slug||t?.slug===slug);
    if(teams.length!==1 || (!slug && data.pagination?.next))return fail("team");
    const team=teams[0].id;
    if(typeof team!=="string" || !/^team_[a-zA-Z0-9]{1,100}$/.test(team))return fail("team");
    const account=await read("/v2/teams/"+team);
    if(account?.id!==team || (slug && account.slug!==slug))return fail("team");
    if(account.billing?.plan!=="hobby")return fail("plan");
    let project:string|undefined;
    if(name){
      const target=await read("/v9/projects/"+name+"?teamId="+team);
      if(target?.name!==name || target?.accountId!==team || typeof target?.id!=="string" ||
        !/^prj_[a-zA-Z0-9]+$/.test(target.id))return fail("project");
      project=target.id;
    }
    return connectLocal(req,token,team,project);
  }catch{return fail("unavailable",502);}
  finally{buffer.fill(0);await reader.cancel().catch(()=>{});}
}
