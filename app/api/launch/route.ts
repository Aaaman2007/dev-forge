import {updateRun,accounts} from "../../../lib/workspace";
import {withSession} from "../../../lib/vercel-session";
import { status } from "../../../lib/monitor";
import { uploadBudget } from "../../../lib/admission";
const admit=uploadBudget(60);
async function handle(request:Request) {
  if (!admit(Date.now())) return Response.json({state:"paused"},{status:429});
  const result=await status(request);
  if(accounts()&&!request.headers.get("x-launchpad-action")){
    try{
      const {state,url}=await result.clone().json();
      updateRun(request,request.headers.get("x-launchpad-provider")??"vercel",request.headers.get("x-launchpad-id")??"",state,url);
    }catch{/* Return provider state if history is unavailable. */}
  }
  return result;
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
