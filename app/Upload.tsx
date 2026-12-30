"use client";

import { useState } from "react";
import type { Finding } from "../lib/runtime";
import type { ProjectResult } from "../lib/project";
import { uploadLimit } from "../lib/limits";

function Setting({ label, finding }: {
  label: string;
  finding: Finding;
}) {
  const certain = finding.status === "Detected";
  return (
    <div className="mt-3 rounded-xl border border-slate-200 p-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{label}</h2>
        <span className={`rounded-full px-2 py-1 text-xs font-medium ${certain
          ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{finding.status}</span>
      </div>
      {finding.value && <code className="mt-2 block text-lg font-semibold text-blue-700">{finding.value}</code>}
      <p className="mt-2 text-slate-600">{finding.reason}</p>
      <p className="mt-2">{finding.next}</p>
    </div>
  );
}

function Environment({ report }: { report: NonNullable<ProjectResult["environment"]> }) {
  return (
    <section className="mt-3 rounded-xl border border-slate-200 p-4" aria-label="Environment variables">
      <h2 className="font-semibold">App settings (environment variables)</h2>
      <p className="mt-2 text-slate-600">{report.items.length
        ? "These are setting names. Keep passwords and private keys out of your ZIP."
        : "We couldn’t identify any settings. Check your app’s setup instructions in case we missed some."}</p>
      {report.partial && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-950">
        This list may be incomplete. Some names or files couldn’t be checked.
      </p>}
      <ul className="divide-y divide-slate-200">
        {report.items.map(item => (
          <li key={item.name} className="pt-4 pb-3 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="break-all font-semibold text-blue-800">{item.name}</code>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium">{item.status}</span>
            </div>
            <p className="mt-2 text-slate-600">{item.reason}</p>
            <p className="mt-1">{item.next}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Upload() {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [project, setProject] = useState<ProjectResult>();

  function choose(next?: File) {
    setProject(undefined);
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
      setProject(response.ok ? result.project : undefined);
      setMessage(result.message);
    } catch {
      setProject(undefined);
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
      <div role="status" className="mt-4 text-left text-sm empty:hidden">
        {project ? (
          <div className={`rounded-xl p-4 ${project.status === "found" ? "bg-emerald-50 text-emerald-950" : "bg-amber-50 text-amber-950"}`}>
            <p className="text-base font-semibold">{project.title}</p>
            {project.root && <p className="mt-2 break-all">App folder · <bdi>{project.root === "." ? "Top level of your ZIP" : project.root}</bdi></p>}
            <p className="mt-2">{project.next}</p>
            <p className="mt-3 text-xs">{message}</p>
          </div>
        ) : message && <p className="text-red-800">{message}</p>}
        {project?.runtime && <>
          <Setting label="Start command" finding={project.runtime.start} />
          <Setting label="Node.js version" finding={project.runtime.node} />
        </>}
        {project?.databases?.map(finding => (
          <Setting key={finding.value ?? "unknown"}
            label={finding.value ? "Database · " + finding.value : "Database check"}
            finding={{ ...finding, value: undefined }} />
        ))}
        {project?.environment && <Environment report={project.environment} />}
      </div>
    </section>
  );
}
