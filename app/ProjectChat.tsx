"use client";

import { useEffect, useRef, useState } from "react";
import { makeTurn, prompts, respond, topicFor, type Topic, type Turn } from "../lib/chat";
import { messages, type Language } from "../lib/messages";
import type { ProjectResult } from "../lib/project";
import { rankFixes } from "../lib/rank";

const labels = {
  minimize:["Minimize chat","चैट छोटी करें","Chat minimize karo"],
  welcome:["Ask me about getting online, or check a Node.js ZIP here.","ऑनलाइन जाने के बारे में पूछें या यहाँ Node.js की ZIP जाँचें।","Online jaane ke baare mein pucho ya yahan Node.js ZIP check karo."],
  ready:["Project checked. Ask about your results.","प्रोजेक्ट की जाँच पूरी हुई। नतीजों के बारे में पूछें।","Project check ho gaya. Results ke baare mein pucho."],
  choose:["Choose ZIP","ZIP चुनें","ZIP chuno"],
  review:["Open fix review","बदलाव देखें","Fixes dekho"],
  before:["Ask a question","सवाल पूछें","Sawaal pucho"],
  title:["Project chat","प्रोजेक्ट चैट","Project chat"],
  clear:["Clear chat","चैट मिटाएँ","Chat clear karo"],
  ask:["Ask about this scan","इस जाँच के बारे में पूछें","Scan ke baare mein pucho"],
  send:["Send","भेजें","Bhejo"],
  note:["Questions stay in this tab. I match topics to your checklist. Keep passwords and keys out of chat.",
    "सवाल इसी टैब में रहते हैं। मैं आपकी सूची से जवाब देता हूँ। पासवर्ड या कुंजी न लिखें।",
    "Sawaal isi tab mein rehte hain. Main checklist se jawab deta hoon. Password ya keys mat likho."],
  ai:["Only fix categories go to OpenAI. Charges may apply.","सिर्फ़ बदलावों की श्रेणियाँ OpenAI को जाती हैं। शुल्क लग सकता है।","Sirf fix categories OpenAI ko jaati hain. Charge lag sakta hai."],
  wait:["Checking…","जाँच जारी है…","Check ho raha hai…"],
} as const;

type Props = {
  file?:File; uploading:boolean; choose:(file?:File)=>void; upload:()=>Promise<void>;
  error?:string; review:()=>void; project?:ProjectResult; lang:Language; done:Set<number>; count:number; ai:boolean };

export default function ProjectChat({project,lang,done,count,ai,file,uploading,choose,upload,error,review}:Props) {
  const [open,setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  function minimize() {
    setOpen(false);
    requestAnimationFrame(()=>launcher.current?.focus({preventScroll:true}));
  }
  useEffect(()=>{ if (open) panel.current?.focus({preventScroll:true}); },[open]);
  const [draft,setDraft] = useState("");
  const [history,setHistory] = useState<(Turn & {before?:boolean})[]>([]);
  const [busy,setBusy] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const t = (id:keyof typeof labels) => labels[id][lang];
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{
    if (content.current) content.current.scrollTop=0;
    if (log.current) log.current.scrollTop=log.current.scrollHeight;
  },[history,lang,open,project]);

  function append(turn:Turn) {
    setHistory(old=>[...old.slice(-11),{...turn,before:!project}]);
  }

  function ask(topic:Topic) {
    append(makeTurn(topic,done,count,history.at(-1)?.before ? undefined : history.at(-1)));
    setDraft("");
  }

  async function prioritize() {
    if (pending.current || !ai || !project?.fixes?.length) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const ranked = await rankFixes(project.fixes,controller.signal);
      if (!controller.signal.aborted) append({topic:"ai",ranked});
    } catch {
      if (!controller.signal.aborted) append({topic:"ai"});
    } finally {
      pending.current=null;
      setBusy(false);
    }
  }

  const icon = <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
    <path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-7 4V5a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h6"/>
  </svg>;
  if (!open) return <button ref={launcher} aria-expanded={false} aria-haspopup="dialog" onClick={()=>setOpen(true)}
    className="fixed bottom-4 right-4 z-40 flex cursor-pointer items-center gap-2 rounded-full bg-blue-600 px-5 py-3.5 font-semibold text-white shadow-lg shadow-blue-900/25 ring-2 ring-white hover:bg-blue-700 sm:bottom-6 sm:right-6">
    {icon}{t("title")}
  </button>;

  return <section id="project-chat" role="dialog" tabIndex={-1} ref={panel} aria-label={t("title")}
    onKeyDown={e=>{if(e.key==="Escape") minimize();}}
    className="fixed bottom-3 right-3 z-50 flex max-h-[calc(100dvh-1.5rem)] w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-blue-100 bg-white text-left text-sm shadow-2xl shadow-blue-950/25 outline-none sm:bottom-5 sm:right-5 sm:max-h-[calc(100dvh-2.5rem)]">
    <div className="flex shrink-0 items-center justify-between gap-2 bg-blue-600 px-4 py-3 text-white">
      <h2 className="flex items-center gap-2 text-base font-bold">{icon}{t("title")}</h2>
      <button aria-label={t("minimize")} title={t("minimize")} onClick={minimize}
        className="size-9 cursor-pointer rounded-full bg-white/15 text-xl hover:bg-white/25">−</button>
    </div>
    <div ref={content} className="overflow-y-auto overscroll-contain p-4">
    <p className="font-semibold text-slate-900">{t(project?"ready":"welcome")}</p>
    <p className="mt-1 leading-relaxed text-slate-600">{t("note")}</p>
    <div ref={log} role="log" aria-live="polite" className="max-h-72 space-y-3 overflow-y-auto [overflow-wrap:anywhere]">
      {history.map((turn,i)=><div key={i} className="pt-3">
        <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-blue-600 px-3 py-2 text-white">{prompts[turn.topic][lang]}</p>
        <p className="mt-2 w-fit max-w-[95%] whitespace-pre-line rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 leading-relaxed">{respond(turn.before ? undefined : project,turn,lang)}</p>
      </div>)}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      {(project ? [history.some(item=>!item.before) ? "next" : "first","db","fix","live"] as const : ["zip","github","privacy"] as const).map(topic=>
        <button key={topic} disabled={busy} onClick={()=>ask(topic)}
          className="cursor-pointer rounded-full border border-blue-200 px-3 py-1.5 text-left text-blue-800 hover:bg-blue-50">{prompts[topic][lang]}</button>)}
    </div>
    {!project ? <div className="mt-3 rounded-xl bg-blue-50 p-3">
      <p className="mb-2 text-xs text-slate-700">{messages.limit[lang]} · {messages.privacy[lang]}</p>
      <label className="relative block cursor-pointer truncate rounded-lg border border-blue-300 bg-white p-2 text-center font-semibold text-blue-800 focus-within:ring-2">
        {file?.name || t("choose")}
        <input type="file" accept=".zip" aria-label={t("choose")} disabled={uploading}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
      </label>
      {(file || uploading) && <button disabled={uploading} onClick={upload} className="mt-2 w-full cursor-pointer rounded-lg bg-blue-600 p-2 font-semibold text-white">
        {messages[uploading?"busy":"upload"][lang]}</button>}
      {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
    </div> : !!project.fixes?.length && <button onClick={()=>{setOpen(false);review();}}
      className="mt-3 w-full cursor-pointer rounded-xl bg-blue-50 p-3 font-semibold text-blue-800 hover:bg-blue-100">
      {t("review")} · {project.fixes.length} →
    </button>}
    {ai && !!project?.fixes?.length && <div className="mt-3 text-slate-600">
      <button className="mr-2 cursor-pointer font-semibold text-blue-700 underline" disabled={busy}
        onClick={prioritize}>{busy?t("wait"):prompts.ai[lang]}</button>
      {t("ai")}
    </div>}
    {(history.length>0 || draft) && <button disabled={busy} className="mt-3 cursor-pointer text-blue-700 hover:underline"
      onClick={()=>{setHistory([]);setDraft("");}}>{t("clear")}</button>}
    </div>
    <form className="flex shrink-0 gap-2 border-t border-slate-100 p-3" autoComplete="off" onSubmit={e=>{
      e.preventDefault();
      if (draft.trim() && !busy) ask(topicFor(draft));
    }}>
      <input className="min-w-0 flex-1 rounded-xl border border-slate-300 p-3 text-base focus:outline-blue-600"
        aria-label={t(project?"ask":"before")} placeholder={t(project?"ask":"before")} value={draft} maxLength={300}
        spellCheck={false} autoComplete="off" onChange={e=>setDraft(e.target.value)}/>
      <button disabled={!draft.trim() || busy} className="cursor-pointer rounded-xl bg-blue-600 px-4 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">{t("send")}</button>
    </form>
  </section>;
}
