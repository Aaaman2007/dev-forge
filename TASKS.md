# Launchpad integration and release gates

**Local preview. Public release blocked.** The local workflow can import, analyse, prepare a reviewed copy, recheck and package it. No public release or paid operation was authorized or performed here. Provider support below describes implemented paths. No end-to-end live deployment was verified in this change.

Audited main at 2427fca, phase-25-multi-language at 235d290 and phase-26-python at 0b59652. The integration branch starts at Phase 26 and includes the previously local simulation changes.

## Development branch progress

Base commit d18eec0 on integration/launchpad-workflow. Status applies to development/launchpad-hosting.

| Phase | Status | Remaining release gate |
| --- | --- | --- |
| 27 | Implemented and awaiting live verification | Destination discovery and connection forms tested with fixtures. OAuth client registration, live permissions, pagination and multi-account switching remain |
| 28 | Partial | Private snapshots, direct deployment guards, Railway address requests. No automatic Git push-back or verified live release |
| 29 | Partial | More driver clues, SQLite gates and selected provider settings. Managed DB creation, migration and restore testing pending |
| 30 | Blocked for execution | Static repairs, approved copies and optional AI ranking only. Isolated runner and autonomous build-repair loop unavailable |
| 31 | Partial | Additional templates and folder selection. Full-stack orchestration, Compose and compiler checks pending |
| 32 | Partial | Local workspace, fresh linked login reset, reopening projects and resuming polling. Email verification, public isolation and durable workers pending |
| 33 | Partial | Capability-based suggestions. Unknown costs stay unknown. No price or usage optimizer |
| 34 | Partial | Local status context, chat shortcuts and controlled repair prompts. No general tool-using autonomous agent |
| 35 | Partial | URL, configured API, asset and mobile checks. Live app-specific tests and automated recovery pending |
| 36 | Partial | Practice mode separated, mobile connection and refresh flows. Full dashboard redesign and accessibility audit pending |
| 37 | Local tests completed | External authentication, provider mutations and live acceptance blocked by credentials and approval |

## Feature status

| Area | Available in this branch | Remaining work or gate |
| --- | --- | --- |
| 1. Project support | ZIP, public and authorized private GitHub snapshots, Linguist clues and single folder selection | Coordinate frontend and backend deployments |
| 2. Analysis | Common missing files, imports, dependencies, settings, Node version, startup, build, port, secrets, storage and deployment checks. Acorn parses small explicit plain JS start files without a build step | Incomplete for generated code, dynamic imports, non-JS syntax and custom layouts |
| 3. Repairs | Rule-based proposals, optional AI ranking, select all or individual fixes, preview, approve, new ZIP, recheck, undo, download | No general AI source rewriting or build-driven repair loop. Recheck proves static findings only |
| 4. Isolation | Execution disabled. Static analysis and packaging only | Provision and independently test a disposable restricted runner before enabling installs or startup |
| 5. Hosting | Four scoped provider paths below, account connection and approval UI | Live authentication and mutation tests pending. Only selected creation paths, including separately approved Railway public address requests |
| 6. Recommendations | Project shape, backend, storage and configured targets, selected usage and billing fields | No guaranteed cost, available credits, verified free selection or automatic capacity sizing |
| 7. Database | SQLite, PostgreSQL, MySQL, Redis and MongoDB clues. Separate Railway /data volume request with approval on eligible targets | No automatic managed DB provisioning, migrations, backups, data durability proof or direct DB probes |
| 8. Private settings | Masked fields, restricted key names, optional random secrets, separate Vercel and Railway approval | No automatic third-party credential acquisition. Railway reads before upsert, so avoid simultaneous dashboard edits |
| 9. Progress | Provider polling, elapsed time, categorized log signals, history and provider-specific controls | Unreported stages stay unknown. No raw log stream or cross-provider version guarantees |
| 10. Recovery | Failure categories, explanations, suggested fixes and user-led retries | No unattended redeploys or automatic recovery from arbitrary failures |
| 11. Verification | URL checks, configured expected content, route and browser assertions, copy/open/QR controls | No live verification in this PR. Test data persistence, login and important app flows separately |
| 12. Accounts | Optional local SQLite accounts, linked GitHub and Google login, owner-scoped activity and release records, logout, unlink and deletion | Social exchanges tested with mocks. Recovery via fresh linked sign-in. No hosted identity service, saved source or durable worker. Polling stops on restart, session loss or timeout. Recheck from Activity after reconnecting |
| 13. Chat | English, Hindi, Hinglish, project context, upload, repair review and hosting preview. Optional AI gets limited labels | No autonomous publishing or unrestricted agent tools |
| 14. Interface | Mobile layout, light/dark toggle, clear simulation report, progress, approval and account screens | Accessibility and larger device matrix pending |
| 15. Modes | Simulation validates and packages files. Live actions require a configured destination and approvals | No live success inferred from simulation |
| 16. Security | Loopback restriction, bounded archives, rate limits, in-memory cleanup, best-effort credential blocking, hashed local sessions and activity history | No public multi-tenant certification, encrypted long-term provider vault, distributed throttling, immutable audit or crash-proof queue |
| 17. Tests | See verification below | Authenticated provider smoke tests and sandbox tests pending |
| 18. Delivery | Separate integration branch and review PR, original branches retained | No merge or release |
| 19. Acceptance | Local paths exercised | Open until an approved real deployment and its app-specific checks pass |

## Project and provider compatibility

See [provider support](PROVIDER_SUPPORT.md) for the expanded compatibility matrix and [release instructions](DEPLOYMENT.md) for setup.

| Project | Analysis and repair | Eligible hosting path |
| --- | --- | --- |
| Node.js, JavaScript, TypeScript | Single app. Selected manifest, import, port, start and build issues | Vercel reviewed files, Railway or Render original supported GitHub source |
| React, Next.js, Vue, Angular | Node rules when a single manifest exists. Some Next.js configuration checks. No local compilation | Eligible Vercel source or Netlify prebuilt static output. Server-side routes require a server-capable target |
| Python Flask or FastAPI | Conventional entry, dependency list and Procfile fixes | Eligible Vercel copies without SQLite. Railway original GitHub source with required storage and settings |
| Django, Streamlit | Template for config/wsgi.py plus Gunicorn or streamlit_app.py and requirements.txt | Download and simulation for proposed Docker files. Railway requires an existing reviewed Dockerfile in source |
| Java Spring Boot, Go, Rust | Docker templates for conventional Maven, Go HTTP and locked Cargo layouts | Same Docker restrictions. No language-specific compiler test |
| PHP, Laravel, Ruby, Rails, .NET, other Java and Python | Clues and guidance. No dedicated repair engine | Only eligible existing single-root Docker projects can use the container path |
| Static HTML | Root index.html and allowlisted assets only. Check for omitted assets such as JSON | Netlify existing site replacement |
| Docker | Selected single-root projects with FROM and a startup instruction | Matching existing Railway GitHub service only. Dockerfile contents require human review |
| Multiple services or unknown layouts | Select eligible independent folders or review guidance | No coordinated deployment. Check individual app folders separately |

A generated Dockerfile is a proposal. Review base images, ports, dependencies, permissions and storage before use. An original GitHub deployment uses the repository contents. It cannot include unsaved local edits. A provider may run build scripts with access to project secrets. Only approve trusted reviewed code and a suitable isolated destination.

## Private setup and credentials

Use Node 24. No credentials are needed for ZIP analysis or simulation. Keep secrets in a private, ignored .env.local or a private process environment. Never commit keys, include them in samples or send them to chat.

- Local workspaces are opt-in with LAUNCHPAD_ACCOUNTS=1. Set LAUNCHPAD_DATA_DIR to a private directory outside the repository or use ~/.launchpad. Restrict access to the OS user. Session cookies last eight hours. Account deletion removes local records only.
- Optional social login requires LAUNCHPAD_LOGIN_ORIGIN=http://127.0.0.1:3000 and LAUNCHPAD_GITHUB_ID plus LAUNCHPAD_GITHUB_SECRET or LAUNCHPAD_GOOGLE_ID plus LAUNCHPAD_GOOGLE_SECRET. Register the exact callback http://127.0.0.1:3000/api/workspace/social with each provider. Create a local account first, open Activity and link the identity. Sign out to test. Unlink there. Provider authorization for deployment is separate.
- Vercel uses a dedicated token and team in Connect Hosting Account or VERCEL_CLIENT_ID, VERCEL_CLIENT_SECRET, VERCEL_INTEGRATION_SLUG and VERCEL_REDIRECT_URI. Select an existing project for production settings. For operator-only mode see README.
- Railway can discover services from a token or configured OAuth. The optional operator fallback needs RAILWAY_SERVICE_ID and RAILWAY_ENVIRONMENT_ID for the existing destination, plus RAILWAY_CLIENT_ID, RAILWAY_CLIENT_SECRET and RAILWAY_REDIRECT_URI or operator credentials in README. Review database paths and volume costs first.
- Render and Netlify also offer local token forms. Optional operator integrations use LAUNCHPAD_RENDER=1 with RENDER_API_KEY and RENDER_SERVICE_ID or RENDER_OWNER_ID, or LAUNCHPAD_NETLIFY=1 with NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID. Shared operator provider tokens are disabled in account mode.
- Optional AI requires LAUNCHPAD_AI=1 and OPENAI_API_KEY. Charges may apply. Leave disabled for local tests.

## Verification and production-build instructions

Run from a clean checkout on a private computer with Chromium installed. Replace the Chromium path with your executable. The integration test reads the public todo-app GitHub repository and requires network access. It starts temporary loopback servers. Use a clean test environment without provider keys.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm audit --omit=dev
export CHROMIUM_PATH=/usr/bin/chromium
npm run test:browser
node scripts/test-integration.mjs
npm start -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000 and import https://github.com/Aaaman2007/todo-app. Inspect Flask and SQLite, open Deploy My App and run simulation. Expect a package count and no live URL. To try repairs, use the short Flask example in README.

**Public production is blocked.** Keep the production build on loopback. Do not tunnel it or disable the origin checks. Before exposing a hosted service, implement HTTPS-only sessions and trusted origin handling, strong tenant isolation for credentials and jobs, encrypted secret management, a recovery queue, abuse controls, security review and access-controlled audit logs. Leave uploaded code execution disabled until a hardened isolated worker passes tests.

For a real application test, confirm the provider account, exact destination, permission to publish, billing limits and approved cost first. If zero charges cannot be established, stop. Use an expendable reviewed project. Set private values on the correct target, back up any existing data, and confirm persistent storage if needed. Review the exact files or commit. Approve each resource and release separately. Check provider history before retrying any uncertain request. Verify expected pages, API responses and approved user journeys before declaring success.

### Results from the integration checkout

- 281 tests passed across 24 Vitest files. Provider and social identity exchanges use test doubles.
- TypeScript and the Next.js production build passed. The production dependency audit reported zero known vulnerabilities at test time.
- The Chromium browser fixture passed, including a negative API check.
- Mobile Chromium imported Aaaman2007/todo-app over the network and checked all three languages, SQLite guidance, layout and simulation. A separate broken Flask ZIP passed approval, recheck, downloaded ZIP contents, simulation and undo.
- The hosting picker tests use mocked APIs. A separate Chromium session used a temporary SQLite directory, two accounts, dark mode, chat to hosting preview, static packaging and activity isolation.
- No real provider mutation, cloud login, database migration, uploaded code execution or paid AI call was part of these tests.
