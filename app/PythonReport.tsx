import type {Language} from "../lib/messages";
import type {ProjectResult} from "../lib/project";

export default function PythonReport({project,lang}:{project:ProjectResult;lang:Language}){
  const p=project.python!;
  const say=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const needsReview=p.missing.length||p.missingStart||p.badStart||p.unsafeList;
  return <div className="mt-4 space-y-3 text-sm leading-6">
    <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold">Python · {p.framework}</h2>
      <dl className="my-3 space-y-2">
        <div><dt className="font-semibold">{say("App entry","ऐप का शुरुआती बिंदु","App entry")}</dt><dd>{p.entry}</dd></div>
        <div><dt className="font-semibold">{say("Python libraries","Python लाइब्रेरी","Python libraries")}</dt>
          <dd>{p.missing.length?say("Missing from requirements.txt","requirements.txt में नहीं मिलीं","requirements.txt mein missing")+" — "+p.missing.join(", "):
            say("Recognized packages listed in requirements.txt","पहचाने गए पैकेज requirements.txt में हैं","Known packages requirements.txt mein hain")}</dd></div>
        <div><dt className="font-semibold">{say("Server startup","सर्वर शुरू करना","Server startup")}</dt>
          <dd>{p.missingStart?say("Procfile missing","Procfile नहीं मिली","Procfile missing hai"):p.badStart?say("Check your Procfile","Procfile जाँचें","Procfile check karo"):"Procfile · "+p.entry}</dd></div>
        <div><dt className="font-semibold">{say("Possible database","संभावित डेटाबेस","Possible database")}</dt>
          <dd>{project.profile?.databases.join(", ")||say("Unknown","पता नहीं","Unknown")}</dd></div>
        {!!p.settings.length&&<div><dt className="font-semibold">{say("Check these settings privately on your host","होस्ट पर ये सेटिंग्स निजी रखें","Host par ye settings privately check karo")}</dt><dd>{p.settings.join(", ")}</dd></div>}
      </dl>
      <p className="text-slate-600">{say("File checks only. No libraries were installed and your app was not run.","केवल फ़ाइलें जाँचीं। ऐप नहीं चलाया या लाइब्रेरी इंस्टॉल नहीं कीं।","Sirf files check hui. App run ya libraries install nahi hui.")}</p>
    </section>
    {p.sqlite&&<p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
      {say("SQLite saves your users’ data in a file. For real hosting, attach permanent storage to the Railway service and point the database file there. Simulation needs no storage.",
      "SQLite डेटा फ़ाइल में रखता है। असली प्रकाशन से पहले Railway पर स्थायी स्टोरेज जोड़ें और डेटाबेस फ़ाइल वहीं रखें। अभ्यास के लिए इसकी ज़रूरत नहीं।",
      "SQLite data file mein rakhta hai. Real hosting ke liye Railway par permanent storage jodo aur database file wahan rakho. Simulation mein zaroorat nahi.")}
    </p>}
    {p.unsafeList&&<p role="alert">{say("Complex requirements.txt found. Review it manually and use a simple package list to continue.","requirements.txt की जाँच करके सरल पैकेज सूची दें।","requirements.txt manually check karke simple package list do.")}</p>}
    {p.badStart&&<p className="break-words">{say("Review the web command in Procfile. Suggested line","Procfile की कमांड जाँचें। सुझाव","Procfile command check karo. Suggestion")} · <code>web: {p.start}</code></p>}
    {Boolean(needsReview)&&<p className="font-semibold">{say("Resolve the items above, then recheck the copy.","ऊपर की समस्याएँ सुधारकर कॉपी दोबारा जाँचें।","Upar ki problems fix karke copy recheck karo.")}</p>}
  </div>;
}
