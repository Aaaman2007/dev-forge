import {NextResponse,type NextRequest} from "next/server";
import {member,accounts} from "./lib/workspace";

export function proxy(req:NextRequest){
  const host=req.headers.get("host")??"";
  if(!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host))return new Response("Launchpad requires a private loopback server.",{status:403});
  if(accounts() && req.nextUrl.pathname!=="/api/workspace" && req.nextUrl.pathname!=="/api/workspace/social"){
    if(!member(req))return NextResponse.json({state:"login"},{status:401});
    if(req.method!=="GET" && (req.headers.get("origin")!=="http://"+host || req.headers.get("sec-fetch-site")!=="same-origin"))
      return new Response(null,{status:403});
  }
  return NextResponse.next();
}
export const config={matcher:"/api/:path*"};
