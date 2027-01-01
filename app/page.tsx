"use client";

import Workspace from "./Workspace";
import { useEffect,useState } from "react";
import Upload from "./Upload";
import Hosting from "./Hosting";
import { languages, messages, type Language } from "../lib/messages";

function PaperPlane() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 180" className="w-full max-w-64">
      <g fill="white">
        <path d="M26 92a20 20 0 0 1 19-20 31 31 0 0 1 60 4 17 17 0 0 1 17 16Z"/>
        <path d="M285 128a14 14 0 0 1 15-14 23 23 0 0 1 45-5 19 19 0 0 1 22 19Z"/>
      </g>
      <path d="M22 155C143 185 158 96 116 111S126 199 203 106" fill="none"
        stroke="#6687da" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round"/>
      <path fill="#91b4ff" d="M138 65 296 12 191 86Z"/>
      <path fill="#183fad" d="M191 86 296 12 200 128Z"/>
      <path fill="#618bff" d="M200 128 209 93 296 12Z"/>
      <path fill="#305ef5" d="M209 93 296 12 255 120Z"/>
      <path fill="#f4ae32" d="m134 22 4 12 12 4-12 4-4 12-4-12-12-4 12-4ZM329 53l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/>
    </svg>
  );
}

export default function Home() {
  const [lang, setLang] = useState<Language>(0);
  const [dark,theme]=useState(false);
  useEffect(()=>{try{theme(localStorage.getItem("launchpad-theme")==="dark");}catch{}},[]);
  useEffect(()=>{document.documentElement.classList.toggle("night",dark);},[dark]);
  const [review, setReview] = useState(false);
  const t = (key: keyof typeof messages) => messages[key][lang];
  return (
    <div lang={["en", "hi", "hi-Latn"][lang]} className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-12">
      <Workspace lang={lang}>
      <header className="flex flex-wrap items-center justify-between gap-4 py-6">
        <span className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8">
            <rect width="32" height="32" rx="9" fill="#305ef5"/>
            <path fill="white" d="M6 14 26 6 20 26 15 18 22 10 13 17Z"/>
          </svg>
          Launchpad
        </span>
        <div className="flex items-center gap-2">
          <Hosting lang={lang}/>
          <button type="button" className="size-10 rounded-full border border-blue-100 bg-white text-xl" aria-pressed={dark} aria-label={["Dark mode","डार्क मोड","Dark mode"][lang]}
            onClick={()=>{theme(!dark);try{localStorage.setItem("launchpad-theme",dark?"light":"dark");}catch{}}}>{dark?"☀":"☾"}</button>
        </div>
        <div role="group" aria-label={t("language")} className="flex rounded-full border border-blue-100 bg-white p-1 text-sm shadow-sm">
          {languages.map((label, i) => (
            <button key={label} lang={["en","hi","hi-Latn"][i]} aria-pressed={lang === i}
              className={`cursor-pointer rounded-full px-3 py-2 font-medium ${lang === i ? "bg-blue-600 text-white" : "hover:bg-blue-50"}`}
              onClick={() => setLang(i as Language)}>{label}</button>
          ))}
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center pb-24 text-center">
        {!review && <>
          <PaperPlane />
          <h1 className={`mt-4 text-[clamp(2rem,5vw,4rem)] font-bold ${lang === 1 ? "leading-snug" : "leading-[1.08] tracking-tight"}`}>
            {t("hero")}<br/><span className="text-blue-600">{t("accent")}</span>
          </h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-slate-600">{t("intro")}</p>
        </>}
        <Upload lang={lang} onReview={setReview} />
      </main>
      </Workspace>
    </div>
  );
}
