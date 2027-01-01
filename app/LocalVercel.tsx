"use client";
import {useRef,useState} from "react";
import type {Language} from "../lib/messages";

const errors={
  team:["Check your team slug in the Vercel dashboard URL.","Vercel डैशबोर्ड के लिंक में टीम का नाम जाँचें।","Dashboard URL mein team slug check karo."],
  project:["Project not found in this team. Check the name or leave it blank.","टीम में प्रोजेक्ट नहीं मिला। नाम जाँचें या खाली छोड़ें।","Project nahi mila. Naam check karo ya blank chhodo."],
  invalid:["Check your token and its team access.","टोकन और टीम की अनुमति जाँचें।","Token aur team access check karo."],
  plan:["A Hobby plan could not be confirmed. Session not started.","Hobby प्लान की पुष्टि नहीं हुई। सत्र शुरू नहीं हुआ।","Hobby plan confirm nahi hua. Session start nahi hua."],
  unavailable:["Could not connect. Try again later.","कनेक्शन विफल। बाद में कोशिश करें।","Connection fail hua. Baad mein try karo."],
};
export default function LocalVercel({lang,connected}:{lang:Language;connected:()=>Promise<void>}){
  const token=useRef<HTMLInputElement>(null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState<keyof typeof errors>();
  const field="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-base";
  return <details className="mt-3 rounded-xl bg-blue-50 p-3" onToggle={e=>{
    if(!e.currentTarget.open && token.current)token.current.value="";
  }}>
    <summary className="cursor-pointer font-bold text-blue-800">{["Connect Vercel Hobby","Vercel Hobby जोड़ें","Vercel Hobby connect karo"][lang]}</summary>
    <form autoComplete="off" className="mt-3 grid gap-3" onSubmit={async e=>{
      e.preventDefault();
      if(busy || !token.current)return;
      const form=e.currentTarget;
      const secret=token.current.value.trim();
      token.current.value="";
      wait(true);fail(undefined);
      try{
        const r=await fetch("/api/vercel/local",{method:"POST",cache:"no-store",redirect:"error",
          headers:{"content-type":"application/octet-stream",
          "x-launchpad-team":form.querySelector<HTMLInputElement>("[name=team]")!.value.trim(),
          "x-launchpad-project":form.querySelector<HTMLInputElement>("[name=project]")!.value.trim()},
          body:new TextEncoder().encode(secret)});
        const data=await r.json();
        if(!r.ok || !data.ok){fail(Object.hasOwn(errors,data.reason)?data.reason:"unavailable");return;}
        form.reset();
        await connected();
      }catch{fail("unavailable");}finally{wait(false);}
    }}>
      <p>{["Use a short-lived token limited to your Hobby team. Paste it only here on your own laptop. This session lasts up to one hour. Connecting publishes nothing.",
      "अपनी Hobby टीम का कम अवधि का टोकन केवल अपने लैपटॉप पर यहाँ डालें। सत्र एक घंटे तक चलेगा। कुछ प्रकाशित नहीं होगा।",
      "Hobby team ka short-lived token sirf apne laptop par yahan paste karo. Session ek ghante tak rahega. Kuch publish nahi hoga."][lang]}</p>
      <a href="https://vercel.com/account/tokens" rel="noreferrer" target="_blank" className="font-semibold text-blue-700 underline">{["Create a Vercel token","Vercel टोकन बनाएँ","Vercel token banao"][lang]} ↗</a>
      <label>{["Team slug (optional for a single team)","टीम स्लग (एक टीम हो तो वैकल्पिक)","Team slug (ek team ho toh optional)"][lang]}
        <input name="team" className={field} maxLength={100} placeholder="my-team" autoCapitalize="none" spellCheck={false}/></label>
      <label>{["Existing project name (optional)","मौजूदा प्रोजेक्ट का नाम (वैकल्पिक)","Existing project name (optional)"][lang]}
        <input name="project" className={field} maxLength={100} autoCapitalize="none" spellCheck={false}/></label>
      <p className="text-xs">{["Leave blank to target a new project later. Choosing an existing project means a future approved deployment can replace it.","नया प्रोजेक्ट बनाने के लिए खाली छोड़ें। मौजूदा प्रोजेक्ट बाद में अनुमति पर बदल सकता है।","Naye project ke liye blank rakho. Existing project baad mein approval par replace ho sakta hai."][lang]}</p>
      <label>Vercel token<input ref={token} className={field} type="password" autoComplete="off" required maxLength={512} spellCheck={false}/></label>
      {error && <p role="alert" className="text-red-800">{errors[error][lang]}</p>}
      <button disabled={busy} className="cursor-pointer rounded-xl bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-60">{busy?"…":["Verify and connect","जाँचकर जोड़ें","Verify aur connect karo"][lang]}</button>
    </form>
  </details>;
}
