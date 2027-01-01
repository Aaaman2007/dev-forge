import {workspace} from "../../../lib/workspace";
export const runtime="nodejs";
export function POST(req:Request){return workspace(req);}
