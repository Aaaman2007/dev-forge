import { prompts, topicFor, type Topic, type Turn } from "./chat";
import { issueText } from "./issue-copy";
import { fixIds } from "./fix-types";
import type { Language } from "./messages";
import type { ProjectResult } from "./project";

export const styles = {
  answer:["Answer","जवाब","Jawab"],
  why:["Why?", "क्यों?", "Kyun?"],
  simpler:["Explain more simply", "आसान भाषा में समझाएँ", "Simple mein samjhao"],
  example:["Show an example", "उदाहरण दें", "Example do"],
  steps:["Step by step", "एक-एक करके बताएँ", "Step by step"],
  failed:["That didn’t work", "यह काम नहीं किया", "Ye kaam nahi kiya"],
} as const;
export type Style = keyof typeof styles;
export type Exchange = Turn & {before?:boolean; style?:Style; answer?:string; fallback?:boolean};

export function interpret(text:string, last?:Exchange): {topic:Topic;style:Style} {
  const s=text.toLowerCase();
  const style:Style = /simpl|easier|confused|samajh|आसान|समझ नहीं/.test(s) ? "simpler"
    : /example|sample|उदाहरण/.test(s) ? "example"
    : /didn.t work|still fail|kaam nahi|काम नहीं/.test(s) ? "failed"
    : /step.by.step|steps|kaise|कैसे/.test(s) ? "steps"
    : /why|kyu|kyon|क्यों/.test(s) ? "why" : "answer";
  let topic=topicFor(text);
  if (last && last.topic!=="ai" && (topic==="help" && style!=="answer" ||
      topic==="first" && (style==="failed" || style==="simpler"))) topic=last.topic;
  return {topic,style};
}

const languages=["English","Hindi in Devanagari","Hinglish in Latin script"];
const topics=Object.keys(prompts).filter(t=>!["cost","ai","help"].includes(t));
const allowedFacts=[
  "notScanned","scanned", ...Object.keys(issueText), ...fixIds.map(id=>"repair-"+id),
  ...["MongoDB","MySQL","PostgreSQL","SQLite"].map(db=>"possible-"+db),
  ...["node","start"].flatMap(k=>["Detected","Likely","Unknown","Conflicting"].map(status=>k+"-"+status)),
];

export function context(project:ProjectResult|undefined, lang:Language, history:Exchange[], turn:Exchange) {
  const found=new Set<string>([project?"scanned":"notScanned"]);
  for (const issue of project?.issues??[]) found.add(issue.code);
  for (const fix of project?.fixes??[]) found.add("repair-"+fix.id);
  for (const db of project?.databases??[]) found.add("possible-"+db.value);
  if (project?.runtime) {
    found.add("start-"+project.runtime.start.status);
    found.add("node-"+project.runtime.node.status);
  }
  const recent=history.filter(h=>h.answer && !!h.before===!project).slice(-4);
  return JSON.stringify([lang,allowedFacts.filter(f=>found.has(f)),
    [...recent,turn].map(t=>[t.topic,t.style??"answer"])]);
}

// Rebuild every field from server-owned labels. Never forward the input string.
export function decodeContext(raw:string|null) {
  if (!raw || raw.length>1024) return;
  try {
    const data=JSON.parse(raw);
    if (!Array.isArray(data) || data.length!==3) return;
    const [lang,facts,turns]=data;
    if (![0,1,2].includes(lang) || !Array.isArray(facts) || !Array.isArray(turns) ||
        !turns.length || turns.length>5) return;
    const known=allowedFacts.filter(f=>facts.includes(f));
    if (known.length!==facts.length || (known[0]==="notScanned" ? known.length!==1 : known[0]!=="scanned")) return;
    const dialogue=[];
    for (const pair of turns) {
      if (!Array.isArray(pair) || pair.length!==2 || !topics.includes(pair[0]) ||
          !Object.keys(styles).includes(pair[1])) return;
      dialogue.push({question:prompts[pair[0] as Topic][0],request:styles[pair[1] as Style][0]});
    }
    return {language:languages[lang],scan:known,previous:dialogue.slice(0,-1),current:dialogue.at(-1)};
  } catch { return; }
}
