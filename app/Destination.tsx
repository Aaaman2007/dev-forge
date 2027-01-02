"use client";
import {useState} from "react";
import type {Language} from "../lib/messages";

const links={
  railway:"https://railway.com/account/tokens",
  render:"https://dashboard.render.com/u/settings",
  netlify:"https://app.netlify.com/user/applications#personal-access-tokens",
};
type Props={host:keyof typeof links; name:string; session:boolean; lang:Language; connected:(removed:boolean)=>Promise<void>};
export default function Destination({host,name,session,lang,connected}:Props){
  const t=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const [list,set]=useState<{choices:string[];ticket:string}>();
  const [busy,wait]=useState(false),[problem,fail]=useState("");
  const [replace,change]=useState(false);
  const button="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white disabled:opacity-50";
  const input="block w-full rounded-lg border border-slate-300 p-2";
  async function request(action:"select"|"disconnect"|"list",data?:FormData){
    wait(true);fail("");
    try{
      const res=await fetch("/api/hosting/destinations",{method:"POST",cache:"no-store",redirect:"error",
        headers:{"x-launchpad-provider":host,"x-launchpad-action":action,"content-type":"application/json"},
        body:JSON.stringify(action==="select"?{ticket:list?.ticket,index:Number(data?.get("index"))}:
          {token:data?.get("token")??undefined,project:data?.get("project")??undefined})});
      if(!res.ok){
        set(undefined);
        fail(res.status===404&&host==="railway"?t("No matching service found. Check your Railway environment and access, or try the project link.","सेवा नहीं मिली। Railway में अनुमति और एनवायरनमेंट जाँचें या प्रोजेक्ट लिंक दें।","Service nahi mili. Railway access aur environment check karo ya project link try karo."):
          res.status===404?t("No compatible services found. Check access or choose another account.","कोई सेवा नहीं मिली। अनुमति जाँचें।","Koi service nahi mili. Access check karo."):
          res.status===409?t("Selection expired. List destinations again.","समय समाप्त। सूची फिर खोलें।","List phir kholo."):
          t("Could not connect. Check permissions and try again. For Railway, try adding the project link.","कनेक्शन नहीं हुआ। अनुमति जाँचें। Railway पर प्रोजेक्ट लिंक भी दें।","Access check karo. Railway par project link bhi try karo."));
        return;
      }
      if(action==="list")set(await res.json());
      else await connected(action==="disconnect");
    }catch{fail(t("Connection interrupted. Check connections.","कनेक्शन जाँचें।","Connection check karo."));}
    finally{wait(false);}
  }
  return <div className="mt-2 space-y-2">
    {session&&<button className="font-semibold text-red-700" disabled={busy} onClick={()=>request("disconnect")}>{t("Disconnect","हटाएँ","Disconnect")} {name}</button>}
    <details onToggle={e=>{if(!e.currentTarget.open){set(undefined);e.currentTarget.querySelector("form")?.reset();}}}>
      <summary className="cursor-pointer font-semibold text-blue-700">{session?t("Change destination","सेवा बदलें","Service badlo"):t("Connect","जोड़ें","Connect")+" "+name}</summary>
      <form key={list?"pick":"find"} className="mt-2 space-y-2" onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget,data=new FormData(form);form.reset();
        void request(list?"select":"list",data);
      }}>
        {list?<><label>{t("Choose where your app will go","ऐप की सेवा चुनें","Destination chuno")}
          <select className={input} name="index" defaultValue="" required>
            <option disabled value="">—</option>
            {list.choices.map((label,i)=><option key={i} value={i}>{label}</option>)}
          </select></label>
          <button disabled={busy} className={button}>{t("Use this destination","यह सेवा चुनें","Isko chuno")}</button>
          <button type="button" className="ml-2 text-blue-700" onClick={()=>set(undefined)}>{t("Back","वापस","Back")}</button></>:
          <>{session&&<label className="block"><input type="checkbox" checked={replace} onChange={e=>change(e.target.checked)}/> {t("Use another account","दूसरा खाता","Dusra account")}</label>}
          {(!session||replace)&&<>
            <a className="block text-blue-700 underline" href={links[host]} target="_blank" rel="noreferrer">{t("Get a private token","निजी टोकन लें","Private token lo")} ↗</a>
            {host==="railway"&&<p>{t("Use a workspace or account token. A project token won’t work here.","वर्कस्पेस या खाते का टोकन लें।","Workspace ya account token use karo.")}</p>}
            <label className="block">{name} {host==="render"?"API key":"token"}
              <input className={input} type="password" autoComplete="off" name="token" required minLength={8} maxLength={4096}/></label>
          </>}
          {host==="railway"&&<label className="block">{t("Project or service link (optional)","प्रोजेक्ट या सेवा का लिंक (वैकल्पिक)","Project ya service link (optional)")}
            <input className={input} name="project" type="url" placeholder="https://railway.com/project/…"/></label>}
          <button disabled={busy} className={button}>{t("Find destinations","सेवाएँ खोजें","Services dhundo")}</button></>}
        {busy&&<span role="status"> …</span>}
        {problem&&<p role="alert" className="text-red-700">{problem}</p>}
      </form>
    </details>
  </div>;
}
