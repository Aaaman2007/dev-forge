import { sensitiveLabel } from "./privacy";
import { isExample, tokens, type Sources } from "./sources";

type Evidence = "guard" | "fallback" | "reference" | "example" | "prisma";
export type EnvironmentReport = {
  items: { name: string; documented: boolean; publicHint: boolean; status: "Likely required" | "Likely optional" | "Check";
    reason: string; next: string }[];
  partial: boolean;
};

type RecordName = (name: string, evidence: Evidence) => void;

// Never interpret later lines inside a quoted example value as assignments.
function exampleNames(text: string, record: RecordName) {
  let quote = "";
  for (const line of text.split(/\r\n?|\n/)) {
    let start = 0;
    if (!quote) {
      const key = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*/.exec(line);
      if (!key) continue;
      record(key[1], "example");
      start = key[0].length;
      if (!/['"`]/.test(line[start] ?? "")) continue;
      quote = line[start++];
    }
    for (let i = start; i < line.length; i++) {
      if (line[i] === "\\") i++;
      else if (line[i] === quote) { quote = ""; break; }
    }
  }
  return !!quote;
}

function literal(token: string | undefined) {
  return token?.match(/^["']([A-Za-z_]\w*)["']$/)?.[1];
}

function scan(text: string, prisma: boolean, record: RecordName) {
  if (!text.includes("env")) return false;
  let partial = false;
  // Bound the token list even for files consisting entirely of punctuation.
  const t: string[] = [];
  for (const token of tokens(text)) {
    if (t.length >= 40000) { partial = true; break; }
    if (token.startsWith("`") && token.includes("env")) {
      // Only simple substitutions are reliable without a full JavaScript parser.
      for (const match of token.matchAll(/(?<!\\)\$\{([^{}]*)\}/g)) {
        const expression = match[1].trim();
        const key = /^(?:process|import\.meta)\.env\.([A-Za-z_]\w*)$/.exec(expression);
        if (key) record(key[1], "reference");
        else if (expression.includes(".env")) partial = true;
      }
    }
    t.push(token);
  }
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== "env") continue;
    if (prisma) {
      if (t[i + 1] !== "(") continue;
      const key = literal(t[i + 2]);
      if (key && t[i + 3] === ")") record(key, "prisma");
      else partial = true;
      continue;
    }
    if (t[i - 1] !== ".") continue;
    const processEnv = t[i - 2] === "process";
    const vite = t[i - 2] === "meta" && t[i - 3] === "." && t[i - 4] === "import";
    if (!processEnv && !vite) continue;
    const base = i - (processEnv ? 2 : 4);
    if (t[base - 1] === "=" && t[base - 2] === "}") {
      // Simple object destructuring, including renamed variables.
      let j = base - 3;
      while (j >= 0 && base - j < 128 && t[j] !== "{") j--;
      if (t[j] !== "{") { partial = true; continue; }
      for (j++; j < base - 2;) {
        const name = t[j++];
        if (!/^[A-Za-z_]\w*$/.test(name)) { partial = true; break; }
        if (t[j] === ":") j += 2;
        if (t[j] === "=") {
          // Only a single literal is unambiguous here.
          if (!/^(?:['"`]|\d|true$|false$)/.test(t[j + 1])) { partial = true; break; }
          j += 2;
          record(name, "fallback");
        } else record(name, "reference");
        if (t[j] !== "," && t[j] !== "}") { partial = true; break; }
        j++;
      }
      continue;
    }
    let j = i + 1;
    if (t[j] === "?" && t[j + 1] === ".") { j++; if (t[j + 1] === "[") j++; }
    let key: string | undefined;
    if (t[j] === ".") { key = t[j + 1]; j += 2; }
    else if (t[j] === "[" && t[j + 2] === "]") { key = literal(t[j + 1]); j += 3; }
    if (!key) { partial = true; continue; }
    if (t[j] === "=" && t[j + 1] !== "=") continue;
    const guard = t[base - 3] === "if" && t[base - 2] === "(" && t[base - 1] === "!" &&
      t[j] === ")" && t[j + (t[j + 1] === "{" ? 2 : 1)] === "throw";
    const fallback = (t[j] === "|" || t[j] === "?") && t[j + 1] === t[j] &&
      /^(?:['"`]|\d|true$|false$)/.test(t[j + 2]);
    record(key, guard ? "guard" : fallback ? "fallback" : "reference");
  }
  return partial;
}

export function environmentReport(sources: Sources): EnvironmentReport {
  const evidence = new Map<string, Set<Evidence>>();
  let partial = false;
  const record: RecordName = (name, kind) => {
    // Never echo arbitrary expressions, URL fragments or token-shaped keys.
    if (!/^[A-Za-z_]\w{0,63}$/.test(name) ||
        sensitiveLabel(name) ||
        (evidence.size >= 100 && !evidence.has(name))) {
      partial = true;
      return;
    }
    if (!evidence.has(name)) evidence.set(name, new Set());
    evidence.get(name)!.add(kind);
  };
  for (const [path, data] of sources.files) {
    if (!data) { partial = true; continue; }
    const text = data.toString("utf8");
    const skipped = isExample(path) ? exampleNames(text, record)
      : scan(text, /\.prisma$/i.test(path), record);
    if (skipped) partial = true;
  }
  const items: EnvironmentReport["items"] = [];
  for (const [name, seen] of evidence) {
    const required = seen.has("guard") || seen.has("prisma");
    const optional = seen.has("fallback") && !seen.has("reference") && !required;
    const status = required ? "Likely required" : optional ? "Likely optional" : "Check";
    const reason = seen.has("guard") ? "The code raises an error if this setting is missing."
      : seen.has("prisma") ? "Your database setup asks for this setting."
      : optional ? "The code appears to provide a default."
      : seen.has("reference") ? "Your code reads this setting. We can’t tell whether it’s required."
      : "An example file lists this setting. We can’t confirm that the app uses it.";
    const publicHint = /^(NEXT_PUBLIC_|VITE_|REACT_APP_|PUBLIC_)/.test(name);
    const next = publicHint
      ? "This may be visible to visitors. Use only a value you can share publicly."
      : required ? "Add its value privately in your hosting service’s settings."
      : optional ? "Check whether the default works for your live app."
      : "Check your app’s setup instructions before adding a value.";
    items.push({name, documented: seen.has("example"), publicHint, status, reason, next});
  }
  return {items: items.sort((a, b) => a.name.localeCompare(b.name)), partial};
}
