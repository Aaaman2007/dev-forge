import { status } from "../../../lib/publish";
import { uploadBudget } from "../../../lib/admission";
const admit=uploadBudget(60);
export async function POST(request:Request) {
  if (!admit(Date.now())) return Response.json({state:"paused"},{status:429});
  return status(request);
}
