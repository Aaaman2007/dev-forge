# Security boundaries

Run only on a private computer bound to 127.0.0.1. Do not expose through a proxy or a tunnel. Local accounts are optional. Browser cookies on localhost are not isolated by port. Keep other local servers trusted.

## Files and credentials

- Static ZIP inspection enforces compressed and expanded byte, entry, path and file-type limits. Temporary server buffers are cleared or released. A selected file, approved copy or private snapshot may remain in browser memory until you leave or reset the review. Downloads are yours to delete.
- Use short-lived read-only GitHub contents access for a single repository. The token is sent to the GitHub API only. The archive redirect uses a separate request to codeload.github.com. The local server handles both requests.
- Never include secrets or personal records in uploads. Detection is heuristic. Review the complete copy before sharing or publishing. Rotate exposed secrets at the issuer.
- Provider session credentials stay in server memory. Local SQLite stores salted password proofs, hashed session and identity references, activity and release metadata. Protect the OS account, its private directory and backups. No persistent encrypted provider credential vault is implemented.
- The optional AI receives constrained categories. Never send credentials to chat. Hosting providers may execute build scripts with destination secrets. Use only trusted projects on isolated targets.
- Link social identities only from your own signed-in session. A linked sign-in permits a local password reset for five minutes. Reset signs out all local sessions. Account deletion does not delete remote resources or revoke remote API keys.

## Execution and release

Launchpad does not execute uploaded projects. No secure disposable runner was available. The browser checker is a separate optional sandboxed Chromium process for one explicitly trusted HTTPS origin. Never point it at untrusted uploads. Only configure safe read-only journeys. A browser context does not provide complete network or process isolation.

Direct publish requests are guarded for one minute per process, destination, session and snapshot. This cannot prevent duplicates after a restart or credential change. Check provider history after a timeout before retrying. Railway settings use read-before-write and cannot exclude concurrent external edits. Do not modify the same target concurrently.

Public release still requires trusted HTTPS routing, strong account recovery and verification, abuse controls, independent tenant and security review, encrypted credential storage, durable idempotency and audit logs, recoverable workers and backup restore tests. Report vulnerabilities privately to the maintainer with redacted reproduction steps.
