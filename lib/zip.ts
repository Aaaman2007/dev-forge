import { ProjectDetector } from "./project";
import { crc32 } from "node:zlib";
import { fromBufferPromise } from "yauzl";
import { MiB } from "./limits";

export class UploadError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function checkName(name: string) {
  const parts = name.replace(/\/$/, "").split("/");
  if (name.length > 1024 || /[\\:\x00-\x1f\x7f]/.test(name) ||
      parts.some(p => !p || p === "." || p === ".." || /[. ]$/.test(p))) {
    throw new UploadError("This ZIP contains an unsafe path. Make a new ZIP from your project folder.");
  }
}

// No extraction, code execution, nested archive processing or content logging.
export async function validateZip(bytes: Buffer, signal: AbortSignal) {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error();
  const zip = await fromBufferPromise(bytes, {
    lazyEntries: true, strictFileNames: true, validateEntrySizes: true,
  });
  const project = new ProjectDetector();
  const names = new Set<string>();
  let files = 0, total = 0, actual = 0;
  try {
    if (zip.entryCount > 2000) throw new UploadError("Too many items. Remove node_modules and build folders, then zip again.", 413);
    for await (const entry of zip.eachEntry()) {
      signal.throwIfAborted();
      checkName(entry.fileName);
      checkName(entry.fileNameRaw.toString("latin1"));
      const directory = entry.fileName.endsWith("/");
      const key = entry.fileName.normalize().replace(/\/$/, "").toLowerCase();
      if (names.has(key)) throw new UploadError("Two items share a name. Rename one and make a new ZIP.");
      names.add(key);
      const kind = (entry.externalFileAttributes >>> 16) & 0xf000;
      if ((kind && kind !== (directory ? 0x4000 : 0x8000)) || (entry.externalFileAttributes & 0x400)) {
        throw new UploadError("Remove links and special files, then make a new ZIP.");
      }
      if (entry.isEncrypted()) throw new UploadError("Choose a ZIP without a password.");
      if (![0, 8].includes(entry.compressionMethod)) throw new Error();
      total += entry.uncompressedSize;
      if (entry.uncompressedSize > 10 * MiB || total > 100 * MiB) {
        throw new UploadError("Keep each file under 10 MB and the unpacked folder under 100 MB.", 413);
      }
      const header = await zip.readLocalFileHeaderPromise(entry);
      if (!header.fileName.equals(entry.fileNameRaw) ||
          header.compressionMethod !== entry.compressionMethod ||
          header.generalPurposeBitFlag !== entry.generalPurposeBitFlag ||
          (directory && entry.uncompressedSize)) throw new Error();
      const collect = directory ? undefined : project.begin(entry.fileName, entry.uncompressedSize);
      const stream = await zip.openReadStreamPromise(entry);
      let size = 0, checksum = 0;
      for await (const chunk of stream) {
        signal.throwIfAborted();
        size += chunk.length;
        actual += chunk.length;
        if (size > entry.uncompressedSize || actual > 100 * MiB) throw new Error();
        collect?.(chunk);
        checksum = crc32(chunk, checksum);
      }
      if (size !== entry.uncompressedSize || checksum !== entry.crc32) throw new Error();
      if (!directory) files++;
    }
    if (!files) throw new UploadError("Choose a ZIP containing your project files.");
    return { files, project: project.result() };
  } finally {
    project.clear();
    zip.close();
  }
}
