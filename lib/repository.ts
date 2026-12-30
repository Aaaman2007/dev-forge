// Only a public repository homepage. Never forward user-supplied URLs or tokens.
export function repositoryId(link: string) {
  const match = /^https:\/\/github\.com\/([a-z\d][a-z\d-]{0,38})\/([a-z\d._-]{1,104})\/?$/i.exec(link.trim());
  if (!match) return;
  const name = match[2].replace(/\.git$/i, "");
  if (!name || name.length > 100 || /^\.+$/.test(name)) return;
  return match[1] + "/" + name;
}

export function archiveRequest(input: File | string, headers: Record<string,string> = {}): RequestInit {
  return typeof input === "string"
    ? {method:"POST", headers:{...headers, "x-launchpad-github":input}}
    : {method:"POST", body:input, headers:{...headers, "content-type":"application/zip"}};
}
