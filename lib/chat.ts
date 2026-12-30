import { reviewSteps } from "./checklist";
import type { ProjectResult } from "./project";
import type { Language } from "./messages";
import { messages } from "./messages";
import { issueText } from "./issue-copy";
import type { IssueCode } from "./issues";
import type { FixId } from "./fix-types";

export const prompts = {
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
  if (/deploy|live|publish|online|link|hosting|ऑनलाइन|लाइव|लिंक/.test(s)) return "live";
  if (/wrong|problem|error|working|issue|nahi|दिक्कत|समस्या|नहीं/.test(s)) return "first";
  return "help";
}

const groups = {
  start:["startMissing","entryMissing","devStart","startConflict"], node:["nodeConflict"],
  port:["invalidPort","fixedPort","scanLimited"], host:["localOnly"], build:["buildMissing"],
  env:["publicSecret","settingMissing","configMissing"], db:[],
} satisfies Record<string,IssueCode[]>;
const topics = {start:"start",port:"port",host:"host",build:"build",version:"node",example:"env"} as const;

export function makeTurn(topic:Topic, done:Set<number>, count:number, previous?:Turn):Turn {
  if (topic !== "first" && topic !== "next") return {topic};
  let index = topic === "next" && previous?.index !== undefined ? previous.index+1 : 0;
  while (index<count && done.has(index)) index++;
  return {topic,index:Math.min(index,count)};
}

export function respond(project:ProjectResult, turn:Turn, lang:Language) {
  const {topic,ranked} = turn;
  const steps = reviewSteps(project,lang);
  const select = (en:string,hi:string,mix:string) => [en,hi,mix][lang];
  const explain = (i:number) => {
    const step=steps[i];
    return step ? [step.title,step.value,step.status,step.detail,step.next].filter(Boolean).join(" · ")
      : select("That’s the end of the checklist. Recheck your edited copy before going live.","सूची पूरी हुई। ऑनलाइन जाने से पहले बदली हुई कॉपी दोबारा जाँचें।","List khatam. Live jaane se pehle edited copy dobara check karo.");
  };
  if (topic==="first" || topic==="next") return explain(turn.index ?? 0);
  if (topic==="ai") {
    if (!ranked) return select("AI is unavailable. Try the local suggestions.","AI उपलब्ध नहीं है। स्थानीय सुझाव देखें।","AI available nahi hai. Local suggestions dekho.");
    if (!ranked.length) return select("AI didn’t choose a fix. Review the checklist.","AI ने बदलाव नहीं चुना। सूची देखें।","AI ne fix nahi chuna. List dekho.");
    return ranked.map((id,i)=> (i+1)+". "+prompts[topics[id]][lang]+" "+respondTopic(topics[id])).join("\n");
  }
  if (topic==="live") return select("I can’t publish or generate a link yet. Review the checklist, then test your app on a hosting service.","अभी मैं ऐप प्रकाशित या लिंक नहीं बना सकता। सूची जाँचें और होस्टिंग सेवा पर ऐप आज़माएँ।","Abhi main publish ya link generate nahi kar sakta. Checklist dekho aur hosting service par app test karo.");
  if (topic==="cost") return select("I don’t know the price. Check your hosting service’s pricing page before signing up.","मुझे कीमत नहीं पता। पहले होस्टिंग सेवा के पेज पर कीमत देखें।","Price pata nahi hai. Pehle hosting service ka pricing page dekho.");
  if (topic==="fix") return project.fixes?.length
    ? select("Open Review suggested fixes below. Select only changes you understand, approve the download and check the new ZIP. Your original stays unchanged.","नीचे सुझाए गए बदलाव देखें। समझकर बदलाव चुनें, कॉपी डाउनलोड करें और नई ZIP जाँचें। मूल प्रोजेक्ट नहीं बदलेगा।","Neeche Suggested fixes dekho. Samajh kar changes chuno, copy download karo aur nayi ZIP check karo. Original nahi badlega.")
    : select("No automatic edits are available. Follow the checklist manually.","अपने आप बदलाव उपलब्ध नहीं हैं। सूची के चरण खुद जाँचें।","Automatic edits available nahi hain. Checklist khud dekho.");
  if (topic==="help") return select("I can explain this scan. Ask about Node.js, the port, settings, start command or database.","मैं इस जाँच में मदद कर सकता हूँ। Node.js, पोर्ट, सेटिंग्स, कमांड या डेटाबेस के बारे में पूछें।","Main scan samjha sakta hoon. Node.js, port, settings, command ya database ke baare mein pucho.");
  return respondTopic(topic);

  function respondTopic(key:keyof typeof groups):string {
    const titles:string[] = groups[key].map(code=>issueText[code][0][lang]);
    if (key==="node" || key==="start" || key==="env" || key==="db") titles.push(messages[key][lang]);
    const hits=steps.flatMap((step,i)=>titles.includes(step.title)?[explain(i)]:[]);
    return hits.length ? hits.slice(0,3).join("\n") + (hits.length>3 ? select("\nSee the full checklist below.","\nपूरी सूची नीचे देखें।","\nPuri list neeche dekho.") : "")
      : select("The scan found no specific warning here. I haven’t run your app to verify it.","यहाँ कोई खास चेतावनी नहीं मिली। मैंने ऐप चलाकर पुष्टि नहीं की।","Yahan warning nahi mili. Maine app chala kar verify nahi ki.");
  }
}
