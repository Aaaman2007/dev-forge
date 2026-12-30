"use client";

import { useState } from "react";
import { uploadLimit } from "../lib/limits";

export default function Upload() {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  function choose(next?: File) {
    setSuccess(false);
    const error = !next ? "" : !/\.zip$/i.test(next.name) ? "Choose a file ending in .zip."
      : next.size > uploadLimit ? "Choose a ZIP up to 20 MB." : "";
    setFile(error ? undefined : next);
    setMessage(error);
  }

  async function upload() {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/upload", {
        method: "POST", body: file, headers: { "Content-Type": "application/zip" },
      });
      const result = await response.json();
      setSuccess(response.ok);
      setMessage(result.message);
    } catch {
      setSuccess(false);
      setMessage("We couldn’t finish the upload. Check your connection and try again.");
    } finally {
      setFile(undefined);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Project upload" className="mt-6 w-full max-w-lg rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5">
      <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-5 hover:border-blue-500 focus-within:ring-2 focus-within:ring-blue-600">
        <svg aria-hidden="true" className="size-7 text-blue-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" viewBox="0 0 24 24">
          <path d="M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>
        </svg>
        <span className="max-w-full truncate font-semibold">{file?.name || "Choose a ZIP or drop it here"}</span>
        <span className="text-sm text-slate-600">One ZIP file · Up to 20 MB</span>
        <input aria-label="Choose project ZIP" type="file" accept=".zip" disabled={busy}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={e => { choose(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p className="my-4 text-sm text-slate-600">Leave out passwords, secret keys and .env files. We check the ZIP without running your code or saving it to disk.</p>
      <button type="button" disabled={!file || busy} onClick={upload}
        className="w-full cursor-pointer rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600">
        {busy ? "Checking your ZIP…" : "Upload and check ZIP"}
      </button>
      <p role="status" className={`text-sm empty:hidden mt-4 ${success ? "text-emerald-800" : "text-red-800"}`}>{message}</p>
    </section>
  );
}
