import {checkRailway} from "./railway-check";
import {needsStorage} from "./workflow";
import {publicAsset} from "./portable";
import {vercelProject} from "./vercel-session";
import {sessionBinding} from "./vercel-session";
import { zipSync } from "fflate";
import { siteId, configured, provider, instance, railway, railwayService, json } from "./hosting";
import { fromBufferPromise } from "yauzl";
import { createHash,randomUUID } from "node:crypto";
import type { ProjectResult } from "./project";
import { blockers, nodeTarget } from "./workflow";
import { localBrowser } from "./render";

export function directEnabled(request: Request) {
  return localBrowser(request) && configured("vercel");
}

// Input has just passed full ZIP validation, including path, size, link and CRC checks.
export async function packageApp(input: Buffer, project: ProjectResult, signal: AbortSignal) {
  if (!project.root || project.status !== "found" || blockers(project).length) throw new Error();
  const prefix = project.root === "." ? "" : project.root + "/";
  const zip = await fromBufferPromise(input, { lazyEntries: true, strictFileNames: true });
  const files: { file: string; encoding: "base64"; data: string }[] = [];
  let total = 0;
  try {
    for await (const entry of zip.eachEntry()) {
      signal.throwIfAborted();
      if (entry.fileName.endsWith("/") || !entry.fileName.startsWith(prefix)) continue;
      const file = entry.fileName.slice(prefix.length);
      if(project.portable?.kind==="static" && !publicAsset(file))continue;
      if (
        /(^|\/)(?:node_modules|\.git|\.vercel|\.next|\.env(?:\..*)?|\.npmrc|\.yarnrc(?:\.yml)?|\.ssh|\.aws|\.netrc|\.pypirc|id_rsa|id_ed25519|credentials(?:\.json)?)(?:\/|$)|\.(pem|key|pfx|p12|sqlite3?|db|db-wal|db-shm|sqlite3?-(?:wal|shm|journal)|pyc|log|zip)$/i.test(
          file,
        )
      )
        continue;
      if(project.python && /(^|\/)(?:venv|\.venv|__pycache__|\.pytest_cache|instance|\.streamlit|\.config|\.idea|\.vscode)(?:\/|$)/i.test(file))continue;
      total += entry.uncompressedSize;
      if (total > 12 * 1024 * 1024 || files.length >= 1000) throw new Error();
      const stream = await zip.openReadStreamPromise(entry);
      const data = Buffer.alloc(entry.uncompressedSize);
      try {
        let offset = 0;
        for await (const chunk of stream) {
          signal.throwIfAborted();
          data.set(chunk, offset);
          offset += chunk.length;
        }
        if (offset !== data.length) throw new Error();
        files.push({ file, encoding: "base64", data: data.toString("base64") });
      } finally {
        data.fill(0);
      }
    }
    const required=project.portable?[project.portable.kind==="static"?"index.html":"Dockerfile"]:project.python?[project.python.entry.split(":")[0]+".py","requirements.txt","Procfile"]:["package.json"];
    if (!required.every(name=>files.some(f=>f.file===name)))throw new Error();
    return files;
  } finally {
    zip.close();
  }
}

const reply = (state: string, extra: Record<string, string> = {}) =>
  Response.json({ state, ...extra }, { headers: { "Cache-Control": "no-store" } });
// Reserve immediately before the provider write. An ambiguous response may
// already have started a build. Never retry a provider mutation automatically.
const submissions=new Map<string,number>();
function reserve(request:Request,host:"railway"|"vercel"|"netlify",target:string|null){
  const now=Date.now();
  for(const [key,until] of submissions)if(until<=now)submissions.delete(key);
  const key=createHash("sha256").update(JSON.stringify([host,target,sessionBinding(host),
    request.headers.get("x-launchpad-source"),request.headers.get("x-launchpad-github")])).digest("hex");
  if(submissions.has(key)||submissions.size>=500)return false;
  submissions.set(key,now+60000);
  return true;
}
export async function launch(
  request: Request,
  input: Buffer,
  project: ProjectResult,
  signal: AbortSignal,
  commit?: string,
) {
  const mode = request.headers.get("x-launchpad-launch");
  if((mode==="vercel"||mode==="railway"||mode==="netlify") && (request.headers.get("x-launchpad-account")??"")!==sessionBinding(mode))return reply("blocked");
  const real = mode !== "simulate";
  const building = (id: string, name?: string) =>
    reply(
      "building",
      name && request.headers.get("x-launchpad-dashboard") === "1" && /^[a-zA-Z0-9_.-]{1,100}$/.test(name)
        ? { id, name }
        : { id },
    );
  const target = request.headers.get("x-launchpad-target");

  if (
    real &&
    ((mode !== "vercel" && mode !== "netlify" && mode !== "railway") ||
      !localBrowser(request) ||
      !configured(mode) ||
      request.headers.get("x-launchpad-confirm") !== "publish-reviewed-files")
  )
    return reply("blocked");
  if (project.status !== "found" || blockers(project).length) return reply("blocked");
  if(real&&needsStorage(project)&&(mode!=="railway"||request.headers.get("x-launchpad-storage")!=="persistent-confirmed"))return reply("blocked");
  if(real && project.portable){
    if(project.portable.kind==="static" ? mode!=="netlify" : mode!=="railway")return reply("blocked");
    if(project.portable.kind==="container" && (request.headers.get("x-launchpad-container")!=="reviewed" ||
       project.profile?.databases.includes("SQLite") && request.headers.get("x-launchpad-storage")!=="persistent-confirmed"))return reply("blocked");
  }
  if(real && project.python){
    if(mode==="netlify")return reply("blocked");
    if(project.python.sqlite && (mode!=="railway" || request.headers.get("x-launchpad-storage")!=="persistent-confirmed"))return reply("blocked");
    if((project.python.settings.length || project.profile?.settings) && (request.headers.get("x-launchpad-private")!=="confirmed" || (mode==="vercel"&&!target)))return reply("settings");
  }
  if (mode === "railway") {
    const repo = request.headers.get("x-launchpad-github");
    if (!repo || !commit || target !== instance().serviceId + "." + instance().environmentId)
      return reply("blocked");
    try {
      const service = await railwayService(signal);
      if (
        service.source?.repo
          ?.replace(/^https:\/\/github\.com\//i, "")
          .replace(/\.git$/i, "")
          .toLowerCase() !== repo.toLowerCase() ||
        !["/", "", null].includes(service.rootDirectory) ||
        !project.root ||
        project.root.includes("/")
      )
        return reply("blocked");
      const py=project.python;
      if(py?.framework==="Flask" && py.sqlite && py.settings.includes("DATABASE") &&
        (await checkRailway(py.settings,signal)).state!=="ready")return reply("settings");
      if(!reserve(request,"railway",target))return reply("duplicate");
      const data = await railway(
        `mutation($serviceId:String!,$environmentId:String!,$commitSha:String!){
        serviceInstanceDeployV2(serviceId:$serviceId,environmentId:$environmentId,commitSha:$commitSha)
      }`,
        { ...instance(), commitSha: commit },
        signal,
      );
      const id = data.serviceInstanceDeployV2;
      return typeof id === "string" && /^[a-zA-Z0-9-]{1,100}$/.test(id)
        ? building(id, service.serviceName)
        : reply("uncertain");
    } catch {
      return reply("uncertain");
    }
  }
  if (mode === "vercel" && (target || undefined) !== (vercelProject() || undefined)) return reply("blocked");
  if (
    mode === "vercel" &&
    !target &&
    project.environment?.items.some(
      (i) => i.status === "Likely required" && !["PORT", "BIND_HOST"].includes(i.name),
    )
  )
    return reply("settings");
  let files;
  try {
    files = await packageApp(input, project, signal);
  } catch {
    return reply("packageError");
  }
  if (!real) return reply("simulated", { count: String(files.length) });
  try {
    if (mode === "netlify") {
      if (target !== siteId()) return reply("blocked");
      const roots = project.portable?.kind==="static"?[""]:["dist/", "build/", "out/"].filter((dir) => files.some((f) => f.file === dir + "index.html"));
      if (roots.length !== 1) return reply("staticOnly");
      const assets = Object.create(null);
      for (const { file, data } of files) {
        if (!file.startsWith(roots[0])) continue;
        const path = file.slice(roots[0].length);
        if (/(^|\/)\.|(^|\/)(package(-lock)?\.json|server\.js)$|\.(map|ts|tsx|jsx|cjs|mjs.map)$/i.test(path))
          return reply("staticOnly");
        assets[path] = Buffer.from(data, "base64");
      }
      const body = new Uint8Array(zipSync(assets, { level: 0 }));
      try {
        if(!reserve(request,"netlify",target))return reply("duplicate");
        const result = await provider("netlify", "/sites/" + target + "/deploys", signal, "POST", body);
        if (!result.ok) return reply(result.status >= 500 ? "uncertain" : "rejected");
        const data = await result.json();
        return data.site_id === target && typeof data.id === "string" && /^[a-z0-9-]{1,100}$/.test(data.id)
          ? building(data.id, data.name)
          : reply("uncertain");
      } finally {
        body.fill(0);
      }
    }
    const projectId = vercelProject();
    const destination = projectId
      ? await json(await provider("vercel", "/v9/projects/" + projectId, signal))
      : null;
    if (projectId && destination?.id !== projectId) return reply("blocked");
    const name = projectId ? destination.name : "launchpad-" + randomUUID().slice(0, 12);
    if (typeof name !== "string" || !/^[a-z0-9._-]{1,100}$/.test(name)) return reply("blocked");
    if(!reserve(request,"vercel",target))return reply("duplicate");
    const result = await provider(
      "vercel",
      "/v13/deployments",
      signal,
      "POST",
      JSON.stringify({
        name,
        project: projectId,
        target: "production",
        files,
        ...(project.python?{}:{projectSettings: { nodeVersion: nodeTarget(project) }}),
      }),
    );
    if (!result.ok) return reply(result.status >= 500 ? "uncertain" : "rejected");
    const data = await result.json();
    if (typeof data.id !== "string" || !/^dpl_[a-zA-Z0-9]+$/.test(data.id)) return reply("uncertain");
    return building(data.id, name);
  } catch {
    return reply("uncertain");
  } finally {
    files.length = 0;
  }
}

export async function reachable(url: string, signal: AbortSignal) {
  return (await smoke(url,signal)).ok;
}
export async function smoke(url:string,signal:AbortSignal){
  const tests=[{path:"/",expected:""}];
  const custom=process.env.LAUNCHPAD_CHECKS;
  if(custom){
    try{
      const checks:unknown=JSON.parse(custom);
      if(!Array.isArray(checks) || checks.length>4)throw Error();
      for(const c of checks){
        if(typeof c.path!=="string" || !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(c.path) || c.path.length>120 ||
          typeof c.expected!=="string" || !c.expected.trim() || c.expected.length>120) throw Error();
        tests.push({path:c.path,expected:c.expected});
      }
    }catch{return {ok:false,checks:[]};}
  }
  const checks=await Promise.all(tests.map(t=>probe(url,signal,t.path,t.expected)));
  return {ok:checks.every(Boolean),checks};
}
export async function probe(url:string,signal:AbortSignal,path:string,expected:string){
  if (!/^https:\/\/[a-z0-9-]+\.(?:vercel\.app|onrender\.com|netlify\.app|up\.railway\.app)\/?$/.test(url))
    return false;
  try {
    const response = await fetch(path==="/"?url:new URL(path,url), {
      redirect: "manual",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    const reader = response.body?.getReader();
    if (!reader) return false;
    try{
      if(!response.ok || response.headers.has("x-vercel-error"))return false;
      const decoder=new TextDecoder();
      let bytes=0,text="";
      while(bytes<131072){
        const {done,value}=await reader.read();
        if(done)break;
        if(!expected && value.length)return true;
        text+=decoder.decode(value.subarray(0,131072-bytes),{stream:true});
        bytes+=value.length;
        if(expected && text.includes(expected))return true;
      }
      return false;
    }finally{await reader.cancel();}
  } catch {
    return false;
  }
}
