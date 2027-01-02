import {vercelProject} from "./vercel-session";
import { railwayAddresses,siteId, instance, configured, events, provider, json, railway } from "./hosting";
import { diagnose } from "./diagnosis";
import { localBrowser } from "./render";
import { smoke } from "./publish";

const reply = (state: string, extra: object = {}) =>
  Response.json({ state, ...extra }, { headers: { "Cache-Control": "no-store" } });
async function vercelLogs(id: string, signal: AbortSignal) {
  const response = await provider(
    "vercel",
    "/v3/deployments/" + id + "/events?follow=0&limit=60&direction=backward",
    signal,
  );
  if (!response.ok || !response.body) return [];
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < 512000) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += decoder.decode(chunk.value, { stream: true });
    }
    const rows = text.trim().startsWith("[")
      ? JSON.parse(text)
      : text
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line));
    return events(
      rows.map((row: { text?: string; payload?: { text?: string } }) => row?.text ?? row?.payload?.text),
    );
  } finally {
    await reader.cancel();
  }
}
export async function status(request: Request) {
  const get = (name: string) => request.headers.get("x-launchpad-" + name);
  const id = get("id") ?? "";
  const host = get("provider") ?? "vercel";
  const action = get("action") ?? "status";
  const detailed = get("dashboard") === "1";
  if (
    !localBrowser(request) ||
    (host !== "vercel" && host !== "railway" && host !== "netlify") ||
    !configured(host) ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
    (host === "vercel" && !/^dpl_[a-zA-Z0-9]+$/.test(id)) ||
    !["status", "cancel", "rollback"].includes(action) ||
    (action !== "status" && get("confirm") !== action + "-" + id)
  )
    return reply("blocked");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(18000)]);

  let phase = "",
    url = "",
    reason = "",
    logs: string[] = [],
    rollback = false;
  try {
    if (host === "vercel") {
      const d = await json(await provider(host, "/v13/deployments/" + id, signal));
      const project = vercelProject();
      if (d.id !== id || (project && (d.projectId??d.project?.id) !== project)) return reply("paused");
      phase = d.readyState;
      if (action !== "status") {
        if (!project && !/^launchpad-[a-f0-9-]{12}$/.test(d.name)) return reply("blocked");
        if (action === "rollback" && (!project || phase !== "READY" || d.target !== "production"))
          return reply("blocked");
        const r =
          action === "cancel"
            ? await provider(host, "/v12/deployments/" + id + "/cancel", signal, "PATCH")
            : await provider(host, "/v1/projects/" + project + "/rollback/" + id, signal, "POST");
        return reply(r.ok ? "requested" : "paused");
      }
      rollback = !!project && d.target === "production";
      if (typeof d.url === "string" && /^[a-z0-9-]+\.vercel\.app$/.test(d.url)) url = "https://" + d.url;
      reason = d.errorMessage;
      if (detailed)
        logs = await vercelLogs(id, AbortSignal.any([signal, AbortSignal.timeout(3500)])).catch(() => []);
    } else if (host === "netlify") {
      const d = await json(await provider(host, "/deploys/" + id, signal));
      if (d.id !== id || d.site_id !== siteId()) return reply("blocked");
      if (action !== "status") {
        if (action === "rollback" && d.state !== "ready") return reply("blocked");
        const path =
          action === "cancel"
            ? "/deploys/" + id + "/cancel"
            : "/sites/" + d.site_id + "/deploys/" + id + "/restore";
        return reply((await provider(host, path, signal, "POST")).ok ? "requested" : "paused");
      }
      rollback = true;
      phase = String(d.state).toUpperCase();
      reason = d.error_message;
      if (/^https:\/\/[a-z0-9-]+\.netlify\.app\/?$/.test(d.deploy_ssl_url)) url = d.deploy_ssl_url;
    } else {
      const { deployment: d } = await railway(
        "query($id:String!){deployment(id:$id){id status serviceId environmentId staticUrl canRollback}}",
        { id },
        signal,
      );
      if (d.id !== id || d.serviceId !== instance().serviceId || d.environmentId !== instance().environmentId)
        return reply("blocked");
      if (action !== "status") {
        if (action === "rollback" && !d.canRollback) return reply("blocked");
        const result = await railway(
          action === "cancel"
            ? "mutation($id:String!){deploymentCancel(id:$id)}"
            : "mutation($id:String!){deploymentRollback(id:$id){id}}",
          { id },
          signal,
        );
        return reply(result.deploymentCancel || result.deploymentRollback?.id ? "requested" : "paused");
      }
      phase = d.status;
      rollback = d.canRollback===true;
      if (/^(https:\/\/)?[a-z0-9-]+\.up\.railway\.app\/?$/.test(d.staticUrl))
        url = "https://" + d.staticUrl.replace(/^https:\/\//, "");
      if(!url && phase==="SUCCESS"){
        const service=await railway("query($id:String!){service(id:$id){projectId}}",{id:instance().serviceId},signal).catch(()=>undefined);
        if(service?.service?.projectId){
          const addresses=await railwayAddresses(service.service.projectId,signal).catch(()=>undefined);
          if(addresses?.domains.length===1)url="https://"+addresses.domains[0];
        }
      }
      logs = await railway("query($id:String!){buildLogs(deploymentId:$id,limit:60){message}}", { id }, signal)
        .then((r) => events(r.buildLogs.map((row: { message: string }) => row.message)))
        .catch(() => []);
    }
    const extra = detailed ? { logs, rollback } : {};
    if (["READY", "SUCCESS"].includes(phase)) {
      const result=url?await smoke(url,signal):{ok:false,checks:[]};
      const details=detailed?{...extra,checks:result.checks}:extra;
      return result.ok?reply("verified",{url,...details}):reply("unverified",details);
    }
    if (["ERROR", "FAILED", "CRASHED", "CANCELED", "CANCELLED", "REMOVED", "REJECTED"].includes(phase)) {
      const cause = /CANCEL|REMOVED/.test(phase) ? "stopped" : diagnose(typeof reason === "string" ? reason : "");
      return reply("failed", {
        ...(detailed ? { phase: /CANCEL|REMOVED/.test(phase) ? "CANCELED" : "FAILED" } : {}),
        cause: cause === "unknown" ? (logs.find((l) => l.startsWith("error-"))?.slice(6) ?? cause) : cause,
        ...extra,
      });
    }
    if (
      ![
        "QUEUED",
        "INITIALIZING",
        "PENDING",
        "WAITING",
        "PREPARING",
        "BUILDING",
        "UPLOADING",
        "UPLOADED",
        "PROCESSING",
        "DEPLOYING",
        "ENQUEUED",
        "PREBUILD",
        "ACCEPTED",
        "NEW",
      ].includes(phase)
    )
      return reply("paused");
    return reply("building", detailed ? { phase, logs } : {});
  } catch {
    return reply("paused");
  }
}
