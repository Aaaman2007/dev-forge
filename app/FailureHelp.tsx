"use client";

import { useState } from "react";
import { diagnose, remedies, type Cause } from "../lib/diagnosis";
import type { Language } from "../lib/messages";
import type { FixId } from "../lib/fix-types";

const copy={
  title:["Explain a deployment error","प्रकाशन की त्रुटि समझें","Deployment error samjho"],
  read:["Check Render logs","Render लॉग जाँचें","Render logs check karo"],
  busy:["Checking logs…","लॉग जाँच रहे हैं…","Logs check ho rahe hain…"],
  scope:["Check recent messages from this service during the failed deployment. Other activity may appear in the same time window. No logs go to AI.",
    "उस समय के सेवा लॉग जाँचें। दूसरी गतिविधि भी दिख सकती है। लॉग AI को नहीं भेजे जाते।",
    "Service ke failure time ke logs check karo. Usi waqt ki doosri activity bhi ho sakti hai. Logs AI ko nahi jaate."],
  paste:["Paste an error here","त्रुटि यहाँ पेस्ट करें","Error yahan paste karo"],
  note:["Remove passwords and keys first. Pasted text is checked in this tab and disappears immediately.",
    "पहले पासवर्ड और कुंजियाँ हटाएँ। जाँच इसी टैब में होती है और टेक्स्ट तुरंत हट जाता है।",
    "Pehle passwords aur keys hatao. Text isi tab mein check hokar turant hat jaata hai."],
  review:["Review matching fixes","संबंधित बदलाव देखें","Matching fixes dekho"],
  manual:["Check your changes before publishing again. Nothing was changed or retried.",
    "फिर प्रकाशित करने से पहले बदलाव जाँचें। कुछ बदला नहीं गया और दोबारा कोशिश नहीं हुई।",
    "Dobara publish karne se pehle changes check karo. Kuch change ya retry nahi hua."],
  clear:["Clear result","नतीजा हटाएँ","Result hatao"],
} as const;
const matching:Partial<Record<Cause,FixId[]>>={module:["dependencies"],start:["start"],build:["build"],version:["version"],port:["port","host"]};
type Props={lang:Language; ticket?:string; fixes?:FixId[]; review?:(cause?:Cause)=>void};

export default function FailureHelp({lang,ticket,fixes,review}:Props) {
  const [cause,setCause]=useState<Cause>();
  const [busy,setBusy]=useState(false);
  const t=(id:keyof typeof copy)=>copy[id][lang];

  async function check() {
    if (!ticket || busy) return;
    setBusy(true);
    setCause(undefined);
    try {
      const response=await fetch("/api/deploy",{method:"POST",headers:{
        "x-launchpad-action":"diagnose","x-launchpad-ticket":ticket,
      }});
      const result=await response.json();
      setCause(response.ok && typeof result.cause==="string" && Object.hasOwn(remedies,result.cause)
        ? result.cause:"unavailable");
    } catch {setCause("unavailable");}
    finally {setBusy(false);}
  }

  return <details open={!!ticket} className="mt-4 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-4 text-left text-sm leading-relaxed">
    <summary className="cursor-pointer font-semibold text-blue-800">{t("title")}</summary>
    {ticket && <>
      <p className="mt-3 text-slate-600">{t("scope")}</p>
      <button className="mt-2 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
        onClick={check} disabled={busy}>{t(busy?"busy":"read")}</button>
    </>}
    <p className="mt-3 text-slate-600">{t("note")}</p>
    <textarea aria-label={t("paste")} rows={1} spellCheck={false} autoComplete="off" disabled={busy}
      className="mt-2 block w-full resize-none rounded-xl border border-slate-300 p-3 focus:outline-blue-600"
      placeholder={t("paste")} value="" onChange={()=>{}} onDrop={e=>e.preventDefault()}
      onPaste={e=>{e.preventDefault();setCause(diagnose(e.clipboardData.getData("text/plain")));}} />
    {cause && <div role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-amber-950">
      <strong>{remedies[cause][lang]}</strong>
      {review && fixes?.some(id=>matching[cause]?.includes(id)) &&
        <button onClick={()=>review(cause)} className="mt-2 block cursor-pointer font-semibold text-blue-800 underline">{t("review")}</button>}
      <p className="mt-2">{t("manual")}</p>
      <button onClick={()=>setCause(undefined)} className="mt-2 cursor-pointer underline">{t("clear")}</button>
    </div>}
  </details>;
}
