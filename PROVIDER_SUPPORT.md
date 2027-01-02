# Hosting and project support

The integration tests exercise provider contracts with simulated responses. A provider reporting an account name only confirms that a read request worked. No provider was used for a real release during this change.

## Connect inside Launchpad

1. Run the private loopback build. Choose **Connect Hosting Account**.
2. Choose a provider. Use its sign-in button when configured or enter a scoped credential in the provider form. Never paste credentials into chat.
3. Select **Find destinations**, choose an existing destination and select **Use this destination**. This selection expires after two minutes if left unfinished. The session lasts up to one hour. Review the selected account and service before publishing.
4. In **Deploy My App**, choose **Refresh destinations** to recheck an unchanged project without selecting the file again. Reopen the preview. A changed repository requires a new analysis.
5. Run simulation first. Use a dedicated test target. Publishing, changing settings, creating storage and requesting a public address have separate controls. Public addresses may expose an existing service immediately. Stay in simulation if charges are unacceptable.

| Provider | Connection | Eligible source | Limits |
| --- | --- | --- | --- |
| Vercel | Integration OAuth or the local Hobby token form | Reviewed source, including eligible corrected ZIPs | Existing project by name for a scoped connection, or eligible new project at release. No persistent SQLite path |
| Railway | Configured OAuth or account/workspace bearer token | Matching public GitHub service and checked commit | Choose a service listed in its Railway environment. Paste a dashboard project or service URL to narrow the results. A supplied environmentId restricts matches to that environment. Check access after selection |
| Render | API key and web service picker | Existing matching public GitHub Node service | Optional owner-based creation remains operator-only. No direct corrected ZIP |
| Netlify | Configured OAuth or personal access token | Static HTML or eligible prebuilt output | Replaces an existing site. Check generated assets. No server or runtime database |

Discovery is bounded to the first returned page and at most 100 Render or Netlify results or 200 Railway service instances. One active destination per provider per browser session. Disconnect clears the local session. Revoke the credential on the provider to invalidate it everywhere. Operator fallback may still appear when configured outside account mode.

## Runtime coverage

| Stack | Local checks and repair proposals | Hosting route to validate |
| --- | --- | --- |
| Node, Express, NestJS, JS and TS | Single-root manifest, dependency, command, entry, port and version rules. Syntax parsing limited to eligible JS entries | Vercel or matching Railway or Render service |
| React, Next.js, Vue, Angular, Vite, Svelte | Node rules, selected Next build fixes, static output detection | Eligible source on Vercel or prebuilt static output on Netlify |
| Flask, FastAPI | Conventional imports, requirements and Procfile, selected fixed host and port errors | Vercel for compatible stateless apps or matching Railway service |
| Django, Streamlit, Gradio | Dockerfile proposals for conventional layouts with declared dependencies | Railway with reviewed Dockerfile already in GitHub |
| Go, Rust, Spring Boot | Selected HTTP, locked Cargo and Maven layouts | Same Docker restriction |
| Single-file PHP, Ruby Rack | Limited Dockerfile proposals for standalone index.php or locked Puma setup | Same Docker restriction |
| Laravel, Rails, .NET, other Java/Python | Technology clues and guidance | Eligible existing Dockerfile only |
| Static HTML | Public asset packaging from index.html | Netlify |
| Mixed repositories | Select up to 16 eligible independent folders. Each selected snapshot is reanalysed as a ZIP | No cross-service orchestration, shared files outside the selected folder or automatic CORS editing |

Generated Dockerfiles are proposals. No image was built. Docker Compose and arbitrary language builds remain unsupported. Importing private GitHub code creates a browser-held ZIP snapshot. Approving a public release can expose its contents. There is no repository write or push-back path for local edits.

## Provider references

- [Railway tokens](https://docs.railway.com/integrations/api), [projects](https://docs.railway.com/integrations/api/manage-projects), [volumes](https://docs.railway.com/integrations/api/manage-volumes) and [domains](https://docs.railway.com/integrations/api/manage-domains)
- [Render web services](https://api-docs.render.com/reference/list-services)
- [Netlify API and OAuth](https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/)
- [Vercel REST API](https://vercel.com/docs/rest-api)
- [GitHub repository archives](https://docs.github.com/en/rest/repos/contents)

## Railway setup check for Flask and SQLite

Import the public GitHub repository after selecting its Railway service and environment. Open **Deploy My App**, select **Real hosting on Railway** and click **Check Railway setup**. This check only reads configuration. Creating a volume or public address is a separate action and may cost money.

For Flask projects that read DATABASE and use SQLite, Launchpad checks the repository root, a volume attached to the selected service in that environment, and a direct file path on the mount such as /data/app.db. It requires a Railway-generated public address. Custom domains alone, nested paths, sealed values that cannot be read and unresolved variable references may prevent verification. For detected keys it checks SECRET_KEY presence, COOKIE_SECURE set to 1, and FLASK_DEBUG absent or 0. These are conventions for the example Flask app. They do not prove that the app uses those settings or that data survives a restart.

The server repeats the checks before requesting deployment. On failure review the Railway settings and retry the check. Never change an existing database path without backing up and migrating the data first. Tests cover mocked API responses. Verification against an authorized Railway service is pending.
