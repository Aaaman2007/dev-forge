// Do not reflect credential-like strings even when they occur in metadata.
export function sensitiveLabel(text: string) {
  return /(?:gh[pousr]_|github_pat_|AKIA[A-Z0-9]{16}|AIza|(?:^|[/_-])sk[-_]|xox[baprs][-_]|(?:password|passwd|secret|token|api[-_]?key)\s*=)/i.test(text)
    || /[A-Za-z0-9]{36,}/.test(text);
}
