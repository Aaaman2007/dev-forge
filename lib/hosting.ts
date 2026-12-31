import { renderConfig, localBrowser } from "./render";
import { diagnose } from "./diagnosis";

export type Host = "vercel" | "railway" | "netlify" | "render";
const valid = (s?: string) => !!s && /^[a-zA-Z0-9_-]{1,100}$/.test(s);
const env = process.env;
export function configured(host: Host) {
  switch (host) {
    case "vercel":
      return (
        env.LAUNCHPAD_VERCEL === "1" &&
        !!env.VERCEL_TOKEN &&
        (!env.VERCEL_PROJECT_ID || /^prj_[a-zA-Z0-9]+$/.test(env.VERCEL_PROJECT_ID))
      );
    case "render":
      return !!renderConfig();
    case "railway":
      return (
        env.LAUNCHPAD_RAILWAY === "1" &&
        !!env.RAILWAY_API_TOKEN &&
        valid(env.RAILWAY_SERVICE_ID) &&
        valid(env.RAILWAY_ENVIRONMENT_ID)
      );
    case "netlify":
      return env.LAUNCHPAD_NETLIFY === "1" && !!env.NETLIFY_AUTH_TOKEN && valid(env.NETLIFY_SITE_ID);
  }
}

export function provider(host: Host, path: string, signal: AbortSignal, method = "GET", body?: BodyInit) {
  const [base, key] = {
    vercel: ["https://api.vercel.com", env.VERCEL_TOKEN],
    netlify: ["https://api.netlify.com/api/v1", env.NETLIFY_AUTH_TOKEN],
    railway: ["https://backboard.railway.com/graphql/v2", env.RAILWAY_API_TOKEN],
    render: ["https://api.render.com/v1", env.RENDER_API_KEY],
  }[host];
  if (!configured(host)) throw Error();
  const url = new URL(base + path);
  if (host === "vercel" && env.VERCEL_TEAM_ID && path !== "/v2/user")
    url.searchParams.set("teamId", env.VERCEL_TEAM_ID);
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
export const instance = () => ({ serviceId: env.RAILWAY_SERVICE_ID, environmentId: env.RAILWAY_ENVIRONMENT_ID });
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
async function verify(host: Host, signal: AbortSignal) {
  switch (host) {
    case "vercel": {
      const team = env.VERCEL_TEAM_ID;
      const data = await json(
        await provider(host, team ? "/v2/teams/" + encodeURIComponent(team) : "/v2/user", signal),
      );
      const who = team ? data : data.user;
      if (!who?.id || (team && who.id !== team)) throw Error();
      const project = env.VERCEL_PROJECT_ID;
      const target = project ? await json(await provider(host, "/v9/projects/" + project, signal)) : null;
      if (project && target?.id !== project) throw Error();
      return {
        account: label(who.slug ?? who.username ?? who.id),
        plan: label(who.billing?.plan),
        target: label(target?.name),
      };
    }
    case "render": {
      const { id, owner } = renderConfig()!;
      const data = await json(await provider(host, id ? "/services/" + id : "/owners/" + owner, signal));
      if (data.id !== (id ?? owner)) throw Error();
      return {
        account: label(data.ownerId ?? data.id),
        target: label(data.name),
        plan: label(data.serviceDetails?.plan),
      };
    }
    case "netlify": {
      const site = await json(await provider(host, "/sites/" + env.NETLIFY_SITE_ID, signal));
      if (site.id !== env.NETLIFY_SITE_ID) throw Error();
      return {
        account: label(site.account_slug ?? site.account_id),
        target: label(site.name),
        plan: label(site.plan),
      };
    }
    case "railway": {
      const service = await railwayService(signal);
      if (!service?.serviceName) throw Error();
      return { account: label(env.RAILWAY_SERVICE_ID), target: label(service.serviceName) };
    }
  }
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
    { headers: { "Cache-Control": "no-store" } },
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
