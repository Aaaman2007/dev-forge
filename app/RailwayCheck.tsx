import {useEffect,useRef,useState} from "react";
import type {Language} from "../lib/messages";

type Props={lang:Language;repo:string;target:string;account:string;settings:string[];onReady:(ok:boolean)=>void};
export default function RailwayCheck({lang,repo,target,account,settings,onReady}:Props){
  const [result,set]=useState<{state:string;checks?:Record<string,boolean>}>({state:""});
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const t=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const labels:Record<string,string>={
    volume:t("Attach permanent storage to this service","इस सेवा में स्थायी स्टोरेज जोड़ें","Is service par permanent storage jodo"),
    database:t("Set DATABASE to a file on that storage, e.g. /data/app.db for /data","DATABASE को स्टोरेज की फ़ाइल पर सेट करें, जैसे /data/app.db","DATABASE ko storage ki file par set karo, jaise /data/app.db"),
    secret:t("Set a private SECRET_KEY","निजी SECRET_KEY सेट करें","Private SECRET_KEY set karo"),
    cookie:t("Set COOKIE_SECURE to 1","COOKIE_SECURE को 1 करें","COOKIE_SECURE ko 1 karo"),
    debug:t("Leave FLASK_DEBUG unset or use 0","FLASK_DEBUG हटाएँ या 0 करें","FLASK_DEBUG hatao ya 0 karo"),
    address:t("Configure a Railway public address","Railway का सार्वजनिक पता सेट करें","Railway public address set karo")
  };
  async function check(){
    const controller=active.current=new AbortController();
    onReady(false);
    set({state:"busy"});
    try{
      const response=await fetch("/api/railway/check",{method:"POST",signal:controller.signal,headers:{
        "x-launchpad-target":target,"x-launchpad-account":account,"x-launchpad-github":repo,"x-launchpad-settings":settings.join(",")
      }});
      const data=await response.json();
      if(controller.signal.aborted)return;
      set(data);
      onReady(data.state==="ready");
    }catch{set({state:"unknown"});}
  }
  return <section className="my-3 rounded-xl border border-blue-200 p-3">
    <button type="button" className="font-semibold text-blue-700 underline" disabled={result.state==="busy"} onClick={check}>
      {t("Check Railway setup","Railway सेटअप जाँचें","Railway setup check karo")}
    </button>
    <p>{t("Read-only. This checks settings only. Your app and saved data still need testing.","केवल सेटिंग्स की जाँच होगी। ऐप और डेटा की जाँच बाकी है।","Sirf settings check hongi. App aur data testing baaki hai.")}</p>
    <div role="status">
      {result.state==="busy"?"…":result.state==="mismatch"?t("Select the Railway service linked to this repository root.","इसी प्रोजेक्ट के मूल फ़ोल्डर वाली सेवा चुनें।","Isi repo ke root se linked service chuno."):
        result.checks?Object.entries(result.checks).map(([key,ok])=><p key={key} className={ok?"text-green-800":"text-amber-900"}>
          {ok?"✓ ":t("Check · ","जाँचें · ","Check karo · ")}{labels[key]}
        </p>):result.state?t("Couldn’t verify setup. Check the account and permissions, then retry.","जाँच नहीं हुई। खाता और अनुमति देखकर फिर कोशिश करें।","Account aur permissions check karke retry karo."):""}
    </div>
  </section>;
}
