"use client";

import {needsStorage} from "../lib/workflow";
import { useState, useEffect, useRef } from "react";
import RailwayCheck from "./RailwayCheck";
import Settings from "./Settings";
import SimulationReport from "./SimulationReport";
import Preflight from "./Preflight";
import { samplePage } from "../lib/demo";
import { archiveRequest } from "../lib/repository";
import { messages, type Language } from "../lib/messages";
import type { ProjectResult } from "../lib/project";
import { nodeTarget } from "../lib/workflow";
import { remedies, type Cause } from "../lib/diagnosis";
import Timeline, { Live, History, type Info } from "./Timeline";
import { names } from "./Hosting";
import FailureHelp from "./FailureHelp";
import Deploy, { type Source } from "./Deploy";

const labels = {
  simulation: [
    "Simulation · No publishing or charges",
    "अभ्यास · प्रकाशन या शुल्क नहीं",
    "Simulation · Publish ya charge nahi hoga",
  ],
  deploy: ["Deploy My App", "ऐप डिप्लॉय करें", "Deploy My App"],
  preview: ["Deployment preview", "प्रकाशन से पहले देखें", "Deployment preview"],
  prepare: ["Checking the reviewed files…", "फ़ाइलें जाँच रहे हैं…", "Files check ho rahi hain…"],
  simulate: ["Run simulation", "अभ्यास शुरू करें", "Simulation chalao"],
  test: ["Simulate a port error", "पोर्ट की त्रुटि का अभ्यास करें", "Port error simulate karo"],
  building: ["Waiting for the hosting service…", "होस्टिंग सेवा का इंतज़ार है…", "Hosting service ka wait hai…"],
  simulated: [
    "Simulation complete. No code ran, nothing was published and no live link was created.",
    "अभ्यास पूरा हुआ। कोड नहीं चला, ऐप प्रकाशित नहीं हुआ और लिंक नहीं बना।",
    "Simulation complete. Code nahi chala, kuch publish nahi hua aur live link nahi bana.",
  ],
  duplicate:["A matching release was requested in the last minute. Check its status before trying again.","पिछले मिनट में यही अनुरोध मिला। पहले स्थिति जाँचें।","Pichhle minute mein yahi request aayi thi. Pehle status dekho."],
  sample: ["Simulated failure", "अभ्यास में त्रुटि", "Simulated failure"],
  back: ["Back", "वापस", "Wapas"],
  auto: ["Automatic detection", "अपने आप पहचान", "Auto detect"],
  build: ["Build", "बिल्ड", "Build"],
  detect: [
    "Vercel detects the framework and entry file. The settings shown are hints from the project. The host may use different commands.",
    "Vercel फ़्रेमवर्क और शुरुआती फ़ाइल पहचानता है। दिख रही कमांड प्रोजेक्ट के संकेत हैं। होस्ट अलग कमांड चला सकता है।",
    "Vercel framework aur entry detect karta hai. Commands project se mili hain, host alag commands use kar sakta hai.",
  ],
  warnings: [
    "Confirm private settings and database access separately. No private values are added.",
    "निजी सेटिंग्स और डेटाबेस अलग से जाँचें। कोई निजी मान नहीं जोड़ा जाता।",
    "Private settings aur database alag se check karo. Private values add nahi hongi.",
  ],
  direct: ["Real hosting on Vercel", "Vercel पर वास्तविक प्रकाशन", "Vercel par real hosting"],
  live: [
    "Real deployment · Charges may apply",
    "वास्तविक प्रकाशन · शुल्क लग सकता है",
    "Real deployment · Charge lag sakta hai",
  ],
  consent: [
    "I trust this app, removed secrets and approve sending its files to Vercel for public deployment. Charges may apply.",
    "मैंने निजी जानकारी हटाई है। मुझे इस ऐप पर भरोसा है और मैं Vercel पर सार्वजनिक प्रकाशन की अनुमति देता हूँ। शुल्क लग सकता है।",
    "Secrets hata diye hain. Main trusted app ki files Vercel par public deployment ke liye bhejne ki permission deta hoon. Charge lag sakta hai.",
  ],
  publish: ["Publish publicly now", "अभी सार्वजनिक करें", "Ab public karo"],
  verified: [
    "Live link verified · The homepage responded successfully.",
    "लाइव लिंक जाँचा गया। होमपेज ने जवाब दिया।",
    "Live link verified · Homepage ne response diya.",
  ],
  unverified: [
    "Hosting finished, but a live check failed. Review the results below.",
    "होस्टिंग पूरी हुई लेकिन होमपेज नहीं खुला। पहुँच और मुख्य पेज जाँचें।",
    "Hosting ho gayi lekin homepage check fail hua. Access aur root page dekho.",
  ],
  failed: [
    "Hosting failed. Check the diagnosis below before retrying.",
    "होस्टिंग विफल हुई। Vercel की पहली त्रुटि नीचे जाँचें।",
    "Hosting fail hui. Vercel ki first error neeche check karo.",
  ],
  staticOnly: [
    "Netlify needs one ready-to-publish dist, out or build folder with index.html. Remove source maps and private files.",
    "Netlify के लिए dist, out या build फ़ोल्डर में index.html दें। निजी फ़ाइलें हटाएँ।",
    "Netlify ke liye dist, out ya build mein index.html chahiye. Private files hatao.",
  ],
  blocked: [
    "The project changed or has blockers. Check it again.",
    "प्रोजेक्ट बदल गया या रुकावट है। फिर जाँचें।",
    "Project badla ya blocker hai. Phir check karo.",
  ],
  settings: [
    "Required private settings are missing. Configure them with your host before publishing.",
    "होस्ट पर पहले ज़रूरी निजी सेटिंग्स जोड़ें।",
    "Host par pehle required private settings do.",
  ],
  packageError: [
    "Couldn’t prepare this app. Use one app folder with up to 1,000 files and 12 MB unpacked.",
    "एक ऐप फ़ोल्डर रखें। अधिकतम 1,000 फ़ाइलें और 12 MB।",
    "Ek app folder rakho. Maximum 1,000 files aur 12 MB unpacked.",
  ],
  rejected: [
    "Vercel rejected the request. Check your access, limits and framework support.",
    "Vercel ने अनुरोध अस्वीकार किया। पहुँच, सीमा और फ़्रेमवर्क जाँचें।",
    "Vercel ne request reject ki. Access, limits aur framework dekho.",
  ],
  uncertain: [
    "Check Vercel before trying again. Deployment may have started.",
    "फिर कोशिश से पहले Vercel जाँचें। प्रकाशन शुरू हो सकता है।",
    "Retry se pehle Vercel dekho. Deployment shuru ho sakta hai.",
  ],
  paused: [
    "Status unavailable. Check again without publishing twice.",
    "स्थिति नहीं मिली। सिर्फ़ स्थिति फिर जाँचें।",
    "Status nahi mila. Sirf status dobara check karo.",
  ],
  retry: ["Check status", "स्थिति जाँचें", "Status check karo"],
  setup: ["Set up real hosting", "वास्तविक होस्टिंग जोड़ें", "Real hosting setup"],
  render: [
    "Use Render for the original GitHub version",
    "मूल GitHub संस्करण के लिए Render चुनें",
    "Original GitHub version ke liye Render chuno",
  ],
} as const;
type State =
  | "deploy"
  | "preview"
  | "prepare"
  | "building"
  | "simulated"
  | "duplicate"
  | "sample"
  | "verified"
  | "failed"
  | "staticOnly"
  | "blocked"
  | "settings"
  | "packageError"
  | "rejected"
  | "uncertain"
  | "paused"
  | "unverified";
type Direct = "vercel" | "netlify" | "railway";
type Props = {
  note:(message:string)=>void;refresh:()=>void;refreshing:boolean;
  demo:boolean;
  targets: Record<Direct|"netlifyAccount"|"account"|"railwayAccount", string>;
  fixed: boolean;
  ai: boolean;
  reset: () => void;
  file: File | string;
  source: string;
  direct: boolean;
  project: ProjectResult;
  lang: Language;
  render?: Source;
  review: (cause?:Cause) => void;
};
export default function Launch({
  note,refresh,refreshing,
  demo,
  targets,
  fixed,
  ai,
  reset,
  file,
  source,
  direct,
  project,
  lang,
  render,
  review,
}: Props) {
  const [job, setJob] = useState("");
  const [start, begin] = useState(0);
  const [info, report] = useState<Info>({});
  const [destination, setDestination] = useState("");
  const py=project.python;
  const container=project.portable?.kind==="container";
  const site=project.portable?.kind==="static";
  const sqlite=needsStorage(project);
  const [reviewed,reviewContainer]=useState(false);
  const privateCheck=!!py && !!(py.settings.length || project.profile?.settings);
  const [storage,confirmStorage]=useState(false);
  const [settings,confirmSettings]=useState(false);
  const checkRequired=py?.framework==="Flask"&&py.sqlite&&py.settings.includes("DATABASE");
  const [revision,bump]=useState(0);
  const binding=JSON.stringify([targets.railway,targets.railwayAccount,typeof file==="string"?file:"",revision]);
  const [verified,verify]=useState("");
  const approvedSetup=(!checkRequired||verified===binding)&&(!container||reviewed)&&(!sqlite||storage)&&(!privateCheck||settings);
  if(sqlite){targets={...targets,netlify:""};render=undefined;}
  if(project.portable || sqlite || privateCheck && !targets.vercel)direct=false;
  const available = site?!!targets.netlify:container?!!targets.railway:direct || !!targets.railway || !!targets.netlify;
  const needsBackend = project.databases?.some((d) => d.value) || !!project.environment?.items.length;
  const server = needsBackend || !project.hasBuild;
  const canRender = render?.commit && render.commit !== "unknown" && render.create !== "unsupported";
  const recommended = site?"Netlify":container || sqlite || (py && targets.railway && !direct)?"Railway":
    targets.netlify && project.staticOutput && !needsBackend
      ? "Netlify"
      : server && canRender
        ? "Render"
        : server && targets.railway
          ? "Railway"
          : "Vercel";
  const [host, select] = useState<Direct>(
    recommended === "Netlify"
      ? "netlify"
      : recommended === "Railway"
        ? "railway"
        : direct
          ? "vercel"
          : targets.railway
            ? "railway"
            : targets.netlify
              ? "netlify"
              : "vercel",
  );
  const t = (k: keyof typeof labels) => labels[k][lang].replaceAll("Vercel", names[host]);
  const [cause, setCause] = useState<Cause>("unknown");
  const [state, setState] = useState<State>("deploy");
  const [real, setReal] = useState(false);
  const [approved, setApproved] = useState(false);
  const [failure, setFailure] = useState(false);
  const [url, setUrl] = useState("");
  const active = useRef(false);
  const button =
    "mt-3 w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-600";
  const issues = (project.fixes ?? []).map((f) => f.id);
  const [count,setCount]=useState(0);
  useEffect(()=>{
    if(state==="deploy"||state==="preview")note("");
    else note((real?names[host]:labels.simulation[lang])+" · "+labels[state][lang]+
      (real&&state==="failed"?" "+remedies[cause][lang].replaceAll("Render",names[host]):""));
    return ()=>note("");
  },[note,real,host,state,lang,cause]);
  const running = ["prepare", "building"].includes(state);
  useEffect(() => {
    if (state !== "building") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function poll() {
      try {
        const r = await fetch("/api/launch", {
          method: "POST",
          signal: controller.signal,
          headers: { "x-launchpad-id": job, "x-launchpad-provider": host, "x-launchpad-dashboard": "1" },
        });
        const data = await r.json();
        if (controller.signal.aborted) return;
        report((prev) => ({
          ...prev,
          ...data,
          logs: [...new Set<string>([...(prev.logs ?? []), ...(data.logs ?? [])])],
        }));
        if (data.state === "building" && ++attempts < 90) {
          timer = setTimeout(poll, 5000);
          return;
        }
        if (data.state === "failed" && Object.hasOwn(remedies, data.cause)) setCause(data.cause);
        if (
          data.state === "verified" &&
          /^https:\/\/[a-z0-9-]+\.(?:vercel\.app|netlify\.app|up\.railway\.app)\/?$/.test(data.url)
        ) {
          setUrl(data.url);
          setState("verified");
        } else setState(["unverified", "failed"].includes(data.state) ? data.state : "paused");
      } catch {
        if (!controller.signal.aborted) setState("paused");
      }
    }
    timer = setTimeout(poll, 1200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [state, host, job]);

  async function submit() {
    if (active.current || (real && (demo || !approved || !available || !approvedSetup))) return;
    active.current = true;
    setCount(0);
    setJob("");
    setDestination("");
    report({});
    begin(Date.now());
    setCause("unknown");
    setUrl("");
    setState("prepare");
    try {
      const headers: Record<string, string> = {
        "x-launchpad-source": source,
        "x-launchpad-launch": real ? host : "simulate",
      };
      if(real && host==="netlify" && targets.netlifyAccount)headers["x-launchpad-account"]=targets.netlifyAccount;
      if(real && host==="railway" && targets.railwayAccount)headers["x-launchpad-account"]=targets.railwayAccount;
      if(real && host==="vercel" && targets.account) headers["x-launchpad-account"]=targets.account;
      if (real && targets[host]) headers["x-launchpad-target"] = targets[host];
      if (real) {
        if(container && reviewed)headers["x-launchpad-container"]="reviewed";
        if(sqlite && storage)headers["x-launchpad-storage"]="persistent-confirmed";
        if(privateCheck && settings)headers["x-launchpad-private"]="confirmed";
        headers["x-launchpad-confirm"] = "publish-reviewed-files";
        headers["x-launchpad-dashboard"] = "1";
      }
      const r = await fetch("/api/upload", archiveRequest(file, headers));
      const data = await r.json();
      if (!real && r.ok && data.state === "simulated" && /^[1-9]\d{0,3}$/.test(data.count) && Number(data.count)<=1000) {
        setCount(Number(data.count));
        setState(failure?"sample":"simulated");setFailure(false);
      }
      else if (real && data.state === "building" && data.id) {
        setJob(data.id);
        setDestination(data.name ?? "");
        setState("building");
      } else if (
        ["duplicate", "staticOnly", "blocked", "settings", "packageError", "rejected", "uncertain"].includes(data.state)
      )
        setState(data.state);
      else setState(real ? "uncertain" : "blocked");
    } catch {
      setState(real ? "uncertain" : "blocked");
    } finally {
      active.current = false;
    }
  }
  return (
    <>
      <section id="hosting-preview" tabIndex={-1} className="mt-4 rounded-2xl border border-blue-200 bg-white p-5 text-sm leading-relaxed shadow-sm">
        <strong className={real ? "text-amber-800" : "text-blue-700"}>{t(real ? "live" : "simulation")}</strong>
        <p className="mt-2">
          {["Recommended", "सुझाव", "Suggestion"][lang]} · <strong>{recommended}</strong> —{" "}
          {recommended === "Vercel"
            ? ["direct project upload", "सीधा अपलोड", "direct upload"][lang]
            : recommended === "Netlify"
              ? ["prebuilt static files only", "केवल तैयार स्थिर फ़ाइलें", "sirf built static files"][lang]
              : [
                  "GitHub service for a running server",
                  "सर्वर के लिए GitHub सेवा",
                  "Server ke liye GitHub service",
                ][lang]}
        </p>
        {state === "deploy" && <p className="mt-2 text-slate-600">{["Local execution is disabled. Simulation checks files only. Real hosting may run your code and incur charges.","स्थानीय कोड नहीं चलता। अभ्यास सिर्फ़ फ़ाइलें जाँचता है। होस्ट पर कोड चलने से शुल्क लग सकता है।","Local execution off hai. Simulation sirf files check karta hai. Real hosting par code run aur charges ho sakte hain."][lang]}</p>}
        {state === "deploy" ? (
          <button id="open-preview" className={button} onClick={() => setState("preview")}>
            {t("deploy")}
          </button>
        ) : (
          <>
            <h2 className="mt-2 text-xl font-bold">{t("preview")}</h2>
            <dl className="my-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 rounded-xl bg-slate-50 p-3 [overflow-wrap:anywhere]">
              {project.portable?<><dt>{site?"Web":"Docker"}</dt><dd>{project.portable.runtime}</dd>
                <dt>{["Source","स्रोत","Source"][lang]}</dt><dd>{site?"index.html":"Dockerfile"}</dd></>:py?<><dt>Python</dt><dd>{py.framework}</dd>
                <dt>{messages.start[lang]}</dt><dd className="min-w-0">{host==="railway"?py.start:py.entry}</dd>
                <dt>{messages.db[lang]}</dt><dd>{project.profile?.databases.join(", ")||messages.Unknown[lang]}</dd>
                <dt>{messages.env[lang]}</dt><dd className="min-w-0">{py.settings.join(", ")||messages.Unknown[lang]}</dd></>:<>
              <dt>Node.js</dt>
              <dd>{nodeTarget(project) ?? project.runtime?.node.value ?? t("auto")}</dd>
              <dt>{t("build")}</dt>
              <dd>
                {project.hasBuild
                  ? (project.runtime?.start.value?.split(" ")[0] ?? "npm") + " run build"
                  : t("auto")}
              </dd>
              <dt>{messages.start[lang]}</dt>
              <dd>{project.runtime?.start.value ?? t("auto")}</dd>
              <dt>{messages.db[lang]}</dt>
              <dd>
                {project.databases
                  ?.map((d) => d.value)
                  .filter(Boolean)
                  .join(", ") || messages.Unknown[lang]}
              </dd>
              <dt>{messages.env[lang]}</dt>
              <dd>{project.environment?.items.map((i) => i.name).join(", ") || messages.Unknown[lang]}</dd>
              </>}
            </dl>
            {!demo&&sqlite&&<p className="mt-2 rounded-lg bg-amber-50 p-3 text-amber-900">{["SQLite stores data in a file. Use a Railway volume and configure the app to write there. A new volume starts empty. Back up your existing data first.","SQLite का डेटा फ़ाइल में है। पहले बैकअप लें। नई Railway डिस्क खाली होगी। ऐप का पथ बदलें।","SQLite file ka backup lo. Naya Railway volume khali hoga. App ka database path wahan set karo."][lang]}</p>}
            {host === "vercel" && <p>{t("detect")}</p>}
            <p className="mt-2">{t("warnings")}</p>
            {state === "preview" ? (
              <>
                {!demo&&!real&&<div className="my-3 flex flex-wrap gap-4 font-semibold text-blue-700">
                  <button onClick={()=>document.getElementById("connect-hosting")?.click()}>{["Connect hosting","होस्टिंग जोड़ें","Hosting jodo"][lang]}</button>
                  <button disabled={refreshing} onClick={refresh}>{refreshing?"…":["Refresh destinations","सेवाएँ फिर जाँचें","Destinations refresh karo"][lang]}</button>
                </div>}
                {!demo && !py && host==="vercel" && <Preflight lang={lang} project={project} account={targets.account} target={targets.vercel} />}
                {available && (
                  <label className="mt-3 block">
                    {["Hosting provider", "होस्टिंग सेवा", "Hosting provider"][lang]}
                    <select
                      className="ml-2 rounded-lg border border-slate-300 p-2"
                      disabled={real}
                      value={host}
                      onChange={(e) => {
                        select(e.target.value as Direct);
                        setApproved(false);
                      }}
                    >
                      {direct && <option value="vercel">Vercel</option>}
                      {targets.netlify && <option value="netlify">Netlify · HTML</option>}
                      {!site && targets.railway && <option value="railway">Railway · GitHub</option>}
                    </select>
                  </label>
                )}
                {demo ? null : available ? (
                  <label className="mt-3 flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={real}
                      onChange={(e) => {
                        bump(n=>n+1);reviewContainer(false);confirmSettings(false);confirmStorage(false);setReal(e.target.checked);
                        setApproved(false);
                      }}
                    />
                    {t("direct")}
                  </label>
                ) : (
                  project.portable?<p className="mt-2">{(site?
                    ["Connect an existing Netlify site and recheck this project.","Netlify साइट जोड़कर फिर जाँचें।","Netlify site jod kar recheck karo."]:
                    ["A container ZIP supports download and simulation. To publish, check a GitHub project with a root Dockerfile and matching Railway service.","ZIP पर अभ्यास करें। प्रकाशन के लिए Dockerfile वाला GitHub प्रोजेक्ट और Railway सेवा चाहिए।","ZIP par simulation karo. Real deploy ke liye GitHub Dockerfile aur matching Railway service chahiye."])[lang]}</p>:
                  (py || sqlite) ? <p className="text-slate-600 mt-3">{sqlite?
                    ["Real publishing needs the original GitHub project and a matching Railway service with permanent storage. ZIP copies can only be simulated here.","असली प्रकाशन के लिए मूल GitHub प्रोजेक्ट और स्थायी स्टोरेज वाली Railway सेवा चाहिए। ZIP पर केवल अभ्यास होगा।","Real deploy ke liye original GitHub project aur permanent storage wali matching Railway service chahiye. ZIP par sirf simulation."][lang]:
                    ["Connect a compatible Vercel project or a matching Railway GitHub service, then recheck your app.","Vercel प्रोजेक्ट या मिलती Railway GitHub सेवा जोड़कर दोबारा जाँचें।","Vercel project ya matching Railway GitHub service connect karke recheck karo."][lang]}</p> :
                  <a
                    className="mt-2 block text-blue-700 underline"
                    href="https://github.com/Aaaman2007/dev-forge/blob/phase-21-deployment-preflight/README.md#direct-hosting"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("setup")}
                  </a>
                )}
                {real && (
                  <p className="mt-2 break-all rounded-lg bg-amber-50 p-3 text-amber-950">
                    {names[host]} ·{" "}
                    {targets[host]
                      ? ["Replace the public version", "सार्वजनिक संस्करण बदलें", "Public version replace hoga"][
                          lang
                        ] +
                        " · " +
                        targets[host]
                      : [
                          "Create a new public project",
                          "नया सार्वजनिक प्रोजेक्ट बनाएँ",
                          "Naya public project banega",
                        ][lang]}
                    {host === "railway" && " · GitHub · " + file}
                    {host === "netlify" && " · " + project.staticOutput + "/ · HTML + assets"}
                  </p>
                )}
                {real && host==="railway" && typeof file==="string" && <Settings project={project} target={targets.railway} account={targets.railwayAccount} repo={file} lang={lang} invalidate={()=>{bump(n=>n+1);setApproved(false);confirmStorage(false);confirmSettings(false);}}/>}
                {real && host==="railway" && typeof file==="string" && checkRequired && <RailwayCheck key={binding} repo={file} lang={lang} settings={py.settings} target={targets.railway} account={targets.railwayAccount} onReady={ok=>{verify(ok?binding:"");if(!ok)setApproved(false);}}/>}
                {real && host==="vercel" && targets.vercel && <Settings project={project} target={targets.vercel} account={targets.account} lang={lang}/>}
                {real && container && <label className="my-3 block"><input type="checkbox" checked={reviewed} onChange={e=>reviewContainer(e.target.checked)}/> {["I reviewed the Dockerfile, build context and private settings.","मैंने Dockerfile, फ़ाइलें और सेटिंग्स जाँच लीं।","Dockerfile, files aur settings check kar li."][lang]}</label>}
                {real && sqlite && <label className="my-3 block"><input type="checkbox" checked={storage} onChange={e=>confirmStorage(e.target.checked)}/> {["I verified the SQLite file is on permanent storage.","मैंने जाँचा कि SQLite फ़ाइल स्थायी स्टोरेज पर है।","Maine SQLite file permanent storage par verify ki hai."][lang]}</label>}
                {real && privateCheck && <label className="my-3 block"><input type="checkbox" checked={settings} onChange={e=>confirmSettings(e.target.checked)}/> {["I checked private settings on this host.","मैंने होस्ट पर निजी सेटिंग्स जाँची हैं।","Host par private settings check ki hain."][lang]}</label>}
                {real ? (
                  <label className="mt-3 flex items-start gap-2 text-amber-900">
                    <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
                    {t("consent")}
                  </label>
                ) : (
                  <details className="mt-3 text-slate-600" onToggle={e=>{if(!e.currentTarget.open)setFailure(false);}}>
                    <summary>{["Practice only · try a sample error","सिर्फ़ अभ्यास · गलती का उदाहरण","Sirf practice · sample error"][lang]}</summary>
                    <label className="mt-2 flex items-center gap-2">
                    <input type="checkbox" checked={failure} onChange={(e) => setFailure(e.target.checked)} />
                    {t("test")}
                    </label></details>
                )}
                {!real && <p className="mt-2 text-slate-600">{["Checks and packages files only. No installation, build or publishing.","सिर्फ़ फ़ाइलें जाँची और पैक की जाएँगी। इंस्टॉल, बिल्ड या प्रकाशन नहीं होगा।","Sirf files check aur pack hongi. Install, build ya publish nahi hoga."][lang]}</p>}
                <button className={button} disabled={real && (!approved||!approvedSetup)} onClick={submit}>
                  {!real&&failure? t("test"):t(real ? "publish" : "simulate")}
                </button>
              </>
            ) : (
              <div role="status" className="mt-3 rounded-xl bg-slate-100 p-3">
                {running && <progress className="mb-2 w-full" aria-label={t(state)} />}
                <strong>{t(state)}</strong>
                {state === "failed" && <p>{remedies[cause][lang].replaceAll("Render", names[host])}</p>}
                {!real && (state==="simulated"||state==="sample") && <SimulationReport lang={lang} count={count} fixed={fixed}
                  sqlite={sqlite} github={typeof file==="string"} available={available} sample={state==="sample"}/>}
                {real && (job || running) && (
                  <Timeline
                    key={start}
                    host={host}
                    start={start}
                    state={state}
                    ai={ai}
                    cause={cause}
                    fixed={fixed}
                    info={info}
                    id={job}
                    name={
                      destination ||
                      (typeof file === "string"
                        ? file
                        : project.root === "."
                          ? (project.portable?.runtime??py?.framework??"Node.js")
                          : (project.root ?? "Node.js"))
                    }
                    lang={lang}
                    retry={() => {
                      setReal(false);
                      setApproved(false);
                      setFailure(false);
                      setState("preview");
                      if (issues.length) review(real?cause:"port");
                      else if (real) reset();
                    }}
                  />
                )}
                {(state === "failed" || state === "rejected") && (
                  <button
                    className={button}
                    onClick={() => {
                      setApproved(false);
                      setState("preview");
                    }}
                  >
                    {["Retry with approval", "अनुमति लेकर फिर प्रयास करें", "Approval ke saath retry"][lang]}
                  </button>
                )}
                {demo && state==="simulated" && <div className="mt-3">
                  <h3 className="font-semibold">{["Built-in preview · local only","स्थानीय नमूना","Local sample preview"][lang]}</h3>
                  <iframe title="Campus café" sandbox="" srcDoc={samplePage} className="mt-2 h-72 w-full rounded-xl border border-slate-200"/>
                </div>}

                {state === "verified" && <Live lang={lang} url={url} />}
                {["unverified", "paused"].includes(state) && (
                  <button className={button} onClick={() => setState("building")}>
                    {t("retry")}
                  </button>
                )}
              </div>
            )}
            {!running && (
              <button
                className="mt-3 cursor-pointer font-semibold text-blue-700"
                onClick={() => {
                  setApproved(false);
                  setReal(false);
                  setFailure(false);
                  setState(state === "preview" ? "deploy" : "preview");
                }}
              >
                {state==="simulated"||state==="sample"?["Back to preview","पिछले पेज पर लौटें","Preview par wapas"][lang]:t("back")}
              </button>
            )}
          </>
        )}
      </section>
      {render?.commit && state === "deploy" && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-blue-700">{t("render")}</summary>
          <Deploy ai={ai} reset={reset} source={render} lang={lang} fixes={issues} review={review} />
        </details>
      )}
      <History lang={lang} />
      <FailureHelp lang={lang} fixes={issues} review={review} />
    </>
  );
}
