"use client";
import { useRef, useState } from "react";
import type { Host } from "../lib/hosting";
import type { Language } from "../lib/messages";
import { History } from "./Timeline";

export const names = { vercel: "Vercel", netlify: "Netlify", railway: "Railway", render: "Render" };
const plans = {
  vercel: [
    "VERCEL_TOKEN",
    "Hobby · $0/mo · 100 GB Fast Data Transfer/mo · Personal, non-commercial | Pro · $20/mo + usage",
    "https://vercel.com/pricing",
  ],
  render: [
    "RENDER_API_KEY + RENDER_SERVICE_ID / RENDER_OWNER_ID",
    "Free web service · $0 · 750 h/workspace/mo | Paid compute",
    "https://render.com/pricing",
  ],
  railway: [
    "RAILWAY_API_TOKEN + RAILWAY_SERVICE_ID + RAILWAY_ENVIRONMENT_ID",
    "Free · $0/mo · 0.5 GB RAM/service | Hobby · $5 minimum/mo + excess usage",
    "https://railway.com/pricing",
  ],
  netlify: [
    "NETLIFY_AUTH_TOKEN + NETLIFY_SITE_ID",
    "Free · $0 · 300 credits/mo | Personal | Pro",
    "https://www.netlify.com/pricing/",
  ],
};
type Account = { host: Host; state: string; account?: string; target?: string; plan?: string };
export default function Hosting({ lang }: { lang: Language }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [accounts, set] = useState<Account[]>([]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const label = ["Connect Hosting Account", "होस्टिंग खाता जोड़ें", "Hosting account jodo"][lang];
  async function check() {
    dialog.current?.showModal();
    wait(true);
    fail(false);
    set([]);
    try {
      const response = await fetch("/api/hosting", { method: "POST" });
      if (!response.ok) throw Error();
      set(await response.json());
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        onClick={check}
        className="cursor-pointer rounded-full border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700"
      >
        {label}
      </button>
      <dialog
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
              "Local setup only. Save your provider key and IDs in .env.local, restart Launchpad, then check the connection. Never paste keys in chat.",
              "स्थानीय उपयोग के लिए .env.local में कुंजी और आईडी जोड़ें। ऐप फिर चलाकर जाँचें। चैट में कुंजी न डालें।",
              "Local .env.local mein key aur IDs rakho, app restart karke check karo. Chat mein key mat bhejo.",
            ][lang]
          }
        </p>
        <p className="text-xs text-slate-600">
          {
            [
              "Public plan examples checked 31 Dec 2026. USD before taxes. Your bill and remaining usage are unknown. Check current terms before approving.",
              "सार्वजनिक दरें 31 दिसंबर 2026, कर अलग। असली बिल और बची सीमा अज्ञात हैं। दरें जाँचें।",
              "31 Dec 2026 ki public rates, tax alag. Actual bill aur remaining usage unknown hain. Rates check karo.",
            ][lang]
          }
        </p>
        {error && (
          <p role="alert">
            localhost ·{" "}
            {["Connection check unavailable", "कनेक्शन जाँच उपलब्ध नहीं", "Connection check unavailable"][lang]}
          </p>
        )}
        {(Object.keys(plans) as Host[]).map((host) => {
          const a = accounts.find((row) => row.host === host);
          const [keys, plan, link] = plans[host];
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
              <p className="text-xs">{plan}</p>
              <a href={link} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                {["Plans and limits", "प्लान और सीमाएँ", "Plans aur limits"][lang]} ↗
              </a>
              {a?.state !== "connected" && (
                <code className="block rounded bg-slate-100 p-2 text-xs">
                  LAUNCHPAD_{host.toUpperCase()}=1
                  <br />
                  {keys}
                </code>
              )}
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
