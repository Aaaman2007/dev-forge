import type {Profile} from "./languages";
import type {ProjectResult} from "./project";
import type {Approval} from "./repairs";
import type {Fix} from "./fix-types";
import {sensitiveLabel} from "./privacy";

// Use only known module names and package names in generated files.
// Never turn arbitrary imports into packages or echo existing file contents.
const entries=/^(?:.*\/)?(app|main|server|index)\.py$/;
const packages:Record<string,string>={dotenv:"python-dotenv",requests:"requests",sqlalchemy:"SQLAlchemy",
  flask_sqlalchemy:"Flask-SQLAlchemy",flask_login:"Flask-Login",flask_cors:"Flask-Cors",pydantic:"pydantic",pymongo:"pymongo",redis:"redis",supabase:"supabase",firebase_admin:"firebase-admin",asyncpg:"asyncpg",psycopg:"psycopg"};
const normalize=(s:string)=>s.toLowerCase().replace(/[-_.]+/g,"-");
export type PythonPlan={
  framework:"Flask"|"FastAPI";
  entry:string;
  start:string;
  missing:string[];
  settings:string[];
  sqlite:boolean;
  badStart:boolean;
  missingStart:boolean;
  unsafeList:boolean;
};

export function pythonProject(profile:Profile,files:Set<string>,buffers:Map<string,Buffer>,approval?:Approval):ProjectResult|undefined{
  if(profile.kind!=="python"||profile.partial||profile.docker)return;
  const apps=[...buffers].filter(([path,data])=>entries.test(path)&&/^app[ \t]*=[ \t]*(?:Flask|FastAPI|create_app)[ \t]*\(/m.test(data.toString("utf8")));
  if(apps.length!==1 || profile.frameworks.length!==1)return;
  const framework=profile.frameworks[0];
  if(framework!=="Flask" && framework!=="FastAPI")return;
  const [path,bytes]=apps[0];
  const module=entries.exec(path)![1];
  const prefix=path.slice(0,-(module.length+3));
  const root=prefix.slice(0,-1)||".";
  if(sensitiveLabel(root)||prefix.split("/").length>2)return;
  if([...files].some(f=>!f.startsWith(prefix) || /^(?:requirements\.txt|procfile)$/i.test(f.slice(prefix.length)) && !["requirements.txt","Procfile"].includes(f.slice(prefix.length))))return;
  const entry=module+":app";
  const flask=framework==="Flask";
  const source=bytes.toString("utf8");
  if(!new RegExp("^from[ \\t]+"+framework.toLowerCase()+"[ \\t]+import[ \\t]+[^#\\n]*\\b"+framework+"\\b","m").test(source))return;
  if(!new RegExp("^app[ \\t]*=[ \\t]*(?:"+framework+"|create_app)[ \\t]*\\(","m").test(source))return;
  if([...files].some(f=>/(^|\/)(?:pyproject\.toml|Pipfile|setup\.py|poetry\.lock|uv\.lock|requirements[^/]*\.txt)$/i.test(f)&&f!==prefix+"requirements.txt"&&f!==prefix+"requirements-dev.txt"))return;
  const server=flask?"gunicorn":"uvicorn";
  const start=server+" "+entry+(flask?" --bind 0.0.0.0:$PORT":" --host 0.0.0.0 --port $PORT");
  const required=new Set([framework,server]);
  const settings=new Set<string>();
  for(const [file,buf] of buffers){
    if(!file.startsWith(prefix)||!file.endsWith(".py"))continue;
    const text=buf.toString("utf8");
    for(const m of text.matchAll(/^[ \t]*(?:from|import)[ \t]+(\w+)/gm)){
      if(Object.hasOwn(packages,m[1])&&!files.has(prefix+m[1]+".py")&&!files.has(prefix+m[1]+"/__init__.py"))required.add(packages[m[1]]);
    }
    for(const m of text.matchAll(/\bos\.(?:getenv\(|environ(?:\.get\(|\[))\s*["'](DATABASE|DATABASE_URL|SECRET_KEY|COOKIE_SECURE|FLASK_DEBUG|REDIS_URL|API_KEY|MONGODB_URI|POSTGRES_URL|SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY|MYSQL_URL|OPENAI_API_KEY)["']/g))settings.add(m[1]);
  }
  const req=prefix+"requirements.txt", proc=prefix+"Procfile";
  const get=(name:string)=>buffers.get(name)?.toString("utf8")??"";
  const contents=get(req);
  const declared=new Set<string>();
  let unsafeList=files.has(req)&&!buffers.has(req);
  for(const line of contents.split(/\r?\n/)){
    const item=line.split("#",1)[0].trim();
    if(!item)continue;
    const match=/^([\w.-]+)(?:\[[\w.,-]+\])?(?:[ \t]*[<>=!~]{1,3}[ \t]*[\w.*+!-]+(?:,[ \t]*[<>=!~]{1,3}[ \t]*[\w.*+!-]+)*)?$/.exec(item);
    if(!match){unsafeList=true;continue;}
    declared.add(normalize(match[1]));
  }
  const missing=[...required].filter(n=>!declared.has(normalize(n)));
  const missingStart=!files.has(proc);
  const command=get(proc).trim();
  const port=flask?/--bind[ =]0\.0\.0\.0:\$(?:PORT|\{PORT(?::-[0-9]+)?\})(?:\s|$)/:
    /--host[ =]0\.0\.0\.0\s+--port[ =]\$(?:PORT|\{PORT(?::-[0-9]+)?\})(?:\s|$)/;
  const badStart=!missingStart && (!command.startsWith("web: "+server+" "+entry+" ") || !port.test(command) || /[\n\r;&|`]/.test(command));
  const sqlite=profile.databases.includes("SQLite")||[...files].some(f=>/\.(?:sqlite3?|db)$/i.test(f));
  const plan:PythonPlan={framework,entry,start,missing,settings:[...settings],sqlite,badStart,missingStart,unsafeList};
  const fixes:Fix[]=[];
  function offer(id:Fix["id"],file:string,after:string,previous=""){
    fixes.push({id,file,before:"",after});
    if(approval?.selected.has(id))approval.edits.set(prefix+file,Buffer.from(previous+after));
  }
  if(missing.length&&!unsafeList)offer("pythonDeps","requirements.txt",missing.join("\n")+"\n",contents+(contents&&!contents.endsWith("\n")?"\n":""));
  if(missingStart)offer("pythonStart","Procfile","web: "+start+"\n");
  const simpleServer=new RegExp("^web: "+server+" "+entry+(flask?" --bind (?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0):":" --host (?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0) --port ")+"[0-9]{1,5}$");
  if(badStart&&(/^web: (?:python(?:3)? (?:app|main|server|index)\.py|flask run)$/.test(command)||simpleServer.test(command))){
    offer("pythonStart","Procfile","web: "+start+"\n");
    fixes[fixes.length-1].before=command;
  }
  return {status:"found",title:"Python",next:"Review Python hosting settings.",profile,python:plan,root,fixes,
    issues:missing.length||missingStart||badStart||unsafeList?[{code:"configMissing",priority:"fix"}]:[]};
}
