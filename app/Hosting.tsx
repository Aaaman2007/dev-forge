"use client";
import { useEffect,useRef, useState } from "react";
import type { Host } from "../lib/hosting";
import type { Language } from "../lib/messages";
import Destination from "./Destination";
import LocalVercel from "./LocalVercel";
import { History } from "./Timeline";

export const names = { vercel: "Vercel", netlify: "Netlify", railway: "Railway", render: "Render" };
const plans = {
  vercel:"https://vercel.com/pricing",
  render:"https://render.com/pricing",
  railway:"https://railway.com/pricing",
  netlify:"https://www.netlify.com/pricing/",
};
type Account = { usage?:Record<string,number>;host: Host; state: string; account?: string; target?: string; plan?: string; billing?:{from:string;total:number;currency:string;usage:Record<string,number>} };
export default function Hosting({ lang }: { lang: Language }) {
  const [sessions,saved]=useState<string[]>([]);
  const [auth,mode]=useState({netlify:"off",railway:"off",vercel:"off"});
  const [notice,message]=useState("");
  useEffect(()=>{
    const result=new URLSearchParams(window.location.search).get("hosting");
    if(!result) return;
    history.replaceState(null,"",location.pathname);
    if(result==="connected" || result==="failed"){
      const channel=new BroadcastChannel("lp-vercel");
      channel.postMessage(result);
      channel.close();
      window.close();
    }
  },[]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [accounts, set] = useState<Account[]>([]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const label = ["Connect Hosting Account", "होस्टिंग खाता जोड़ें", "Hosting account jodo"][lang];
  async function check() {
    window.dispatchEvent(new Event("launchpad-account-change"));
    dialog.current?.showModal();
    wait(true);
    fail(false);
    set([]);
    try {
      const response = await fetch("/api/hosting", { method: "POST" });
      if (!response.ok) throw Error();
      saved((response.headers.get("x-launchpad-sessions")??"").split(","));
      mode({netlify:response.headers.get("x-launchpad-netlify-auth")??"off",vercel:response.headers.get("x-launchpad-auth")??"off",railway:response.headers.get("x-launchpad-railway-auth")??"off"});
      set(await response.json());
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  async function authorize(host:"vercel"|"railway"|"netlify"){
    const disconnect=auth[host]==="session";
    const popup=disconnect?null:window.open("about:blank","launchpad-vercel","width=650,height=800");
    if(popup) popup.opener=null;
    try{
      const res=await fetch("/api/"+host,{method:"POST",headers:{"x-launchpad-action":disconnect?"disconnect":"connect"}});
      if(!res.ok) throw Error();
      if(disconnect){message("");return check();}
      const {url}=await res.json();
      if(!popup) throw Error();
      const channel=new BroadcastChannel("lp-vercel");
      const timer=setInterval(()=>{if(popup.closed){clearInterval(timer);channel.close();void check();}},1000);
      channel.onmessage=e=>{
        clearInterval(timer);channel.close();
        message(e.data==="connected" && host!=="vercel"?["Choose a destination below before scanning again.","फिर जाँचने से पहले सेवा चुनें।","Scan se pehle destination chuno."][lang]:e.data==="connected"?["Rescan your project to use this account.","प्रोजेक्ट फिर जाँचें।","Project dobara check karo."][lang]:
          ["Connection failed","कनेक्शन विफल","Connection fail hua"][lang]);void check();
      };
      popup.location.href=url;
    }catch{popup?.close();fail(true);}
  }
  return (
    <>
      <button
        id="connect-hosting" onClick={check}
        className="cursor-pointer rounded-full border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700"
      >
        {label}
      </button>
      <dialog
        onClose={()=>{set([]);message("");}}
        ref={dialog}
        className="m-auto max-h-[85dvh] w-[92%] max-w-xl rounded-2xl p-5 text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/40"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{label}</h2>
          <button
            onClick={() => dialog.current?.close()}
            className="cursor-pointer px-3 text-2xl"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <p className="my-3">
          {
            [
              "Choose an existing destination. Connecting never publishes. Costs depend on usage and plan. Keep tokens out of chat.",
              "मौजूदा सेवा चुनें। खाता जोड़ने से ऐप प्रकाशित नहीं होगा। शुल्क प्लान और उपयोग पर निर्भर है। टोकन चैट में न भेजें।",
              "Existing service chuno. Connect karne se app publish nahi hoga. Cost plan aur usage par hai. Token chat mein mat bhejo.",
            ][lang]
          }
        </p>
        {notice && <p role="status" className="rounded-xl bg-blue-50 p-3">{notice}</p>}
        {error && (
          <p role="alert">
            localhost ·{" "}
            {["Connection check unavailable", "कनेक्शन जाँच उपलब्ध नहीं", "Connection check unavailable"][lang]}
          </p>
        )}
        {(Object.keys(plans) as Host[]).map((host) => {
          const a = accounts.find((row) => row.host === host);
          const link = plans[host];
          return (
            <section
              key={host}
              className="mt-3 space-y-1 rounded-xl border border-slate-200 p-3 [overflow-wrap:anywhere]"
            >
              <strong>{names[host]} · </strong>
              {busy ? (
                "…"
              ) : a?.state === "connected" ? (
                <span className="text-emerald-800">
                  {[["Connected", "जुड़ा", "Connected"][lang], a.account, a.target, a.plan]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : a?.state === "unverified" ? (
                ["Access unverified", "पहुँच की पुष्टि नहीं हुई", "Access verify nahi hua"][lang]
              ) : (
                ["Not connected", "जुड़ा नहीं", "Connected nahi"][lang]
              )}
              {(host==="vercel" || host!=="render" && auth[host]==="ready") && auth[host]!=="off" && <div>
                <button disabled={busy} className="my-2 cursor-pointer rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={()=>authorize(host)}>{auth[host]==="session"?
                ["Disconnect session","सत्र हटाएँ","Session disconnect karo"][lang]:["Connect with Vercel","Vercel से जोड़ें","Vercel se connect karo"][lang].replace("Vercel",names[host])}</button>

              </div>}
              {host==="vercel" && a && auth.vercel!=="session" && !busy && !error && <LocalVercel lang={lang} connected={async()=>{
                message(["Connected for up to one hour. Scan your project again.","एक घंटे तक जुड़ा। प्रोजेक्ट फिर जाँचें।","Ek ghante tak connected. Project dobara scan karo."][lang]);
                await check();
              }}/>}
              {a?.usage && <div className="rounded bg-blue-50 p-2">{Object.entries(a.usage).map(([unit,n])=><div key={unit}>{unit} · {n.toLocaleString(undefined,{maximumFractionDigits:8})}</div>)}</div>}
              {a?.billing?<div className="rounded bg-blue-50 p-2">
                {["Reported team charges since","टीम का शुल्क","Team charges since"][lang]} {a.billing.from} UTC · {a.billing.currency} {a.billing.total.toLocaleString(undefined,{maximumFractionDigits:8})}
                {Object.entries(a.billing.usage).map(([unit,n])=><div key={unit}>{unit} · {n.toLocaleString()}</div>)}
              </div>:a?.state==="connected" && <p>{["Actual charges unavailable","खर्च की जानकारी उपलब्ध नहीं","Usage aur cost unavailable"][lang]}</p>}

              <a href={link} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                {["Plans and limits", "प्लान और सीमाएँ", "Plans aur limits"][lang]} ↗
              </a>
              {host!=="vercel" && a && !busy && <Destination lang={lang} host={host} name={names[host]} session={sessions.includes(host)} connected={async(disconnected)=>{
                message(disconnected?["Session disconnected. Check your project again.","सत्र हटा दिया। प्रोजेक्ट फिर जाँचें।","Session disconnect hua. Project phir check karo."][lang]:
                  ["Destination saved for up to one hour. Check the connection status and scan your project again.","एक घंटे तक सेवा चुनी गई। कनेक्शन और प्रोजेक्ट फिर जाँचें।","Destination ek ghante tak saved hai. Status aur project phir check karo."][lang]);
                await check();
              }}/>}
            </section>
          );
        })}
        <button
          disabled={busy}
          className="mt-4 cursor-pointer rounded-xl bg-blue-600 p-3 text-white"
          onClick={check}
        >
          {["Check connections", "कनेक्शन जाँचें", "Connections check karo"][lang]}
        </button>
        <History lang={lang} />
      </dialog>
    </>
  );
}
