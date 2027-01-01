import {withSession} from "../../../lib/vercel-session";
import {connections} from "../../../lib/hosting";
import {uploadBudget} from "../../../lib/admission";
const admit=uploadBudget(10);
function handle(request:Request){
  if(!admit(Date.now())) return Response.json([],{status:429});
  return connections(request);
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
