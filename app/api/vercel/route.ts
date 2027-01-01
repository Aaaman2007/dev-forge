import {begin,callback} from "../../../lib/vercel-session";
export const runtime="nodejs";
export function POST(request:Request){return begin(request);}
export function GET(request:Request){return callback(request);}
