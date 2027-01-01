import type { Profile } from "./languages";
import type { Language } from "./messages";

export function guidance(p:Profile,lang:Language){
  const say=(en:string,hi:string,mix:string)=>[en,hi,mix][lang];
  const has=(name:string)=>p.languages.includes(name)||p.frameworks.includes(name);
  const sqlite=p.databases.includes("SQLite");
  const storage=sqlite?say("SQLite saves data in a file. Choose storage that survives restarts and deployments.",
    "SQLite डेटा फ़ाइल में रखता है। ऐसी जगह चुनें जहाँ दोबारा चालू करने या डिप्लॉय करने पर डेटा सुरक्षित रहे।",
    "SQLite file mein data rakhta hai. Aisi storage chuno jahan restart aur deploy ke baad bhi data rahe."):"";
  const limit=say("Analysis only. Automatic fixes and deployment aren’t available for this project yet.",
    "अभी केवल जाँच हुई है। इस प्रोजेक्ट के लिए अपने आप सुधार और प्रकाशन अभी उपलब्ध नहीं हैं।",
    "Sirf analysis hua hai. Is project ke liye automatic fixes aur deployment abhi available nahi hain.");
  const python=p.languages.includes("Python")&&!p.manifests.some(x=>["requirements.txt","pyproject.toml","Pipfile","setup.py"].includes(x));
  const dependency=python?say("Include requirements.txt or pyproject.toml with the libraries your app uses.",
    "ऐप की लाइब्रेरी की सूची requirements.txt या pyproject.toml में शामिल करें।",
    "App ki libraries requirements.txt ya pyproject.toml mein include karo."):
    p.missing.length?say("Check these imports in your dependency list","इन लाइब्रेरी को अपनी सूची में जाँचें","In imports ko dependency list mein check karo")+" — "+p.missing.join(", "):"";
  let host="";
  if(p.mixed)host=say("Several app components are possible. Check each app folder separately and confirm how they communicate.",
    "कई हिस्से मिले हैं। हर ऐप फ़ोल्डर अलग जाँचें और देखें कि वे कैसे जुड़ते हैं।",
    "Kai parts mile hain. Har app folder alag check karo aur dekho woh kaise connect hote hain.");
  else if(p.kind==="static")host=say("Choose static hosting. Check that index.html and its images and styles are together.",
    "स्टैटिक होस्टिंग चुनें। index.html के साथ चित्र और स्टाइल भी रखें।","Static hosting chuno. index.html ke saath images aur styles rakho.");
  else if(p.docker)host=say("Choose a host that runs containers. Review the Dockerfile and the port your app uses.",
    "कंटेनर चलाने वाली होस्टिंग चुनें। Dockerfile और ऐप का पोर्ट जाँचें।","Container hosting chuno. Dockerfile aur app ka port check karo.");
  else {
    const runtime=has("Streamlit")?"Streamlit":has("FastAPI")?"Python (ASGI)":has("Flask")?"Python (WSGI)":has("Django")?"Python (WSGI / ASGI)":
      has("JVM")||has("Spring Boot")||has("Java")?"JVM":has("C#")||has("F#")||has("Visual Basic .NET")?".NET":
      ["Python","PHP","Go","Rust","Ruby","Elixir"].find(has);
    host=runtime?say(`Look for hosting that supports ${runtime}. Confirm the production start command with your app’s setup guide.`,
      `${runtime} वाली होस्टिंग देखें। ऐप की गाइड में ऑनलाइन चलाने की कमांड जाँचें।`,
      `${runtime} support karne wali hosting dekho. App guide mein production start command check karo.`):
      say("Check whether this project runs as a website. Find the build and start instructions in its setup guide.",
        "जाँचें कि यह वेबसाइट की तरह चल सकता है या नहीं। गाइड में बनाने और चलाने के निर्देश देखें।",
        "Check karo ki ye website ki tarah chal sakta hai. Guide mein build aur start steps dekho.");
  }
  return {host,storage,dependency,limit};
}
