import { uploadBudget } from "../../../lib/admission";
import { problems, type Problem } from "../../../lib/problems";
import type { ProjectResult } from "../../../lib/project";
import { uploadLimit } from "../../../lib/limits";
import { UploadError, validateZip } from "../../../lib/zip";

export const runtime = "nodejs";
let active = 0;
const admit = uploadBudget();

function reply(status: number, message: string, project?: ProjectResult, code?: Problem) {
  return Response.json({ message, project, code }, { status, headers: { "Cache-Control": "no-store" } });
}

function fail(status: number, code: Problem) {
  const response = reply(status, problems[code][0], undefined, code);
  if (status === 429) response.headers.set("Retry-After", "60");
  return response;
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "origin");
  if (request.headers.has("content-encoding") && request.headers.get("content-encoding") !== "identity")
    return fail(415, "type");
  if (request.headers.get("content-type") !== "application/zip" || !request.body)
    return fail(415, "type");
  const length = request.headers.get("content-length");
  if (length && Number(length) > uploadLimit) return fail(413, "size");
  if (active >= 2) return fail(503, "busy");

  if (request.signal.aborted) return fail(408, "timeout");
  if (request.body.locked || request.bodyUsed) return fail(400, "broken");
  if (!admit(performance.now())) return fail(429, "rate");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
  const reader = request.body.getReader();
  active++;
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
      if (used + value.length > capacity) throw new UploadError("size", 413);
      bytes.set(value, used);
      used += value.length;
    }
    signal.throwIfAborted();
    if (length !== null && used !== capacity) throw new Error();
    const { files: count, project } = await validateZip(bytes.subarray(0, used), signal);
    signal.throwIfAborted();
    return reply(200, `ZIP checked. We could read ${count} ${count === 1 ? "file" : "files"}.`, project);
  } catch (error) {
    if (signal.aborted) return fail(408, "timeout");
    if (error instanceof UploadError) return fail(error.status, error.code);
    return fail(400, "broken");
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    bytes?.fill(0);
    active--;
  }
}
