"use client";
import {useEffect,useRef,useState} from "react";
import type {Language} from "../lib/messages";
import type {Release} from "../lib/live";

const states:Record<string,string[]>={
  READY:["Ready","तैयार","Ready"],BUILDING:["Building","बिल्ड जारी","Build ho raha hai"],
  INITIALIZING:["Starting","शुरू हो रहा है","Start ho raha hai"],QUEUED:["Queued","कतार में","Queue mein"],
  CANCELED:["Cancelled","रद्द","Cancel hua"],BLOCKED:["Blocked","रुका","Blocked"],
  ERROR:["Failed","विफल","Fail hua"],UNKNOWN:["Unknown","अज्ञात","Pata nahi"],
};
const messages={
  connect:["Use Connect Hosting Account above, then try again.","ऊपर होस्टिंग खाता जोड़ें और फिर कोशिश करें।","Upar hosting account connect karke retry karo."],
  access:["Check your team and project access.","टीम और प्रोजेक्ट की अनुमति जाँचें।","Team aur project access check karo."],
  limit:["Try again in a minute.","एक मिनट बाद फिर जाँचें।","Ek minute baad retry karo."],
  unavailable:["Could not load deployments. Try again.","सूची नहीं मिली। फिर कोशिश करें।","List nahi mili. Retry karo."],
  empty:["No deployments found.","कोई डिप्लॉयमेंट नहीं मिला।","Deployment nahi mili."],
};
type Props={lang:Language;busy:boolean;selected:string;select:(id:string)=>void;clear:()=>void};
export default function Releases({lang,busy,selected,select,clear}:Props){
  const [rows,set]=useState<Release[]>([]);
  const [loading,wait]=useState(false);
  const [error,fail]=useState<keyof typeof messages>();
  const current=useRef<AbortController|null>(null);
  useEffect(()=>{
    function reset(){
      current.current?.abort();set([]);fail(undefined);wait(false);
    }
    window.addEventListener("launchpad-account-change",reset);
    return ()=>{window.removeEventListener("launchpad-account-change",reset);current.current?.abort();};
  },[]);
  async function load(){
    if(loading || busy)return;
    clear();wait(true);fail(undefined);set([]);
    const controller=current.current=new AbortController();
    try{
      const r=await fetch("/api/releases",{method:"POST",signal:controller.signal});
      const data=await r.json();
      if(controller.signal.aborted)return;
      if(data.state!=="ok")fail(Object.hasOwn(messages,data.state)?data.state:"unavailable");
      else if(!data.items.length) fail("empty");
      else set(data.items);
    }catch{if(!controller.signal.aborted)fail("unavailable");}
    finally{if(!controller.signal.aborted)wait(false);}
  }
  return <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <button type="button" disabled={busy||loading} onClick={load} className="w-full cursor-pointer py-1 text-left font-semibold text-blue-700">
      {loading?"…":rows.length?["Refresh deployments","सूची ताज़ा करें","Refresh karo"][lang]:["Recent Vercel deployments","हाल के Vercel डिप्लॉयमेंट","Recent Vercel deployments"][lang]}
    </button>
    {error && <p role="status">{messages[error][lang]}</p>}
    {!!rows.length && <>
      <p className="my-2 text-xs text-slate-600">{["Select a release to check its public page. Showing up to 10.","पेज जाँचने के लिए चुनें। अधिकतम 10 दिखते हैं।","Public page check karne ke liye select karo. Max 10."][lang]}</p>
      <div className="max-h-60 space-y-2 overflow-y-auto">
        {rows.map(row=><button key={row.id} disabled={busy} type="button" aria-pressed={row.id===selected}
          onClick={()=>{select(row.id);}}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-left aria-pressed:border-blue-500 aria-pressed:bg-blue-50">
          <span className="min-w-0">
            <strong className="block break-all">{row.name??row.id}</strong>
            <span className="text-xs text-slate-600">{row.production?["Production","प्रोडक्शन","Production"][lang]:["Preview","पूर्वावलोकन","Preview"][lang]} · {row.id.slice(-6)}</span>
            {row.created && <time className="block text-xs text-slate-600">{new Date(row.created).toLocaleString(lang===1?"hi-IN":"en-IN")}</time>}
          </span>
          <span className={row.phase==="READY"?"text-emerald-700":["ERROR","BLOCKED"].includes(row.phase)?"text-red-700":"text-slate-600"}>{states[row.phase][lang]}</span>
        </button>)}
      </div>
    </>}
  </section>;
}
