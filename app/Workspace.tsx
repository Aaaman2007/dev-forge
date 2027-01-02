"use client";
import {useState,useEffect,useRef,type ReactNode} from "react";
import {repositoryId} from "../lib/repository";
import type {Language} from "../lib/messages";

type Account={canReset?:boolean;providers?:string[];linked?:string[];state:"active"|"guest"|"off";name?:string;runs?:{provider:string;job:string;state:string;url:string|null;label:string}[];items?:{created:number;kind:string;label:string}[]};
export default function Workspace({children,lang}:{children:ReactNode;lang:Language}){
  const [account,set]=useState<Account>();
  const [busy,wait]=useState(false),[error,fail]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const t=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  async function request(action="current",data?:FormData){
    wait(true);fail(false);
    try{
      const res=await fetch("/api/workspace",{method:"POST",headers:{"x-launchpad-action":action,"content-type":"application/json"},
        body:data?JSON.stringify({name:account?.name??data.get("name"),password:data.get("password")}):undefined});
      if(!res.ok)throw Error();
      const obj=await res.json();
      if(action!=="current"){
        try{new BroadcastChannel("lp-account").postMessage("reload");}catch{}
        window.location.reload();return;
      }
      document.documentElement.dataset.accounts=obj.state==="off"?"off":"on";
      set(obj);
    }catch{fail(true);}finally{wait(false);}
  }
  useEffect(()=>{
    if(location.search.includes("signin=failed")){
      history.replaceState(null,"",location.pathname);
      void request().then(()=>fail(true));
    }else void request();
    if(typeof BroadcastChannel==="undefined")return;
    const channel=new BroadcastChannel("lp-account");
    channel.onmessage=()=>window.location.reload();
    return ()=>channel.close();
  },[]);
  const warning=error&&<p className="text-red-700" role="alert">{t("Unable to continue. Check your login or try again shortly.","लॉगिन जाँचें या थोड़ी देर बाद प्रयास करें।","Login check karo ya thodi der baad try karo.")}</p>;
  if(!account)return <div className="m-auto">{warning||"…"}{error&&<button onClick={()=>void request()}>Retry</button>}</div>;
  if(account.state==="off")return children;
  const password=<input type="password" required autoComplete="current-password" className="w-full rounded-xl border border-slate-300 p-3" placeholder={t("Password · 12–128 characters","पासवर्ड · 12–128 अक्षर","Password · 12–128 characters")} name="password" minLength={12} maxLength={128}/>;
  const style="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60";
  const providers=[...new Set([...(account.providers??[]),...(account.linked??[])])];
  const social=providers.length>0&&<div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
    <p>{t("Link a sign-in method in Activity after creating your local account.","पहले खाता बनाएँ और गतिविधि में लॉगिन जोड़ें।","Pehle account banao aur Activity mein login link karo.")}</p>
    {providers.map(provider=>{
      const linked=account.linked?.includes(provider);
      return <button key={provider} type="button" disabled={busy} className="mr-3 font-semibold text-blue-700" onClick={async()=>{
        wait(true);
        try{
          const res=await fetch("/api/workspace",{method:"POST",headers:{"x-launchpad-action":linked?"unlink":"social","x-launchpad-provider":provider}});
          if(!res.ok)throw Error();
          if(linked)await request();
          else location.assign((await res.json()).url);
        }catch{fail(true);wait(false);}
      }}>{linked?t("Unlink","हटाएँ","Unlink"):account.name?t("Link","जोड़ें","Link"):t("Sign in with","लॉगिन","Login")} {provider==="github"?"GitHub":"Google"}</button>;
    })}
  </div>;
  if(account.state==="guest")return <form className="m-auto w-full max-w-sm space-y-4 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm"
      onSubmit={e=>{e.preventDefault();const btn=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;void request(btn?.value||"login",new FormData(e.currentTarget));}}>
      <h1 className="text-2xl font-bold">Launchpad</h1>
      <p>{t("Private workspace on this computer","इस कंप्यूटर पर निजी खाता","Is computer par private workspace")}</p>
      <input name="name" autoComplete="username" required pattern="[a-z0-9_\-]{3,32}" placeholder={t("Username · lowercase letters or digits","नाम · छोटे अंग्रेज़ी अक्षर या अंक","Username · lowercase ya digits")} className="w-full rounded-xl border border-slate-300 p-3"/>
      {password}{warning}
      {providers.length>0&&<p className="text-xs">{t("Forgot your password? Sign in with an already linked account and open Activity within five minutes.","पासवर्ड भूल गए? जुड़े खाते से लॉगिन करें और पाँच मिनट में गतिविधि खोलें।","Password bhool gaye? Linked account se login karke 5 minute mein Activity kholo.")}</p>}
      <div className="flex flex-wrap gap-4"><button className={style} disabled={busy} value="login">{t("Sign in","लॉगिन","Login")}</button>
      <button className="font-semibold text-blue-700" disabled={busy} value="register">{t("Create account","खाता बनाएँ","Account banao")}</button></div>
      {social}
    </form>;
  return <><div className="flex items-center justify-end gap-4 pt-3 text-sm">
    <button className="font-semibold text-blue-700" onClick={()=>{void request();dialog.current?.showModal();}}>{account.name} · {t("Activity","गतिविधि","Activity")}</button>
    <button disabled={busy} onClick={()=>void request("logout")}>{t("Sign out","लॉगआउट","Logout")}</button></div>
    <dialog ref={dialog} onClose={()=>dialog.current?.querySelector("form")?.reset()} className="m-auto max-h-[80vh] w-[min(94vw,32rem)] space-y-4 overflow-auto rounded-2xl bg-white p-6 text-slate-900 backdrop:bg-slate-950/40">
      <button className="float-right" onClick={()=>dialog.current?.close()}>✕</button>
      <h2 className="text-xl font-bold">{t("Recent activity","हाल की गतिविधि","Recent activity")}</h2>
      {warning}{social}
      {account.canReset&&<details><summary>{t("Reset password","पासवर्ड बदलें","Password badlo")}</summary>
        <form className="space-y-2" onSubmit={e=>{e.preventDefault();void request("reset",new FormData(e.currentTarget));}}>
          <input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required className="w-full rounded-xl border p-3" placeholder={t("New password · 12–128 characters","नया पासवर्ड · 12–128 अक्षर","Naya password · 12–128 characters")}/>
          <button disabled={busy} className={style}>{t("Change and sign out everywhere","बदलें और सभी सत्र बंद करें","Change karke sabhi sessions band karo")}</button>
        </form>
      </details>}
      {account.runs?.map(run=><section key={run.provider+run.job} className="rounded-xl border border-slate-200 p-3 text-sm [overflow-wrap:anywhere]">
        <strong>{run.label} · {run.provider}</strong><p>{run.state} · {run.job}</p>
        {run.url&&<a href={run.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">{run.url}</a>}
        <button type="button" disabled={busy} className="block font-semibold text-blue-700" onClick={async()=>{
          wait(true);
          try{
            const res=await fetch("/api/launch",{method:"POST",headers:{"x-launchpad-resume":"1","x-launchpad-id":run.job,"x-launchpad-provider":run.provider}});
            if(!res.ok||(await res.json()).state==="blocked")throw Error();
            await request();
          }catch{fail(true);}finally{wait(false);}
        }}>{t("Recheck status","स्थिति जाँचें","Status check karo")}</button>
      </section>)}
      <ol className="divide-y divide-slate-200 text-sm">{account.items?.map((item,i)=><li key={i} className="py-2 [overflow-wrap:anywhere]">
        <strong>{item.kind}</strong> · {item.label}
        {item.kind==="scan"&&repositoryId("https://github.com/"+item.label)===item.label&&<button type="button" className="ml-2 text-blue-700 underline" onClick={()=>{
          dialog.current?.close();
          window.dispatchEvent(new CustomEvent("launchpad-reopen",{detail:item.label}));
        }}>{t("Reopen","फिर खोलें","Reopen")}</button>}<br/>{new Date(item.created).toLocaleString()}</li>)}</ol>
      <details><summary className="text-red-700">{t("Delete local account","स्थानीय खाता हटाएँ","Local account delete karo")}</summary>
        <form className="mt-3 space-y-3" onSubmit={e=>{e.preventDefault();if(confirm(t("Permanently remove this account and activity? Hosted apps will remain online.","खाता और इतिहास हटाएँ? ऑनलाइन ऐप चालू रहेंगे।","Account aur activity hata dein? Hosted apps online rahenge.")))void request("delete",new FormData(e.currentTarget));}}>
        {password}<button className={style} disabled={busy}>{t("Delete account","खाता हटाएँ","Delete account")}</button></form></details>
    </dialog>{children}</>;
}
