import {instance,configured,railwayService} from "../../../../lib/hosting";
import {sessionBinding,withSession} from "../../../../lib/vercel-session";
import {localBrowser} from "../../../../lib/render";
import {repositoryId} from "../../../../lib/repository";
import {uploadBudget} from "../../../../lib/admission";
import {checkRailway} from "../../../../lib/railway-check";

const limit=uploadBudget(12);
const reply=(data:object)=>Response.json(data,{headers:{"Cache-Control":"no-store"}});
export function POST(req:Request){
  return withSession(req,async()=>{
    const {serviceId,environmentId}=instance();
    const header=(k:string)=>req.headers.get("x-launchpad-"+k);
    const repo=header("github");
    if(!localBrowser(req)||!configured("railway")||!limit(Date.now())||
      !repo||repositoryId("https://github.com/"+repo)!==repo||serviceId+"."+environmentId!==header("target")||
      (header("account")??"")!==sessionBinding("railway"))return reply({state:"blocked"});
    const signal=AbortSignal.any([req.signal,AbortSignal.timeout(15000)]);
    try{
      const service=await railwayService(signal);
      if(service?.source?.repo?.replace(/^https:\/\/github\.com\//i,"").replace(/\.git$/i,"").toLowerCase()!==repo.toLowerCase()||
        !["/","",null].includes(service.rootDirectory))return reply({state:"mismatch"});
      return reply(await checkRailway((header("settings")??"").split(","),signal));
    }catch{return reply({state:"unknown"});}
  });
}
