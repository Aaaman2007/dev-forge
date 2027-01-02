import {needsStorage} from "../../../lib/workflow";
import {follow} from "../../../lib/tracking";
import {recordActivity} from "../../../lib/workspace";
import {vercelProject} from "../../../lib/vercel-session";
import {sessionBinding,withSession} from "../../../lib/vercel-session";
import {configured,siteId,instance} from "../../../lib/hosting";
import { directEnabled, launch } from "../../../lib/publish";
import { canCreate, scanProof, headCommit, localBrowser, renderConfig } from "../../../lib/render";
import { githubArchive } from "../../../lib/github";
import { createHash } from "node:crypto";
import { validIds } from "../../../lib/fix-types";
import { makeCopy } from "../../../lib/copy";
import { uploadBudget } from "../../../lib/admission";
import { problems, type Problem } from "../../../lib/problems";
import type { ProjectResult } from "../../../lib/project";
import { uploadLimit } from "../../../lib/limits";
import { UploadError, validateZip } from "../../../lib/zip";

export const runtime = "nodejs";
let active = 0;
const admit = uploadBudget();

function reply(status: number, message: string, project?: ProjectResult, code?: Problem) {
  return Response.json({ message, project, code }, { status, headers: { "Cache-Control": "no-store" } });
}

function fail(status: number, code: Problem) {
  const response = reply(status, problems[code][0], undefined, code);
  if (status === 429) response.headers.set("Retry-After", "60");
  return response;
}

async function handle(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "origin");
  if (request.headers.has("content-encoding") && request.headers.get("content-encoding") !== "identity")
    return fail(415, "type");
  const repo = request.headers.get("x-launchpad-github");
  const privateImport=request.headers.get("x-launchpad-private-import")==="read";
  const declared = request.headers.get("content-length");
  if(privateImport&&(!repo||!localBrowser(request)||request.headers.get("content-type")!=="application/octet-stream"||
    !/^[1-9]\d{0,2}$/.test(declared??"")||Number(declared)>512))return fail(403,"origin");
  if (!privateImport && repo !== null && request.body && declared !== "0") return fail(415, "type");
  if (repo === null && (request.headers.get("content-type") !== "application/zip" || !request.body))
    return fail(415, "type");
  if (declared && Number(declared) > uploadLimit) return fail(413, "size");
  if (active >= 2) return fail(503, "busy");

  if (request.signal.aborted) return fail(408, "timeout");
  if (request.body?.locked || request.bodyUsed) return fail(400, "broken");
  if (!admit(performance.now())) return fail(429, "rate");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  active++;
  const stop = () => { void reader?.cancel().catch(() => {}); };
  signal.addEventListener("abort", stop, { once: true });
  let bytes: Buffer | undefined;
  const edits = new Map<string, Buffer>();
  try {
    const credential=privateImport?await request.text():undefined;
    if(privateImport&&!/^(?:github_pat_|ghp_)[a-zA-Z0-9_]{12,490}$/.test(credential??""))return fail(403,"repoMissing");
    const enabled=!privateImport && repo && (renderConfig() || configured("railway")) && localBrowser(request);
    const commit=enabled ? await headCommit(repo,signal).catch(()=>undefined) : undefined;
    const source = repo !== null ? await githubArchive(repo, signal, commit,credential) : request;
    reader = source.body!.getReader();
    const length = source.headers.get("content-length");
    if (Number(length) > uploadLimit) throw new UploadError("size", 413);
    // Enforce the cap even for chunked requests with no Content-Length.
    const capacity = length === null ? uploadLimit : Number(length);
    if (!Number.isSafeInteger(capacity) || capacity <= 0) throw new Error();
    bytes = Buffer.alloc(capacity);
    let used = 0;
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > capacity) throw new UploadError("size", 413);
      bytes.set(value, used);
      used += value.length;
    }
    signal.throwIfAborted();
    if (length !== null && used !== capacity) throw new Error();
    const input = bytes.subarray(0, used);
    const digest = createHash("sha256").update(input).digest("hex");
    if(privateImport){
      await validateZip(input,signal);
      return new Response(new Uint8Array(input),{headers:{"Content-Type":"application/zip","Cache-Control":"no-store","Content-Disposition":"attachment; filename=project.zip","X-Content-Type-Options":"nosniff"}});
    }
    const approved = request.headers.get("x-launchpad-approve");
    if (approved !== null) {
      const ids = approved.split(",");
      if (!validIds(ids) || request.headers.get("x-launchpad-source") !== digest)
        return fail(409, "changed");
      const {project} = await validateZip(input, signal, {selected:new Set(ids), edits});
      if (!edits.size || ids.some(id => !project.fixes?.some(fix => fix.id === id)))
        return fail(409, "changed");
      const copy = await makeCopy(input, edits, signal);
      recordActivity(request,"copy","ZIP");
      return new Response(copy.bytes, {headers:{
        "Content-Type":"application/zip", "Content-Disposition":'attachment; filename="launchpad-copy.zip"',
        "Cache-Control":"no-store", "X-Launchpad-Remaining": String(copy.remaining),
      }});
    }
    const { files: count, project } = await validateZip(input, signal);
    signal.throwIfAborted();
    const part=request.headers.get("x-launchpad-folder");
    if(part!==null){
      const folder=project.folders?.[Number(part)];
      if(!folder||!/^\d{1,2}$/.test(part)||project.sensitive||request.headers.get("x-launchpad-source")!==digest)return fail(409,"changed");
      const copy=await makeCopy(input,edits,signal,folder);
      return new Response(copy.bytes,{headers:{"Content-Type":"application/zip","Content-Disposition":"attachment; filename=app.zip","Cache-Control":"no-store"}});
    }
    if (request.headers.has("x-launchpad-launch")) {
      if (request.headers.get("x-launchpad-source")!==digest) return fail(409,"changed");
      const result=await launch(request,input,project,signal,commit);
      const {state,id}=await result.clone().json();
      if(state==="building" && id){
        try{follow(request,request.headers.get("x-launchpad-launch")!,id,repo??project.python?.framework??project.portable?.runtime??"Node.js");}
        catch{/* Return the actual provider response even if the local journal fails. */}
      }
      if(state==="building"||state==="simulated")recordActivity(request,state==="building"?"submission":"simulate",project.python?.framework??project.portable?.runtime??"Node.js");
      return result;
    }
    recordActivity(request,"scan",repo??project.python?.framework??project.portable?.runtime??project.profile?.languages.slice(0,3).join(" / ")??"ZIP");
    const response = reply(200, `ZIP checked. We could read ${count} ${count === 1 ? "file" : "files"}.`, project);
    response.headers.set("X-Launchpad-Source", digest);
    if(directEnabled(request)){
      response.headers.set("X-Launchpad-Direct","on");
      if(sessionBinding()) response.headers.set("X-Launchpad-Account",sessionBinding());
    }
    if(localBrowser(request)){
      if(project.staticOutput && configured("netlify")) {response.headers.set("X-Launchpad-Netlify",siteId()!);response.headers.set("X-Launchpad-Netlify-Account",sessionBinding("netlify"));}
      if(commit && sessionBinding("railway")) response.headers.set("X-Launchpad-Railway-Account",sessionBinding("railway"));
      if(commit && configured("railway")) response.headers.set("X-Launchpad-Railway",instance().serviceId+"."+instance().environmentId);
      if(directEnabled(request) && vercelProject()) response.headers.set("X-Launchpad-Project",vercelProject()!);
    }
    if (enabled && !needsStorage(project) && renderConfig()) response.headers.set("X-Launchpad-Commit", commit ?? "unknown");
    if (repo && commit && renderConfig()?.owner) {
      const proof=canCreate(project) && scanProof(repo,commit);
      response.headers.set("X-Launchpad-Create",proof || "unsupported");
    }
    response.headers.set("X-Launchpad-AI", process.env.LAUNCHPAD_AI === "1" && process.env.OPENAI_API_KEY ? "on" : "off");
    return response;
  } catch (error) {
    if (signal.aborted) return fail(408, "timeout");
    if (error instanceof UploadError) return fail(error.status, error.code);
    return fail(400, "broken");
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    for (const edit of edits.values()) edit.fill(0);
    bytes?.fill(0);
    active--;
  }
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
