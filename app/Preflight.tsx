"use client";
import {useState} from "react";
import type {Language} from "../lib/messages";
import type {ProjectResult} from "../lib/project";

const copy={
  check:["Check Vercel setup","Vercel सेटअप जाँचें","Vercel setup check karo"],
  checking:["Checking…","जाँच जारी है…","Checking…"],
  local:["Use Launchpad on localhost.","localhost पर चलाएँ।","localhost par chalao."],
  off:["Use Connect Hosting Account at the top, then scan again.","ऊपर होस्टिंग खाता जोड़ें और फिर जाँचें।","Upar hosting account jodo aur dobara scan karo."],
  changed:["The account or project changed. Scan again.","खाता या प्रोजेक्ट बदल गया। फिर जाँचें।","Account ya project badla. Phir scan karo."],
  unverified:["Could not verify access. Check the account and project permissions.","खाता और प्रोजेक्ट की अनुमति जाँचें।","Account aur project permissions check karo."],
  hobby:["Hobby team detected. Check personal-use eligibility and any external services.","Hobby टीम मिली। निजी उपयोग और बाहरी सेवाओं की शर्तें जाँचें।","Hobby team mili. Personal use aur external services check karo."],
  other:["This team is not on Hobby. Check billing before publishing.","यह Hobby प्लान नहीं है। पहले बिलिंग जाँचें।","Hobby plan nahi hai. Pehle billing check karo."],
  unknown:["Team plan unknown. Verify the intended Vercel team.","टीम प्लान अज्ञात है। सही टीम जाँचें।","Team plan unknown hai. Vercel team check karo."],
  newProject:["Publishing would create a project.","प्रकाशन से नया प्रोजेक्ट बनेगा।","Publish karne par naya project banega."],
  existing:["Publishing could replace an existing app.","प्रकाशन से मौजूदा ऐप बदल सकता है।","Existing app replace ho sakta hai."],
  settings:["Required private settings need review.","निजी सेटिंग्स जाँचें।","Private settings check karo."],
  safe:["Read-only check. No files sent to Vercel. If charges must be impossible, use simulation.","केवल जाँच। Vercel को फ़ाइलें नहीं भेजी जातीं। शुल्क से बचने के लिए अभ्यास करें।","Sirf check. Files Vercel ko nahi jayengi. Charges avoid karne ke liye simulation chalao."]
};
type Result={state:keyof typeof copy;account?:string;plan?:string;target?:string;existing?:boolean};
export default function Preflight({lang,project,account,target}:{lang:Language;project:ProjectResult;account:string;target:string}){
  const [result,set]=useState<Result>();
  const busy=result?.state==="checking";
  const settings=project.environment?.items.some(i=>i.status==="Likely required" && !["PORT","BIND_HOST"].includes(i.name));
  async function check(){
    set({state:"checking"});
    try{
      const r=await fetch("/api/hosting",{method:"POST",headers:{"x-launchpad-action":"preflight","x-launchpad-account":account,"x-launchpad-target":target}});
      const data=await r.json();
      if(!r.ok || !Object.hasOwn(copy,data.state))throw Error();
      set(data);
    }catch{set({state:"unverified"});}
  }
  return <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3">
    <button className="cursor-pointer font-semibold text-blue-700 underline" disabled={busy} onClick={check}>{copy.check[lang]}</button>
    <p className="mt-1 text-xs">{copy.safe[lang]}</p>
    {result && <div role="status" className="mt-2">
      <strong>{[result.account,result.plan,result.target].filter(Boolean).join(" · ")}</strong>
      <p>{copy[result.state][lang]}</p>
      {result.existing!==undefined && <p>{copy[result.existing?"existing":"newProject"][lang]}</p>}
      {settings && <p>{copy.settings[lang]}</p>}
    </div>}
  </div>;
}
