import {remedies,type Cause} from "../../../lib/diagnosis";
import {recovery} from "../../../lib/recovery";
import { uploadBudget } from "../../../lib/admission";
import { validIds } from "../../../lib/fix-types";

export const runtime = "nodejs";
const admit = uploadBudget(5, 60_000);
const reply = (status: number, recommended: string[] = []) =>
  Response.json({recommended}, {status, headers: {"Cache-Control": "no-store"}});

// Only enumerated repair categories can cross the AI boundary. No ZIP, code,
// names, values, raw server errors or generated instructions cross it.
export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (process.env.LAUNCHPAD_AI !== "1" || !key) return reply(503);
  if ((request.body && request.headers.get("content-length") !== "0") || request.headers.get("sec-fetch-site") === "cross-site") return reply(400);
  const ids = request.headers.get("x-launchpad-options")?.split(",");
  if (!validIds(ids)) return reply(400);
  const cause=request.headers.get("x-launchpad-failure") as Cause|null;
  if(cause!==null && !Object.hasOwn(remedies,cause))return reply(400);
  if(cause){
    const matching=recovery(cause,ids);
    if(!matching.length)return reply(200);
    ids.splice(0,ids.length,...matching);
  }
  ids.sort(); // The ordering of user-supplied labels is irrelevant.
  if (!admit(performance.now())) return reply(429);
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method:"POST", redirect:"error", cache:"no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
      headers: {"Authorization":"Bearer " + key, "Content-Type":"application/json"},
      body: JSON.stringify({
        model: "gpt-4.1-mini", store:false, max_completion_tokens: 160,
        messages:[
          {role:"system",content:"Choose an ordered subset of available repair tools to recommend for a beginner's first review. Dependencies restores only imported packages that match the root npm lockfile. Manifest creates a minimal package.json when one entry is detected. Start adds a Node start script for one candidate entry. Build adds next build for next start. Port reads the host PORT with a numeric fallback. Host allows a BIND_HOST override. Example documents likely required names with blank values. Version aligns .nvmrc to a declared major Node version. Prefer low-risk changes. Defer ambiguous runtime and network choices when the laptop version or binding policy is unknown. Never return duplicate tools. An empty list is allowed."},
          {role:"user", content:JSON.stringify(cause?{failureCategory:cause,available:ids}:ids)},
        ],
        response_format:{type:"json_schema",json_schema:{name:"repair_selection",strict:true,
          schema:{type:"object",additionalProperties:false,required:["recommended"],
            properties:{recommended:{type:"array",items:{type:"string",enum:ids}}}}}},
      }),
    });
    if (!response.ok) return reply(502);
    const choice = (await response.json()).choices?.[0];
    if (choice?.finish_reason !== "stop" || choice.message.refusal) return reply(502);
    const selected = JSON.parse(choice.message.content).recommended;
    if (!Array.isArray(selected) || (selected.length && !validIds(selected)) ||
        selected.some(id => !ids.includes(id))) return reply(502);
    return reply(200, selected);
  } catch { return reply(502); }
}
