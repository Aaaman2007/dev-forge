import type { Profile } from "../lib/languages";
import type { Language } from "../lib/messages";
import {guidance} from "../lib/guidance";

export default function StackReport({profile:p,lang}:{profile:Profile;lang:Language}){
  const say=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const labels=[...new Set([...p.frameworks,...p.languages,...(p.docker?["Docker"]:[])])];
  if(p.kind==="node")return <p className="mt-2 text-sm font-semibold text-blue-800">{labels.join(" · ")}</p>;
  const {limit,storage,dependency,host}=guidance(p,lang);
  const type=p.mixed?say("Multiple components","कई हिस्से","Multiple parts"):p.kind==="static"?say("Static website","स्टैटिक वेबसाइट","Static website"):
    say("Likely technologies","संभावित तकनीक","Likely technologies");
  return <div className="space-y-4 text-sm leading-6">
    <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-600">{type}</h2>
      <div className="my-2 flex flex-wrap gap-2">{labels.map(label=><span key={label} className="max-w-full rounded-lg bg-blue-50 px-3 py-1 font-semibold text-blue-800 [overflow-wrap:anywhere]">{label}</span>)}</div>
      <dl className="mt-4 space-y-3">
        {!!p.manifests.length && <div><dt className="font-semibold">{say("Project files found","मिली प्रोजेक्ट फ़ाइलें","Project files mili")}</dt><dd>{p.manifests.join(", ")}</dd></div>}
        <div><dt className="font-semibold">{say("Possible database","संभावित डेटाबेस","Possible database")}</dt>
          <dd>{p.databases.join(", ")||say("Unknown","पता नहीं","Pata nahi")}</dd></div>
        {p.settings&&<div><dt className="font-semibold">{say("Private settings may be needed","निजी सेटिंग्स की ज़रूरत हो सकती है","Private settings chahiye ho sakti hain")}</dt>
          <dd>{say("Set values privately on your host. Keep them out of uploads.","होस्ट पर गुप्त मान अलग से दें। अपलोड में न रखें।","Private values host par alag se set karo. Upload mein mat rakho.")}</dd></div>}
      </dl>
      <p className="mt-4 text-slate-600">{say("Based on file clues. Nothing was installed or run.","फ़ाइलों से अनुमान लगाया है। कुछ इंस्टॉल या चलाया नहीं गया।","Files se estimate hai. Kuch install ya run nahi hua.")}</p>
    </section>
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
      <h2 className="text-base font-bold">{say("What to check next","अब क्या जाँचें","Ab kya check karein")}</h2>
      <ol className="mt-2 list-decimal space-y-2 pl-5">
        {p.partial&&<li>{say("Only part of the project was checked. Review large files manually.","कुछ फ़ाइलों की पूरी जाँच नहीं हुई। बड़ी फ़ाइलें खुद जाँचें।","Partial scan hua. Badi files manually check karo.")}</li>}
        {[dependency,storage,host].filter(Boolean).map(text=><li key={text}>{text}</li>)}
      </ol>
    </section>
    <p role="status" className="font-medium text-slate-700">{limit}</p>
  </div>;
}
