import { fromBufferPromise } from "yauzl";
import { ZipFile } from "yazl";
import { Readable } from "node:stream";
import { UploadError, validateZip } from "./zip";
import { uploadLimit } from "./limits";

// Only called with the same buffer that passed validateZip in this request.
// Repack entries in memory, preserving file bytes and ordinary permission bits.
export async function makeCopy(original: Buffer, edits: Map<string, Buffer>, signal: AbortSignal, folder?:string) {
  const zip = await fromBufferPromise(original, {lazyEntries:true, strictFileNames:true, autoClose:false});
  const out = new ZipFile();
  const stream = out.outputStream as Readable;
  const result = Buffer.alloc(uploadLimit);
  const added = new Set<string>();
  let used = 0;
  out.on("error", () => stream.destroy(new Error("Archive creation failed")));
  const stop = () => stream.destroy(new Error("Stopped"));
  signal.addEventListener("abort", stop, {once:true});
  try {
    const entries = [];
    for await (const entry of zip.eachEntry()) entries.push(entry);
    signal.throwIfAborted();
    for (const entry of entries) {
      if(folder&&!entry.fileName.startsWith(folder+"/"))continue;
      const path = folder?entry.fileName.slice(folder.length+1):entry.fileName;
      if(!path)continue;
      const mode = (entry.externalFileAttributes >>> 16) & 0o777;
      const options = {mode: 0o100000 | (mode || 0o644)};
      if (path.endsWith("/")) out.addEmptyDirectory(path);
      else if (edits.has(path)) {
        out.addBuffer(edits.get(path)!, path, options);
        added.add(path);
      } else {
        out.addReadStreamLazy(path, {...options, size:entry.uncompressedSize}, cb => {
          if (stream.destroyed || signal.aborted) return cb(new Error("Stopped"), Readable.from([]));
          zip.openReadStreamPromise(entry).then(input => {
            input.on("error", stop);
            cb(null, input);
          }, () => cb(new Error("Cannot read entry"), Readable.from([])));
        });
      }
    }
    for (const [path, data] of edits) if (!added.has(path)) out.addBuffer(data, path);
    out.end();
    for await (const chunk of stream) {
      if (used + chunk.length > uploadLimit) throw new UploadError("size",413);
      result.set(chunk,used);
      used += chunk.length;
    }
    const copy = result.subarray(0, used);
    const checked = await validateZip(copy, signal);
    if (checked.project.status !== "found") throw new UploadError("changed",409);
    return { bytes: new Uint8Array(copy), remaining: checked.project.issues?.length ?? 0 };
  } finally {
    signal.removeEventListener("abort", stop);
    stream.destroy();
    zip.close();
    result.fill(0);
  }
}
