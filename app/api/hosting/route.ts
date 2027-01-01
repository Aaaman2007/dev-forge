import {withSession} from "../../../lib/vercel-session";
import {connections,preflight} from "../../../lib/hosting";
import {uploadBudget} from "../../../lib/admission";
const admit=uploadBudget(10);
function handle(request:Request){
  if(!admit(Date.now())) return Response.json([],{status:429});
  if(request.headers.get("x-launchpad-action")==="preflight")return preflight(request);
  return connections(request);
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
