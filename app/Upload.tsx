"use client";

import { archiveRequest, repositoryId } from "../lib/repository";
import Deploy, {type Source} from "./Deploy";
import FailureHelp from "./FailureHelp";
import ProjectChat from "./ProjectChat";
import FixReview from "./FixReview";
import { useState, useRef, useEffect } from "react";
import type { ProjectResult } from "../lib/project";
import { uploadLimit } from "../lib/limits";
import { messages, type Language } from "../lib/messages";
import { problems, type Problem } from "../lib/problems";
import { issueLabels } from "../lib/issue-copy";
import { reviewSteps } from "../lib/checklist";

export default function Upload({lang, onReview}: {lang: Language; onReview: (review: boolean) => void}) {
  const t = (key: keyof typeof messages) => messages[key][lang];
  const [github, setGithub] = useState(false);
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File>();
  const [original,setOriginal] = useState<{file:File | string; source:string; ai:boolean}>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem>();
  const [deployment,setDeployment]=useState<Source>();
  const [project, setProject] = useState<ProjectResult>();
  const [done, setDone] = useState(new Set<number>());
  const [session,setSession] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const review = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!document.activeElement?.closest("#project-chat")) heading.current?.focus(); }, [project]);

  function choose(next?: File) {
    const issue = !next ? undefined : !/\.zip$/i.test(next.name) ? "type"
      : next.size > uploadLimit ? "size" : undefined;
    setFile(issue ? undefined : next);
    setError(issue);
  }

  async function upload() {
    if (busy) return;
    const input = github ? repositoryId(link) : file;
    if (!input) return setError(github ? "repoLink" : "type");
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch("/api/upload", archiveRequest(input));
      const result: { project?: ProjectResult; code?: Problem } = await response.json();
      if (!response.ok || !result.project) setError(result.code ?? "broken");
      else if (result.project.status !== "found") setError(result.project.status);
      else {
        const source = response.headers.get("x-launchpad-source");
        if (source && result.project.issues?.length) {
          setOriginal({file:input, source, ai:response.headers.get("x-launchpad-ai") === "on"});
        }
        setDeployment(typeof input==="string" ? {repo:input,commit:response.headers.get("x-launchpad-commit"),create:response.headers.get("x-launchpad-create")} : undefined);
        setLink("");
        setProject(result.project);
        onReview(true);
      }
    } catch {
      setError("network");
    } finally {
      setFile(undefined);
      setBusy(false);
    }
  }

  function showReview() {
      setExpanded(true);
      requestAnimationFrame(()=>{
        review.current?.focus({preventScroll:true});
        review.current?.scrollIntoView({block:"start"});
      });
  }
  const steps = project ? reviewSteps(project,lang) : [];
  const chat = <ProjectChat key={session} project={project} lang={lang} done={done}
    count={steps.length} ai={!!original?.ai} file={file} uploading={busy}
    error={error && problems[error][lang]}
    choose={next=>{setGithub(false); setLink(""); choose(next);}} upload={upload}
    review={showReview} />;
  if (project) {
    const flagged = project.issues?.length ?? 0;
    return (<>
      <section className="w-full max-w-2xl pt-4 text-left">
        <h1 tabIndex={-1} ref={heading} className="text-3xl font-bold leading-snug outline-none sm:text-4xl">{t("ready")}</h1>
        <p className="mt-2 text-slate-600">{t("notice")}</p>
        <div className={`mt-4 rounded-xl border p-4 text-sm ${flagged
          ? "border-amber-200 bg-amber-50 text-amber-950" : "border-blue-200 bg-blue-50 text-blue-950"}`}>
          {flagged ? <>
            <h2 className="font-bold">{issueLabels.summary[lang]} · {flagged}</h2>
            <p className="mt-1">{issueLabels.note[lang]}</p>
          </> : issueLabels.clear[lang]}
        </div>
        {original && <div ref={review} tabIndex={-1} className="scroll-mt-4">
          <FixReview open={expanded} setOpen={setExpanded} lang={lang} fixes={project.fixes ?? []} {...original} />
        </div>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          <span role="status">{done.size} / {steps.length} {t("count")}</span>
          <button className="cursor-pointer py-2 text-blue-700 hover:underline" onClick={() => {
            setSession(n=>n+1); setExpanded(false); setGithub(false); setDone(new Set()); setOriginal(undefined); setProject(undefined); onReview(false);
          }}>{t(github ? "another" : "again")}</button>
        </div>
        <progress aria-label={t("count")} value={done.size} max={steps.length} className="block h-2 w-full overflow-hidden rounded-full accent-blue-600" />
        {done.size === steps.length && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-emerald-900">{t("complete")}</p>}
        <ol className="mt-5 space-y-3">
          {steps.map((step, i) => (
            <li key={i}>
              <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${done.has(i) ? "border-emerald-300"
                : step.priority === "fix" ? "border-red-300" : step.priority ? "border-amber-300" : "border-slate-200"}`}>
                <input type="checkbox" checked={done.has(i)} className="mt-1 size-5 shrink-0 accent-emerald-700"
                  onChange={() => setDone(prev => {
                    const next = new Set(prev);
                    if (next.has(i)) next.delete(i); else next.add(i);
                    return next;
                  })} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{step.title}</strong>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${step.priority === "fix" ? "bg-red-50 text-red-800" : step.status === t("Detected")
                      ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{step.status}</span>
                  </span>
                  {step.value && <bdi className="mt-1 block font-mono font-semibold text-blue-700">{step.value}</bdi>}
                  {step.detail && <span className="mt-1 block text-sm text-slate-600">{step.detail}</span>}
                  <span className="mt-2 block text-sm leading-relaxed text-slate-700">{step.next}</span>
                </span>
              </label>
            </li>
          ))}
        </ol>
        <Deploy source={deployment} lang={lang} fixes={(project.fixes??[]).map(f=>f.id)} review={showReview} />
      </section>{chat}</>
    );
  }

  return (<>
    <section aria-label={t("choose")} className="mt-6 w-full max-w-lg rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5">
      <div className="mb-4 flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[false,true].map(mode => <button type="button" key={String(mode)} disabled={busy}
          aria-pressed={github === mode}
          className={`flex-1 cursor-pointer rounded-lg p-2 ${github === mode ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
          onClick={() => { setGithub(mode); setError(undefined); setFile(undefined); setLink(""); }}>
          {mode ? "GitHub" : "ZIP"}
        </button>)}
      </div>
      {github ? <form className="text-left" onSubmit={e => { e.preventDefault(); void upload(); }}>
        <label className="block font-semibold">{t("github")}
          <input type="text" inputMode="url" autoComplete="off" spellCheck={false} disabled={busy}
            value={link} onChange={e => { setLink(e.target.value); setError(undefined); }}
            placeholder="https://github.com/owner/project"
            className="mt-2 block w-full rounded-xl border border-slate-300 p-3 text-base font-normal focus:outline-blue-600" />
        </label>
        <p className="my-4 text-sm text-slate-600">{t("repoHelp")}</p>
        <button disabled={!link.trim() || busy} className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-600">
          {t(busy ? "repoBusy" : "repoCheck")}
        </button>
      </form> : <>
      <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-5 hover:border-blue-500 focus-within:ring-2 focus-within:ring-blue-600">
        <svg aria-hidden="true" className="size-7 text-blue-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" viewBox="0 0 24 24">
          <path d="M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>
        </svg>
        <span className="max-w-full truncate font-semibold">{file?.name || t("choose")}</span>
        <span className="text-sm text-slate-600">{t("limit")}</span>
        <input aria-label={t("choose")} type="file" accept=".zip" disabled={busy}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={e => { choose(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p className="my-4 text-sm text-slate-600">{t("privacy")}</p>
      <button type="button" disabled={!file || busy} onClick={upload}
        className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600">
        {busy ? t("busy") : t("upload")}
      </button>
      </>}
      {error && <p role="alert" className="mt-4 text-sm text-red-800">{problems[error][lang]}</p>}
      <FailureHelp lang={lang} />
    </section>{chat}</>
  );
}
