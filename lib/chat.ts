import {guidance} from "./guidance";
import { reviewSteps } from "./checklist";
import type { ProjectResult } from "./project";
import type { Language } from "./messages";
import { messages } from "./messages";
import { issueText } from "./issue-copy";
import type { IssueCode } from "./issues";
import type { FixId } from "./fix-types";

export const prompts = {
  zip:["How do I prepare a ZIP?", "ZIP कैसे बनाऊँ?", "ZIP kaise banau?"],
  github:["Can I use GitHub?", "GitHub कैसे इस्तेमाल करूँ?", "GitHub kaise use karun?"],
  privacy:["Is my code run?", "क्या मेरा कोड चलेगा?", "Kya mera code chalega?"],
  first:["What should I fix first?", "पहले क्या ठीक करूँ?", "Pehle kya fix karun?"],
  next:["What’s next?", "अब क्या करूँ?", "Ab kya karun?"],
  fix:["How do I apply fixes?", "बदलाव कैसे करूँ?", "Fix kaise karun?"],
  node:["Which Node.js version?", "Node.js का कौन सा संस्करण?", "Kaunsa Node.js version?"],
  start:["How does my app start?", "ऐप कैसे शुरू होगा?", "App kaise start hogi?"],
  port:["What about the port?", "पोर्ट कैसे सेट करूँ?", "Port ka kya karun?"],
  host:["Can others reach my app?", "दूसरे ऐप कैसे खोलें?", "Dusre app kaise kholein?"],
  build:["Is a build needed?", "बिल्ड चाहिए?", "Build chahiye?"],
  db:["Which database?", "कौन सा डेटाबेस?", "Kaunsa database?"],
  env:["Which settings?", "कौन सी सेटिंग्स?", "Kaunsi settings?"],
  live:["Can I go live?", "ऑनलाइन कैसे जाएँ?", "Live kaise karun?"],
  cost:["How much will it cost?", "कितना खर्च होगा?", "Kitna kharcha aayega?"],
  help:["Help", "मदद", "Help"],
  ai:["Ask AI to prioritize fixes", "AI से बदलावों का क्रम पूछें", "AI se fixes ka order pucho"],
} as const;
export type Topic = keyof typeof prompts;
export type Turn = {topic:Topic; index?:number; ranked?:FixId[]};

// Discard the actual text. Only a known topic is kept in the transcript.
export function topicFor(text:string): Topic {
  const s = text.toLowerCase();
  if (/price|cost|charge|free|paisa|paise|kharch|कीमत|खर्च|पैसे/.test(s)) return "cost";
  if (/github|गिटहब/.test(s)) return "github";
  if (/privacy|safe|secure|run my code|सुरक्षित|गोपनीय/.test(s)) return "privacy";
  if (/zip|upload|अपलोड|ज़िप/.test(s)) return "zip";
  if (/database|\bdb\b|mongo|sql|डेटाबेस/.test(s)) return "db";
  if (/\bport\b|पोर्ट/.test(s)) return "port";
  if (/localhost|bind_host|reach|दूसरे/.test(s)) return "host";
  if (/node|version|नोड|संस्करण/.test(s)) return "node";
  if (/env|setting|secret|password|api key|config|सेटिंग|पासवर्ड/.test(s)) return "env";
  if (/build|बिल्ड/.test(s)) return "build";
  if (/start|command|शुरू|कमांड/.test(s)) return "start";
  if (/first|pehl|pahl|पहले/.test(s)) return "first";
  if (/next|then|aage|ab kya|अगला|अब क्या/.test(s)) return "next";
  if (/fix|repair|apply|download|ठीक|बदलाव/.test(s)) return "fix";
  if (/railway|vercel|render|netlify|provider|deploy|live|publish|online|link|hosting|ऑनलाइन|लाइव|लिंक/.test(s)) return "live";
  if (/wrong|problem|error|working|issue|nahi|दिक्कत|समस्या|नहीं/.test(s)) return "first";
  return "help";
}

const groups = {
  start:["manifestMissing","startMissing","entryMissing","devStart","startConflict"], node:["nodeConflict"],
  port:["invalidPort","fixedPort","scanLimited"], host:["localOnly"], build:["buildMissing"],
  env:["publicSecret","settingMissing","configMissing"], db:[],
} satisfies Record<string,IssueCode[]>;
const topics = {container:"build",pythonDeps:"build",pythonStart:"start",dependencies:"build",manifest:"start",start:"start",port:"port",host:"host",build:"build",version:"node",example:"env"} as const;

export function makeTurn(topic:Topic, done:Set<number>, count:number, previous?:Turn):Turn {
  if (topic !== "first" && topic !== "next") return {topic};
  let index = topic === "next" && previous?.index !== undefined ? previous.index+1 : 0;
  while (index<count && done.has(index)) index++;
  return {topic,index:Math.min(index,count)};
}

export function respond(project:ProjectResult | undefined, turn:Turn, lang:Language) {
  const {topic,ranked} = turn;
  const steps = project ? reviewSteps(project,lang) : [];
  const select = (en:string,hi:string,mix:string) => [en,hi,mix][lang];
  if(project?.portable && !["zip","github","privacy","cost"].includes(topic)){
    if(project.fixes?.length)return select("Review the proposed Docker files before approving a copy.","कॉपी बनाने से पहले Docker फ़ाइलें जाँचें।","Copy approve karne se pehle Docker files check karo.");
    return project.portable.kind==="static"?select("Run a simulation. Use an existing Netlify site for publishing.","अभ्यास करें। प्रकाशन के लिए Netlify साइट जोड़ें।","Simulation chalao. Publish karne ke liye Netlify site jodo."):
      select("Review the Dockerfile. Real hosting requires a matching Railway GitHub service.","Dockerfile जाँचें और Railway GitHub सेवा जोड़ें।","Dockerfile check karo aur Railway GitHub service jodo.");
  }
  if(project?.python && !["zip","github","privacy","cost"].includes(topic)){
    const py=project.python;
    if(topic==="live"&&py.sqlite)return select("Run a simulation first. SQLite needs permanent storage. Connect a matching Railway service, refresh destinations and point the database file at its volume. Back up existing data first.","पहले अभ्यास करें। SQLite के लिए स्थायी स्टोरेज चाहिए। पहले बैकअप लें। Railway सेवा जोड़ें और डेटाबेस पथ उसकी डिस्क पर रखें।","Pehle simulation karo. SQLite ka backup lo. Matching Railway service connect karo aur database file volume par rakho.");
    if(topic==="db")return [project.profile!.databases.join(", ")||select("Unknown","पता नहीं","Unknown"),guidance(project.profile!,lang).storage].filter(Boolean).join(" ");
    if(topic==="env")return py.settings.join(", ")||select("Check your private settings.","निजी सेटिंग्स जाँचें।","Private settings check karo.");
    if(topic==="start"||topic==="port")return py.start;
    if(project.fixes?.length)return select("Open Fix Errors & Add Missing Files. Review each change before approving a copy.","सुधार खोलें। कॉपी बनाने से पहले हर बदलाव जाँचें।","Fixes kholo aur copy approve karne se pehle changes dekho.");
    if(project.issues?.length)return select("Review the Python configuration manually.","Python की सेटिंग्स खुद जाँचें।","Python settings manually check karo.");
    return select("Choose Deploy My App and run a simulation.","ऐप डिप्लॉय करें चुनकर अभ्यास चलाएँ।","Deploy My App se simulation chalao.");
  }
  if(project?.profile && project.status!=="found" && !["zip","github","privacy","cost"].includes(topic)){
    const p=project.profile;
    const {host,storage,dependency,limit}=guidance(p,lang);
    if(topic==="db")return [p.databases.join(", ")||select("Database unknown.","डेटाबेस का पता नहीं।","Database unknown."),storage].filter(Boolean).join(" ");
    if(topic==="env")return select("Check your setup guide. Keep passwords out of uploads.","ऐप की गाइड देखें। पासवर्ड अपलोड न करें।","Setup guide dekho. Password upload mat karo.");
    if(topic==="live"||topic==="fix")return limit+" "+host;
    const hints=[dependency,storage,host,limit].filter(Boolean);
    return hints[turn.index??0]??limit;
  }
  const explain = (i:number) => {
    const step=steps[i];
    return step ? [step.title,step.value,step.status,step.detail,step.next].filter(Boolean).join(" · ")
      : select("That’s the end of the checklist. Recheck your edited copy before going live.","सूची पूरी हुई। ऑनलाइन जाने से पहले बदली हुई कॉपी दोबारा जाँचें।","List khatam. Live jaane se pehle edited copy dobara check karo.");
  };
  if (project && (topic==="first" || topic==="next")) return explain(turn.index ?? 0);
  if (topic==="ai") {
    if (!ranked) return select("AI is unavailable. Try the local suggestions.","AI उपलब्ध नहीं है। स्थानीय सुझाव देखें।","AI available nahi hai. Local suggestions dekho.");
    if (!ranked.length) return select("AI didn’t choose a fix. Review the checklist.","AI ने बदलाव नहीं चुना। सूची देखें।","AI ne fix nahi chuna. List dekho.");
    return ranked.map((id,i)=> (i+1)+". "+prompts[topics[id]][lang]+" "+respondTopic(topics[id])).join("\n");
  }
  if (topic==="live") return select("I can’t publish from chat. Use Deploy My App after fixing blockers. Simulation does not publish.","चैट से प्रकाशन नहीं होता। रुकावटें ठीक कर ऐप डिप्लॉय करें चुनें। अभ्यास में प्रकाशन नहीं होता।","Chat se deploy nahi hoga. Blockers fix karke Deploy My App chuno. Simulation publish nahi karta.");
  if (topic==="cost") return select("I don’t know the price. Check your hosting service’s pricing page before signing up.","मुझे कीमत नहीं पता। पहले होस्टिंग सेवा के पेज पर कीमत देखें।","Price pata nahi hai. Pehle hosting service ka pricing page dekho.");
  if (topic==="zip") return select("Include your app folder and setup files like package.json or requirements.txt. Make a copy without .env, passwords, keys or node_modules. Right-click the copy, choose Compress and select ZIP. Keep it under 20 MB.",
    "package.json या requirements.txt जैसी फ़ाइलों वाले फ़ोल्डर की कॉपी बनाएँ। उससे .env, पासवर्ड, कुंजियाँ और node_modules हटाएँ। कॉपी पर राइट क्लिक करके Compress में ZIP चुनें। आकार 20 MB से कम रखें।",
    "package.json ya requirements.txt jaise files wale folder ki copy banao. Copy se .env, passwords, keys aur node_modules hatao. Right-click karke Compress mein ZIP chuno. 20 MB se kam rakho.");
  if (topic==="github") return select("Minimize chat and choose GitHub on the upload page. Paste the main page link of a public project. For private projects, use a ZIP without secrets.",
    "चैट छोटी करें और अपलोड पेज पर GitHub चुनें। सार्वजनिक प्रोजेक्ट का मुख्य लिंक दें। निजी प्रोजेक्ट के लिए बिना पासवर्ड वाली ZIP दें।",
    "Chat minimize karke upload page par GitHub chuno. Public project ka main link paste karo. Private project ke liye secrets ke bina ZIP do.");
  if (topic==="privacy") return select("Launchpad reads the ZIP in server memory without running your code. Remove passwords, keys and .env files before uploading.",
    "Launchpad सर्वर की मेमोरी में ZIP पढ़ता है। कोड नहीं चलता। अपलोड से पहले पासवर्ड, कुंजियाँ और .env हटाएँ।",
    "Launchpad server memory mein ZIP padhta hai. Code nahi chalta. Pehle passwords, keys aur .env hatao.");
  if (!project) return select("I need a project to check that. Choose a project ZIP here, then confirm the upload. I can also explain ZIPs, GitHub or privacy.",
    "इसके लिए प्रोजेक्ट चाहिए। यहाँ प्रोजेक्ट की ZIP चुनकर अपलोड करें। मैं ZIP, GitHub और गोपनीयता भी समझा सकता हूँ।",
    "Iske liye project chahiye. Yahan project ZIP chuno aur upload karo. ZIP, GitHub ya privacy ke baare mein bhi puch sakte ho.");
  if (topic==="fix") return project.fixes?.length
    ? select("Choose Open fix review. Select only changes you understand, approve the changes, then download the automatically rechecked copy. Your original stays unchanged.","बदलाव देखें पर क्लिक करें। समझकर बदलाव चुनें, कॉपी डाउनलोड करें और नई ZIP जाँचें। मूल प्रोजेक्ट नहीं बदलेगा।","Fixes dekho par click karo. Samajh kar changes chuno, copy download karo aur nayi ZIP check karo. Original nahi badlega.")
    : select("No automatic edits are available. Follow the checklist manually.","अपने आप बदलाव उपलब्ध नहीं हैं। सूची के चरण खुद जाँचें।","Automatic edits available nahi hain. Checklist khud dekho.");
  if (topic==="help" || topic==="first" || topic==="next") return select("I can explain this scan. Ask about Node.js, the port, settings, start command or database.","मैं इस जाँच में मदद कर सकता हूँ। Node.js, पोर्ट, सेटिंग्स, कमांड या डेटाबेस के बारे में पूछें।","Main scan samjha sakta hoon. Node.js, port, settings, command ya database ke baare mein pucho.");
  return respondTopic(topic);

  function respondTopic(key:keyof typeof groups):string {
    const titles:string[] = groups[key].map(code=>issueText[code][0][lang]);
    if (key==="node" || key==="start" || key==="env" || key==="db") titles.push(messages[key][lang]);
    const hits=steps.flatMap((step,i)=>titles.includes(step.title)?[explain(i)]:[]);
    return hits.length ? hits.slice(0,3).join("\n") + (hits.length>3 ? select("\nSee the full checklist below.","\nपूरी सूची नीचे देखें।","\nPuri list neeche dekho.") : "")
      : select("The scan found no specific warning here. I haven’t run your app to verify it.","यहाँ कोई खास चेतावनी नहीं मिली। मैंने ऐप चलाकर पुष्टि नहीं की।","Yahan warning nahi mili. Maine app chala kar verify nahi ki.");
  }
}
