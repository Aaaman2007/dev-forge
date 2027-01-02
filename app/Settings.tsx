import {needsStorage} from "../lib/workflow";
import {useState} from "react";
import {generated,managed} from "../lib/settings";
import type {Language} from "../lib/messages";
import type {ProjectResult} from "../lib/project";

export default function Settings({lang,project,target,account,repo,invalidate}:{invalidate?:()=>void;repo?:string;lang:Language;project:ProjectResult;target:string;account:string}){
  const provider=repo?"Railway":"Vercel";
  const keys=repo?[...managed,"DATABASE","COOKIE_SECURE","FLASK_DEBUG"]:managed;
  const names=(project.python?.settings??project.environment?.items.filter(i=>!i.publicHint).map(i=>i.name)??[]).filter(k=>keys.includes(k));
  const [key,select]=useState(names[0]);
  const [generate,automatic]=useState(generated.includes(key));
  const [status,show]=useState("");
  const volume=!!repo&&needsStorage(project);
  const [storage,result]=useState("");
  const [address,update]=useState("");
  if(!names.length&&!repo)return null;
  const t=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const busy=status==="busy";
  return <details className="mt-3 rounded-xl border border-amber-200 p-3">
    <summary className="font-semibold">{repo?t("Hosting settings, storage and public address","होस्टिंग, स्टोरेज और सार्वजनिक पता","Hosting settings, storage aur public address"):t("Add a private production setting","निजी सेटिंग जोड़ें","Private setting jodo")}</summary>
    {repo&&<div className="my-3 space-y-2">
      <p>{t("Only add a public address when the current service is safe to expose. Existing deployments may become accessible immediately.","सेवा अभी सार्वजनिक हो सकती है। पहले सुरक्षा जाँचें।","Service abhi public ho sakti hai. Pehle safety check karo.")}</p>
      <button type="button" disabled={busy||storage==="busy"||!!address} className="font-semibold text-amber-900 underline" onClick={async()=>{
        if(!confirm(t("Expose the existing Railway service publicly and accept potential charges?","Railway सेवा सार्वजनिक करें और संभावित शुल्क स्वीकारें?","Railway service public karein? Charges lag sakte hain.")+" "+target+" · "+repo))return;
        invalidate?.();update("busy");
        try{
          const r=await fetch("/api/railway/setup",{method:"POST",headers:{"content-type":"application/json","x-launchpad-github":repo,
            "x-launchpad-target":target,"x-launchpad-account":account,"x-launchpad-confirm":"create-public-address-accept-charges"},body:"{}"});
          update((await r.json()).state);
        }catch{update("unknown");}
      }}>{t("Create public address · possible charges","सार्वजनिक पता बनाएँ · संभावित शुल्क","Public address banao · charges possible")}</button>
      {address&&<p role="status">{address==="busy"?"…":address==="created"?t("Address created. Website still unverified.","पता बना। वेबसाइट की जाँच बाकी है।","Address bana. Website verify karna baaki hai."):address==="exists"?t("Already configured.","पता मौजूद है।","Pehle se configured hai."):t("Check Railway before retrying.","फिर कोशिश से पहले Railway जाँचें।","Retry se pehle Railway check karo.")}</p>}
    </div>}
    {volume&&<div className="my-3 space-y-2">
      <p>{t("New service only. A volume at /data can cost money and may restart your service. Existing data is not migrated.","केवल नई सेवा के लिए। /data स्टोरेज का शुल्क लग सकता है और सेवा रीस्टार्ट हो सकती है। पुराना डेटा नहीं जाएगा।","New service only. /data par charges aur restart ho sakte hain. Purana data migrate nahi hoga.")}</p>
      <button type="button" disabled={busy||!!storage} className="font-semibold text-amber-900 underline" onClick={async()=>{
        if(!confirm(t("Create a Railway volume at /data and accept potential charges?","/data पर स्टोरेज बनाकर संभावित शुल्क स्वीकार करें?","Railway par /data volume banayein? Charges lag sakte hain.")+" "+target+" · "+repo))return;
        invalidate?.();result("busy");
        try{
          const r=await fetch("/api/railway/setup",{method:"POST",headers:{"content-type":"application/json","x-launchpad-github":repo!,
            "x-launchpad-target":target,"x-launchpad-account":account,"x-launchpad-confirm":"create-volume-accept-charges"},body:"{}"});
          result((await r.json()).state==="created"?"created":"unknown");
        }catch{result("unknown");}
      }}>{t("Create storage · charges possible","स्टोरेज बनाएँ · शुल्क संभव","Storage banao · charges possible")}</button>
      {storage&&<p role="status">{storage==="busy"?"…":storage==="created"?t("Volume created. Verify the mount and set DATABASE.","स्टोरेज बना। पथ जाँचें और DATABASE सेट करें।","Volume bana. Mount check karke DATABASE set karo."):t("Check existing volumes in Railway before retrying.","पहले Railway पर स्टोरेज जाँचें।","Pehle Railway volumes check karo.")}</p>}
    </div>}
    {!!names.length&&<form className="mt-2 space-y-2" onSubmit={async e=>{
      e.preventDefault();
      if(busy||!confirm(t("Create this production setting?","सेटिंग बनाएँ?","Setting banayein?")+" "+provider+" · "+key+" · "+target))return;
      const form=e.currentTarget;
      const value=generate?undefined:new FormData(form).get("value");
      const input=form.querySelector("input[type=password]") as HTMLInputElement|null;
      if(input)input.value="";invalidate?.();show("busy");
      try{
        const r=await fetch(repo?"/api/railway/setup":"/api/settings",{method:"POST",headers:{"content-type":"application/json",...(repo?{"x-launchpad-github":repo}:{}),"x-launchpad-confirm":"create-production-setting",
          "x-launchpad-target":target,"x-launchpad-account":account},body:JSON.stringify({key,value,generate})});
        show((await r.json()).state==="created"?"created":"unknown");
      }catch{show("unknown");}
    }}>
      <p>{t("Only add secrets to code you trust. Existing names are checked before writing. Avoid concurrent changes.","केवल भरोसेमंद ऐप में गुप्त मान जोड़ें। एक साथ कई बदलाव न करें।","Sirf trusted app mein secrets jodo. Concurrent changes avoid karo.")}</p>
      <select aria-label="Setting" value={key} disabled={busy||storage==="busy"} className="w-full border p-2" onChange={e=>{select(e.target.value);automatic(generated.includes(e.target.value));show("");}}>
        {names.map(name=><option key={name}>{name}</option>)}
      </select>
      {generated.includes(key)&&<label className="block"><input type="checkbox" disabled={busy||storage==="busy"} checked={generate} onChange={e=>automatic(e.target.checked)}/> {t("Generate a new random secret","नया गुप्त मान बनाएँ","Random secret banao")}</label>}
      {key==="DATABASE"&&<p>{t("Use a path on your mounted volume, for example /data/todos.db.","स्थायी स्टोरेज का पथ दें, जैसे /data/todos.db।","Mounted volume ka path do, jaise /data/todos.db.")}</p>}
      {key==="COOKIE_SECURE"&&<p>COOKIE_SECURE = 1</p>}{key==="FLASK_DEBUG"&&<p>FLASK_DEBUG = 0</p>}
      {!generate&&<><p>{t("Copy the value from the service that issued it. Never paste it in chat.","सेवा से मिला मान डालें। चैट में कभी न भेजें।","Service se value lo. Chat mein mat bhejo.")}</p>
        <input key={key} type="password" name="value" required disabled={busy||storage==="busy"} maxLength={4096} autoComplete="off" aria-label={key} className="w-full border p-2"/></>}
      <button type="submit" disabled={busy||storage==="busy"} className="block font-semibold text-blue-700 underline">{t("Create setting","सेटिंग बनाएँ","Setting banao")} · {provider} · {target}</button>
      {status&&<p role="status">{busy?"…":status==="created"?t("Setting created.","सेटिंग बनी।","Setting ban gayi."):t("Creation unconfirmed. Check the host before retrying.","पुष्टि नहीं हुई। फिर कोशिश से पहले होस्ट जाँचें।","Confirm nahi hua. Retry se pehle host check karo.")}</p>}
    </form>}
  </details>;
}
