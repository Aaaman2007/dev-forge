import type { ProjectResult } from "../../../lib/project";
import { uploadLimit } from "../../../lib/limits";
import { UploadError, validateZip } from "../../../lib/zip";

export const runtime = "nodejs";
let active = 0;

function reply(status: number, message: string, project?: ProjectResult) {
  return Response.json({ message, project }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/zip" || !request.body)
    return reply(415, "Choose a ZIP file.");
  const length = request.headers.get("content-length");
  const tooBig = "Choose a ZIP up to 20 MB.";
  if (length && Number(length) > uploadLimit) return reply(413, tooBig);
  if (active >= 2) return reply(503, "We’re busy. Try again in a moment.");

  active++;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
  const reader = request.body.getReader();
  const stop = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", stop, { once: true });
  let bytes: Buffer | undefined;
  try {
    // Enforce the cap even for chunked requests with no Content-Length.
    const capacity = length === null ? uploadLimit : Number(length);
    if (!Number.isSafeInteger(capacity) || capacity <= 0) throw new Error();
    bytes = Buffer.alloc(capacity);
    let used = 0;
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > capacity) throw new UploadError(tooBig, 413);
      bytes.set(value, used);
      used += value.length;
    }
    signal.throwIfAborted();
    if (length !== null && used !== capacity) throw new Error();
    const { files: count, project } = await validateZip(bytes.subarray(0, used), signal);
    return reply(200, `ZIP checked. We could read ${count} ${count === 1 ? "file" : "files"}.`, project);
  } catch (error) {
    if (signal.aborted) return reply(408, "The upload timed out. Try a smaller ZIP.");
    if (error instanceof UploadError) return reply(error.status, error.message);
    return reply(400, "We couldn’t read this ZIP. Make a fresh ZIP of your project and try again.");
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    bytes?.fill(0);
    active--;
  }
}
