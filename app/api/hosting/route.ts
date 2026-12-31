import {connections} from "../../../lib/hosting";
import {uploadBudget} from "../../../lib/admission";
const admit=uploadBudget(10);
export function POST(request:Request){
  if(!admit(Date.now())) return Response.json([],{status:429});
  return connections(request);
}
