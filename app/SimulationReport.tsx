import type {Language} from "../lib/messages";

export default function SimulationReport({lang,count,fixed,sqlite,github,available,sample}:{
  lang:Language;count:number;fixed:boolean;sqlite:boolean;github:boolean;available:boolean;sample:boolean;
}){
  const t=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const checks=[
    t("Project files received and analysed","प्रोजेक्ट की फ़ाइलें मिलीं और जाँची गईं","Project files mili aur check hui"),
    fixed?t("Approved changes applied to a separate copy and rechecked","अलग कॉपी में मंज़ूर बदलाव करके फिर जाँच की गई","Approved fixes alag copy mein laga kar recheck kiya"):
      t("No blocking repairs required by these checks","इन जाँचों में कोई ज़रूरी सुधार नहीं मिला","In checks mein koi blocking fix nahi mila"),
    t(`Files packaged for this check · ${count}`,`जाँच के लिए पैक की गई फ़ाइलें · ${count}`,`Check ke liye pack ki gayi files · ${count}`),
  ];
  return <section className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-bold">{t("What Launchpad checked","Launchpad ने क्या जाँचा","Launchpad ne kya check kiya")}</h3>
    <ul className="my-2 space-y-1">{checks.map(text=><li key={text} className="flex gap-2">
      <span aria-hidden="true" className="font-bold text-emerald-700">✓</span>{text}
    </li>)}</ul>
    <p className="text-slate-600">{t("Simulation stops before installing libraries, configuring hosting or building the app. Publishing, page tests and live link checks need a real deployment.",
      "अभ्यास में लाइब्रेरी इंस्टॉल नहीं होतीं, होस्टिंग सेट नहीं होती और ऐप नहीं बनता। पेज और लिंक जाँचने के लिए असली प्रकाशन चाहिए।",
      "Simulation mein libraries install, hosting setup ya build nahi hota. Pages aur live link check karne ke liye real deployment chahiye.")}</p>
    {sample&&<p className="mt-2 font-semibold text-amber-800">{t("You selected a practice port error. This is an example, not a detected problem.","आपने पोर्ट त्रुटि का अभ्यास चुना है। यह सिर्फ़ एक उदाहरण है।","Aapne port error practice chuni thi. Ye sirf example hai.")}</p>}
    <div className="mt-3 rounded-lg bg-blue-50 p-3 text-blue-950">
      <h3 className="font-bold">{t("Before publishing","प्रकाशन से पहले","Publish karne se pehle")}</h3>
      {sqlite?<p>{!github?t("This SQLite ZIP can only be simulated here. Real publishing requires a checked GitHub project. ","इस SQLite ZIP पर केवल अभ्यास होगा। प्रकाशन के लिए GitHub प्रोजेक्ट जाँचें। ","SQLite ZIP par sirf simulation hai. Real deploy ke liye GitHub project check karo. "):""}
        {t("Use a matching Railway service with permanent storage. Point SQLite to that storage and check private settings before approving a release.",
        "संबंधित Railway सेवा में स्थायी स्टोरेज जोड़ें। SQLite फ़ाइल वहीं रखें और अनुमति देने से पहले निजी सेटिंग्स जाँचें।",
        "Matching Railway service par permanent storage lagao. SQLite file wahan rakho aur approval se pehle private settings check karo.")}</p>:
        <p>{t("Test the app locally and review private settings on your host.","ऐप को अपने कंप्यूटर पर चलाकर देखें और होस्ट पर निजी सेटिंग्स जाँचें।","App locally test karo aur host par private settings check karo.")}</p>}
      <p className="mt-1">{available?t("Return to the preview to review real hosting and possible charges.","असली होस्टिंग और संभावित शुल्क देखने के लिए पिछले पेज पर लौटें।","Real hosting aur possible charges ke liye preview par wapas jao."):
        t("Connect a compatible hosting account and check the project again. Hosting may cost money.","समर्थित होस्टिंग खाता जोड़कर प्रोजेक्ट फिर जाँचें। शुल्क लग सकता है।","Compatible hosting account connect karke project recheck karo. Charges lag sakte hain.")}</p>
    </div>
  </section>;
}
