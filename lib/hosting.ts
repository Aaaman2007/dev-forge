import {vercelProject} from "./vercel-session";
import {bandwidth,renderUsage,railwayUsage} from "./usage";
import {totals} from "./billing";
import {selected,credentials,authMode,sessionBinding} from "./vercel-session";
import { renderConfig, localBrowser } from "./render";
import { diagnose } from "./diagnosis";

export type Host = "vercel" | "railway" | "netlify" | "render";
const valid = (s?: string) => typeof s==="string" && /^[a-zA-Z0-9_-]{1,100}$/.test(s);
const env = process.env;
export function siteId(){
  const s=selected("netlify");
  return s?s.project:env.LAUNCHPAD_ACCOUNTS!=="1"&&env.LAUNCHPAD_NETLIFY==="1"&&env.NETLIFY_AUTH_TOKEN?env.NETLIFY_SITE_ID:undefined;
}
export function configured(host: Host) {
  switch (host) {
    case "vercel":
      return (
        !!credentials() &&
        (!vercelProject() || /^prj_[a-zA-Z0-9]+$/.test(vercelProject()!))
      );
    case "render":
      return !!renderConfig();
    case "railway":
      return (
        !!credentials("railway") &&
        valid(instance().serviceId) &&
        valid(instance().environmentId)
      );
    case "netlify":
      return valid(siteId());
  }
}

export function provider(host: Host, path: string, signal: AbortSignal, method = "GET", body?: BodyInit) {
  const [base, key] = {
    vercel: ["https://api.vercel.com", credentials()?.token],
    netlify: ["https://api.netlify.com/api/v1", selected("netlify")?.token??env.NETLIFY_AUTH_TOKEN],
    railway: ["https://backboard.railway.com/graphql/v2", credentials("railway")?.token],
    render: ["https://api.render.com/v1", renderConfig()?.key],
  }[host];
  if (!configured(host)) throw Error();
  const url = new URL(base + path);
  if (host === "vercel" && credentials()?.team && path !== "/v2/user")
    url.searchParams.set("teamId", credentials()!.team!);
  return fetch(url, {
    method,
    signal,
    redirect: "error",
    cache: "no-store",
    body,
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": body instanceof Uint8Array ? "application/zip" : "application/json",
    },
  });
}

export async function json(response: Response) {
  if (!response.ok) throw Error();
  return response.json();
}

export async function railway(query: string, variables: object, signal: AbortSignal) {
  const r = await json(await provider("railway", "", signal, "POST", JSON.stringify({ query, variables })));
  if (r.errors || !r.data) throw Error();
  return r.data;
}
export function instance(){
  const session=selected("railway");
  if(session?.manual)return {serviceId:session.project,environmentId:session.environment};
  return {serviceId:env.RAILWAY_SERVICE_ID,environmentId:env.RAILWAY_ENVIRONMENT_ID};
}
export async function railwayService(signal: AbortSignal) {
  return (
    await railway(
      `query($serviceId:String!,$environmentId:String!){
    serviceInstance(serviceId:$serviceId,environmentId:$environmentId){serviceName source{repo} rootDirectory}
  }`,
      instance(),
      signal,
    )
  ).serviceInstance;
}
const label = (s: unknown) => (typeof s === "string" && /^[\w .@-]{1,90}$/.test(s) ? s : undefined);
async function verify(host: Host, signal: AbortSignal, includeUsage=true) {
  switch (host) {
    case "vercel": {
      const team = credentials()?.team;
      const data = await json(
        await provider(host, team ? "/v2/teams/" + encodeURIComponent(team) : "/v2/user", signal),
      );
      const who = team ? data : data.user;
      if (!who?.id || (team && who.id !== team)) throw Error();
      const project = vercelProject();
      const target = project ? await json(await provider(host, "/v9/projects/" + project, signal)) : null;
      if (project && target?.id !== project) throw Error();
      const to=new Date(),from=new Date(Date.UTC(to.getUTCFullYear(),to.getUTCMonth(),1));
      const params=new URLSearchParams({from:from.toISOString(),to:to.toISOString()});
      const billing=team && includeUsage?await provider(host,"/v1/billing/charges?"+params,AbortSignal.any([signal,AbortSignal.timeout(4000)]))
        .then(totals).catch(()=>undefined):undefined;
      return {
        ...(billing?{billing:{...billing,from:from.toISOString().slice(0,10)}}:{}),
        account: label(who.slug ?? who.username ?? who.id),
        plan: label(who.billing?.plan),
        target: label(target?.name),
      };
    }
    case "render": {
      const { id, owner } = renderConfig()!;
      const data = await json(await provider(host, id ? "/services/" + id : "/owners/" + owner, signal));
      if (data.id !== (id ?? owner)) throw Error();
      const usage=id?await provider(host,"/metrics/bandwidth?resource="+id,signal).then(json).then(renderUsage).catch(()=>undefined):undefined;
      return {
        usage, account: label(data.ownerId ?? data.id),
        target: label(data.name),
        plan: label(data.serviceDetails?.plan),
      };
    }
    case "netlify": {
      const site = await json(await provider(host, "/sites/" + siteId(), signal));
      if (site.id !== siteId()) throw Error();
      const usage=valid(site.account_id)?await provider(host,"/accounts/"+site.account_id+"/bandwidth",signal).then(json).then(bandwidth).catch(()=>undefined):undefined;
      return {
        usage, account: label(site.account_slug ?? site.account_id),
        target: label(site.name),
        plan: label(site.plan),
      };
    }
    case "railway": {
      const service = await railwayService(signal);
      if (!service?.serviceName) throw Error();
      const usage=await railway("query($id:String!){service(id:$id){projectId}}",{id:instance().serviceId},signal).then(async r=>{
        if(!valid(r.service?.projectId))return;
        const data=await railway("query($id:String!){usage(projectId:$id,measurements:[CPU_USAGE,MEMORY_USAGE_GB]){measurement value}}",{id:r.service.projectId},signal);
        return railwayUsage(data.usage);
      }).catch(()=>undefined);
      return { usage,account: label(instance().serviceId), target: label(service.serviceName) };
    }
  }
}
export async function preflight(req: Request) {
  const respond=(state:string,info:object={})=>Response.json({state,...info},{headers:{"Cache-Control":"no-store"}});
  if(!localBrowser(req)) return respond("local");
  if(!configured("vercel"))return respond("off");
  if((req.headers.get("x-launchpad-account")??"")!==sessionBinding() ||
      (req.headers.get("x-launchpad-target")??"")!==(vercelProject()??""))return respond("changed");
  try{
    const identity=await verify("vercel",AbortSignal.any([req.signal,AbortSignal.timeout(8000)]),false);
    const team=!!credentials()?.team;
    const plan=team?identity.plan?.toLowerCase():undefined;
    return respond(plan==="hobby"?"hobby":plan?"other":"unknown",{
      account:identity.account,plan,target:identity.target,existing:!!vercelProject(),
    });
  }catch{return respond("unverified");}
}
export async function connections(req: Request) {
  if (!localBrowser(req)) return Response.json([], { status: 403 });
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(10000)]);
  const hosts: Host[] = ["vercel", "render", "railway", "netlify"];
  return Response.json(
    await Promise.all(
      hosts.map(async (host) => {
        if (!configured(host)) return { host, state: "off" };
        try {
          return { host, state: "connected", ...(await verify(host, signal)) };
        } catch {
          return { host, state: "unverified" };
        }
      }),
    ),
    { headers: { "Cache-Control": "no-store","X-Launchpad-Sessions":hosts.filter(host=>sessionBinding(host)).join(","),"X-Launchpad-Auth":authMode(req),"X-Launchpad-Netlify-Auth":authMode(req,"netlify"),"X-Launchpad-Railway-Auth":authMode(req,"railway") } },
  );
}

// Only emit recognized events. Even a single raw log line can contain private values.
export function events(lines: unknown[]) {
  const result = new Set<string>();
  for (const line of lines.slice(-100)) {
    if (typeof line !== "string") continue;
    const text = line.slice(0, 2400);
    if (/installing dependencies|npm (ci|install)\b/i.test(text)) result.add("install");
    if (/running .*build|building for production|compiling/i.test(text)) result.add("build");
    if (/build completed|compiled successfully/i.test(text)) result.add("built");
    if (/deploying outputs|uploading assets/i.test(text)) result.add("deploy");
    const cause = diagnose(text);
    if (cause !== "unknown") result.add("error-" + cause);
  }
  return [...result];
}

// Scope public addresses to the selected service and environment.
export async function railwayAddresses(projectId:string,signal:AbortSignal){
  const result=await railway(`query($projectId:String!,$serviceId:String!,$environmentId:String!){
    domains(projectId:$projectId,serviceId:$serviceId,environmentId:$environmentId){
      serviceDomains{domain} customDomains{id}
    }
  }`,{projectId,...instance()},signal);
  const {serviceDomains,customDomains}=result.domains;
  if(!Array.isArray(serviceDomains)||!Array.isArray(customDomains))throw Error();
  const domains=serviceDomains.map(item=>item?.domain).filter(name=>typeof name==="string"&&/^[a-z0-9-]+\.up\.railway\.app$/.test(name));
  return {domains,count:serviceDomains.length+customDomains.length};
}
