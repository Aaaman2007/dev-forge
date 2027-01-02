"use client";
import {useState} from "react";
import type {Language} from "../lib/messages";
import type {CheckResult} from "../lib/browser-check";

const copy={
  off:["Set LAUNCHPAD_BROWSER_ORIGIN to this exact trusted website in .env.local and restart Launchpad.","पहले .env.local में LAUNCHPAD_BROWSER_ORIGIN में यही लिंक रखें और फिर चलाएँ।","Pehle .env.local mein LAUNCHPAD_BROWSER_ORIGIN set karke restart karo."],
  busy:["Another test is running. Try later.","फिर कोशिश करें।","Baad mein try karo."],
  unavailable:["Check the test settings and sandboxed Chromium installation.","ब्राउज़र और सेटिंग जाँचें।","Browser aur settings check karo."],
  passed:["Configured checks passed","तय जाँच सफल","Configured checks pass hue"],
  failed:["Stopped at first failure","पहली विफलता पर रुका","First failure par ruka"],
  running:["Testing…","जाँच जारी है…","Testing…"],
  assets:["Same-site asset responses","वेबसाइट की फ़ाइलें","Site asset responses"],mobile:["Final page fits a 375 px screen","अंतिम पेज 375 px पर फ़िट है","Final page 375 px par fit hai"],
  open:["Open page","पेज खोलें","Page kholo"],fill:["Fill test field","फ़ॉर्म भरें","Test field bharo"],
  click:["Click button or link","बटन या लिंक क्लिक करें","Button ya link click karo"],visible:["Find expected text","अपेक्षित टेक्स्ट","Expected text"],api:["Check API","API जाँच","API check"]
};
export default function BrowserChecks({url,lang}:{url:string;lang:Language}){
  const [state,set]=useState<"off"|"busy"|"unavailable"|"passed"|"failed"|"running">();
  const [results,show]=useState<CheckResult[]>([]);
  async function run(){
    if(!confirm(["Run the configured browser checks on this trusted website? Website usage may incur charges.","ब्राउज़र जाँच चलाएँ? शुल्क लग सकता है।","Browser test chalao? Charges lag sakte hain."][lang]+"\n"+url))return;
    set("running");show([]);
    try{
      const r=await fetch("/api/browser-check",{method:"POST",headers:{"x-launchpad-confirm":"inspect-public-pages","x-launchpad-origin":new URL(url).origin}});
      if(!r.ok)throw Error();
      const data=await r.json();
      set(data.state);show(data.results);
    }catch{set("unavailable");}
  }
  return <div className="mt-3 rounded-xl border border-slate-200 p-3">
    <button className="cursor-pointer font-semibold text-blue-700" disabled={state==="running"} onClick={run}>{["Run browser checks","ब्राउज़र जाँच करें","Browser checks chalao"][lang]}</button>
    <p role="status">{state && copy[state][lang]}</p>
    {results.map((r,i)=><p key={i} className={r.ok?"text-emerald-800":"text-red-800"}>{r.ok?"✓":"✗"} {i+1}. {copy[r.action][lang]}</p>)}
  </div>;
}
