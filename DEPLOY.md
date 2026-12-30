# Run Launchpad on Render

This publishes the ZIP checker itself. Uploaded apps stay unexecuted. No database, API key, permanent disk or AI service is required.

## 1. Test the exact revision locally

Use Node.js 24 with npm. From a fresh copy of the repository on Ubuntu, run

```bash
npm ci --include=dev
npm run typecheck
npm test
npm audit
npm run build
npm run demo:environment
npm start -- --hostname 127.0.0.1 --port 3000
```

Open http://127.0.0.1:3000 and upload demo-environment.zip. Look for a nine-step checklist. Stop the server with Ctrl+C.

## 2. Publish the checker

1. Sign in to the [Render dashboard](https://dashboard.render.com/). Choose **New → Blueprint** and connect GitHub. Grant access to **Aaaman2007/dev-forge** only.
2. Select the repository, branch **main** and file **render.yaml** at the repository root. Give the Blueprint a name. If the service name is taken, choose a unique service name in the file before proceeding.
3. Review the proposed resources and billing on Render. The file requests one web service on the free plan. If that plan is unavailable or the estimate is unexpected, stop before confirming.
4. Apply the Blueprint when ready to publish. Wait for the build and health check to finish. Open the HTTPS URL Render assigns to the service.
5. This configuration disables automatic service deploys. For future code changes, review the revision and use the service’s manual deploy control. Review Blueprint sync settings separately before changing infrastructure.

### Manual alternative

If you prefer the dashboard, create a **Web Service** from the repository instead of a Blueprint. Use the following settings. Create only one service.

| Setting | Value |
| --- | --- |
| Branch | main |
| Root directory | Leave blank |
| Runtime | Node, version 24 from .nvmrc |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start -- --hostname 0.0.0.0 --port $PORT` |
| Health check | `/` |
| Auto-deploy | Off |
| Environment variable | `NEXT_TELEMETRY_DISABLED=1` |

## 3. Verify the hosted service

- Test with the synthetic demo ZIP first. Switch languages and confirm your ticks remain selected. A page refresh clears them.
- Try a plain text file renamed to bad.zip. Expect a short error and no file contents in the response or service logs.
- If uploads fail, check the build logs for Node 24, the port binding and the host’s request size and timeout limits. A passing homepage check alone does not verify uploads.
- Before inviting users, verify that the host and any proxy have appropriate request size, buffering, logging and retention settings. Keep request bodies out of logs. Add per-client rate limiting at the edge for a public audience. The built-in limit is shared by all users in one process and resets on restart.
- If anything fails, suspend the service or roll back to a previously verified deploy. Never use a real password or API key in a test upload.

## Limits and privacy

Keep uploads at or below 20 MiB, 2,000 entries, 10 MiB per expanded file, 100 MiB total expanded and 64 path components. A process accepts at most two simultaneous checks and 90 upload starts in a rolling minute. The 30-second cancellation timer is cooperative. Slow requests and synchronous processing also depend on the hosting environment.

The application processes uploads in memory, clears its owned input and analysis buffers on exit, and never writes ZIPs to disk. Temporary JavaScript strings are garbage collected. Runtime, browser and hosting-provider memory and logging remain outside the buffer-clearing guarantee. The app reads selected files without executing project code. Results can include folder names, version information and setting names. Remove secrets from file names and contents before uploading. Static analysis can miss dynamic settings or suggest unused packages. These checks are not a malware scan or an independent security certification.

[Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Blueprint reference](https://render.com/docs/blueprint-spec) · [Node versions](https://render.com/docs/node-version) · [Web service ports](https://render.com/docs/web-services#port-binding)
