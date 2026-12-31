import { repositoryId } from "./repository";

export function renderConfig() {
  const id=process.env.RENDER_SERVICE_ID;
  const key=process.env.RENDER_API_KEY;
  if (process.env.LAUNCHPAD_RENDER==="1" && key && id && /^srv-[a-z0-9]+$/.test(id))
    return {id,key};
}

// This single-developer feature is for a local server bound to loopback only.
export function localBrowser(request:Request) {
  const origin=request.headers.get("origin");
  const host=request.headers.get("host");
  return !!host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    origin==="http://"+host && request.headers.get("sec-fetch-site")==="same-origin";
}

export async function headCommit(repo:string,signal:AbortSignal) {
  if (repositoryId("https://github.com/"+repo)!==repo) return;
  const r=await fetch("https://api.github.com/repos/"+repo+"/commits/HEAD",{
    headers:{Accept:"application/vnd.github.sha","User-Agent":"Launchpad-Project-Check"},
    cache:"no-store",redirect:"error",signal,
  });
  if (!r.ok) return;
  const commit=(await r.text()).trim();
  if (/^[0-9a-f]{40}$/.test(commit)) return commit;
}

export async function render(path:string,signal:AbortSignal,commitId?:string) {
  const config=renderConfig();
  if (!config) throw new Error();
  const r=await fetch("https://api.render.com/v1/services/"+config.id+path,{
    method:commitId?"POST":"GET",signal,redirect:"error",cache:"no-store",
    headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},
    body:commitId?JSON.stringify({commitId}):undefined,
  });
  if (!r.ok) throw new Error();
  return r.json();
}

export async function service(repo:string,signal:AbortSignal) {
  const data=await render("",signal);
  if (data.id!==renderConfig()?.id || data.type!=="web_service" ||
      typeof data.repo!=="string" || repositoryId(data.repo)?.toLowerCase()!==repo.toLowerCase())
    return;
  const url=data.serviceDetails?.url;
  if (typeof url!=="string" || !/^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/.test(url)) return;
  return url;
}
