import { MiB } from "./limits";
import type { Finding } from "./runtime";

type Engine = "MongoDB" | "PostgreSQL" | "MySQL" | "SQLite";
const drivers = new Map<string, Engine>([
  ["mongodb", "MongoDB"], ["mongoose", "MongoDB"],
  ["pg", "PostgreSQL"], ["postgres", "PostgreSQL"], ["pg-promise", "PostgreSQL"],
  ["@neondatabase/serverless", "PostgreSQL"],
  ["mysql", "MySQL"], ["mysql2", "MySQL"], ["mysql2/promise", "MySQL"],
  ["sqlite", "SQLite"], ["sqlite3", "SQLite"], ["better-sqlite3", "SQLite"],
  ["node:sqlite", "SQLite"],
  ["@prisma/adapter-pg", "PostgreSQL"], ["@prisma/adapter-better-sqlite3", "SQLite"],
]);
const dialects = new Map<string, Engine>([
  ["mongodb", "MongoDB"], ["postgres", "PostgreSQL"], ["postgresql", "PostgreSQL"],
  ["mysql", "MySQL"], ["sqlite", "SQLite"],
]);

// Read literal module names, not strings that happen to contain example code.
// Anchored, forward-only scanning also skips comments and template strings.
function scanCode(text: string, imports: Set<Engine>, config: Set<Engine>, prisma: boolean) {
  const token = /\s+|\/\/[^\n\r]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|`(?:\\[\s\S]|[^`\\])*`?|[\w$]+|./gy;
  let a = "", b = "", datasource = false;
  for (const [part] of text.matchAll(token)) {
    if (/^\s/.test(part) || part.startsWith("//") || part.startsWith("/*")) continue;
    if (prisma && part === "{") datasource = a === "datasource";
    if (part === "}") datasource = false;
    if ((part[0] === '"' || part[0] === "'") && part.endsWith(part[0])) {
      const value = part.slice(1, -1);
      if (!prisma && (b === "from" || b === "import" ||
          (b === "(" && (a === "require" || a === "import")))) {
        const engine = drivers.get(value);
        if (engine) imports.add(engine);
      }
      if ((datasource && a === "provider" && b === "=") ||
          (!prisma && a === "dialect" && b === ":")) {
        const engine = dialects.get(value);
        if (engine) config.add(engine);
      }
    }
    a = b;
    b = part;
  }
}

export class DatabaseDetector {
  private sources = new Map<string, Buffer | null>();
  private remaining = 4 * MiB;

  begin(path: string, size: number) {
    if (!/\.(?:[cm]?[jt]sx?|prisma)$/i.test(path) ||
        /\.(?:test|spec|min|d)\.[^.]+$/i.test(path)) return;
    if (size > 256 * 1024 || size > this.remaining) {
      this.sources.set(path, null);
      return;
    }
    this.remaining -= size;
    const data = Buffer.alloc(size);
    this.sources.set(path, data);
    let offset = 0;
    return (chunk: Buffer) => {
      data.set(chunk, offset);
      offset += chunk.length;
    };
  }

  result(root: string, fields: Record<string, unknown>): Finding[] {
    const dependencies = new Set<Engine>();
    const imports = new Set<Engine>();
    const config = new Set<Engine>();
    const prefix = root === "." ? "" : root + "/";
    let partial = false;
    for (const key of ["dependencies", "optionalDependencies", "devDependencies"]) {
      const group = fields[key];
      if (!group || typeof group !== "object" || Array.isArray(group)) continue;
      for (const [name, engine] of drivers) {
        if (Object.hasOwn(group, name) && typeof (group as Record<string, unknown>)[name] === "string")
          dependencies.add(engine);
      }
    }
    for (const [path, data] of this.sources) {
      if (!path.startsWith(prefix)) continue;
      if (/(?:^|\/)(?:__tests__|tests?|fixtures|examples?|__mocks__)\//i.test(path.slice(prefix.length))) continue;
      if (!data) { partial = true; continue; }
      scanCode(data.toString("utf8"), imports, config, /\.prisma$/i.test(path));
    }
    const engines = new Set([...config, ...imports, ...dependencies]);
    const results: Finding[] = [];
    for (const engine of engines) {
      const configured = config.has(engine);
      const imported = imports.has(engine);
      const reason = configured ? "A database setting names " + engine + ". We haven’t tested a connection."
        : imported ? "Your code loads a tool for " + engine + ". We can’t confirm it’s used online."
        : "Your project lists a tool for " + engine + ". It might only be used for development.";
      const next = !configured && !imported ? "Check whether your live app needs " + engine + " before setting it up."
        : engine === "SQLite" ? "Check whether your host can keep the database file when the app restarts."
        : "Check whether you already have a " + engine + " database your online app can reach.";
      results.push({status: configured ? "Detected" : "Likely", value: engine, reason, next});
    }
    if (!engines.size || partial) results.push({
      status: "Unknown",
      reason: partial ? "Some files exceeded the reading limit. The database check is incomplete."
        : "We couldn’t identify a database in the files we checked.",
      next: "Check where your app saves information such as orders or user accounts.",
    });
    return results;
  }

  clear() {
    for (const data of this.sources.values()) data?.fill(0);
    this.sources.clear();
  }
}
