"use client";

import { archiveRequest, repositoryId } from "../lib/repository";
import type {Source} from "./Deploy";
import LiveCheck from "./LiveCheck";
import PythonReport from "./PythonReport";
import StackReport from "./StackReport";
import Launch from "./Launch";
import {blockers} from "../lib/workflow";
import FailureHelp from "./FailureHelp";
import ProjectChat from "./ProjectChat";
import type {Cause} from "../lib/diagnosis";
import FixReview from "./FixReview";
import { useState, useRef, useEffect } from "react";
import type { ProjectResult } from "../lib/project";
import { uploadLimit } from "../lib/limits";
import { messages, type Language } from "../lib/messages";
import { problems, type Problem } from "../lib/problems";
import { issueLabels } from "../lib/issue-copy";
import { reviewSteps } from "../lib/checklist";

const flow={
  analysis:["Project analysis","प्रोजेक्ट की जाँच","Project analysis"],
  steps:["Upload · Analyse · Fix · Deploy","अपलोड · जाँच · सुधार · प्रकाशन","Upload · Check · Fix · Deploy"],
  blocked:["Resolve the blocking issues above before deployment. Recheck after manual edits.","प्रकाशन से पहले ऊपर की रुकावटें ठीक करें। बदलाव के बाद दोबारा जाँचें।","Pehle blockers fix karo. Manual changes ke baad phir check karo."],
  checked:["Corrected copy checked. Your original is unchanged.","बदली हुई कॉपी जाँच ली। मूल फ़ाइल सुरक्षित है।","Corrected copy check ho gayi. Original unchanged hai."],
  download:["Download corrected ZIP","सुधारी ZIP डाउनलोड करें","Corrected ZIP download karo"],
  details:["Project details","प्रोजेक्ट की जानकारी","Project details"],

} as const;

type Targets=Record<"netlifyAccount"|"railwayAccount"|"account"|"vercel"|"railway"|"netlify",string>;
function targets(response?:Response):Targets{
  const get=(key:string)=>response?.headers.get("x-launchpad-"+key)??"";
  return {netlifyAccount:get("netlify-account"),railwayAccount:get("railway-account"),account:get("account"),vercel:get("project"),railway:get("railway"),netlify:get("netlify")};
}
export default function Upload({lang, onReview}: {lang: Language; onReview: (review: boolean) => void}) {
  const t = (key: keyof typeof messages) => messages[key][lang];
  const [live,setLive]=useState(false);
  const [demo,setDemo]=useState(false);
  const [github, setGithub] = useState(false);
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File>();
  const [original,setOriginal] = useState<{file:File | string; source:string; ai:boolean;direct:boolean;targets:Targets}>();
  const [undo,setUndo]=useState<{project:ProjectResult;original:NonNullable<typeof original>;deployment?:Source}>();
  const [corrected,setCorrected]=useState<File>();
  const [download,setDownload]=useState("");
  useEffect(()=>{
    if (!corrected) {setDownload("");return;}
    const url=URL.createObjectURL(corrected);
    setDownload(url);
    return ()=>URL.revokeObjectURL(url);
  },[corrected]);
  const f=(key:keyof typeof flow)=>flow[key][lang];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem>();
  const [deployment,setDeployment]=useState<Source>();
  const [project, setProject] = useState<ProjectResult>();
  const [done] = useState(new Set<number>());
  const [session,setSession] = useState(0);
  const [progress,note]=useState("");
  const [revision,refresh]=useState(0);
  const [failureCause,diagnose]=useState<Cause>();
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

  const [bundle,saveBundle]=useState<{input:File|string;source:string;report:ProjectResult}>();
  const secret=useRef<HTMLInputElement>(null);
  async function upload(sample=false,folder?:number) {
    if (busy) return;

    setBusy(true);
    setError(undefined);
    try {
      let input=github ? repositoryId(link) : file;
      const credential=secret.current?.value.trim();
      if(secret.current)secret.current.value="";
      if(folder!==undefined&&bundle){
        const response=await fetch("/api/upload",archiveRequest(bundle.input,{"x-launchpad-source":bundle.source,"x-launchpad-folder":String(folder)}));
        if(!response.ok)return setError("changed");
        input=new File([await response.blob()],"app.zip",{type:"application/zip"});
      }else if(credential&&typeof input==="string"){
        const res=await fetch("/api/upload",{method:"POST",redirect:"error",cache:"no-store",headers:{
          "x-launchpad-github":input,"x-launchpad-private-import":"read","content-type":"application/octet-stream"
        },body:new TextEncoder().encode(credential)});
        if(!res.ok)return setError((await res.json()).code??"repoMissing");
        input=new File([await res.blob()],"project.zip",{type:"application/zip"});
      }
      if(sample){
        const r=await fetch("/api/demo");
        if(!r.ok)throw Error();
        input=new File([await r.blob()],"campus-cafe.zip",{type:"application/zip"});
      }
      if(!input)return setError(github?"repoLink":"type");
      const response = await fetch("/api/upload", archiveRequest(input));
      const result: { project?: ProjectResult; code?: Problem } = await response.json();
      if (!response.ok || !result.project) setError(result.code ?? "broken");
      else if (result.project.status==="analysis" || result.project.status==="multiple" && result.project.profile) {
        const source=response.headers.get("x-launchpad-source");
        saveBundle(source&&result.project.folders?.length?{input,source,report:result.project}:undefined);
        setOriginal(undefined);
        setDeployment(undefined);
        setProject(result.project);
        setLink("");
        onReview(true);
      }
      else if (result.project.status !== "found") setError(result.project.status);
      else {
        const source = response.headers.get("x-launchpad-source");
        if (source) {
          if(folder===undefined)saveBundle(undefined);
          setDemo(sample);
          setOriginal({file:input, source,targets:sample?targets():targets(response),direct:!sample && response.headers.get("x-launchpad-direct")==="on", ai:!sample && response.headers.get("x-launchpad-ai") === "on"});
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

  async function recheck(copy:File) {
    const response=await fetch("/api/upload",archiveRequest(copy));
    const {project:checked}=await response.json();
    const source=response.headers.get("x-launchpad-source");
    if(!response.ok || checked?.status!=="found" || !source) throw new Error();
    if(project&&original&&!undo)setUndo({project,original,deployment});
    setOriginal({file:copy,source,targets:demo?targets():targets(response),direct:!demo && response.headers.get("x-launchpad-direct")==="on",ai:!demo && response.headers.get("x-launchpad-ai")==="on"});
    setDeployment(undefined);
    diagnose(undefined);
    setCorrected(copy);
    setProject(checked);

    setExpanded(false);
    setSession(n=>n+1);
  }

  function restore(){
    if(!undo)return;
    setOriginal(undo.original);setProject(undo.project);setDeployment(undo.deployment);
    setUndo(undefined);setCorrected(undefined);setSession(n=>n+1);setExpanded(false);diagnose(undefined);
  }
  async function refreshTargets(){
    if(!original||busy||demo)return;
    setBusy(true);setError(undefined);
    try{
      const response=await fetch("/api/upload",archiveRequest(original.file));
      if(!response.ok||response.headers.get("x-launchpad-source")!==original.source)return setError("changed");
      setOriginal({...original,targets:targets(response),direct:response.headers.get("x-launchpad-direct")==="on"});
      if(typeof original.file==="string")setDeployment({repo:original.file,commit:response.headers.get("x-launchpad-commit"),create:response.headers.get("x-launchpad-create")});
      refresh(x=>x+1);
    }catch{setError("network");}finally{setBusy(false);}
  }
  function reset(){
    note("");
    saveBundle(undefined);setError(undefined);setUndo(undefined);setDemo(false);
    diagnose(undefined);
            setSession(n=>n+1);setExpanded(false);setGithub(false);setOriginal(undefined);
            setDeployment(undefined);setCorrected(undefined);setProject(undefined);onReview(false);
  }
  useEffect(()=>{
    const reopen=(event:Event)=>{
      const url="https://github.com/"+(event as CustomEvent).detail;
      if(busy||!repositoryId(url)||project&&!confirm(["Leave this check and reopen a saved project? Download any changes first.","यह जाँच छोड़ें? पहले बदलाव डाउनलोड करें।","Project badlein? Changes pehle download karo."][lang]))return;
      if(secret.current)secret.current.value="";
      reset();setLive(false);setFile(undefined);setGithub(true);setLink(url);
    };
    window.addEventListener("launchpad-reopen",reopen);
    return ()=>window.removeEventListener("launchpad-reopen",reopen);
  });
  function showReview(cause?:Cause) {
    diagnose(cause);
    setExpanded(true);
    requestAnimationFrame(()=>{
      review.current?.focus({preventScroll:true});
      review.current?.scrollIntoView({block:"start"});
    });
  }
  const steps = project ? reviewSteps(project,lang) : [];
  const chat = <ProjectChat progress={progress} canPreview={!!original && project?.status==="found" && !project.sensitive && !blockers(project).length} key={session} project={project} lang={lang} done={done}
    count={project?.status==="analysis"||project?.status==="multiple"?4:steps.length} ai={!!original?.ai && !project?.python && !project?.portable} file={file} uploading={busy}
    error={error && problems[error][lang]}
    choose={next=>{setLive(false);setGithub(false); setLink(""); choose(next);}} upload={()=>upload()}
    review={showReview} />;
  if (project) {
    const warning=project.sensitive?<p role="alert" className="my-4 rounded-xl bg-red-50 p-4 text-red-900">{["Possible credentials found. Remove them, rotate exposed keys and check a clean copy. Publishing is blocked.","गुप्त जानकारी मिली हो सकती है। इसे हटाएँ, कुंजी बदलें और साफ़ कॉपी जाँचें। प्रकाशन रोका गया।","Possible credentials mile. Unhe hatao, keys rotate karo aur clean copy check karo. Publishing blocked."][lang]}</p>:null;
    if(project.status!=="found" && project.profile)return <>
      <section className="w-full max-w-2xl pt-4 text-left">
        <button className="cursor-pointer text-sm font-semibold text-blue-700 underline" onClick={reset}>{t(github?"another":"again")}</button>
        <h1 tabIndex={-1} ref={heading} className="my-4 text-3xl font-bold outline-none">{f("analysis")}</h1>
        {bundle&&project.folders&&<div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-bold">{["Check one app at a time","एक बार में एक ऐप जाँचें","Ek baar mein ek app check karo"][lang]}</h2>
          <p className="my-2 text-sm">{["Only files inside your selection are copied. Shared files outside it will be missing.","चुने फ़ोल्डर की कॉपी बनेगी। बाहर की साझा फ़ाइलें शामिल नहीं होंगी।","Sirf selected folder ki copy banegi. Bahar ki shared files nahi aayengi."][lang]}</p>
          {project.folders.map((name,index)=><button key={name} disabled={busy} onClick={()=>upload(false,index)} className="mr-2 mb-2 break-all rounded-lg bg-blue-600 px-3 py-2 text-white">{name} →</button>)}
          {busy&&<p role="status">…</p>}{error&&<p role="alert">{["Could not isolate this app. Check the source and try again.","ऐप अलग नहीं हो पाया। फ़ाइलें जाँचें।","App alag nahi hua. Files check karo."][lang]}</p>}
        </div>}
        {warning}<StackReport profile={project.profile} lang={lang}/>
      </section>{chat}</>;
    const flagged=project.issues?.length??0;
    const blocked=blockers(project).length>0;
    const stage=expanded?2:blocked?1:3;
    const details=steps.filter(step=>!step.priority);
    const rows=(items:typeof steps)=><ul className="mt-3 space-y-2">
      {items.map((step,i)=><li key={i} className={`rounded-xl border bg-white p-4 [overflow-wrap:anywhere] ${step.priority==="fix"?"border-red-200":step.priority?"border-amber-200":"border-slate-200"}`}>
        <div className="flex flex-wrap justify-between gap-2"><strong>{step.title}</strong>
          <span className="text-xs font-semibold text-slate-600">{step.status}</span></div>
        {step.value && <bdi className="block font-mono text-blue-700">{step.value}</bdi>}
        {step.detail && <p className="text-sm text-slate-600">{step.detail}</p>}
        <p className="mt-1 text-sm text-slate-700">{step.next}</p>
      </li>)}
    </ul>;
    return (<>
      <section className="w-full max-w-2xl pt-4 text-left">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-blue-700">
          <ol className="flex flex-wrap items-center gap-1">
            {f("steps").split(" · ").map((label,index)=><li key={index}
              aria-current={index===stage?"step":undefined}
              className={`rounded-lg px-2 py-1 ${index===stage?"bg-blue-600 text-white":"text-slate-600"}`}>
              {index+1}. {label}
            </li>)}
          </ol>
          <button className="cursor-pointer underline" onClick={()=>{
            reset();
          }}>{t(github?"another":"again")}</button>
        </div>
        {demo && <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-900">{["Campus café · Local demo only. Review the suggested fixes, then run a simulation.","Campus café · स्थानीय अभ्यास। सुधार जाँचें और अभ्यास चलाएँ।","Campus café · Local demo. Fixes check karke simulation chalao."][lang]}</p>}
        <h1 tabIndex={-1} ref={heading} className="mt-4 text-3xl font-bold outline-none">{f("analysis")}</h1>
        {warning}
        {error&&<p role="alert">{problems[error][lang]}</p>}
        {bundle&&<button className="mb-3 text-blue-700 underline" onClick={()=>{setUndo(undefined);setCorrected(undefined);setOriginal(undefined);setExpanded(false);setProject(bundle.report);setSession(n=>n+1);}}>{["Choose another app","दूसरा ऐप चुनें","Dusra app chuno"][lang]}</button>}
        {project.portable && <section className="mt-3 rounded-xl border border-blue-100 bg-white p-4">
          <strong>{project.portable.runtime} · {project.portable.kind==="static"?"Netlify":"Railway"}</strong>
          <p className="mt-1 text-sm">{(project.portable.kind==="static"?["Only public web assets will be packaged. Check images and links before replacing your site.","सिर्फ़ वेबसाइट की फ़ाइलें पैक होंगी। फ़ोटो और लिंक जाँचें।","Sirf web assets pack honge. Images aur links check karo."]:project.portable.generated?
            ["Review both proposed files. Confirm the runtime and port before building.","दोनों फ़ाइलों में रनटाइम और पोर्ट जाँचें।","Dono files ka runtime aur port check karo."]:
            ["Check Dockerfile commands and the hosting port. No container has run.","Dockerfile और पोर्ट जाँचें। कंटेनर नहीं चला है।","Dockerfile aur port check karo. Container run nahi hua."])[lang]}</p>
        </section>}
        {project.python && corrected && <p role="status" className="mt-3 text-emerald-800">{f("checked")}</p>}
        {project.python && <PythonReport project={project} lang={lang}/>}
        {!project.python && !project.portable && project.profile && <StackReport profile={project.profile} lang={lang}/>}
        {!project.python && <p role="status" className={`mt-3 rounded-xl p-4 ${flagged?"bg-amber-50 text-amber-950":"bg-emerald-50 text-emerald-950"}`}>
          {corrected && <strong className="mb-1 block">{f("checked")}</strong>}
          {flagged ? issueLabels.summary[lang]+" · "+flagged : issueLabels.clear[lang]}
        </p>}
        {corrected && download && <a className="mt-3 inline-block font-semibold text-blue-700 underline" href={download} download="launchpad-copy.zip">{f("download")}</a>}
        {undo&&<button type="button" onClick={restore} className="ml-3 text-sm font-semibold text-blue-700 underline">{["Undo all edits","सभी बदलाव हटाएँ","Saare edits undo karo"][lang]}</button>}
        {flagged>0 && rows(steps.filter(step=>!!step.priority))}
        {flagged>0 && original && <div ref={review} tabIndex={-1} className="scroll-mt-4">
          <FixReview cause={failureCause} key={original.source+(failureCause??"")} open={expanded} setOpen={setExpanded} lang={lang}
            fixes={project.fixes??[]} {...original} onCopy={recheck}/>
        </div>}
        {blocked ? <>
          <p className="mt-3 rounded-xl bg-red-50 p-4 text-red-900">{f("blocked")}</p>
          <FailureHelp lang={lang} fixes={project.fixes?.map(item=>item.id)} review={showReview}/>
        </> : original && <Launch note={note} refresh={refreshTargets} refreshing={busy} demo={demo} fixed={!!corrected} reset={reset} key={original.source+revision} {...original} project={project} lang={lang} render={project.python||project.portable?undefined:deployment} review={showReview}/>}
        {!project.python && !project.portable && <details className="mt-5" open={!flagged}>
          <summary className="cursor-pointer font-semibold">{f("details")}</summary>
          {rows(details)}
        </details>}
      </section>{chat}</>
    );
  }

  return (<>
    <section aria-label={t("choose")} className="mt-6 w-full max-w-lg rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5">
      <div className="mb-4 flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[false,true].map(mode => <button type="button" key={String(mode)} disabled={busy}
          aria-pressed={!live && github === mode}
          className={`flex-1 cursor-pointer rounded-lg p-2 ${!live && github === mode ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
          onClick={() => { setLive(false); setGithub(mode); setError(undefined); setFile(undefined); setLink(""); }}>
          {mode ? "GitHub" : "ZIP"}
        </button>)}
        <button type="button" disabled={busy} aria-pressed={live}
          className={`flex-1 cursor-pointer rounded-lg p-2 ${live?"bg-white text-blue-700 shadow-sm":"text-slate-600"}`}
          onClick={()=>{setLive(true);setGithub(false);setError(undefined);setFile(undefined);setLink("");}}>
          {["Live link","लाइव लिंक","Live link"][lang]}
        </button>
      </div>
      {live ? <LiveCheck lang={lang}/> : github ? <form className="text-left" onSubmit={e => { e.preventDefault(); void upload(); }}>
        <label className="block font-semibold">{t("github")}
          <input type="text" inputMode="url" autoComplete="off" spellCheck={false} disabled={busy}
            value={link} onChange={e => { setLink(e.target.value); setError(undefined); }}
            placeholder="https://github.com/owner/project"
            className="mt-2 block w-full rounded-xl border border-slate-300 p-3 text-base font-normal focus:outline-blue-600" />
        </label>
        <details className="mt-3 text-sm" onToggle={e=>{if(!e.currentTarget.open&&secret.current)secret.current.value="";}}>
          <summary className="font-semibold text-blue-700">{["Import a private repository","निजी रिपॉज़िटरी लाएँ","Private repo import karo"][lang]}</summary>
          <p className="my-2">{["Give a short-lived token read-only Contents access to just this repository. The copy stays in your browser for review. Publishing could make it public.","केवल इस प्रोजेक्ट का पढ़ने वाला टोकन दें। कॉपी ब्राउज़र में रहेगी। प्रकाशन से ऐप सार्वजनिक हो सकता है।","Sirf is repo ka read-only token do. Copy browser mein rahegi. Publish karne par app public ho sakta hai."][lang]}</p>
          <a href="https://github.com/settings/personal-access-tokens/new" rel="noreferrer" target="_blank" className="text-blue-700 underline">GitHub ↗</a>
          <label className="block">GitHub token<input type="password" autoComplete="off" maxLength={512} ref={secret} className="mt-1 w-full rounded-lg border p-2"/></label>
        </details>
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
      <button type="button" disabled={!file || busy} onClick={()=>void upload()}
        className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600">
        {busy ? t("busy") : t("upload")}
      </button>
      </>}
      {!live && !github && !file && <button type="button" disabled={busy} onClick={()=>void upload(true)}
        className="mt-4 w-full cursor-pointer rounded-xl border border-blue-200 py-3 font-semibold text-blue-700 hover:bg-blue-50">
        {["Try a local demo","स्थानीय डेमो आज़माएँ","Local demo try karo"][lang]}
      </button>}
      {error && <p role="alert" className="mt-4 text-sm text-red-800">{problems[error][lang]}</p>}
      <FailureHelp lang={lang} />
    </section>{chat}</>
  );
}
