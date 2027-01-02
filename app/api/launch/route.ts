import {follow} from "../../../lib/tracking";
import {ownsRun,updateRun,accounts} from "../../../lib/workspace";
import {withSession} from "../../../lib/vercel-session";
import { status } from "../../../lib/monitor";
import { uploadBudget } from "../../../lib/admission";
const admit=uploadBudget(60);
async function handle(request:Request) {
  if (!admit(Date.now())) return Response.json({state:"paused"},{status:429});
  const provider=request.headers.get("x-launchpad-provider")??"vercel",id=request.headers.get("x-launchpad-id")??"";
  const resume=request.headers.get("x-launchpad-resume")==="1";
  if(resume&&(request.headers.has("x-launchpad-action")||!ownsRun(request,provider,id)))return Response.json({state:"blocked"},{status:403});
  const result=await status(request);
  if(accounts()&&!request.headers.get("x-launchpad-action")){
    try{
      const {state,url}=await result.clone().json();
      updateRun(request,provider,id,state,url);
      if(resume&&state==="building")follow(request,provider,id,"Project");
    }catch{/* Return provider state if history is unavailable. */}
  }
  return result;
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
