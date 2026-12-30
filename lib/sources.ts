import { MiB } from "./limits";

export function* tokens(text: string) {
  const token = /\s+|\/\/[^\n\r]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|`(?:\\[\s\S]|[^`\\])*`?|[\w$]+|./gy;
  for (const [part] of text.matchAll(token)) {
    if (/^\s/.test(part) || part.startsWith("//") || part.startsWith("/*")) continue;
    yield part;
  }
}

export function isExample(path: string) {
  return /(?:^|\/)\.env(?:\.[a-z0-9_-]+)*\.(?:example|sample|template)$/i.test(path);
}

export type Sources = { files: Map<string, Buffer | null> };

// Share one bounded copy between analyzers. The manifest can appear last.
export class SourceCollector {
  private sources = new Map<string, Buffer | null>();
  private remaining = 4 * MiB;

  begin(path: string, size: number) {
    if (!isExample(path) && (/(?:^|\/)\.env(?:\.|$)/i.test(path) || !/\.(?:[cm]?[jt]sx?|prisma)$/i.test(path) ||
        /\.(?:test|spec|min|d)\.[^.]+$/i.test(path))) return;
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

  select(root: string): Sources {
    const prefix = root === "." ? "" : root + "/";
    const files = new Map<string, Buffer | null>();
    for (const [path, data] of this.sources) {
      if (!path.startsWith(prefix)) continue;
      if (/(?:^|\/)(?:__tests__|tests?|fixtures|examples?|__mocks__)\//i.test(path.slice(prefix.length))) continue;
      files.set(path, data);
    }
    return { files };
  }

  clear() {
    for (const data of this.sources.values()) data?.fill(0);
    this.sources.clear();
  }
}
