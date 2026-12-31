import { reachable } from "../../../lib/publish";
import { diagnoseFailure } from "../../../lib/render-logs";
import { randomUUID } from "node:crypto";
import { createService, scanProof, serviceName, headCommit, localBrowser, render, renderConfig, service } from "../../../lib/render";
import { repositoryId } from "../../../lib/repository";
import { uploadBudget } from "../../../lib/admission";

export const runtime="nodejs";
type Job = {owner?:string; serviceId?:string; repo:string; commit:string; url:string; expires:number; id?:string; submitted?:boolean};
const jobs=new Map<string,Job>();
const admit=uploadBudget(12);
const polls=uploadBudget(60);
function reply(state:string,status=200,details:Record<string,string>={}) {
  return Response.json({state,...details},{status,headers:{"Cache-Control":"no-store"}});
}

export async function POST(request:Request) {
  const config=renderConfig();
  if (!config || !localBrowser(request)) return reply("off",403);
  if (request.body && request.headers.get("content-length")!=="0") return reply("invalid",400);
  const action=request.headers.get("x-launchpad-action");
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);
  const now=Date.now();
  for (const [key,job] of jobs) if (job.expires<=now) jobs.delete(key);
  if (!(action==="status"?polls:admit)(now)) return reply("limit",429);
  try {
    if (action==="preview") {
      const repo=request.headers.get("x-launchpad-github");
      const commit=request.headers.get("x-launchpad-commit");
      if (!repo || repositoryId("https://github.com/"+repo)!==repo ||
          !commit || !/^[a-f0-9]{40}$/.test(commit)) return reply("invalid",400);
      if (config.owner) {
        if (request.headers.get("x-launchpad-create")!==scanProof(repo,commit))
          return reply("invalid",400);
        const token=randomUUID();
        jobs.set(token,{repo,commit,owner:config.owner,url:"",expires:now+10*60_000});
        return reply("review",200,{token,target:serviceName(repo,config.owner),owner:config.owner});
      }
      const url=await service(repo,signal);
      if (!url) return reply("mismatch",409);
      const token=randomUUID();
      jobs.set(token,{repo,commit,serviceId:config.id,url,expires:now+10*60_000});
      return reply("review",200,{token,target:new URL(url).hostname});
    }
    const token=request.headers.get("x-launchpad-ticket")??"";
    const job=jobs.get(token);
    if (!job) return reply("expired",409);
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
        return reply("building");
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
    if (deploy.status==="live") {
      if (deploy.commit?.id!==job.commit || await service(job.repo,signal,job.serviceId)!==job.url)
        return reply("mismatch",409);
      if (!await reachable(job.url,signal)) return reply("unverified");
      return reply("live",200,{url:job.url});
    }
    if (failed)
      return reply("failed");
    if (["created","queued","build_in_progress","update_in_progress","pre_deploy_in_progress"].includes(deploy.status))
      return reply("building");
    return reply("paused");
  } catch { return reply(action==="status"?"paused":"unavailable",502); }
}
