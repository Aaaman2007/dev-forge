import {exposed,sensitiveLabel} from "./privacy";
import type { Approval } from "./repairs";
import { problems, type Problem } from "./problems";
import { ProjectDetector } from "./project";
import { crc32 } from "node:zlib";
import { fromBufferPromise } from "yauzl";
import { MiB } from "./limits";

export class UploadError extends Error {
  constructor(readonly code: Problem, readonly status = 400) { super(problems[code][0]); }
}

function checkName(name: string) {
  const parts = name.replace(/\/$/, "").split("/");
  if (name.length > 1024 || parts.length > 64 ||
      /[\u202a-\u202e\u2066-\u2069]/.test(name) ||
      parts.some(p => /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)) || /[\\:\x00-\x1f\x7f]/.test(name) ||
      parts.some(p => !p || p === "." || p === ".." || /[. ]$/.test(p))) {
    throw new UploadError("path");
  }
}

// No extraction, code execution, nested archive processing or content logging.
export async function validateZip(bytes: Buffer, signal: AbortSignal, approval?: Approval) {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error();
  const zip = await fromBufferPromise(bytes, {
    lazyEntries: true, strictFileNames: true, validateEntrySizes: true,
  });
  const project = new ProjectDetector();
  const names = new Set<string>();
  const filePaths = new Set<string>();
  const parents = new Set<string>();
  const folders=new Set<string>();
  let sensitive=false;
  let files = 0, total = 0, actual = 0;
  try {
    if (zip.entryCount > 2000) throw new UploadError("count", 413);
    for await (const entry of zip.eachEntry()) {
      signal.throwIfAborted();
      checkName(entry.fileName);
      checkName(entry.fileNameRaw.toString("latin1"));
      const directory = entry.fileName.endsWith("/");
      const key = entry.fileName.normalize().replace(/\/$/, "").toLowerCase();
      if (names.has(key)) throw new UploadError("duplicate");
      names.add(key);
      // A file cannot also be a directory, regardless of archive entry order.
      for (let slash = key.indexOf("/"); slash !== -1; slash = key.indexOf("/", slash + 1)) {
        const parent = key.slice(0, slash);
        if (filePaths.has(parent)) throw new UploadError("duplicate");
        parents.add(parent);
      }
      if (!directory) {
        if (parents.has(key)) throw new UploadError("duplicate");
        filePaths.add(key);
        const folder=entry.fileName.split("/").slice(0,-1).join("/");
        if(/\/(?:package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|pom\.xml|Dockerfile|app\.py|main\.py|index\.html)$/.test(entry.fileName)
          && /^[a-zA-Z0-9_-][a-zA-Z0-9._/-]{0,127}$/.test(folder)&&!sensitiveLabel(folder)&&!/(^|\/)(?:node_modules|vendor|tests?|\.[^/]*|__MACOSX)(\/|$)/i.test(folder))folders.add(folder);
      }
      const kind = (entry.externalFileAttributes >>> 16) & 0xf000;
      if ((kind && kind !== (directory ? 0x4000 : 0x8000)) || (entry.externalFileAttributes & 0x400)) {
        throw new UploadError("links");
      }
      if (entry.isEncrypted()) throw new UploadError("password");
      if (![0, 8].includes(entry.compressionMethod)) throw new Error();
      total += entry.uncompressedSize;
      if (entry.uncompressedSize > 10 * MiB || total > 100 * MiB) {
        throw new UploadError("large", 413);
      }
      if (!Number.isSafeInteger(entry.compressedSize) || entry.compressedSize > bytes.length ||
          !Number.isSafeInteger(entry.relativeOffsetOfLocalHeader) ||
          entry.relativeOffsetOfLocalHeader >= bytes.length) throw new Error();
      const header = await zip.readLocalFileHeaderPromise(entry);
      if (!header.fileName.equals(entry.fileNameRaw) ||
          header.compressionMethod !== entry.compressionMethod ||
          header.generalPurposeBitFlag !== entry.generalPurposeBitFlag ||
          (directory && entry.uncompressedSize)) throw new Error();
      const collect = directory ? undefined : project.begin(entry.fileName, entry.uncompressedSize);
      const stream = await zip.openReadStreamPromise(entry);
      let tail="";
      const textFile=/\.(?:[cm]?[jt]sx?|py|rs|go|php|java|cs|rb|json|html?|sh|ya?ml|ini|toml|txt|pem|key|env|sql|xml|properties)$|(?:^|\/)Dockerfile$/i.test(key);
      let size = 0, checksum = 0;
      for await (const chunk of stream) {
        signal.throwIfAborted();
        size += chunk.length;
        actual += chunk.length;
        if (size > entry.uncompressedSize || actual > 100 * MiB) throw new Error();
        if(!sensitive && textFile){
          const text=tail+chunk.toString("latin1");
          sensitive=exposed(text);
          tail=text.slice(-320);
        }
        collect?.(chunk);
        checksum = crc32(chunk, checksum);
      }
      if (size !== entry.uncompressedSize || checksum !== entry.crc32) throw new Error();
      if (!directory) files++;
    }
    if (!files) throw new UploadError("empty");
    signal.throwIfAborted();
    const result=project.result(approval);
    if(!sensitive&&result.profile?.mixed){
      const candidates=[...folders].filter(dir=>![...folders].some(child=>child.startsWith(dir+"/")&&!child.startsWith(dir+"/public/")&&!child.startsWith(dir+"/templates/")));
      const apps=candidates.filter(dir=>!/(^|\/)(?:public|templates|dist|build|out|static)$/i.test(dir)).sort();
      if(apps.length)result.folders=apps.slice(0,16);
    }
    if(sensitive){
      result.sensitive=true;
      result.fixes=[];
      result.issues=[{code:"publicSecret",priority:"fix"}];
    }
    return {files,project:result};
  } finally {
    project.clear();
    zip.close();
  }
}
