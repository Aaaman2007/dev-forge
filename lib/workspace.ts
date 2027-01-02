import {identity} from "./identity";
import {sensitiveLabel} from "./privacy";
import {DatabaseSync} from "node:sqlite";
import {mkdirSync} from "node:fs";
import {join} from "node:path";
import {homedir} from "node:os";
import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {localBrowser} from "./render";
import {uploadBudget} from "./admission";

export const accounts=()=>process.env.LAUNCHPAD_ACCOUNTS==="1";
const token=()=>randomBytes(32).toString("hex");
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const maxAge=8*3600;
const attempt=uploadBudget(12);
const socialAttempt=uploadBudget(12);
let active=0;
const stores=new Map<string,DatabaseSync>();
function database(){
  const dir=process.env.LAUNCHPAD_DATA_DIR||join(homedir(),".launchpad");
  const existing=stores.get(dir);
  if(existing)return existing;
  mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(join(dir,"workspace.sqlite"));
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS member(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,proof BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS linked(provider TEXT,subject TEXT UNIQUE,owner INTEGER REFERENCES member(id) ON DELETE CASCADE,PRIMARY KEY(provider,owner));
    CREATE TABLE IF NOT EXISTS challenge(state TEXT PRIMARY KEY,browser TEXT,provider TEXT,verifier TEXT,session TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS login(key TEXT PRIMARY KEY,owner INTEGER REFERENCES member(id) ON DELETE CASCADE,expires INTEGER);
    CREATE TABLE IF NOT EXISTS fresh_identity(session TEXT PRIMARY KEY REFERENCES login(key) ON DELETE CASCADE,expires INTEGER);
    CREATE TABLE IF NOT EXISTS release(owner INTEGER REFERENCES member(id) ON DELETE CASCADE,provider TEXT,job TEXT,label TEXT,created INTEGER,state TEXT,url TEXT,PRIMARY KEY(owner,provider,job));
    CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,owner INTEGER REFERENCES member(id) ON DELETE CASCADE,created INTEGER,kind TEXT,label TEXT);
    CREATE INDEX IF NOT EXISTS owner_items ON activity(owner,id);`);
  stores.set(dir,db);
  return db;
}
function proof(pass:string,salt:string){
  return new Promise<Buffer>((resolve,reject)=>scrypt(pass,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024},(err,key)=>err?reject(err):resolve(key)));
}
export function workspaceKey(req:Request){
  const key=req.headers.get("cookie")?.match(/(?:^|;\s*)lp_workspace=([a-f0-9]{64})(?:;|$)/)?.[1];
  return key?hash(key):"";
}
export function member(req:Request){
  if(!accounts())return;
  const key=workspaceKey(req);
  if(!key)return;
  return database().prepare("SELECT member.id,name FROM member JOIN login ON member.id=login.owner WHERE key=? AND expires>?").get(key,Date.now()) as {id:number;name:string}|undefined;
}
export function recordActivity(req:Request,kind:"scan"|"copy"|"simulate"|"submission"|"login"|"register",label:string){
  if(!accounts())return;
  try{
    const user=member(req);
    if(!user)return;
    const db=database();
    db.prepare("INSERT INTO activity(owner,created,kind,label) VALUES(?,?,?,?)").run(user.id,Date.now(),kind,sensitiveLabel(label)?"Project":label);
    db.prepare("DELETE FROM activity WHERE owner=? AND id NOT IN (SELECT id FROM activity WHERE owner=? ORDER BY id DESC LIMIT 100)").run(user.id,user.id);
  }catch{/* A history failure must never trigger a second submission. */}
}
function reply(state:string,extra:object={},status=200){
  return Response.json({state,...extra},{status,headers:{"Cache-Control":"no-store"}});
}
function cookies(res:Response,value:string){
  res.headers.append("Set-Cookie","lp_workspace="+value+"; HttpOnly; Path=/api; SameSite=Lax; Max-Age="+(value?maxAge:0));
  for(const key of ["lp_host","lp_railway","lp_netlify","lp_render","lp_state","lp_pick"])res.headers.append("Set-Cookie",key+"=; HttpOnly; Path=/api; SameSite=Lax; Max-Age=0");
  return res;
}
export async function workspace(req:Request){
  if(!accounts())return reply("off");
  if(!localBrowser(req))return reply("blocked",{},403);
  const action=req.headers.get("x-launchpad-action")??"current";
  const user=member(req);
  const host=req.headers.get("host")!;
  const providers=["github","google"].filter(name=>identity(name,host));
  if(action==="social"||action==="unlink"){
    const provider=req.headers.get("x-launchpad-provider")??"";
    if(action==="unlink"&&user){
      database().prepare("DELETE FROM linked WHERE owner=? AND provider=?").run(user.id,provider);
      database().prepare("DELETE FROM login WHERE owner=? AND key<>?").run(user.id,workspaceKey(req));
      database().prepare("DELETE FROM fresh_identity WHERE session=?").run(workspaceKey(req));
      return reply("ok");
    }
    const api=identity(provider,host);
    if(!api||!socialAttempt(Date.now()))return reply("blocked",{},403);
    const state=token(),verifier=token(),browser=token();
    database().prepare("DELETE FROM challenge WHERE expires<=?").run(Date.now());
    database().prepare("INSERT INTO challenge VALUES(?,?,?,?,?,?)").run(hash(state),hash(browser),provider,verifier,user?workspaceKey(req):"",Date.now()+300000);
    const res=reply("continue",{url:api.authorize(state,verifier)});
    res.headers.append("Set-Cookie","lp_sign="+browser+"; HttpOnly; Path=/api/workspace/social; SameSite=Lax; Max-Age=300");
    return res;
  }
  const fresh=()=>!!database().prepare("SELECT 1 FROM fresh_identity WHERE session=? AND expires>?").get(workspaceKey(req),Date.now());
  if(action==="current")return user?reply("active",{providers,canReset:fresh(),linked:database().prepare("SELECT provider FROM linked WHERE owner=?").all(user.id).map(row=>row.provider),name:user.name,runs:database().prepare("SELECT provider,job,label,created,state,url FROM release WHERE owner=? ORDER BY created DESC LIMIT 20").all(user.id),items:database().prepare("SELECT created,kind,label FROM activity WHERE owner=? ORDER BY id DESC LIMIT 30").all(user.id)}):reply("guest",{providers});
  if(action==="logout"){
    database().prepare("DELETE FROM login WHERE key=?").run(workspaceKey(req));
    return cookies(reply("guest"),"");
  }
  if(!["register","login","delete","reset"].includes(action)||req.headers.get("content-type")!=="application/json"||
    !/^[1-9]\d{0,3}$/.test(req.headers.get("content-length")??"")||Number(req.headers.get("content-length"))>1024)return reply("invalid",{},400);
  if(!attempt(Date.now())||active>=2)return reply("limit",{},429);
  active++;
  try{
    const {name,password}=await req.json();
    if(typeof name!=="string"||!/^[-a-z0-9_]{3,32}$/.test(name)||typeof password!=="string"||password.length<12||password.length>128)return reply("invalid",{},400);
    const db=database();
    const row=db.prepare("SELECT id,salt,proof FROM member WHERE name=?").get(name) as {id:number;salt:string;proof:Uint8Array}|undefined;
    if(action==="reset"){
      if(!user||user.id!==row?.id||!fresh())return reply("denied",{},403);
      const salt=token(),key=await proof(password,salt);
      db.exec("BEGIN IMMEDIATE");
      try{
        if(member(req)?.id!==user.id||!fresh())throw Error();
        db.prepare("UPDATE member SET proof=?,salt=? WHERE id=?").run(key,salt,user.id);
        db.prepare("DELETE FROM login WHERE owner=?").run(user.id);
        db.exec("COMMIT");
      }catch{db.exec("ROLLBACK");throw Error();}
      return cookies(reply("guest"),"");
    }
    const salt=row?.salt??token();
    const key=await proof(password,salt);
    if(action==="register"){
      if(user||row)return reply("denied",{},403);
      db.prepare("INSERT INTO member(name,salt,proof) VALUES(?,?,?)").run(name,salt,key);
    }else if(!row||!timingSafeEqual(row.proof,key))return reply("denied",{},403);
    if(action==="delete"){
      if(!row||member(req)?.id!==row.id)return reply("denied",{},403);
      db.prepare("DELETE FROM member WHERE id=?").run(row.id);
      return cookies(reply("guest"),"");
    }
    const sid=token();
    db.prepare("DELETE FROM login WHERE expires<=? OR key=?").run(Date.now(),workspaceKey(req));
    db.prepare("INSERT INTO login(key,owner,expires) SELECT ?,id,? FROM member WHERE name=? AND salt=?").run(hash(sid),Date.now()+1000*maxAge,name,salt);
    if(!member(new Request(req.url,{headers:{cookie:"lp_workspace="+sid}})))return reply("denied",{},403);
    const newRequest=new Request(req.url,{headers:{cookie:"lp_workspace="+sid}});
    recordActivity(newRequest,action==="login"?"login":"register","Launchpad");
    return cookies(reply("active",{name}),sid);
  }catch{return reply("invalid",{},400);}
  finally{active--;}
}

export function saveRun(req:Request,host:string,id:string,label:string){
  const user=member(req);
  if(!user||!["vercel","railway","netlify"].includes(host)||!/^[-a-zA-Z0-9_]{1,100}$/.test(id))return;
  database().prepare("INSERT OR IGNORE INTO release(owner,provider,job,label,created,state) VALUES (?,?,?,?,?,'building')").run(user.id,host,id,sensitiveLabel(label)?"Project":label,Date.now());
  return user.id;
}
export function updateRun(req:Request,host:string,id:string,state:string,url?:string){
  const user=member(req);
  if(!user||!["building","failed","paused","verified","unverified"].includes(state))return;
  const safe=state==="verified"&&url&&/^https:\/\/[a-z0-9-]+\.(?:up\.railway\.app|netlify\.app|vercel\.app)\/?$/.test(url)?url:null;
  database().prepare("UPDATE release SET state=?,url=? WHERE owner=? AND provider=? AND job=? AND (state='building' OR ?!='building')").run(state,safe,user.id,host,id,state);
}

export async function socialCallback(req:Request){
  const host=req.headers.get("host")??"";
  if(!accounts()||! /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))return reply("blocked",{},403);
  const back=(success=false)=>new Response(null,{status:303,headers:{
    Location:success?"/":"/?signin=failed","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
    "Set-Cookie":"lp_sign=; HttpOnly; Path=/api/workspace/social; SameSite=Lax; Max-Age=0"}});
  try{
    const q=new URL(req.url).searchParams,code=q.get("code"),state=q.get("state");
    const browser=req.headers.get("cookie")?.match(/(?:^|;\s*)lp_sign=([a-f0-9]{64})(?:;|$)/)?.[1];
    if(!browser||!state||!code||code.length>2048)return back();
    const db=database();
    const item=db.prepare("DELETE FROM challenge WHERE state=? AND browser=? AND expires>? RETURNING provider,verifier,session").get(hash(state),hash(browser),Date.now()) as {provider:string;verifier:string;session:string}|undefined;
    if(!item||item.session!==(member(req)?workspaceKey(req):""))return back();
    const subject=await identity(item.provider,host)?.subject(code,item.verifier);
    if(!subject)return back();
    if(item.session){
      const user=member(req);
      if(!user)return back();
      db.prepare("INSERT INTO linked VALUES(?,?,?)").run(item.provider,subject,user.id);
      return back(true);
    }
    const sid=token();
    const result=db.prepare("INSERT INTO login SELECT ?,owner,? FROM linked WHERE subject=? AND provider=?").run(hash(sid),Date.now()+1000*maxAge,subject,item.provider);
    if(!result.changes)return back();
    db.prepare("INSERT INTO fresh_identity VALUES(?,?)").run(hash(sid),Date.now()+300000);
    recordActivity(new Request(req.url,{headers:{cookie:"lp_workspace="+sid}}),"login",item.provider);
    return cookies(back(true),sid);
  }catch{return back();}
}

export function ownsRun(req:Request,host:string,job:string){
  const owner=member(req);
  return !!owner&&!!database().prepare("SELECT 1 FROM release WHERE owner=? AND provider=? AND job=?").get(owner.id,host,job);
}
