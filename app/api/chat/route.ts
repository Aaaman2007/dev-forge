import {remedies} from "../../../lib/diagnosis";
import { uploadBudget } from "../../../lib/admission";
import { decodeContext } from "../../../lib/conversation";
import { sensitiveLabel } from "../../../lib/privacy";

export const runtime="nodejs";
const admit=uploadBudget(10,60_000);
const configured=()=>process.env.LAUNCHPAD_AI==="1" && !!process.env.OPENAI_API_KEY;
const reply=(status:number,data:object={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});

export function GET() {
  return reply(200,{enabled:configured()});
}

const instructions = `You are Launchpad's friendly Node.js deployment tutor for beginners.
Answer the current question in the specified language. Previous questions are context.
Respect the requested style, especially follow-ups. Give one concrete next action.
Use up to 80 words of plain text. No markdown, links, shell commands or prices.
Facts are static scan hints only. Unknown means uncertain. Never invent versions,
file names, values, providers or findings. A possible database is unconfirmed.
For a next question move beyond the previous topic. For first prioritize nodeConflict,
then missing startup, then network and settings. Only repair- labels permit review
via Open fix review. Changes require approval and create a separate ZIP.
Before a scan, offer Choose ZIP (Node.js including package.json, up to 20 MB)
or a public GitHub homepage. Leave out .env and credentials.
Never ask for keys, passwords or code. Never state that you have run, fixed,
published or verified an app. Chat cannot deploy. After resolving blockers use Deploy My App. Simulation is default. Real Vercel hosting requires separate approval. Original GitHub projects can also use Render.`;

export async function POST(request:Request) {
  if (!configured()) return reply(503);
  if ((request.body && request.headers.get("content-length")!=="0") ||
      request.headers.get("sec-fetch-site")==="cross-site") return reply(400);
  const cause=request.headers.get("x-launchpad-failure")??"";
  const lang=request.headers.get("x-launchpad-language")??"";
  const safe=Object.hasOwn(remedies,cause) && /^[012]$/.test(lang)
    ? {language:["English","Hindi","Hinglish"][Number(lang)],current:{topic:"Explain a possible deployment failure and one safe fix",category:cause}}
    : decodeContext(request.headers.get("x-launchpad-chat"));
  if (!safe) return reply(400);
  if (!admit(performance.now())) return reply(429);
  try {
    const response=await fetch("https://api.openai.com/v1/chat/completions",{
      method:"POST",cache:"no-store",redirect:"error",
      signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)]),
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.OPENAI_API_KEY},
      body:JSON.stringify({model:"gpt-4.1-mini",store:false,max_completion_tokens:350,
        messages:[{role:"system",content:instructions},{role:"user",content:JSON.stringify(safe)}]}),
    });
    if (!response.ok) return reply(502);
    const choice=(await response.json()).choices?.[0];
    const answer=choice?.message?.content;
    if (choice?.finish_reason!=="stop" || choice.message?.refusal ||
        typeof answer!=="string" || !answer.trim() || answer.length>1400 ||
        sensitiveLabel(answer) || /[\p{Sc}]|https?:|\b(?:usd|inr|eur|rs|dollars?|rupees?|free)\b|रुप|मुफ्त/iu.test(answer))
      return reply(502);
    return reply(200,{answer:answer.trim()});
  } catch { return reply(502); }
}
