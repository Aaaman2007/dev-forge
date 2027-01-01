// Do not reflect credential-like strings even when they occur in metadata.
export function sensitiveLabel(text: string) {
  return /(?:gh[pousr]_|github_pat_|AKIA[A-Z0-9]{16}|AIza|(?:^|[/_-])sk[-_]|xox[baprs][-_]|(?:password|passwd|secret|token|api[-_]?key)\s*=)/i.test(text)
    || /[A-Za-z0-9]{36,}/.test(text);
}

// Best-effort high-confidence signatures only. The caller keeps a small overlap
// so a token split between adjacent decompression chunks is still detected.
export function exposed(text:string){
  return /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[0-9A-Z]{16}|sk-(?:proj-)?[a-zA-Z0-9_-]{32,})|(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s:/]{1,80}:[^\s@]{4,160}@|\b(?:password|api[_-]?key|secret[_-]?key)\s{0,12}[:=]\s{0,12}["'][a-zA-Z0-9+_./=-]{16,}["']/i.test(text);
}
