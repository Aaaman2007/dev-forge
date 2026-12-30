"use client";

import { archiveRequest } from "../lib/repository";
import { useState } from "react";
import type { Fix, FixId } from "../lib/fix-types";
import type { Language } from "../lib/messages";

const copy = {
  review:["Review suggested fixes", "सुझाए गए बदलाव देखें", "Suggested fixes dekho"],
  close:["Hide changes", "बदलाव छिपाएँ", "Changes chhupao"],
  local:["Local suggestions. AI review is off.", "स्थानीय सुझाव। AI समीक्षा बंद है।", "Local suggestions. AI review off hai."],
  ask:["Ask AI for a fix plan", "AI से बदलावों की योजना माँगें", "AI se fix plan maango"],
  select:["Select AI suggestions for review", "समीक्षा के लिए AI के सुझाव चुनें", "Review ke liye AI suggestions chuno"],
  asking:["Reviewing…", "समीक्षा हो रही है…", "Review chal raha hai…"],
  privacy:["Optional AI review sends only change categories to OpenAI. API usage may cost money.",
    "वैकल्पिक AI समीक्षा में सिर्फ़ बदलावों की श्रेणियाँ OpenAI को जाती हैं। API का शुल्क लग सकता है।",
    "Optional AI review mein sirf change categories OpenAI ko jaati hain. API ka charge lag sakta hai."],
  offline:["AI unavailable. You can still choose changes yourself.", "AI उपलब्ध नहीं है। आप खुद बदलाव चुन सकते हैं।", "AI available nahi hai. Khud changes chun sakte ho."],
  ai:["AI priority", "AI की प्राथमिकता", "AI priority"],
  none:["AI didn’t prioritize any changes.", "AI ने किसी बदलाव को प्राथमिकता नहीं दी।", "AI ne koi change prioritize nahi kiya."],
  manual:["Only the edits below can be applied. Check other warnings manually.", "सिर्फ़ नीचे के बदलाव हो सकते हैं। बाकी चेतावनियाँ खुद जाँचें।", "Sirf neeche ke edits apply ho sakte hain. Baaki warnings khud check karo."],
  unsupported:["No automatic edit is available for these issues. Follow the checklist below.", "इन समस्याओं के लिए अपने आप बदलाव उपलब्ध नहीं हैं। नीचे के चरण देखें।", "In issues ke liye automatic edit nahi hai. Neeche checklist dekho."],
  approve:["Approve and download copy", "मंज़ूर करें और कॉपी डाउनलोड करें", "Approve karke copy download karo"],
  saving:["Checking your copy…", "कॉपी की जाँच हो रही है…", "Copy check ho rahi hai…"],
  github:["Approval downloads the project again. If it changed, check it again first. Your copy stays separate from GitHub.", "मंज़ूरी पर प्रोजेक्ट फिर डाउनलोड होगा। बदलाव होने पर दोबारा जाँचें। GitHub पर बदलाव नहीं होगा।", "Approval par project dobara download hoga. Badla hai toh phir check karo. GitHub par koi change nahi hoga."],
  githubFail:["Couldn’t make a copy. Check the GitHub project again and review any changes.", "कॉपी नहीं बनी। GitHub प्रोजेक्ट फिर जाँचें और बदलाव देखें।", "Copy nahi bani. GitHub project dobara check karo aur changes dekho."],
  explain:["Approval sends the same ZIP again to create a separate copy. Other files, including any secrets, stay in the copy. Keep it private.",
    "मंज़ूरी पर वही ZIP फिर भेजकर अलग कॉपी बनेगी। मूल फ़ाइलें और उनमें मौजूद पासवर्ड कॉपी में भी रहेंगे। इसे निजी रखें।",
    "Approval par wahi ZIP phir bhejkar alag copy banegi. Baaki files aur secrets copy mein bhi rahenge. Ise private rakho."],
  failure:["Couldn’t create the copy. Check the original ZIP again.", "कॉपी नहीं बनी। मूल ZIP फिर जाँचें।", "Copy nahi bani. Original ZIP phir check karo."],
  remaining:["Download requested. Warnings left in the copy", "डाउनलोड शुरू किया। कॉपी में बाकी चेतावनियाँ", "Download start kiya. Copy mein baaki warnings"],
  recheck:["The checklist below describes your original. Upload the copy to review it before running it.",
    "नीचे मूल ZIP की सूची है। कॉपी चलाने से पहले उसे अपलोड करके जाँचें।",
    "Neeche original ki checklist hai. Copy chalane se pehle use upload karke check karo."],
  start:["Add a start command for the candidate file. Confirm it starts your app.", "ऐप शुरू करने की कमांड जोड़ें। पहले फ़ाइल जाँचें।", "Start command jodo. Pehle entry file confirm karo."],
  build:["Add the Next.js build command.", "Next.js की बिल्ड कमांड जोड़ें।", "Next.js build command jodo."],
  version:["Match package.json. Approve only if this Node.js version works on your laptop.", "package.json से मिलाएँ। लैपटॉप पर यह संस्करण काम करे तभी मंज़ूर करें।", "Package.json se match karo. Laptop par ye version chalta ho tabhi approve karo."],
  port:["Use the hosting port, keeping a local fallback.", "होस्ट का पोर्ट लें और स्थानीय विकल्प रखें।", "Host ka port use karo aur local fallback rakho."],
  host:["Allow a BIND_HOST setting. The address stays local until you set it on your host.", "BIND_HOST का विकल्प जोड़ें। होस्ट पर इसे सेट करने तक पता स्थानीय ही रहेगा।", "BIND_HOST ka option jodo. Host par set karne tak address local rahega."],
  example:["Create a list of blank settings. You still need to supply private values on the host.", "खाली सेटिंग्स की सूची बनाएँ। निजी मान होस्ट पर अलग से भरें।", "Blank settings ki list banao. Private values host par alag se deni hongi."],
} as const satisfies Record<string,readonly [string,string,string]>;

type Props = {lang: Language; file: File | string; source: string; fixes: Fix[]; ai: boolean};

export default function FixReview({lang, file, source, fixes, ai}: Props) {
  const t = (id: keyof typeof copy) => copy[id][lang];
  const [open,setOpen] = useState(false);
  const [selected,setSelected] = useState<FixId[]>([]);
  const [ranks,setRanks] = useState<FixId[]>();
  const [offline,setOffline] = useState(false);
  const [busy,setBusy] = useState<"ai"|"save">();
  const [failure,setFailure] = useState(false);
  const [remaining,setRemaining] = useState<number>();
  if (!fixes.length) return <p className="mt-3 text-sm">{t("unsupported")}</p>;

  async function ask() {
    setBusy("ai");
    setOffline(false);
    try {
      const r = await fetch("/api/recommend", {method:"POST",
        headers:{"x-launchpad-options":fixes.map(f => f.id).join(",")}});
      if (!r.ok) throw new Error();
      setRanks((await r.json()).recommended);
    } catch { setOffline(true); }
    finally { setBusy(undefined); }
  }

  async function download() {
    if (!selected.length || busy) return;
    setBusy("save");
    setFailure(false);
    setRemaining(undefined);
    try {
      const r = await fetch("/api/upload",archiveRequest(file, {
        "x-launchpad-source":source, "x-launchpad-approve":selected.join(","),
      }));
      if (!r.ok || r.headers.get("content-type") !== "application/zip") throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "launchpad-copy.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setRemaining(Number(r.headers.get("x-launchpad-remaining")));
      setSelected([]);
    } catch { setFailure(true); }
    finally { setBusy(undefined); }
  }

  return <section className="mt-4 rounded-2xl border border-blue-200 bg-white p-4 text-sm">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left font-bold text-blue-800">
      <span>{t(open ? "close" : "review")} · {fixes.length}</span>
      <span aria-hidden="true" className="text-xl">{open ? "−" : "+"}</span>
    </button>
    {open && <>
      <p className="mt-3">{t("manual")}</p>
      <div className="mt-3 rounded-xl bg-blue-50 p-3 text-blue-950">
        {!ai ? t("local") : <>
          <p>{t("privacy")}</p>
          {!ranks && <button type="button" disabled={!!busy} className="mt-2 cursor-pointer font-semibold underline" onClick={ask}>
            {t(busy === "ai" ? "asking" : "ask")}
          </button>}
          {offline && <p role="alert">{t("offline")}</p>}
          {ranks && ranks.length > 0 && <button type="button" disabled={!!busy}
            onClick={() => {setSelected([...ranks]); setFailure(false); setRemaining(undefined);}}
            className="mt-2 cursor-pointer font-semibold underline">{t("select")}</button>}
          {ranks?.length === 0 && <p>{t("none")}</p>}
        </>}
      </div>
      <div className="divide-y divide-slate-200">
        {fixes.map(f => <label className="flex cursor-pointer items-start gap-3 py-4" key={f.id}>
          <input type="checkbox" disabled={!!busy} className="mt-1 size-5 shrink-0 accent-blue-700"
            checked={selected.includes(f.id)} onChange={() => {
              setFailure(false); setRemaining(undefined);
              setSelected(old => old.includes(f.id) ? old.filter(id => id !== f.id) : [...old, f.id]);
            }}/>
          <span className="min-w-0 flex-1">
            <strong>{f.file}</strong>
            {ranks?.includes(f.id) && <span className="ml-2 text-blue-700">{t("ai")} #{ranks.indexOf(f.id)+1}</span>}
            <span className="my-2 block">{t(f.id)}</span>
            {f.before && <code className="block break-all rounded bg-red-50 p-2 text-red-900">− {f.before}</code>}
            <code className="block break-all whitespace-pre-wrap rounded bg-emerald-50 p-2 text-emerald-900">+ {f.after}</code>
          </span>
        </label>)}
      </div>
      <p className="mb-3 text-slate-600">{t(typeof file === "string" ? "github" : "explain")}</p>
      <button type="button" onClick={download} disabled={!selected.length || !!busy}
        className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600">
        {busy === "save" ? t("saving") : t("approve") + " (" + selected.length + ")"}
      </button>
      {failure && <p role="alert" className="mt-3 text-red-800">{t(typeof file === "string" ? "githubFail" : "failure")}</p>}
      {remaining !== undefined && <p role="status" className="mt-3 rounded-xl bg-blue-50 p-3">
        <strong>{t("remaining")} · {remaining}</strong> {t("recheck")}
      </p>}
    </>}
  </section>;
}
