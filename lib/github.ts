import { UploadError } from "./zip";
import { repositoryId } from "./repository";

export async function githubArchive(id: string, signal: AbortSignal, commit?:string,token?:string) {
  if (repositoryId("https://github.com/" + id) !== id) throw new UploadError("repoLink");
  const options: RequestInit = {
    signal, redirect:"manual", cache:"no-store", credentials:"omit",
    headers:{"User-Agent":"Launchpad-Project-Check", "Accept-Encoding":"identity"},
  };
  function failed(status: number) {
    if (status === 404) return new UploadError("repoMissing", 404);
    if (status === 403 || status === 429) return new UploadError("repoLimit", 503);
    return new UploadError("repoUnavailable", 502);
  }
  try {
    const info = await fetch("https://api.github.com/repos/" + id + "/zipball" + (commit ? "/"+commit : ""), token?{...options,headers:{...options.headers,Authorization:"Bearer "+token}}:options);
    await info.body?.cancel();
    if (info.status !== 302) throw failed(info.status);
    const location = new URL(info.headers.get("location") ?? "");
    if (location.origin !== "https://codeload.github.com" || location.username || location.password ||
        !location.pathname.toLowerCase().startsWith("/" + id.toLowerCase() + "/"))
      throw failed(502);
    const archive = await fetch(location.href, options);
    if (archive.status === 200 && archive.body) return archive;
    await archive.body?.cancel();
    throw failed(archive.status);
  } catch (e) {
    throw e instanceof UploadError ? e : failed(502);
  }
}
