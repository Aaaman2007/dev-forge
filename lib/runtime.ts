import { minVersion, Range } from "semver";

export type Finding = {
  status: "Detected" | "Likely" | "Unknown" | "Conflicting";
  value?: string;
  details?: string;
  incomplete?: boolean;
  reason: string;
  next: string;
};
export type Runtime = { start: Finding; node: Finding };
type Fields = Record<string, unknown>;

function object(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
}

const locks = new Map([
  ["package-lock.json", "npm"], ["npm-shrinkwrap.json", "npm"],
  ["yarn.lock", "yarn"], ["pnpm-lock.yaml", "pnpm"],
  ["bun.lock", "bun"], ["bun.lockb", "bun"],
]);
const pins = [".nvmrc", ".node-version"];

export function developmentStart(start: string) {
  return /(?:^|\s)(?:next dev|vite|nodemon|react-scripts start|(?:npm run|yarn|pnpm) dev)(?:\s|$)/.test(start.trim());
}

function startCommand(fields: Fields, files: Set<string>): Finding {
  const scripts = object(fields.scripts);
  const start = scripts.start;
  const tools = new Set<string>();
  for (const [file, tool] of locks) if (files.has(file)) tools.add(tool);
  if (fields.packageManager !== undefined) {
    const declared = typeof fields.packageManager === "string"
      && /^(npm|yarn|pnpm|bun)(?:@|$)/.exec(fields.packageManager);
    if (!declared) return {
      status: "Unknown", reason: "We don’t recognize the tool this project uses to start.",
      next: "Check the launch instructions that came with your app.",
    };
    tools.add(declared[1]);
  }
  if (tools.size > 1) return {
    status: "Conflicting", reason: "The project files point to different tools for starting the app.",
    next: "Check which tool you use on your laptop before choosing a start command.",
  };
  const [tool = "npm"] = tools;
  if (typeof start === "string" && start.trim()) {
    if (developmentStart(start)) {
      return {
        status: "Unknown", reason: "The start instruction looks like it’s for development.",
        next: "Check your app’s instructions for a command meant for the live site.",
      };
    }
    // Return only a fixed launcher, never the uploaded shell command or its arguments.
    return {
      status: "Detected", value: tool === "bun" ? "bun run start" : tool + " start",
      reason: "Your package.json defines a start instruction. We haven’t run it.",
      next: "Keep this command for the start setting on your hosting service.",
    };
  }
  if (!Object.hasOwn(scripts, "start") && files.has("server.js") && tool === "npm") {
    return {
      status: "Likely", value: "npm start",
      reason: "There’s no start instruction, but npm can use server.js.",
      next: "Check that server.js is the file you normally use to start your app.",
    };
  }
  return {
    status: "Unknown",
    reason: scripts.dev ? "We found a development command but no usable start instruction."
      : "We couldn’t find a usable start instruction in package.json.",
    next: "Check your app’s instructions for the command that starts the live site.",
  };
}

const unknownVersion: Finding = {
  status: "Unknown", reason: "We couldn’t confirm a Node.js version from the project files.",
  next: "In the folder where your app works, type node -v in a terminal and note the result.",
};

function versionMeaning(text: string) {
  const simple = /^(>=|>|<=|<|=|\^|~)?(\d+(?:\.\d+){0,2})$/.exec(text);
  if (!simple) return "The project lists a range of allowed versions.";
  const [, op, number] = simple;
  switch (op) {
    case ">=": return "Use version " + number + " or newer.";
    case ">": return "Use a version newer than " + number + ".";
    case "<": return "Use a version older than " + number + ".";
    case "^":
    case "~":
    case "<=": return "The project lists a range of allowed versions.";
    default: return number.split(".").length === 3
      ? "The project specifies version " + number + "."
      : "The project specifies the " + number + ".x series.";
  }
}

function version(fields: Fields, hints: Map<string, Buffer | null>): Finding {
  const constraints: { source: string; text: string; range: Range }[] = [];
  const inputs: [string, unknown][] = [];
  for (const name of pins) {
    if (hints.has(name)) inputs.push([name, hints.get(name)?.toString("utf8").trim()]);
  }
  const engine = object(fields.engines).node;
  if (engine !== undefined) inputs.push(["package.json", engine]);
  const volta = object(fields.volta).node;
  if (volta !== undefined) inputs.push(["Volta", volta]);

  for (const [source, raw] of inputs) {
    if (typeof raw !== "string" || raw.length > 96) return unknownVersion;
    const text = raw.trim().replace(/^v(?=\d)/, "");
    // Bound parsing and avoid echoing comments, arbitrary aliases or secret values.
    const pin = /^\d{1,3}(?:\.\d{1,4}){0,2}$/;
    if (source !== "package.json" && !pin.test(text)) return unknownVersion;
    if (!/^[\d.xX*~^<>=| -]+$/.test(text) || /\d{5}/.test(text) ||
        text.split("||").some(part => !part.trim())) return unknownVersion;
    try {
      const range = new Range(text);
      if (!range.range) continue;
      if (!minVersion(range)) return unknownVersion;
      constraints.push({ source, text, range });
    } catch { return unknownVersion; }
  }
  if (!constraints.length) return unknownVersion;

  // Expand alternatives before combining, so e.g. "18 || 22" works with a 22 pin.
  let alternatives = [""];
  for (const { range } of constraints) {
    alternatives = alternatives.flatMap(prefix => range.set.map(group =>
      (prefix + " " + group.map(c => c.value).join(" ")).trim()));
  }
  const details = constraints.map(c => c.source + " (" + c.text + ")").join(", ");
  if (!alternatives.some(group => minVersion(group))) return {
    status: "Conflicting", details, reason: "These version settings disagree: " + details + ".",
    next: "Check node -v on your laptop and update the settings to agree before going live.",
  };
  const selected = constraints.filter(c => c.source !== "package.json")
    .sort((a, b) => b.text.split(".").length - a.text.split(".").length)[0] ?? constraints[0];
  return {
    status: "Detected", value: selected.text, details,
    reason: versionMeaning(selected.text) + " Found in " + details + ".",
    next: "Choose a Node.js version that matches all these settings on your hosting service.",
  };
}

// The ZIP may list the version files before package.json. Keep only bounded
// version data and the names of relevant files until the app folder is known.
export class RuntimeDetector {
  private files = new Map<string, Buffer | null>();

  begin(path: string, name: string, size: number) {
    if (!pins.includes(name)) {
      if (locks.has(name) || name === "server.js") this.files.set(path, null);
      return;
    }
    if (size > 256) {
      this.files.set(path, null);
      return;
    }
    const data = Buffer.alloc(size);
    this.files.set(path, data);
    let offset = 0;
    return (chunk: Buffer) => {
      data.set(chunk, offset);
      offset += chunk.length;
    };
  }

  pin(prefix: string) {
    return this.files.get(prefix + ".nvmrc")?.toString("utf8").trim();
  }

  result(root: string, fields: Fields): Runtime {
    const prefix = root === "." ? "" : root + "/";
    const local = new Map<string, Buffer | null>();
    for (const [path, data] of this.files) {
      if (path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        local.set(path.slice(prefix.length), data);
    }
    return { start: startCommand(fields, new Set(local.keys())), node: version(fields, local) };
  }

  clear() {
    for (const buffer of this.files.values()) buffer?.fill(0);
    this.files.clear();
  }
}
