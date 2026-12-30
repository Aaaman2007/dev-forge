"use client";

import { useEffect, useRef, useState } from "react";
import { makeTurn, prompts, respond, topicFor, type Topic, type Turn } from "../lib/chat";
import type { Language } from "../lib/messages";
import type { ProjectResult } from "../lib/project";
import { rankFixes } from "../lib/rank";

const labels = {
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

type Props = { project:ProjectResult; lang:Language; done:Set<number>; count:number; ai:boolean };

export default function ProjectChat({project,lang,done,count,ai}:Props) {
  const [draft,setDraft] = useState("");
  const [history,setHistory] = useState<Turn[]>([]);
  const [busy,setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const t = (id:keyof typeof labels) => labels[id][lang];
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{
    if (log.current) log.current.scrollTop=log.current.scrollHeight;
  },[history,lang]);

  function append(turn:Turn) {
    setHistory(old=>[...old.slice(-11),turn]);
  }

  function ask(topic:Topic) {
    append(makeTurn(topic,done,count,history.at(-1)));
    setDraft("");
  }

  async function prioritize() {
    if (pending.current || !ai || !project.fixes?.length) return;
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

  return <section aria-label={t("title")} className="mt-4 rounded-2xl border border-blue-200 bg-white p-4 text-sm shadow-sm">
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 text-blue-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-7 4V5a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h6"/>
        </svg>{t("title")}
      </h2>
      {(history.length>0 || draft) && <button disabled={busy} className="cursor-pointer text-blue-700 hover:underline"
        onClick={()=>{setHistory([]);setDraft("");}}>{t("clear")}</button>}
    </div>
    <p className="mt-1 leading-relaxed text-slate-600">{t("note")}</p>
    <div ref={log} role="log" aria-live="polite" className="max-h-72 space-y-3 overflow-y-auto [overflow-wrap:anywhere]">
      {history.map((turn,i)=><div key={i} className="pt-3">
        <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-blue-600 px-3 py-2 text-white">{prompts[turn.topic][lang]}</p>
        <p className="mt-2 w-fit max-w-[95%] whitespace-pre-line rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 leading-relaxed">{respond(project,turn,lang)}</p>
      </div>)}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      {([history.length ? "next" : "first","db","fix","live"] as const).map(topic=>
        <button key={topic} disabled={busy} onClick={()=>ask(topic)}
          className="cursor-pointer rounded-full border border-blue-200 px-3 py-1.5 text-left text-blue-800 hover:bg-blue-50">{prompts[topic][lang]}</button>)}
    </div>
    <form className="mt-3 flex gap-2" autoComplete="off" onSubmit={e=>{
      e.preventDefault();
      if (draft.trim() && !busy) ask(topicFor(draft));
    }}>
      <input className="min-w-0 flex-1 rounded-xl border border-slate-300 p-3 text-base focus:outline-blue-600"
        aria-label={t("ask")} placeholder={t("ask")} value={draft} maxLength={300}
        spellCheck={false} autoComplete="off" onChange={e=>setDraft(e.target.value)}/>
      <button disabled={!draft.trim() || busy} className="cursor-pointer rounded-xl bg-blue-600 px-4 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">{t("send")}</button>
    </form>
    {ai && !!project.fixes?.length && <div className="mt-3 text-slate-600">
      <button className="mr-2 cursor-pointer font-semibold text-blue-700 underline" disabled={busy}
        onClick={prioritize}>{busy?t("wait"):prompts.ai[lang]}</button>
      {t("ai")}
    </div>}
  </section>;
}
