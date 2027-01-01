import {begin,callback} from "../../../lib/vercel-session";
export const runtime="nodejs";
export function POST(request:Request){return begin(request,"railway");}
export function GET(request:Request){return callback(request,"railway");}
