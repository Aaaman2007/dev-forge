import {parse} from "acorn";
import type { EnvironmentReport } from "./environment";
import { developmentStart, type Runtime } from "./runtime";
import { tokens, type Sources } from "./sources";

export type IssueCode = "syntaxError" | "manifestMissing" | "dependencyMissing" | "importMissing" | "startMissing" | "devStart" | "startConflict" | "entryMissing" |
  "buildMissing" | "configMissing" | "nodeConflict" | "fixedPort" | "invalidPort" |
  "localOnly" | "settingMissing" | "publicSecret" | "scanLimited";
export type Issue = { code: IssueCode; priority: "fix" | "review"; name?: string };

function script(scripts: Record<string, unknown>, key: string) {
  const value = scripts[key];
  return typeof value === "string" ? value.trim() : "";
}

// Only recognize simple, literal paths. Never resolve an uploaded path on disk.
function relative(value: string) {
  return value.replace(/^\.\//, "");
}

function portIssues(sources: Sources, flag: (code: IssueCode) => void) {
  for (const [path, data] of sources.files) {
    if (!/\.[cm]?[jt]sx?$/i.test(path)) continue;
    if (!data) { flag("scanLimited"); continue; }
    const source = data.toString("utf8");
    if (!source.includes("listen")) continue;
    const parts: string[] = [];
    for (const part of tokens(source)) {
      if (parts.length === 40000) { flag("scanLimited"); break; }
      parts.push(part);
    }
    const constants = new Map<string, string>();
    const checkPort = (token: string) => {
      const value = constants.get(token) ?? token;
      if (/^\d+$/.test(value)) {
        flag(Number(value) > 65535 || Number(value) === 0 ? "invalidPort" : "fixedPort");
      }
    };
    const portAt = (index: number, end: string) => {
      const minus = parts[index] === "-";
      const value = parts[index + Number(minus)];
      if (![",", end].includes(parts[index + Number(minus) + 1])) return;
      if (minus && /^\d+$/.test(value)) flag("invalidPort");
      else if (!minus) checkPort(value);
    };
    const checkHost = (token: string) => {
      if (/^["'](?:127\.0\.0\.1|localhost|::1)["']$/i.test(token)) flag("localOnly");
    };
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === "const" && parts[i+2] === "=" && /^\d+$/.test(parts[i+3]) &&
          [";",",","app","server","http"].includes(parts[i+4])) {
        constants.set(parts[i+1], parts[i+3]);
      }
      if (parts[i-1] !== "." || parts[i] !== "listen" || parts[i+1] !== "(") continue;
      if (parts[i+2] === "{") {
        for (let j = i+3; j < Math.min(i+48, parts.length) && parts[j] !== "}"; j++) {
          if (parts[j+1] !== ":") continue;
          if (parts[j] === "port") portAt(j+2, "}");
          if (parts[j] === "host") checkHost(parts[j+2]);
        }
      } else {
        portAt(i+2, ")");
        // Host can follow an expression such as process.env.PORT || 3000.
        let depth = 0;
        for (let j = i+2; j < Math.min(i+32, parts.length); j++) {
          if (parts[j] === ";" || (parts[j] === ")" && !depth)) break;
          if (parts[j] === "(") depth++;
          if (parts[j] === ")") depth--;
          if (!depth && parts[j] === ",") { checkHost(parts[j+1]); break; }
        }
      }
    }
  }
}

export function detectIssues(fields: Record<string, unknown>, files: Set<string>,
  sources: Sources, runtime: Runtime, env: EnvironmentReport, root="."): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<IssueCode>();
  function flag(code: IssueCode) {
    if (seen.has(code)) return;
    seen.add(code);
    const fix = ["syntaxError","nodeConflict", "startConflict", "invalidPort"].includes(code);
    issues.push({code, priority: fix ? "fix" : "review"});
  }
  const scripts = (fields.scripts ?? {}) as Record<string, unknown>;
  const start = script(scripts, "start");
  const build = script(scripts, "build");
  if (runtime.start.status === "Conflicting") flag("startConflict");
  else if (!start && runtime.start.status !== "Likely") flag("startMissing");
  else if (developmentStart(start)) flag("devStart");
  if (runtime.node.status === "Conflicting") flag("nodeConflict");

  const entry = /^node\s+["']?([\w./-]+\.[cm]?[jt]s)["']?(?:\s|$)/.exec(start);
  const output = entry && relative(entry[1]);
  // Parse only the explicit Node entry, without resolving or executing imports.
  if(output && /\.[cm]?js$/.test(output) && !build && !script(scripts,"prestart")){
    const source=sources.files.get(root==="."?output:root+"/"+output);
    if(source && source.length<=65536){
      const module=output.endsWith(".mjs") || (output.endsWith(".js") && fields.type==="module");
      try{
        parse(source.toString("utf8"),{ecmaVersion:"latest",sourceType:module?"module":"script",allowReturnOutsideFunction:!module});
      }catch(error){
        if(error instanceof SyntaxError){
          if(!module&&output.endsWith(".js")&&!fields.type){
            try{parse(source.toString("utf8"),{ecmaVersion:"latest",sourceType:"module"});}
            catch{flag("syntaxError");}
          }else flag("syntaxError");
        }else flag("scanLimited");
      }
    }
  }
  const buildsOnStart = /\bnext\s+build\b/.test(start + " " + script(scripts, "prestart"));
  if (!build && !buildsOnStart && /\bnext\s+start\b/.test(start) && !files.has(".next/BUILD_ID"))
    flag("buildMissing");
  if (output && !files.has(output) && !script(scripts, "prestart")) {
    if (/^(dist|build|out)\//.test(output)) {
      if (!build) flag("buildMissing");
    } else flag("entryMissing");
  }
  for (const command of [start, build]) {
    const config = /(?:^|\s)--config(?:=|\s+)["']?([\w./-]+\.(?:json|[cm]?[jt]s|ya?ml))["']?(?:\s|$)/.exec(command);
    if (config && !files.has(relative(config[1]))) flag("configMissing");
  }
  if (/\bnext\s+start\b/.test(start)) {
    const port = /(?:^|\s)(?:-p|--port)(?:=|\s+)(-?\d+)(?:\s|$)/.exec(start);
    if (port) flag(Number(port[1]) < 1 || Number(port[1]) > 65535 ? "invalidPort" : "fixedPort");
    if (/(?:^|\s)(?:-H|--hostname)(?:=|\s+)(?:localhost|127\.0\.0\.1|::1)(?:\s|$)/.test(start)) flag("localOnly");
  }
  portIssues(sources, flag);
  for (const item of env.items) {
    if (item.publicHint && /(?:SECRET|PRIVATE_KEY|PASSWORD|ACCESS_TOKEN|DATABASE_URL)/i.test(item.name)) {
      issues.push({code:"publicSecret", priority:"review", name:item.name});
    } else if (item.status === "Likely required" && !item.documented && !env.partial) {
      issues.push({code:"settingMissing", priority:"review", name:item.name});
    }
  }
  return issues;
}
