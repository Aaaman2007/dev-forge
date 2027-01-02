import {sessionBinding,withSession} from "../../../lib/vercel-session";
import { smoke } from "../../../lib/publish";
import {provider} from "../../../lib/hosting";
import { buildEvents, diagnoseFailure } from "../../../lib/render-logs";
import { randomUUID } from "node:crypto";
import { createService, scanProof, serviceName, headCommit, localBrowser, render, renderConfig, service } from "../../../lib/render";
import { repositoryId } from "../../../lib/repository";
import { uploadBudget } from "../../../lib/admission";

export const runtime="nodejs";
type Job = {binding:string;owner?:string; serviceId?:string; repo:string; commit:string; url:string; expires:number; id?:string; submitted?:boolean};
const jobs=new Map<string,Job>();
const admit=uploadBudget(12);
const polls=uploadBudget(60);
function reply(state:string,status=200,details:object={}) {
  return Response.json({state,...details},{status,headers:{"Cache-Control":"no-store"}});
}

export function POST(request:Request){return withSession(request,()=>handle(request));}
async function handle(request:Request) {
  const binding=sessionBinding("render");
  const config=renderConfig();
  if (!config || !localBrowser(request)) return reply("off",403);
  if (request.body && request.headers.get("content-length")!=="0") return reply("invalid",400);
  const action=request.headers.get("x-launchpad-action");
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);
  const now=Date.now();
  for (const [key,job] of jobs) if (job.expires<=now) jobs.delete(key);
  if (!(action==="status"?polls:admit)(now)) return reply("limit",429);
  try {
    const detailed=request.headers.get("x-launchpad-dashboard")==="1";
    if(action==="cancel" || action==="rollback"){
      const id=request.headers.get("x-launchpad-id");
      if(!id || !/^dep-[a-z0-9]+$/.test(id) || request.headers.get("x-launchpad-confirm")!==action+"-"+id) return reply("invalid",400);
      const job=[...jobs.values()].find(j=>j.binding===binding&&j.id===id && j.owner===config.owner);
      const serviceId=config.id??job?.serviceId;
      if(!serviceId || (action==="rollback" && !config.id)) return reply("invalid",400);
      const d=await render("/deploys/"+id,signal,undefined,serviceId);
      if(d.id!==id || action==="rollback" && !["deactivated","live"].includes(d.status)) return reply("invalid",400);
      const path="/services/"+serviceId+(action==="cancel"?"/deploys/"+id+"/cancel":"/rollback");
      const response=await provider("render",path,signal,"POST",action==="rollback"?JSON.stringify({deployId:id}):undefined);
      return reply(response.ok?"requested":"paused");
    }
    if (action==="preview") {
      const repo=request.headers.get("x-launchpad-github");
      const commit=request.headers.get("x-launchpad-commit");
      if (!repo || repositoryId("https://github.com/"+repo)!==repo ||
          !commit || !/^[a-f0-9]{40}$/.test(commit)) return reply("invalid",400);
      if (config.owner) {
        if (request.headers.get("x-launchpad-create")!==scanProof(repo,commit))
          return reply("invalid",400);
        const token=randomUUID();
        jobs.set(token,{binding,repo,commit,owner:config.owner,url:"",expires:now+10*60_000});
        return reply("review",200,{token,target:serviceName(repo,config.owner),owner:config.owner});
      }
      const url=await service(repo,signal);
      if (!url) return reply("mismatch",409);
      const token=randomUUID();
      jobs.set(token,{binding,repo,commit,serviceId:config.id,url,expires:now+10*60_000});
      return reply("review",200,{token,target:new URL(url).hostname});
    }
    const token=request.headers.get("x-launchpad-ticket")??"";
    const job=jobs.get(token);
    if (!job || job.binding!==binding) return reply("expired",409);
    if (action==="publish") {
      if (job.owner!==config.owner || job.serviceId!==config.id && !job.owner) return reply("mismatch",409);
      if (request.headers.get("x-launchpad-confirm")!==(job.owner?"create-free-public":"publish-publicly")) return reply("invalid",400);
      if (job.submitted) return reply("uncertain",409);
      job.submitted=true;
      if (!job.owner && await service(job.repo,signal)!==job.url) return reply("mismatch",409);
      if (await headCommit(job.repo,signal)!==job.commit) return reply("changed",409);
      // Never retry a write. A lost response could mean Render already started the build.
      try {
        const deploy=job.owner
          ? await createService(job.repo,job.commit,job.owner,signal)
          : await render("/deploys",signal,job.commit);
        if (job.owner) {
          job.serviceId=deploy.serviceId;
          job.url=deploy.url;
        }
        if (typeof deploy.id!=="string" || !/^dep-[a-z0-9]+$/.test(deploy.id)) return reply("uncertain",502);
        job.id=deploy.id;
        job.expires=Date.now()+60*60_000;
        return reply("building",200,detailed?{id:job.id}:{});
      } catch { return reply("uncertain",502); }
    }
    if ((action!=="status" && action!=="diagnose") || !job.id) return reply("invalid",400);
    if (!job.serviceId || job.owner!==config.owner || (!job.owner && job.serviceId!==config.id)) return reply("mismatch",409);
    const deploy=await render("/deploys/"+job.id,signal,undefined,job.serviceId);
    if (deploy.id!==job.id || (deploy.commit?.id && deploy.commit.id!==job.commit))
      return reply("mismatch",409);
    const failed=["build_failed","update_failed","pre_deploy_failed","canceled","deactivated","failed"].includes(deploy.status);
    if (action==="diagnose") {
      if (!failed || deploy.commit?.id!==job.commit) return reply("unavailable",409);
      return reply("failed",200,{cause:await diagnoseFailure(job.serviceId,deploy,signal)});
    }
    const detail=detailed?{phase:deploy.status==="build_in_progress"?"BUILDING":deploy.status==="update_in_progress"?"DEPLOYING":deploy.status.toUpperCase(),
      logs:await buildEvents(job.serviceId,deploy,AbortSignal.any([signal,AbortSignal.timeout(3000)])),rollback:!!config.id}:{};
    if (deploy.status==="live") {
      if (deploy.commit?.id!==job.commit || await service(job.repo,signal,job.serviceId)!==job.url)
        return reply("mismatch",409);
      const result=await smoke(job.url,signal);
      if(detailed) Object.assign(detail,{checks:result.checks});
      if (!result.ok) return reply("unverified",200,detail);
      return reply("live",200,{url:job.url,...detail});
    }
    if (failed)
      return reply("failed",200,detail);
    if (["created","queued","build_in_progress","update_in_progress","pre_deploy_in_progress"].includes(deploy.status))
      return reply("building",200,detail);
    return reply("paused");
  } catch { return reply(action==="status"?"paused":"unavailable",502); }
}
