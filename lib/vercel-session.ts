import {accounts,workspaceKey} from "./workspace";
import {AsyncLocalStorage} from "node:async_hooks";
import {randomBytes,createHash} from "node:crypto";
import {localBrowser} from "./render";

type Provider="vercel"|"railway"|"netlify";
type Host=Provider|"render";
type Session={owner?:string;host:Host;environment?:string;manual?:boolean;project?:string;binding:string;token:string;team?:string;expires:number};
type Store={sessions:Map<string,Session>;pending:Map<string,{owner?:string;host:Provider;verifier:string;origin:string;nonce:string;expires:number}>;scope:AsyncLocalStorage<Partial<Record<Host,Session>>>};
const globalStore=globalThis as typeof globalThis & {launchpadVercel?:Store};
const store=globalStore.launchpadVercel??={sessions:new Map(),pending:new Map(),scope:new AsyncLocalStorage<Partial<Record<Host,Session>>>()};
const nonce=()=>randomBytes(32).toString("hex");
function clean(){
  for(const map of [store.sessions,store.pending]) for(const [key,item] of map) if(item.expires<=Date.now()) map.delete(key);
}
function cookie(req:Request,key:string){
  return req.headers.get("cookie")?.split(";").map(v=>v.trim()).find(v=>v.startsWith(key+"="))?.slice(key.length+1)??"";
}
export function withSession<T>(req:Request,fn:()=>T){
  clean();
  const scoped:Partial<Record<Host,Session>>={};
  if(localBrowser(req)) for(const host of ["vercel","railway","render","netlify"] as const){
    const session=store.sessions.get(cookie(req,key(host)));
    if(session?.host===host&&(!accounts()||!!session.owner&&session.owner===workspaceKey(req)))scoped[host]=session;
  }
  return store.scope.run(scoped,fn);
}
const key=(host:Host)=>host==="vercel"?"lp_host":"lp_"+host;
export const selected=(host:Host)=>store.scope.getStore()?.[host];
export const sessionBinding=(host:Host="vercel")=>store.scope.getStore()?.[host]?.binding??"";
export function credentials(host:Provider="vercel"){
  const session=store.scope.getStore()?.[host];
  if(session)return session;
  if(accounts())return;
  if(host==="railway")return process.env.LAUNCHPAD_RAILWAY==="1" && process.env.RAILWAY_API_TOKEN?
    {token:process.env.RAILWAY_API_TOKEN,team:undefined}:undefined;
  if(host==="netlify")return;
  if(process.env.LAUNCHPAD_VERCEL==="1" && process.env.VERCEL_TOKEN)
    return {token:process.env.VERCEL_TOKEN,team:process.env.VERCEL_TEAM_ID};
}
export function vercelProject(){
  const session=store.scope.getStore()?.vercel;
  return session?.manual||accounts()?session?.project:process.env.VERCEL_PROJECT_ID;
}

export function connectLocal(req:Request,token:string,team:string,project?:string){
  clean();
  if(!localBrowser(req))return new Response(null,{status:403});
  const sid=nonce();
  store.sessions.delete(cookie(req,key("vercel")));
  const session:Session={owner:workspaceKey(req),host:"vercel",manual:true,binding:nonce(),team,token,project,expires:Date.now()+3600000};
  store.sessions.set(sid,session);
  setTimeout(()=>store.sessions.delete(sid),3600000).unref();
  return set(Response.json({ok:true},{headers}),key("vercel"),sid,3600);
}

function config(host:Provider){
  if(host==="netlify"){
    const {NETLIFY_CLIENT_ID:id,NETLIFY_CLIENT_SECRET:secret,NETLIFY_REDIRECT_URI:uri}=process.env;
    if(id&&secret&&uri&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/netlify$/.test(uri))return {id,secret,uri,slug:""};
    return;
  }
  if(host==="railway"){
    const {RAILWAY_CLIENT_ID:id,RAILWAY_CLIENT_SECRET:secret,RAILWAY_REDIRECT_URI:uri}=process.env;
    if(id && secret && uri && /^http:\/\/127\.0\.0\.1(:\d+)?\/api\/railway$/.test(uri))return {id,secret,uri,slug:""};
    return;
  }
  const {VERCEL_CLIENT_ID:id,VERCEL_CLIENT_SECRET:secret,VERCEL_INTEGRATION_SLUG:slug,VERCEL_REDIRECT_URI:uri}=process.env;
  if(id && secret && slug && /^[a-z0-9-]+$/.test(slug) && uri && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/vercel$/.test(uri))
    return {id,secret,slug,uri};
}
export function authMode(req:Request,host:Provider="vercel"){
  return sessionBinding(host)?"session":config(host)?.uri===req.headers.get("origin")+"/api/"+host?"ready":"off";
}
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
function set(res:Response,key:string,value:string,age:number){
  res.headers.append("Set-Cookie",key+"="+value+"; Path=/api; HttpOnly; SameSite=Lax; Max-Age="+age);
  return res;
}
export function begin(req:Request,host:Provider="vercel"){
  clean();
  if(!localBrowser(req)) return new Response(null,{status:403});
  if(req.headers.get("x-launchpad-action")==="disconnect"){
    store.sessions.delete(cookie(req,key(host)));
    return set(Response.json({ok:true},{headers}),key(host),"",0);
  }
  const c=config(host);
  if(!c || c.uri!==req.headers.get("origin")+"/api/"+host || store.pending.size>=30) return new Response(null,{status:400});
  const state=nonce(),binding=nonce();
  const verifier=nonce();
  store.pending.set(state,{owner:workspaceKey(req),host,verifier,nonce:binding,origin:new URL(c.uri).origin,expires:Date.now()+600000});
  const params=new URLSearchParams({client_id:c.id,redirect_uri:c.uri,response_type:"code",scope:"openid project:member",
    state,code_challenge_method:"S256",code_challenge:createHash("sha256").update(verifier).digest("base64url")});
  const url=host==="netlify"?"https://app.netlify.com/authorize?"+new URLSearchParams({client_id:c.id,redirect_uri:c.uri,response_type:"code",state}):host==="railway"?"https://backboard.railway.com/oauth/auth?"+params:"https://vercel.com/integrations/"+c.slug+"/new?state="+state;
  return set(Response.json({url},{headers}),"lp_state",binding,600);
}
export async function callback(req:Request,host:Provider="vercel"){
  clean();
  const c=config(host),url=new URL(req.url);
  const state=url.searchParams.get("state")??"",code=url.searchParams.get("code");
  const pending=store.pending.get(state);
  if(!c || !pending || (accounts() && pending.owner!==workspaceKey(req)) || pending.host!==host || req.headers.get("host")!==new URL(c.uri).host || pending.origin!==new URL(c.uri).origin ||
    cookie(req,"lp_state")!==pending.nonce) return new Response("Invalid or expired connection.",{status:400,headers});
  store.pending.delete(state);
  const finish=(ok:boolean)=>set(new Response(null,{status:303,headers:{...headers,Location:pending.origin+"/?hosting="+(ok?"connected":"failed")}}),"lp_state","",0);
  if(!code || code.length>2048) return finish(false);
  try{
    const railway=host==="railway";
    if(railway && url.searchParams.get("iss")!=="https://backboard.railway.com")return finish(false);
    const r=await fetch(host==="netlify"?"https://api.netlify.com/oauth/token":railway?"https://backboard.railway.com/oauth/token":"https://api.vercel.com/v2/oauth/access_token",{method:"POST",redirect:"error",cache:"no-store",
      headers:railway?{Authorization:"Basic "+Buffer.from(c.id+":"+c.secret).toString("base64")}:undefined,
      body:railway?new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:c.uri,code_verifier:pending.verifier}):new URLSearchParams({client_id:c.id,client_secret:c.secret,code,redirect_uri:c.uri,...(host==="netlify"?{grant_type:"authorization_code"}:{})}),signal:AbortSignal.timeout(12000)});
    if(!r.ok) return finish(false);
    const data=await r.json();
    if(typeof data.access_token!=="string" || !data.access_token || data.team_id!=null && !/^team_[a-zA-Z0-9]+$/.test(data.team_id)) return finish(false);
    const seconds=Math.min(3600,Number(data.expires_in??3600));
    if(!Number.isFinite(seconds) || seconds<1) return finish(false);
    store.sessions.delete(cookie(req,key(host)));
    const sid=nonce();
    store.sessions.set(sid,{owner:workspaceKey(req),host,binding:nonce(),token:data.access_token,team:data.team_id??undefined,expires:Date.now()+seconds*1000});
    return set(finish(true),key(host),sid,Math.floor(seconds));
  }catch{return finish(false);}
}

export type DestinationHost="railway"|"netlify"|"render";
export function chooseDestination(req:Request,host:DestinationHost,token:string,project:string,environment?:string,expiry?:number){
  clean();
  const sid=nonce();
  const expires=Math.min(expiry??Infinity,Date.now()+3600000);
  if(!localBrowser(req)||expires<=Date.now()||store.sessions.size>=100)return new Response(null,{status:403});
  store.sessions.delete(cookie(req,key(host)));
  store.sessions.set(sid,{owner:workspaceKey(req),host,manual:true,binding:nonce(),token,project,environment,expires});
  setTimeout(()=>store.sessions.delete(sid),expires-Date.now()).unref();
  return set(Response.json({ok:true},{headers}),key(host),sid,Math.floor((expires-Date.now())/1000));
}
export function disconnectDestination(req:Request,host:DestinationHost){
  if(!localBrowser(req))return new Response(null,{status:403});
  store.sessions.delete(cookie(req,key(host)));
  return set(Response.json({ok:true},{headers}),key(host),"",0);
}
