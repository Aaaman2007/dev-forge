"use client";
import {useRef,useState,useEffect} from "react";
import Releases from "./Releases";
import {Live} from "./Timeline";
import type {Language} from "../lib/messages";
import {demoHost,vercelHost} from "../lib/live";

const copy={
  invalid:["Enter a vercel.app homepage without a path, query or password.","केवल vercel.app का मुख्य लिंक दें।","Sirf vercel.app homepage ka link do."],
  local:["Open Launchpad on localhost.","localhost पर Launchpad खोलें।","Launchpad localhost par kholo."],
  limit:["Too many checks. Wait one minute.","एक मिनट रुकें।","Ek minute ruko."],
  connect:["Connect your Vercel account first, or try the public demo.","पहले Vercel खाता जोड़ें या डेमो देखें।","Pehle Vercel connect karo ya demo dekho."],
  access:["Check that the link belongs to your connected team and selected project.","अपनी टीम और चुने गए प्रोजेक्ट का लिंक जाँचें।","Connected team aur selected project ka link check karo."],
  unavailable:["Status unavailable. Try again later.","स्थिति नहीं मिली। बाद में फिर जाँचें।","Status nahi mila. Baad mein check karo."],
  pending:["Vercel hasn’t confirmed readiness. Check again later.","Vercel ने तैयार होने की पुष्टि नहीं की।","Vercel ne abhi ready confirm nahi kiya."],
  failed:["Deployment failed or was cancelled. Check the build logs.","प्रकाशन विफल हुआ या रद्द हुआ। लॉग देखें।","Deploy fail ya cancel hua. Logs dekho."],
  unverified:["Could not verify the public page. Check for redirects, sign-in requirements or a missing homepage.","सार्वजनिक पेज की पुष्टि नहीं हुई। लॉगिन या रीडायरेक्ट जाँचें।","Public page verify nahi hua. Login ya redirect check karo."],
  verified:["Vercel reports ready and the public homepage responded.","Vercel तैयार है और मुख्य पेज खुला।","Vercel ready hai aur homepage khul gaya."],
  sample:["The live Campus café menu responded.","लाइव Campus café मेन्यू खुला।","Live Campus café menu khul gaya."],
};
type Result={state:keyof typeof copy;name?:string;url?:string;elapsed?:number;demo?:boolean};
export default function LiveCheck({lang}:{lang:Language}){
  const [value,edit]=useState("");
  const [result,show]=useState<Result>();
  const [busy,wait]=useState(false);
  const [selected,mark]=useState("");
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>{
    const reset=()=>{controller.current?.abort();mark("");show(undefined);edit("");wait(false);};
    window.addEventListener("launchpad-account-change",reset);
    return ()=>{controller.current?.abort();window.removeEventListener("launchpad-account-change",reset);};
  },[]);
  async function check(input:string,id?:string){
    mark(id??"");const host=vercelHost(input);
    if(!id && !host)return show({state:"invalid"});
    if(busy)return;
    wait(true);show(undefined);
    const current=controller.current=new AbortController();
    try{
      const headers:Record<string,string>=id?{"x-launchpad-deployment":id}:{"x-launchpad-host":host!};
      const r=await fetch("/api/live",{method:"POST",headers,signal:current.signal});
      const data=await r.json();
      if(current.signal.aborted)return;
      if(!Object.hasOwn(copy,data.state))throw Error();
      if(data.state==="verified"){
        if(typeof data.url!=="string" || !vercelHost(data.url) || data.url!=="https://"+vercelHost(data.url) ||
          (id?data.id!==id:data.url!=="https://"+host))throw Error();
        edit(data.url);
      }
      show(data);
    }catch{if(!current.signal.aborted)show({state:"unavailable"});}
    finally{if(!current.signal.aborted)wait(false);}
  }
  return <div className="space-y-3 text-left text-sm">
    <Releases lang={lang} busy={busy} selected={selected} clear={()=>{mark("");show(undefined);}} select={id=>{edit("");void check("",id);}}/>
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();void check(value);}}>
    <label className="block font-semibold">{["Your Vercel website","आपकी Vercel वेबसाइट","Aapki Vercel website"][lang]}
      <input disabled={busy} type="text" inputMode="url" maxLength={120} autoComplete="off" spellCheck={false}
        placeholder="https://my-app.vercel.app" value={value} onChange={e=>{mark("");edit(e.target.value);show(undefined);}}
        className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base font-normal"/>
    </label>
    <p className="text-slate-600">{["Checks your existing homepage without publishing. The public café demo works without signing in.","मौजूदा पेज जाँचें। कुछ प्रकाशित नहीं होगा। डेमो बिना लॉगिन के देखें।","Existing page check karo. Publish nahi hoga. Demo bina login ke chalta hai."][lang]}</p>
    <button disabled={busy||!value.trim()} className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">{busy?"…":["Check live link","लिंक जाँचें","Live link check karo"][lang]}</button>
    <button disabled={busy} type="button" className="w-full cursor-pointer rounded-xl border border-blue-200 p-3 font-semibold text-blue-700" onClick={()=>{edit("https://"+demoHost);void check(demoHost);}}>
      {["Check live café demo","लाइव कैफ़े डेमो जाँचें","Live café demo check karo"][lang]}
    </button>
    </form>
    {result && <div className={"rounded-xl p-3 "+(result.state==="verified"?"bg-emerald-50":"bg-amber-50")}>
      <p role="status" className="font-semibold">{copy[result.state==="verified"&&result.demo?"sample":result.state][lang]}</p>
      {result.name && <p>{result.name}</p>}
      {result.elapsed!==undefined && <p>{["Homepage check","पेज जाँच","Homepage check"][lang]} · {result.elapsed} ms</p>}
      {result.state==="verified" && result.url && <Live url={result.url} lang={lang}/>}
    </div>}
  </div>;
}
