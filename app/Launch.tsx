"use client";

import {useState,useEffect,useRef} from "react";
import {archiveRequest} from "../lib/repository";
import {messages,type Language} from "../lib/messages";
import type {ProjectResult} from "../lib/project";
import {nodeTarget} from "../lib/workflow";
import {remedies,type Cause} from "../lib/diagnosis";
import FailureHelp from "./FailureHelp";
import Deploy, {type Source} from "./Deploy";

const labels={
  simulation:["Simulation · No publishing or charges","अभ्यास · प्रकाशन या शुल्क नहीं","Simulation · Publish ya charge nahi hoga"],
  deploy:["Deploy My App","ऐप डिप्लॉय करें","Deploy My App"],
  preview:["Deployment preview","प्रकाशन से पहले देखें","Deployment preview"],
  prepare:["Checking the reviewed files…","फ़ाइलें जाँच रहे हैं…","Files check ho rahi hain…"],
  simulate:["Run simulation","अभ्यास शुरू करें","Simulation chalao"],
  test:["Simulate a port error","पोर्ट की त्रुटि का अभ्यास करें","Port error simulate karo"],
  building:["Waiting for the hosting service…","होस्टिंग सेवा का इंतज़ार है…","Hosting service ka wait hai…"],
  practice:["Simulating the build and startup…","बिल्ड और शुरुआत का अभ्यास…","Build aur startup simulate ho raha hai…"],
  simulated:["Simulation complete. No code ran, nothing was published and no live link was created.","अभ्यास पूरा हुआ। कोड नहीं चला, ऐप प्रकाशित नहीं हुआ और लिंक नहीं बना।","Simulation complete. Code nahi chala, kuch publish nahi hua aur live link nahi bana."],
  sample:["Simulated failure","अभ्यास में त्रुटि","Simulated failure"],
  back:["Back","वापस","Wapas"],
  auto:["Automatic detection","अपने आप पहचान","Auto detect"],
  build:["Build","बिल्ड","Build"],
  detect:["Vercel detects the framework and entry file. The settings shown are hints from the project. The host may use different commands.",
    "Vercel फ़्रेमवर्क और शुरुआती फ़ाइल पहचानता है। दिख रही कमांड प्रोजेक्ट के संकेत हैं। होस्ट अलग कमांड चला सकता है।",
    "Vercel framework aur entry detect karta hai. Commands project se mili hain, host alag commands use kar sakta hai."],
  warnings:["Confirm private settings and database access separately. No private values are added.","निजी सेटिंग्स और डेटाबेस अलग से जाँचें। कोई निजी मान नहीं जोड़ा जाता।","Private settings aur database alag se check karo. Private values add nahi hongi."],
  direct:["Real hosting on Vercel","Vercel पर वास्तविक प्रकाशन","Vercel par real hosting"],
  live:["Real deployment · Charges may apply","वास्तविक प्रकाशन · शुल्क लग सकता है","Real deployment · Charge lag sakta hai"],
  consent:["I trust this app, removed secrets and approve sending its files to Vercel for public deployment. Charges may apply.","मैंने निजी जानकारी हटाई है। मुझे इस ऐप पर भरोसा है और मैं Vercel पर सार्वजनिक प्रकाशन की अनुमति देता हूँ। शुल्क लग सकता है।","Secrets hata diye hain. Main trusted app ki files Vercel par public deployment ke liye bhejne ki permission deta hoon. Charge lag sakta hai."],
  publish:["Publish publicly now","अभी सार्वजनिक करें","Ab public karo"],
  verified:["Live link verified · The homepage responded successfully.","लाइव लिंक जाँचा गया। होमपेज ने जवाब दिया।","Live link verified · Homepage ne response diya."],
  unverified:["Hosting finished, but the homepage check failed. Check access and the root page.","होस्टिंग पूरी हुई लेकिन होमपेज नहीं खुला। पहुँच और मुख्य पेज जाँचें।","Hosting ho gayi lekin homepage check fail hua. Access aur root page dekho."],
  failed:["Hosting failed. Check the first build error in Vercel and use the error helper below.","होस्टिंग विफल हुई। Vercel की पहली त्रुटि नीचे जाँचें।","Hosting fail hui. Vercel ki first error neeche check karo."],
  blocked:["The project changed or has blockers. Check it again.","प्रोजेक्ट बदल गया या रुकावट है। फिर जाँचें।","Project badla ya blocker hai. Phir check karo."],
  settings:["Required private settings are missing. Configure them with your host before publishing.","होस्ट पर पहले ज़रूरी निजी सेटिंग्स जोड़ें।","Host par pehle required private settings do."],
  packageError:["Couldn’t prepare this app. Use one app folder with up to 1,000 files and 12 MB unpacked.","एक ऐप फ़ोल्डर रखें। अधिकतम 1,000 फ़ाइलें और 12 MB।","Ek app folder rakho. Maximum 1,000 files aur 12 MB unpacked."],
  rejected:["Vercel rejected the request. Check your access, limits and framework support.","Vercel ने अनुरोध अस्वीकार किया। पहुँच, सीमा और फ़्रेमवर्क जाँचें।","Vercel ne request reject ki. Access, limits aur framework dekho."],
  uncertain:["Check Vercel before trying again. Deployment may have started.","फिर कोशिश से पहले Vercel जाँचें। प्रकाशन शुरू हो सकता है।","Retry se pehle Vercel dekho. Deployment shuru ho sakta hai."],
  paused:["Status unavailable. Check again without publishing twice.","स्थिति नहीं मिली। सिर्फ़ स्थिति फिर जाँचें।","Status nahi mila. Sirf status dobara check karo."],
  retry:["Check status","स्थिति जाँचें","Status check karo"],
  setup:["Set up real hosting","वास्तविक होस्टिंग जोड़ें","Real hosting setup"],
  dashboard:["Open Vercel","Vercel खोलें","Vercel kholo"],
  render:["Use Render for the original GitHub version","मूल GitHub संस्करण के लिए Render चुनें","Original GitHub version ke liye Render chuno"],
} as const;
type State="deploy"|"preview"|"prepare"|"building"|"practice"|"simulated"|"sample"|"verified"|"failed"|"blocked"|"settings"|"packageError"|"rejected"|"uncertain"|"paused"|"unverified";
type Props={file:File|string;source:string;direct:boolean;project:ProjectResult;lang:Language;render?:Source;review:()=>void};
export default function Launch({file,source,direct,project,lang,render,review}:Props) {
  const t=(k:keyof typeof labels)=>labels[k][lang];
  const [cause,setCause]=useState<Cause>("unknown");
  const [state,setState]=useState<State>("deploy");
  const [real,setReal]=useState(false);
  const [approved,setApproved]=useState(false);
  const [failure,setFailure]=useState(false);
  const [url,setUrl]=useState("");
  const id=useRef("");
  const active=useRef(false);
  const button="mt-3 w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-600";
  const issues=(project.fixes??[]).map(f=>f.id);
  const running=["prepare","building","practice"].includes(state);
  useEffect(()=>{
    if (state==="practice") {
      const timer=setTimeout(()=>setState(failure?"sample":"simulated"),1300);
      return ()=>clearTimeout(timer);
    }
    if(state!=="building") return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    let attempts=0;
    async function poll(){
      try {
        const r=await fetch("/api/launch",{method:"POST",signal:controller.signal,headers:{"x-launchpad-id":id.current}});
        const data=await r.json();
        if(controller.signal.aborted) return;
        if(data.state==="building" && ++attempts<90) {timer=setTimeout(poll,5000);return;}
        if(data.state==="failed" && Object.hasOwn(remedies,data.cause)) setCause(data.cause);
        if(data.state==="verified" && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(data.url)){
          setUrl(data.url);setState("verified");
        } else setState(["unverified","failed"].includes(data.state)?data.state:"paused");
      } catch {if(!controller.signal.aborted) setState("paused");}
    }
    timer=setTimeout(poll,1200);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[state,failure]);

  async function submit(){
    if(active.current || (real && (!approved || !direct))) return;
    active.current=true;
    setState("prepare");
    try {
      const headers:Record<string,string>={"x-launchpad-source":source,"x-launchpad-launch":real?"vercel":"simulate"};
      if(real) headers["x-launchpad-confirm"]="publish-reviewed-files";
      const r=await fetch("/api/upload",archiveRequest(file,headers));
      const data=await r.json();
      if(!real && data.state==="simulated") setState("practice");
      else if(real && data.state==="building" && data.id) {id.current=data.id;setState("building");}
      else if(["blocked","settings","packageError","rejected","uncertain"].includes(data.state)) setState(data.state);
      else setState(real?"uncertain":"blocked");
    } catch {setState(real?"uncertain":"blocked");}
    finally {active.current=false;}
  }
  return <>
    <section className="mt-4 rounded-2xl border border-blue-200 bg-white p-5 text-sm leading-relaxed shadow-sm">
      <strong className={real?"text-amber-800":"text-blue-700"}>{t(real?"live":"simulation")}</strong>
      {state==="deploy"?<button className={button} onClick={()=>setState("preview")}>{t("deploy")}</button>:<>
        <h2 className="mt-2 text-xl font-bold">{t("preview")}</h2>
        <dl className="my-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 rounded-xl bg-slate-50 p-3 [overflow-wrap:anywhere]">
          <dt>Node.js</dt><dd>{nodeTarget(project)??project.runtime?.node.value??t("auto")}</dd>
          <dt>{t("build")}</dt><dd>{project.hasBuild?(project.runtime?.start.value?.split(" ")[0]??"npm")+" run build":t("auto")}</dd>
          <dt>{messages.start[lang]}</dt><dd>{project.runtime?.start.value??t("auto")}</dd>
          <dt>{messages.db[lang]}</dt><dd>{project.databases?.map(d=>d.value).filter(Boolean).join(", ")||messages.Unknown[lang]}</dd>
          <dt>{messages.env[lang]}</dt><dd>{project.environment?.items.map(i=>i.name).join(", ")||messages.Unknown[lang]}</dd>
        </dl>
        <p>{t("detect")}</p><p className="mt-2">{t("warnings")}</p>
        {state==="preview"?<>
          {direct?<label className="mt-3 flex items-center gap-2 font-semibold"><input type="checkbox" checked={real} onChange={e=>{setReal(e.target.checked);setApproved(false);}}/>{t("direct")}</label>:
            <a className="mt-2 block text-blue-700 underline" href="https://github.com/Aaaman2007/dev-forge/blob/phase-17-workflow/README.md#direct-hosting" target="_blank" rel="noopener noreferrer">{t("setup")}</a>}
          {real?<label className="mt-3 flex items-start gap-2 text-amber-900"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>{t("consent")}</label>:
            <label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={failure} onChange={e=>setFailure(e.target.checked)}/>{t("test")}</label>}
          <button className={button} disabled={real&&!approved} onClick={submit}>{t(real?"publish":"simulate")}</button>
        </>:<div role="status" className="mt-3 rounded-xl bg-slate-100 p-3">
          {running && <progress className="mb-2 w-full" aria-label={t(state)}/>}
          <strong>{t(state)}</strong>
          {state==="failed" && <p>{remedies[cause][lang]}</p>}
          {state==="sample" && <p>{remedies.port[lang]}</p>}
          {state==="verified" && <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all text-blue-700 underline">{url}</a>}
          {real && <a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer" className="block text-blue-700 underline">{t("dashboard")}</a>}
          {["unverified","paused"].includes(state)&&<button className={button} onClick={()=>setState("building")}>{t("retry")}</button>}
        </div>}
        {!running && <button className="mt-3 cursor-pointer font-semibold text-blue-700" onClick={()=>{setApproved(false);setReal(false);setFailure(false);setState(state==="preview"?"deploy":"preview");}}>{t("back")}</button>}
      </>}
    </section>
    {render?.commit && state==="deploy" && <details className="mt-4"><summary className="cursor-pointer text-sm text-blue-700">{t("render")}</summary><Deploy source={render} lang={lang} fixes={issues} review={review}/></details>}
    <FailureHelp lang={lang} fixes={issues} review={review}/>
  </>;
}
