import {AsyncLocalStorage} from "node:async_hooks";
import {randomBytes} from "node:crypto";
import {localBrowser} from "./render";

type Session={binding:string;token:string;team?:string;expires:number};
type Store={sessions:Map<string,Session>;pending:Map<string,{origin:string;nonce:string;expires:number}>;scope:AsyncLocalStorage<Session|undefined>};
const globalStore=globalThis as typeof globalThis & {launchpadVercel?:Store};
const store=globalStore.launchpadVercel??={sessions:new Map(),pending:new Map(),scope:new AsyncLocalStorage<Session|undefined>()};
const nonce=()=>randomBytes(32).toString("hex");
function clean(){
  for(const map of [store.sessions,store.pending]) for(const [key,item] of map) if(item.expires<=Date.now()) map.delete(key);
}
function cookie(req:Request,key:string){
  return req.headers.get("cookie")?.split(";").map(v=>v.trim()).find(v=>v.startsWith(key+"="))?.slice(key.length+1)??"";
}
export function withSession<T>(req:Request,fn:()=>T){
  clean();
  const session=localBrowser(req)?store.sessions.get(cookie(req,"lp_host")):undefined;
  return store.scope.run(session,fn);
}
export const sessionBinding=()=>store.scope.getStore()?.binding??"";
export function credentials(){
  const session=store.scope.getStore();
  if(session) return session;
  if(process.env.LAUNCHPAD_VERCEL==="1" && process.env.VERCEL_TOKEN)
    return {token:process.env.VERCEL_TOKEN,team:process.env.VERCEL_TEAM_ID};
}
function config(){
  const {VERCEL_CLIENT_ID:id,VERCEL_CLIENT_SECRET:secret,VERCEL_INTEGRATION_SLUG:slug,VERCEL_REDIRECT_URI:uri}=process.env;
  if(id && secret && slug && /^[a-z0-9-]+$/.test(slug) && uri && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/vercel$/.test(uri))
    return {id,secret,slug,uri};
}
export function authMode(req:Request){
  return store.scope.getStore()?"session":config()?.uri===req.headers.get("origin")+"/api/vercel"?"ready":"off";
}
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
function set(res:Response,key:string,value:string,age:number){
  res.headers.append("Set-Cookie",key+"="+value+"; Path=/api; HttpOnly; SameSite=Lax; Max-Age="+age);
  return res;
}
export function begin(req:Request){
  clean();
  if(!localBrowser(req)) return new Response(null,{status:403});
  if(req.headers.get("x-launchpad-action")==="disconnect"){
    store.sessions.delete(cookie(req,"lp_host"));
    return set(Response.json({ok:true},{headers}),"lp_host","",0);
  }
  const c=config();
  if(!c || c.uri!==req.headers.get("origin")+"/api/vercel" || store.pending.size>=30) return new Response(null,{status:400});
  const state=nonce(),binding=nonce();
  store.pending.set(state,{nonce:binding,origin:new URL(c.uri).origin,expires:Date.now()+600000});
  return set(Response.json({url:"https://vercel.com/integrations/"+c.slug+"/new?state="+state},{headers}),"lp_state",binding,600);
}
export async function callback(req:Request){
  clean();
  const c=config(),url=new URL(req.url);
  const state=url.searchParams.get("state")??"",code=url.searchParams.get("code");
  const pending=store.pending.get(state);
  if(!c || !pending || req.headers.get("host")!==new URL(c.uri).host || pending.origin!==new URL(c.uri).origin ||
    cookie(req,"lp_state")!==pending.nonce) return new Response("Invalid or expired connection.",{status:400,headers});
  store.pending.delete(state);
  const finish=(ok:boolean)=>set(new Response(null,{status:303,headers:{...headers,Location:pending.origin+"/?hosting="+(ok?"connected":"failed")}}),"lp_state","",0);
  if(!code || code.length>2048) return finish(false);
  try{
    const r=await fetch("https://api.vercel.com/v2/oauth/access_token",{method:"POST",redirect:"error",cache:"no-store",
      body:new URLSearchParams({client_id:c.id,client_secret:c.secret,code,redirect_uri:c.uri}),signal:AbortSignal.timeout(12000)});
    if(!r.ok) return finish(false);
    const data=await r.json();
    if(typeof data.access_token!=="string" || !data.access_token || data.team_id!=null && !/^team_[a-zA-Z0-9]+$/.test(data.team_id)) return finish(false);
    const seconds=Math.min(3600,Number(data.expires_in??3600));
    if(!Number.isFinite(seconds) || seconds<1) return finish(false);
    store.sessions.delete(cookie(req,"lp_host"));
    const sid=nonce();
    store.sessions.set(sid,{binding:nonce(),token:data.access_token,team:data.team_id??undefined,expires:Date.now()+seconds*1000});
    return set(finish(true),"lp_host",sid,Math.floor(seconds));
  }catch{return finish(false);}
}
