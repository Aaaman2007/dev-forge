"use client";
import Timeline,{Live,type Info} from "./Timeline";

import FailureHelp from "./FailureHelp";
import type { FixId } from "../lib/fix-types";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "../lib/messages";

const copy={
  createPreview:["Review new service","नई सेवा की जानकारी देखें","Nayi service dekho"],
  createNow:["Create service and publish","सेवा बनाकर प्रकाशित करें","Service banao aur publish karo"],
  workspace:["Render workspace","Render कार्यक्षेत्र","Render workspace"],
  createReview:["Create a public Node.js service on Render’s Free plan. No paid fallback. Check Render’s limits and billing. Your app will run without private settings. Future automatic releases are off.",
    "Render के Free प्लान पर सार्वजनिक Node.js सेवा बनेगी। किसी सशुल्क प्लान पर नहीं जाएँगे। सीमाएँ और बिलिंग जाँचें। निजी सेटिंग्स नहीं जुड़ेंगी। आगे अपने आप प्रकाशन बंद रहेगा।",
    "Render ke Free plan par public Node.js service banegi. Paid plan par switch nahi hoga. Limits aur billing check karo. Private settings nahi judengi. Auto-deploy off rahega."],
  unsupported:["For a new service, put package.json at the project’s top level, define npm start and resolve blocking warnings. Check GitHub again after fixing.",
    "नई सेवा के लिए package.json मुख्य फ़ोल्डर में रखें, npm start जोड़ें और गंभीर चेतावनियाँ सुधारें। फिर GitHub जाँचें।",
    "Nayi service ke liye package.json main folder mein rakho, npm start jodo aur serious warnings fix karo. Phir GitHub check karo."],
  locked:["Builds are locked to this version. See setup before a later update.","बिल्ड इसी संस्करण तक सीमित है। अगले बदलाव से पहले गाइड पढ़ें।","Build isi version tak locked hai. Agle update se pehle guide dekho."],
  title:["Publish on Render","Render पर प्रकाशित करें","Render par publish karo"],
  zip:["Publish from a public GitHub project. Put your reviewed changes on GitHub without secrets, then check its link here.","बिना पासवर्ड के बदलाव सार्वजनिक GitHub प्रोजेक्ट में डालें और यहाँ उसका लिंक जाँचें।","Secrets hata kar changes public GitHub project mein daalo aur yahan link check karo."],
  off:["Publishing is off. Connect your Render workspace or service using the setup guide, restart Launchpad and check again.","प्रकाशन बंद है। गाइड से Render सेवा जोड़ें, Launchpad फिर चलाएँ और जाँचें।","Publishing off hai. Guide se Render service jodo, Launchpad restart karke check karo."],
  guide:["Setup guide","सेटअप गाइड","Setup guide"],
  preview:["Review deployment","प्रकाशन की जानकारी देखें","Deployment dekho"],
  loading:["Checking Render…","Render पर जाँच जारी है…","Render check ho raha hai…"],
  review:["Render will run this GitHub version using the service’s settings. This can replace the current public app and may incur charges. Downloaded fixes are excluded until committed.","Render अपनी सेटिंग्स से यह GitHub संस्करण चलाएगा। मौजूदा सार्वजनिक ऐप बदल सकता है और शुल्क लग सकता है। डाउनलोड किए बदलाव पहले GitHub पर डालें।","Render apni settings se ye GitHub version chalayega. Public app replace ho sakti hai aur charges lag sakte hain. Downloaded fixes pehle GitHub par daalo."],
  consent:["I trust this code and approve publishing it publicly.","मुझे इस कोड पर भरोसा है और मैं इसे सार्वजनिक करने की अनुमति देता हूँ।","Mujhe code par bharosa hai aur main ise public karna chahta hoon."],
  publish:["Publish now","अभी प्रकाशित करें","Ab publish karo"],
  building:["Render is working. Keep this tab open for updates.","Render पर काम जारी है। जानकारी के लिए टैब खुला रखें।","Render par kaam jaari hai. Updates ke liye tab khula rakho."],
  paused:["Status unavailable. Check again without starting another deployment.","स्थिति नहीं मिली। फिर से प्रकाशित किए बिना स्थिति जाँचें।","Status nahi mila. Dobara deploy kiye bina status check karo."],
  retry:["Check status","स्थिति जाँचें","Status check karo"],
  failed:["This deployment did not go live. Check the Render logs.","यह संस्करण ऑनलाइन नहीं हुआ। Render लॉग जाँचें।","Ye version live nahi hua. Render logs dekho."],
  live:["Live link verified. The homepage responded.","लाइव लिंक जाँचा गया। होमपेज ने जवाब दिया।","Live link verified. Homepage ne jawab diya."],
  unverified:["Render reports a live deployment, but the homepage hasn’t responded successfully. Check its access settings.","Render के अनुसार ऐप लाइव है। होमपेज नहीं खुला। पहुँच जाँचें।","Render par live hai par homepage nahi khula. Access check karo."],
  changed:["GitHub changed or could not be confirmed. Check the project again.","GitHub बदल गया या पुष्टि नहीं हुई। प्रोजेक्ट फिर जाँचें।","GitHub badla ya confirm nahi hua. Project dobara check karo."],
  mismatch:["Couldn’t match the Render service and version. Check your service settings.","Render सेवा और संस्करण का मिलान नहीं हुआ। सेटिंग्स जाँचें।","Render service aur version match nahi hua. Settings dekho."],
  uncertain:["Check the Render dashboard before trying again. Publishing may have started.","फिर कोशिश से पहले Render डैशबोर्ड देखें। प्रकाशन शुरू हो सकता है।","Retry se pehle Render dashboard dekho. Deployment shuru ho sakta hai."],
  unavailable:["Couldn’t start. Check the connection and service settings, then scan again.","शुरू नहीं हुआ। कनेक्शन और सेटिंग्स देखकर फिर जाँचें।","Start nahi hua. Connection aur settings dekh kar phir scan karo."],
  dashboard:["Open Render dashboard","Render डैशबोर्ड खोलें","Render dashboard kholo"],
} as const;
type State="preview"|"loading"|"review"|"building"|"paused"|"unverified"|"live"|"failed"|"changed"|"mismatch"|"uncertain"|"unavailable";
type Action="preview"|"publish"|"status";
export type Source={repo:string;commit:string|null;create:string|null};

export default function Deploy({source,lang,fixes,review,ai,reset}:{ai?:boolean;reset?:()=>void;source?:Source;lang:Language;fixes:FixId[];review:(cause?:Info["cause"])=>void}) {
  const [state,setState]=useState<State>("preview");
  const creating=!!source?.create;
  const [owner,setOwner]=useState("");
  const [target,setTarget]=useState("");
  const [approved,setApproved]=useState(false);
  const [url,setUrl]=useState("");
  const [start,begin]=useState(0);
  const [info,report]=useState<Info>({});
  const ticket=useRef("");
  const pending=useRef(false);
  const t=(key:keyof typeof copy)=>copy[key][lang];

  const run=useCallback(async(action:Action)=>{
    if (!source?.commit || pending.current) return;
    pending.current=true;
    if (action!=="status") setState("loading");
    try {
      const headers:Record<string,string>={"x-launchpad-action":action,"x-launchpad-dashboard":"1"};
      if (action==="preview") {
        headers["x-launchpad-github"]=source.repo;
        headers["x-launchpad-commit"]=source.commit;
        if (source.create) headers["x-launchpad-create"]=source.create;
      } else headers["x-launchpad-ticket"]=ticket.current;
      if(action==="publish"){begin(Date.now());report({});}
      if (action==="publish") headers["x-launchpad-confirm"]=source.create?"create-free-public":"publish-publicly";
      const r=await fetch("/api/deploy",{method:"POST",headers});
      const data=await r.json();
      if(action!=="preview") report(prev=>({...prev,...data,logs:[...new Set<string>([...(prev.logs??[]),...(data.logs??[])])]}));
      if (data.state==="review") {
        ticket.current=data.token;
        setTarget(data.target);
        setOwner(data.owner??"");
      } else if (data.state==="live") setUrl(data.url);
      if (["review","building","paused","unverified","live","failed","changed","mismatch","uncertain","unavailable"].includes(data.state))
        setState(data.state);
      else setState(action==="status"?"paused":"unavailable");
    } catch {
      setState(action==="publish"?"uncertain":action==="status"?"paused":"unavailable");
    } finally {pending.current=false;}
  },[source]);

  useEffect(()=>{
    if (state!=="building") return;
    const timer=setInterval(()=>void run("status"),8000);
    return ()=>clearInterval(timer);
  },[state,run]);

  const guide=<a className="text-blue-700 underline" target="_blank" rel="noopener noreferrer"
    href="https://github.com/Aaaman2007/dev-forge/blob/phase-17-workflow/README.md#render-setup">{t("guide")}</a>;
  const button="mt-3 w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600";
  return <section className="mt-5 rounded-2xl border border-blue-200 bg-white p-5 text-sm leading-relaxed shadow-sm">
    <h2 className="text-base font-bold">{t("title")}</h2>
    {!source ? <p>{t("zip")}</p> : !source.commit ? <p>{t("off")} {guide}</p>
      : source.commit==="unknown" ? <p>{t("changed")}</p>
      : source.create==="unsupported" ? <p>{t("unsupported")} {guide}</p> : <>
        <p className="mt-1 break-all font-mono text-slate-600">{source.repo} · {source.commit.slice(0,12)}</p>
        {target && <p className="break-all font-semibold">→ {target}</p>}
        {state==="preview" ? <button className={button} onClick={()=>run("preview")}>{t(creating?"createPreview":"preview")}</button>
          : <p aria-live="polite" className="mt-2">{t(state==="review" && creating?"createReview":state)}</p>}
        {state==="review" && <>
          {creating && <div className="mt-3 space-y-2 rounded-xl bg-blue-50 p-3">
            <p className="break-all">{t("workspace")} · {owner}</p>
            <code className="block">npm install → npm run build --if-present → npm start</code>
            <p>{t("locked")} {guide}</p>
          </div>}
          <label className="mt-3 flex items-center gap-2"><input type="checkbox" className="size-5 shrink-0"
            checked={approved} onChange={e=>setApproved(e.target.checked)}/>{t("consent")}</label>
          <button disabled={!approved} className={button} onClick={()=>run("publish")}>{t(creating?"createNow":"publish")}</button>
        </>}
        {(state==="paused" || state==="unverified") && <button className={button} onClick={()=>run("status")}>{t("retry")}</button>}
        {start>0 && info.id && <Timeline host="render" id={info.id} name={source.repo} start={start} state={state==="live"?"verified":state} ai={ai} lang={lang}
          info={info} cause={info.logs?.find(l=>l.startsWith("error-"))?.slice(6) as Info["cause"]}
          retry={()=>{setApproved(false);setState("preview");report({});if(fixes.length)review(info.logs?.find(l=>l.startsWith("error-"))?.slice(6) as Info["cause"]);else reset?.();}}/>}
        {state==="failed" && <button className={button} onClick={()=>{setApproved(false);report({});setState("preview");}}>{["Retry with approval","फिर कोशिश करें","Retry karo"][lang]}</button>}
        {state==="live" && <Live url={url} lang={lang}/>}
        {state!=="preview" && <a className="mt-3 inline-block text-blue-700 underline" href="https://dashboard.render.com/" target="_blank" rel="noopener noreferrer">{t("dashboard")}</a>}
      </>}
    <FailureHelp key={state==="failed"?"failed":"manual"} lang={lang} ticket={state==="failed"?ticket.current:undefined} fixes={fixes} review={review} />
  </section>;
}
