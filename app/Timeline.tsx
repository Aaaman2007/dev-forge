"use client";
import BrowserChecks from "./BrowserChecks";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Language } from "../lib/messages";
import { remedies, type Cause } from "../lib/diagnosis";
import type { Host } from "../lib/hosting";

const stages = [
  ["Project uploaded", "प्रोजेक्ट अपलोड", "Project upload"],
  ["Analysing project", "प्रोजेक्ट की जाँच", "Project check"],
  ["Fixing errors", "सुधार", "Errors fix"],
  ["Installing dependencies", "पैकेज इंस्टॉल", "Packages install"],
  ["Configuring hosting", "होस्टिंग सेटअप", "Hosting setup"],
  ["Building application", "ऐप बनाना", "App build"],
  ["Deploying application", "प्रकाशन", "App deploy"],
  ["Testing public pages", "पेज की जाँच", "Public pages test"],
  ["Verifying live URL", "लाइव लिंक की जाँच", "Live URL check"],
  ["Deployment successful", "सफल प्रकाशन", "Deployment successful"],
];
const key = "launchpad-history-v1";
const privateMode=()=>typeof document!=="undefined"&&document.documentElement.dataset.accounts==="on";
type Version = { host: Host; id: string; name: string; start: number; state: string; rollback?: boolean };
function versions(): Version[] {
  if(privateMode())return [];
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(data)
      ? data
          .filter(
            (v) =>
              v &&
              typeof v.id === "string" &&
              /^[a-zA-Z0-9_-]{1,100}$/.test(v.id) &&
              ["vercel", "railway", "netlify", "render"].includes(v.host) &&
              typeof v.name === "string" &&
              typeof v.state === "string" &&
              Number.isFinite(v.start),
          )
          .slice(0, 20)
      : [];
  } catch {
    return [];
  }
}
const link = "cursor-pointer font-semibold text-blue-700 underline";
export async function control(host: Host, id: string, action: "cancel" | "rollback", lang: Language) {
  if (
    !window.confirm(
      [
        action === "rollback" ? "Restore this version publicly? Charges may apply." : "Cancel this deployment?",
        action === "rollback" ? "पुराना संस्करण सार्वजनिक करें? शुल्क लग सकता है।" : "प्रकाशन रोकें?",
        action === "rollback" ? "Purana version public karo? Charges lag sakte hain." : "Deployment cancel karo?",
      ][lang] +
        "\n" +
        host +
        " · " +
        id,
    )
  )
    return "";
  try {
    const r = await fetch(host === "render" ? "/api/deploy" : "/api/launch", {
      method: "POST",
      headers: {
        "x-launchpad-id": id,
        "x-launchpad-provider": host,
        "x-launchpad-action": action,
        "x-launchpad-confirm": action + "-" + id,
      },
    });
    if ((await r.json()).state === "requested")
      return [
        "Request accepted. Check the provider for completion.",
        "अनुरोध मिला। होस्ट पर स्थिति जाँचें।",
        "Request accepted. Host par status dekho.",
      ][lang];
  } catch {}
  return [
    "Request unconfirmed. Check hosting before retrying.",
    "अनुरोध की पुष्टि नहीं हुई। पहले होस्ट जाँचें।",
    "Request confirm nahi hui. Pehle host check karo.",
  ][lang];
}
export function History({ lang }: { lang: Language }) {
  const [list, set] = useState<Version[]>([]);
  useEffect(() => {
    const sync = () => set(versions());
    window.addEventListener("launchpad-history", sync);
    return () => window.removeEventListener("launchpad-history", sync);
  }, []);
  const [notice, show] = useState("");
  const [busy, wait] = useState(false);
  if(privateMode())return null;
  return (
    <details
      className="mt-4 text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open) set(versions());
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {
          ["Deployment history · this browser", "प्रकाशन इतिहास · यह ब्राउज़र", "Deployment history · ye browser"][
            lang
          ]
        }
      </summary>
      <p role="status">{notice}</p>
      {list.length === 0 && <p>{["No saved versions", "कोई संस्करण नहीं", "Koi saved version nahi"][lang]}</p>}
      {list.map((v) => (
        <div key={v.host + v.id} className="border-b border-slate-200 py-2 [overflow-wrap:anywhere]">
          <strong>
            {v.host} · {v.name}
          </strong>{" "}
          · {new Date(v.start).toLocaleString()}
          <br />
          {v.id} · {["Last seen", "अंतिम स्थिति", "Last status"][lang]} {v.state}
          {v.rollback && v.state === "verified" && (
            <button
              disabled={busy}
              className={link + " ml-2"}
              onClick={async () => {
                wait(true);
                show(await control(v.host, v.id, "rollback", lang));
                wait(false);
              }}
            >
              {["Rollback", "वापस लाएँ", "Rollback"][lang]}
            </button>
          )}
        </div>
      ))}
      {!!list.length && (
        <button
          className={link}
          onClick={() => {
            localStorage.removeItem(key);
            window.dispatchEvent(new Event("launchpad-history"));
          }}
        >
          {["Clear local history", "इतिहास मिटाएँ", "Local history hatao"][lang]}
        </button>
      )}
    </details>
  );
}
export function Live({ url, lang }: { url: string; lang: Language }) {
  const [qr, toggle] = useState(false),
    [copied, mark] = useState("");
  return (
    <div className="my-2">
      <p className="break-all">{url}</p>
      <div className="flex flex-wrap gap-4">
        <a href={url} target="_blank" rel="noreferrer" className={link}>
          {["Open Website", "वेबसाइट खोलें", "Website kholo"][lang]}
        </a>
        <button
          className={link}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              mark(["Copied", "कॉपी हुआ", "Copied"][lang]);
            } catch {
              mark(["Select the URL above", "ऊपर का लिंक चुनें", "Upar ka link select karo"][lang]);
            }
          }}
        >
          {copied || ["Copy Link", "लिंक कॉपी करें", "Link copy karo"][lang]}
        </button>
        <button className={link} aria-expanded={qr} onClick={() => toggle(!qr)}>
          QR Code
        </button>
      </div>
      {qr && <QRCodeSVG className="mt-2 bg-white" value={url} marginSize={4} />}
      <BrowserChecks url={url} lang={lang}/>
    </div>
  );
}
export type Info = { checks?:boolean[]; logs?: string[]; phase?: string; rollback?: boolean; cause?: Cause; id?: string };
type Props = Version & {
  lang: Language;
  info: Info;
  fixed?: boolean;
  retry: () => void;
  ai?: boolean;
  cause?: Cause;
};
export default function Timeline({
  host,
  name,
  id,
  start,
  state,
  lang,
  info,
  fixed,
  retry,
  ai,
  cause,
}: Props) {
  const [elapsed, time] = useState(0),
    [notice, show] = useState(""),
    [answer, say] = useState("");
  const [busy, wait] = useState(false);
  const live = state === "verified";
  const running = ["building", "prepare"].includes(state);
  const failed = state === "failed" || state === "unverified";
  useEffect(() => {
    const tick = () => time(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    if (running) {
      const timer = setInterval(tick, 1000);
      return () => clearInterval(timer);
    }
  }, [start, running]);
  useEffect(() => {
    if (!id || !start || privateMode()) return;
    try {
      const others = versions().filter((v) => v.id !== id || v.host !== host);
      localStorage.setItem(
        key,
        JSON.stringify([{ host, name, id, start, state, rollback: info.rollback }, ...others].slice(0, 20)),
      );
      window.dispatchEvent(new Event("launchpad-history"));
    } catch {}
  }, [host, name, id, start, state, info.rollback]);
  const logs = info.logs ?? [];
  const phase = info.phase ?? "";
  const active =
    state === "failed" && phase === "BUILD_FAILED"
      ? 5
      : state === "failed" && phase === "UPDATE_FAILED"
        ? 6
        : state === "prepare"
          ? 1
          : state === "unverified"
                ? info.checks?.[0]?7:8
                : phase === "BUILDING"
                  ? logs.includes("install") && !logs.includes("build")
                    ? 3
                    : 5
                  : ["DEPLOYING", "UPLOADING", "PROCESSING", "UPLOADED"].includes(phase)
                    ? 6
                    : phase === "INITIALIZING"
                      ? 4
                      : -1;
  const done = new Set([0, 1]);
  if (fixed) done.add(2);
  if (logs.includes("built")) done.add(5);
  if (live || state === "unverified") done.add(6);
  if(info.checks?.[0]) done.add(8);
  if(live){
    done.add(8);done.add(9);
    if(info.checks && info.checks.length>1 && info.checks.every(Boolean))done.add(7);
  }
  const labels = [
    ["Done", "पूरा", "Done"],
    ["Pending", "बाकी", "Pending"],
    ["Active", "जारी", "Active"],
    ["Failed", "विफल", "Failed"],
    ["Unreported", "जानकारी नहीं", "Unknown"],
    ["Not required", "ज़रूरी नहीं", "Zaroori nahi"],
    ["No repairs applied", "कोई सुधार नहीं किया", "Fix apply nahi hua"],
  ];
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>
          {host} · {name}
        </span>
        <span>{elapsed}s</span>
      </div>
      {info.checks && <div className="my-2 rounded bg-slate-50 p-2">{info.checks.length===0?["Unable to check the URL or settings","लिंक या सेटिंग जाँचें","Link ya settings check karo"][lang]:
        info.checks.map((ok,i)=><div key={i}>{i?["Page check","पेज जाँच","Page check"][lang]+" "+i:["Homepage","मुख्य पृष्ठ","Homepage"][lang]} · {labels[ok?0:3][lang]}</div>)}</div>}
      {state === "failed" && active === -1 && (
        <p className="font-semibold text-red-700">
          {["Stopped · exact stage unreported", "रुका · चरण अज्ञात", "Ruka · stage unknown"][lang]}
        </p>
      )}
      {live && <p className="my-2 text-slate-600">{["Only the homepage and listed checks were verified. Test login and data changes separately.","सिर्फ़ मुख्य पेज और सूची की जाँच हुई। लॉगिन और डेटा अलग जाँचें।","Sirf homepage aur listed checks verify hue. Login aur data changes alag test karo."][lang]}</p>}
      {id && <p className="text-xs text-slate-500">{id}</p>}
      {phase && <p className="font-mono text-xs">{phase}</p>}
      <ol className="my-3 space-y-1">
        {stages.map((s, i) => {
          const code =
            (i === 2 && !fixed) ? 6 : (host === "netlify" && [3, 5].includes(i))
                ? 5
                : active === i && failed
                  ? 3
                  : active === i && running
                    ? 2
                    : done.has(i)
                      ? 0
                      : live || i < active || (failed && i < 7) || state === "paused"
                        ? 4
                        : 1;
          return (
            <li key={i} className="flex flex-wrap justify-between gap-2">
              {i===6 && <div className="flex w-full justify-between gap-2"><span>7. {["Database setup","डेटाबेस सेटअप","Database setup"][lang]}</span><span className="text-slate-500">{labels[4][lang]}</span></div>}
              <span>
                {i + (i>=6?2:1)}. {s[lang]}
              </span>
              <span
                className={
                  [
                    "text-emerald-700",
                    "text-slate-500",
                    "font-bold text-blue-700",
                    "font-bold text-red-700",
                    "text-slate-500",
                    "text-slate-500",
                    "text-slate-500",
                  ][code]
                }
              >
                {labels[code][lang]}
              </span>
            </li>
          );
        })}
      </ol>
        <div className="rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
          {["Sanitized build events", "सुरक्षित बिल्ड लॉग", "Safe build events"][lang]}
          {logs.length ? (
            logs.map((l) => <div key={l}>› {l}</div>)
          ) : (
            <p>{["No recognized events reported", "कोई जानकारी नहीं", "Koi event nahi mila"][lang]}</p>
          )}
        </div>
      {id && (state === "building" || state === "paused") && (
        <button
          disabled={busy}
          className={link}
          onClick={async () => {
            wait(true);
            show(await control(host, id, "cancel", lang));
            wait(false);
          }}
        >
          {["Cancel deployment", "प्रकाशन रोकें", "Deployment cancel karo"][lang]}
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {failed && (
        <div className="mt-3 space-y-2">
            <p>
              {
                [
                  "Review supported fixes or upload your updated project. Publishing needs fresh approval.",
                  "उपलब्ध सुधार देखें या बदला प्रोजेक्ट अपलोड करें। फिर अनुमति देनी होगी।",
                  "Fixes review karo ya updated project upload karo. Nayi approval chahiye.",
                ][lang]
              }
            </p>
          {ai && (
            <button
              className={link}
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  const r = await fetch("/api/chat", {
                    method: "POST",
                    headers: { "x-launchpad-failure": cause ?? "unknown", "x-launchpad-language": String(lang) },
                  });
                  if (!r.ok) throw Error();
                  say((await r.json()).answer);
                } catch {
                  say(remedies.unavailable[lang]);
                } finally {
                  wait(false);
                }
              }}
            >
              {
                [
                  "Explain with AI · API charges may apply",
                  "AI से समझें · शुल्क संभव",
                  "AI se samjho · charges possible",
                ][lang]
              }
            </button>
          )}
          {answer && <p>{answer}</p>}
          <button className={link + " block"} onClick={retry}>
            {["Fix and Redeploy", "सुधारें और फिर प्रकाशित करें", "Fix aur redeploy karo"][lang]}
          </button>
        </div>
      )}
    </div>
  );
}
