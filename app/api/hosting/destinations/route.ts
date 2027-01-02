import {randomBytes} from "node:crypto";
import {localBrowser} from "../../../../lib/render";
import {sensitiveLabel} from "../../../../lib/privacy";
import {uploadBudget} from "../../../../lib/admission";
import {accounts,member,workspaceKey} from "../../../../lib/workspace";
import {chooseDestination,disconnectDestination,selected,withSession,type DestinationHost} from "../../../../lib/vercel-session";

export const runtime="nodejs";
type Choice={id:string; environment?:string; label:string};
type Draft={ticket:string;host:DestinationHost;owner:string;choices:Choice[];token:string;expires?:number;binding?:string};
const drafts=new Map<string,Draft>();
const admit=uploadBudget(30);
const reply=(status:number,data:object={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const valid=(s:unknown):s is string=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
const name=(s:unknown)=>typeof s==="string"&&s.trim()&&!sensitiveLabel(s)&&!/[\x00-\x1F\u202A-\u202E\u2066-\u2069]/.test(s)?s.slice(0,90):"";
type Row={id:string;name:string};
type Edges<T>={edges:{node:T}[]};
type Project=Row&{environments:Edges<Row&{serviceInstances:Edges<{serviceId:string;serviceName:string}>}>};
type Filter={id:string;service?:string;environment?:string};
function railwayLink(value:unknown):Filter|undefined{
  if(typeof value!=="string")return;
  try{
    const url=new URL(value);
    if(!["https://railway.app","https://railway.com"].includes(url.origin)||url.username||url.password)return;
    const path=url.pathname.match(/^\/project\/([^/]+)(?:\/service\/([^/]+))?\/?$/);
    const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    const environments=url.searchParams.getAll("environmentId");
    if(!path||!uuid.test(path[1])||(path[2]&&!uuid.test(path[2]))||
      environments.length>1||environments.some(id=>!uuid.test(id)))return;
    return {id:path[1],service:path[2],environment:environments[0]};
  }catch{return;}
}
async function discover(host:DestinationHost,token:string,signal:AbortSignal,filter?:Filter){
  const endpoints={
    railway:"https://backboard.railway.com/graphql/v2",
    render:"https://api.render.com/v1/services?type=web_service&limit=100",
    netlify:"https://api.netlify.com/api/v1/sites?per_page=100"
  };
  const read=async(query?:string,variables?:object)=>{
    const res=await fetch(endpoints[host],{method:query?"POST":"GET",redirect:"error",cache:"no-store",signal,
      headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},
      body:query?JSON.stringify({query,variables}):undefined});
    if(!res.ok)throw Error();
    const json=await res.json();
    if(json.errors)throw Error();
    return json;
  };
  const choices:Choice[]=[];
  if(host==="railway"){
    const fields="id name environments{edges{node{id name serviceInstances{edges{node{serviceId serviceName}}}}}}";
    let projects:Edges<Project>;
    if(filter){
      const data=await read("query($id:String!){project(id:$id){"+fields+"}}",{id:filter.id});
      projects={edges:[{node:data.data.project}]};
    }else projects=(await read("query {projects{edges{node{"+fields+"}}}}")).data.projects;
    const seen=new Set<string>();
    for(const {node:p} of projects.edges)for(const {node:e} of p.environments.edges){
      if(!valid(e.id)||!name(p.name)||!name(e.name)||filter?.environment&&filter.environment!==e.id)continue;
      for(const {node:s} of e.serviceInstances.edges){
        if(!valid(s.serviceId)||!name(s.serviceName)||filter?.service&&filter.service!==s.serviceId)continue;
        const key=s.serviceId+"."+e.id;
        if(seen.has(key))continue;
        seen.add(key);
        choices.push({id:s.serviceId,environment:e.id,label:[name(p.name),name(s.serviceName),name(e.name)].join(" / ")});
        if(choices.length>=200)return choices;
      }
    }
  }else{
    for(const row of await read()){
      const item=host==="render"?row.service:row;
      if(!valid(item?.id)||!name(item.name))continue;
      if(host==="render"&&(!/^srv-[a-z0-9]+$/.test(item.id)||item.type!=="web_service"))continue;
      choices.push({id:item.id,label:name(item.name)+" · "+item.id.slice(-6)});
      if(choices.length>=100)break;
    }
  }
  return choices;
}
export function POST(req:Request){return withSession(req,async()=>{
  if(!localBrowser(req)||accounts()&&!member(req))return reply(403);
  if(!admit(Date.now()))return reply(429);
  const host=req.headers.get("x-launchpad-provider"),action=req.headers.get("x-launchpad-action");
  if(host!=="railway"&&host!=="render"&&host!=="netlify")return reply(400);
  const previous=req.headers.get("cookie")?.match(/(?:^|;\s*)lp_pick=([a-f0-9]{64})(?:;|$)/)?.[1]??"";
  const prior=drafts.get(previous);
  if(action==="disconnect"){
    if(prior?.host===host)drafts.delete(previous);
    return disconnectDestination(req,host);
  }
  if(req.headers.get("content-type")!=="application/json"||req.headers.has("content-encoding")||
    !/^[1-9]\d{0,3}$/.test(req.headers.get("content-length")??"")||Number(req.headers.get("content-length"))>5000)return reply(400);
  const owner=workspaceKey(req);
  try{
    const body=await req.json();
    if(action==="select"){
      if(!prior||prior.ticket!==body.ticket||prior.host!==host||prior.owner!==owner||!Number.isInteger(body.index)||
        !prior.choices[body.index]||prior.binding!==selected(host)?.binding)return reply(409);
      drafts.delete(previous);
      const choice=prior.choices[body.index];
      const res=chooseDestination(req,host,prior.token,choice.id,choice.environment,prior.expires);
      res.headers.append("Set-Cookie","lp_pick=; HttpOnly; Path=/api/hosting; SameSite=Strict; Max-Age=0");
      return res;
    }
    if(action!=="list"||drafts.size>=40)return reply(400);
    const existing=selected(host);
    const token=body.token??existing?.token;
    if(typeof token!=="string"||!/^[!-~]{8,4096}$/.test(token))return reply(400);
    const project=railwayLink(body.project);
    if(body.project&&(!project||host!=="railway"))return reply(400);
    const choices=await discover(host,token,AbortSignal.any([req.signal,AbortSignal.timeout(12000)]),project);
    if(!choices.length)return reply(404);
    drafts.delete(previous);
    const id=randomBytes(32).toString("hex");
    const ticket=randomBytes(16).toString("hex");
    drafts.set(id,{ticket,host,token,choices,owner,binding:existing?.binding,expires:body.token?undefined:existing?.expires});
    setTimeout(()=>drafts.delete(id),120000).unref();
    const res=reply(200,{ticket,choices:choices.map(c=>c.label)});
    res.headers.append("Set-Cookie","lp_pick="+id+"; HttpOnly; Path=/api/hosting; SameSite=Strict; Max-Age=120");
    return res;
  }catch{return reply(422);}
});}
