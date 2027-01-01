import {withSession} from "../../../lib/vercel-session";
import { status } from "../../../lib/monitor";
import { uploadBudget } from "../../../lib/admission";
const admit=uploadBudget(60);
async function handle(request:Request) {
  if (!admit(Date.now())) return Response.json({state:"paused"},{status:429});
  return status(request);
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
