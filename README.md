# Launchpad · Upload, repair and deploy

**Private local preview** · [Feature status, supported projects, account setup, tests and release gates](TASKS.md)

Start with Node 24 and run `npm ci` then `npm run dev -- --webpack --hostname 127.0.0.1`. Open [Launchpad](http://127.0.0.1:3000). Use **Try a local demo** for a credential-free test. Leave real hosting off. Keep this server private.

Simulation reports actual archive checks and file counts. Provider actions have separate approvals. Review and download a corrected copy or use **Undo all edits** to return to the original. Use **Project chat** to get help and open the hosting preview. Optional local accounts save activity, without storing uploaded source.

## Hosting and private repositories

See [provider setup](PROVIDER_SUPPORT.md), [testing and release instructions](DEPLOYMENT.md), [security boundaries](SECURITY.md) and [changes](CHANGELOG.md).

Open **Connect Hosting Account**, choose Railway, Render or Netlify, use a scoped credential, then select **Find destinations**. Choose an existing target and **Use this destination**. For Vercel use the Hobby form or configured sign-in. In your deployment preview choose **Refresh destinations**. This rechecks the same source and clears previous approvals. Review the refreshed preview before continuing.

For private GitHub imports open **Import a private repository** and use a short-lived read token limited to that repository. The ZIP snapshot is held by your browser for review. No commit is pushed. For mixed repositories select a single folder when offered. Check shared files separately.

## Python repair and deployment

1. Run locally with Node 24 using the instructions below. Choose **GitHub**, paste https://github.com/Aaaman2007/todo-app and check it. With its current Flask factory and production Procfile, expect SQLite guidance and **Deploy My App**.
2. To test repairs, upload a ZIP with a single app.py containing the example below. Open **Fix Errors & Add Missing Files**, review both additions and select **Approve & Recheck Copy**. Download the corrected ZIP. The original stays unchanged.
3. Click **Deploy My App** and **Run simulation**. This only validates and packages files. No code runs, no hosting resource is created and no URL is returned.

```python
from flask import Flask
app = Flask(__name__)

@app.get("/")
def home():
    return "Hello"
```

The scanner looks for one top-level app in app.py, main.py, index.py or server.py, including simple Flask factory assignments. It checks common imports against a simple requirements.txt and proposes missing libraries without guessing versions. Review versions and dependencies before publishing. A separate requirements-dev.txt is ignored for production installs. A missing Procfile or recognized development command can be replaced with a Gunicorn or Uvicorn command on the hosting port. Other start commands may require manual review. Complex or ambiguous projects may receive guidance only. See TASKS.md for supported Docker, Django and Streamlit layouts.

**Real hosting is optional and requires separate explicit approval.** For eligible projects without detected SQLite, the Vercel integration can send the reviewed files, including an approved copy. If private settings are detected, configure an existing project and verify settings privately first. Vercel uses its own entry detection. For Railway, use the original public GitHub project with an existing matching service and environment. Railway publishes the checked commit, never a local ZIP. Real releases use the existing status polling and public URL checks. Hosting may incur charges.

**SQLite** requires a persistent volume mounted on the existing Railway service and the app configured to write the database there. For the example project, check DATABASE and SECRET_KEY privately. Launchpad requires user confirmation of storage and private settings and cannot inspect the volume or guarantee persistence. A repaired SQLite ZIP supports simulation and download only. ZIP packaging excludes common database files, private settings, virtual environments and caches. Review your code for embedded secrets before publishing.

## Check a project in another language

Run locally using the instructions below. Choose **GitHub** and paste the public repository homepage or upload a ZIP. For example, try [todo-app](https://github.com/Aaaman2007/todo-app). Its Python, Flask and SQLite clues should produce a storage warning. A Python project does not need a Node.js manifest.

- **Identification** uses the Linguist language catalog. Tests exercise at least one filename, extension or interpreter clue per programming language with matching data (586 entries in the locked version). Shared extensions can produce several candidates marked with a question mark. There is no guarantee of unique recognition. Console transcripts without identifying clues are excluded.
- **Analysis** includes common framework names, build files, database and private setting hints, and hosting requirements in English, Hindi and Hinglish. Python checks cover Flask, Django, FastAPI and Streamlit imports and common dependency files. Other examples include Spring Boot, Rails, Laravel, ASP.NET Core, Go, Rust, Flutter, static websites and Docker. Multiple stacks may need separate app folders.
- **Support limits** are shown on the results page. Supported Node.js and selected Flask and FastAPI projects proceed to the existing repair and deployment flow. Selected static and container projects can also proceed. See TASKS.md for template and provider restrictions. The scanner cannot confirm that a dependency is installed, a service is reachable or a site will run.
- **Privacy** — The additional scanner examines selected files in memory, up to 128 KiB per source or manifest and 2 MiB total, plus existing Node checks. It reports fixed labels, never runs uploaded code and clears its buffers after inspection. Avoid uploading secrets. An unrecognized project gets general guidance.

Run `npm test` for the language matrix and archive, chat, and deployment regression tests.

## Check an existing live link

Run `npm ci` then `npm run dev -- --webpack --hostname 127.0.0.1` with Node 24 and open [Launchpad](http://127.0.0.1:3000). Select **Live link**.

- After connecting Vercel, choose **Recent Vercel deployments** to see up to ten releases within the connected scope. Select one to recheck its status and test its public homepage. **Refresh deployments** reloads the list. No deployment is created.
- **Check live café demo** reads the public Campus café homepage and checks for its menu heading. No token is needed. This is a real network check, separate from the offline simulation.
- For another Vercel site, connect your account, enter its vercel.app homepage and choose **Check live link**. Launchpad checks the deployment status and alias with Vercel first. Any configured project restriction applies.
- A successful check shows the homepage response time and provides **Open Website**, **Copy Link** and **QR Code**. Editing the input clears the prior result.

Checks are read-only and do not publish. The public homepage request sends no credentials and follows no redirects. A successful response does not verify all app functionality. Public traffic may consume hosting quotas. Custom domains, subpaths, query strings and protected URLs are unsupported.

## Connect your Vercel Hobby team locally

With Node 24 installed, run `npm ci` and `npm run dev -- --webpack --hostname 127.0.0.1`. Open [Launchpad](http://127.0.0.1:3000). Keep this server private and never expose it through a tunnel. The ChatGPT plugin cannot sign your local server in.

1. Click **Connect Hosting Account** and expand **Connect Vercel Hobby**. Create a short-lived token on [Vercel](https://vercel.com/account/tokens), limited to the intended team. Never share it in chat.
2. Enter your team slug, the part of the dashboard URL following vercel.com/. If there is only one team, you can leave this blank. The lookup checks the first 20 accessible teams.
3. Optionally enter the exact name of an existing test project. A later approved deployment can replace its public contents. Leaving it blank targets a new project, even if an environment project ID is set.
4. Paste the token into the local password field and press **Verify and connect**. Only read requests are made. The server checks the team, Hobby plan and any selected project. It keeps the token in process memory for up to one hour. The browser receives an opaque session cookie.
5. Scan your own ZIP after connecting. Select **Deploy My App** then **Check Vercel setup**. Stop there to avoid creating resources. The built-in demo stays in simulation mode. A Hobby check alone does not rule out charges from external services.
6. Select **Disconnect session** to remove the temporary connection. Restarting the local server also clears it. Any token set separately in .env.local remains available. Revoke the token at Vercel when finished.

## Quick local demo

With Node 24 installed, run `npm ci` then `npm run dev -- --hostname 127.0.0.1` and visit [Launchpad](http://127.0.0.1:3000). No account or ZIP is needed.

1. Choose **Try a local demo** on the ZIP tab. The built-in campus café sample goes through the normal scanner.
2. Open **Fix Errors & Add Missing Files**. Review and select the three edits for the start command, Node version and port. Click **Approve & Recheck Copy (3)**.
3. Choose **Deploy My App** then **Run simulation**. A local preview shows the built-in menu. It uses fixed sample markup and never executes uploaded code. Real hosting options and AI repair requests are disabled in this sample flow.
4. Select **Check another ZIP** to return to your own project.

For a regular project, **Check Vercel setup** in the Vercel preview reads account and target metadata only. The account must match the current scan. A missing team plan stays unknown. The check does not upload files to Vercel, create a project, check write permissions or guarantee zero charges. For a strict no-charge test stay in simulation.

## Try the complete workflow without publishing

Use Node.js 24. From the project folder run

    npm ci
    npm run demo:issues
    npm run dev -- --hostname 127.0.0.1

1. Upload **demo-issues.zip**. Choose **Fix Errors & Add Missing Files**. Review each proposed edit. Select all five for this sample and click **Approve & Recheck Copy**.
2. Launchpad makes and checks a separate copy. The original is untouched. **Download corrected ZIP** saves the copy locally. No manual upload is needed to continue.
3. Click **Deploy My App** and **Run simulation**. Launchpad checks the reviewed archive digest, validates the ZIP and prepares its files in memory. The report explains which operations remain untested. Nothing runs or goes to a hosting provider. No live link is created.
4. Choose **Back to preview**, enable **Simulate a port error** and repeat to see a sample failure. Try **demo-reviewed.zip** to skip repairs altogether.

The example still needs a private SESSION_SECRET to run. A blank example file documents the name only. Simulation checks packaging, not runtime success. No AI or hosting key is required. Leave optional AI off to avoid model usage.

## Hosting accounts and live status

For local use on 127.0.0.1. Use the connection forms above. The table below also describes the optional server configuration for a single operator. Restart only after server configuration changes. Connection checks are read-only. A verified account can still lack deployment permissions.

| Provider | What gets sent | Required settings |
| --- | --- | --- |
| Vercel (primary) | Reviewed app files from a ZIP, corrected copy or public GitHub project | See Direct hosting below |
| Render | Original public GitHub commit, using an existing service or separately confirmed new service | See Render setup below |
| Railway | Original public GitHub commit on the matching existing root service and environment | LAUNCHPAD_RAILWAY=1, RAILWAY_API_TOKEN (bearer account or workspace token), RAILWAY_SERVICE_ID, RAILWAY_ENVIRONMENT_ID |
| Netlify | Allowlisted static root assets or files from exactly one prebuilt dist, out or build folder containing index.html, replacing the existing site | LAUNCHPAD_NETLIFY=1, NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID |

Put each setting on its own line as NAME=value. Use a dedicated test target with minimal access. Make sure the code is trustworthy and can safely access the target's existing settings. Disable automatic releases separately if the provider is linked to GitHub. Confirm that prebuilt assets match your reviewed source and contain no secrets. Launchpad never rebuilds uploaded files locally.

**Deploy My App** opens the simulation by default. Select a configured provider, enable real hosting, read the destination and cost warning, then approve only if you intend to publish. Render has its own review panel under the original GitHub analysis. Recommendations use detected server needs, static output and configured destinations. They cannot guarantee compatibility. Check current plans directly with [Vercel](https://vercel.com/pricing), [Render](https://render.com/pricing), [Railway](https://railway.com/pricing) and [Netlify](https://www.netlify.com/pricing/). Check current terms, quotas and potential charges before approval. Account balances and final costs are unknown.

### Reading the dashboard

- Keep the tab open. Polls run about every 5 seconds for direct deployments and every 8 seconds for Render. Elapsed time starts at submission. Some providers combine steps or omit them. Unreported stages are left unknown. A paused check does not stop a deployment.
- Only recognized build events and error categories appear. Raw provider logs stay on the server. Static uploads have no remote build logs. Optional **Explain with AI** sends only a fixed category and language, and can consume API credit. Use **Fix and Redeploy** to review supported edits or upload a manually corrected project. Retry requires approval again.
- After a ready status, Launchpad checks for a nonempty successful response from a supported public provider hostname without following redirects. Private pages, custom domains and missing provider URLs may stay unverified. Open the verified link to test sign-in, data and other features yourself. QR codes are generated locally.
- History keeps the last 20 real deployment records in this browser, including project names, IDs, start times and last seen statuses. Use **Clear local history** on shared devices. No credentials or logs are saved there. Closing the tab stops polling. History is local and does not import older external versions.
- Cancel and rollback require separate confirmation. Rollback uses the saved deployment ID and rechecks the configured destination. Use a fixed Vercel project or Render service for rollback. Railway checks rollback eligibility and Netlify restores a ready deploy on the same site. A request acknowledgement does not prove completion. Check the provider before retrying an uncertain action.
- Run `npm test`, `npm run typecheck` and `npm run build` locally. Provider tests use mocked responses. No hosting key or paid resource is required.

## Direct hosting

An optional [Vercel file deployment](https://vercel.com/docs/rest-api/deployments/create-a-new-deployment) can publish the exact reviewed ZIP or GitHub snapshot without a manual GitHub upload. A corrected GitHub project follows the ZIP path so the original repository stays unchanged. The unedited public GitHub flow can also use Render.

For testing only, leave real hosting off. To enable it later on a private laptop, put these settings in Launchpad’s own ignored .env.local file, then restart on 127.0.0.1. Use a dedicated hosting account or team and keep credentials private.

    LAUNCHPAD_VERCEL=1
    VERCEL_TOKEN=your-private-token
    # Optional if targeting a team
    VERCEL_TEAM_ID=your-team-id

Never expose this server publicly or through a tunnel. Local browser checks are not multi-user authentication. A real publication requires selecting **Real hosting on Vercel**, confirming the code and possible charges, and clicking **Publish publicly now**. Without VERCEL_PROJECT_ID each submission requests a new production project. Set VERCEL_PROJECT_ID to a dedicated existing project ID beginning with prj_ to update it and enable rollback. Check the dashboard before retrying an interrupted request.

Only publish trusted projects you have inspected. Launchpad excludes common private files, local credentials, dependencies and generated directories from direct hosting. It cannot detect every secret inside source or assets. Remove all secrets before uploading. A remote host can run install and build scripts. Direct packaging accepts one app folder with up to 1,000 files and 12 MiB of included data. Provider limits may differ.

The preview shows detected project commands. Vercel detects the framework and entry point and receives a supported exact Node major when recognized. A custom server or build may require provider-specific configuration. Direct hosting does not provision databases or private settings. Detected required private settings block creation of a new Vercel project. Use an appropriately configured existing service for these projects.

A live link is shown only when the provider reports readiness and the public homepage answers an unauthenticated GET with a successful status. Redirects and protected pages remain unverified. This is a homepage check, not a test of every feature. Use **Check status** to retry verification without starting a second deployment.

## Detection and repair limits

The scanner checks common literal imports for undeclared packages and missing relative files. Generated files, aliases, conditional imports and custom resolution can produce incomplete or inaccurate findings. It never installs packages or executes uploaded code. Restore missing application logic and unknown dependency versions from a trusted source.

If package.json is missing and one recognizable JavaScript entry listens for requests, Launchpad can propose a minimal private manifest. It can also propose correcting a missing standard entry path when only one candidate exists. All proposed edits require review. The optional AI planner recommends supported tools from fixed categories. Deterministic code generates the edits. It cannot invent scripts, dependencies, private values or application logic.

## Test failure diagnosis without deploying

Open **Explain a deployment error** below the upload button. Copy this sample and paste it in the error field.

    npm error Missing script: "start"

Expect a suggestion to check the start script in package.json. The field stays blank because the paste is classified immediately in the browser. Try **No open ports detected** for a network warning or **Exited with status 1** for an uncertain result. Switch languages to translate the result. No Render account, upload or AI key is needed. Remove credentials before copying any real error.

For a repair example, upload demo-issues.zip and paste **No open ports detected** under **Explain a deployment error**. Click **Review matching fixes**. Review the original suggestions, select only the changes you want and approve a separate download. Review the rechecked copy before publishing again. Diagnosis never changes files, service settings or a running deployment.

## Check logs after a failed deployment

When a deployment tracked in this tab fails, click **Check Render logs**. Your private Render key needs permission to read logs. Launchpad checks that the deployment failed and matches the reviewed version. It requests up to 100 recent build or app log entries from that service during the deployment, with a 512 KiB response limit. A build filter is added when available. Overlapping activity can produce unrelated messages. The result is a possible explanation, not proof of the cause.

Only a fixed category is returned to the browser. Raw Render logs are processed in memory and never sent to AI or saved by Launchpad. If access fails, the tracking session has ended or there is no useful match, use the local paste option. It recognizes common start, build, folder, Node.js, package, lockfile, port, configuration, database, memory and compilation errors.

## Render setup

Use Launchpad locally on your own laptop. The integration is off by default. It never publishes during analysis. Use `npm test` for simulated deployments without credentials. The local browser checks do not provide multi-user authentication. Do not enable Render on a public server, behind a proxy or through a tunnel.

### Create a new service

Start with a trusted public GitHub project. This first version supports one Node.js web app with package.json at the repository root and a detected npm start script. Resolve any “Fix first” items and warnings about exposed secrets. Review other warnings, especially the port and listening address. The Render option uses the GitHub version. For a ZIP or corrected copy, see Direct hosting above.

1. Copy your workspace ID from Settings in the [Render dashboard](https://dashboard.render.com/). In Account Settings create a private API key scoped to that workspace with permission to create and read web services and read deployments. See the [API guide](https://render.com/docs/api).
2. Edit `.env.local` in Launchpad. Keep any existing AI settings. Remove or comment out RENDER_SERVICE_ID for creation mode. If set, it takes precedence and selects the existing service flow. Never paste keys into chat, the browser, GitHub or uploaded files.

       LAUNCHPAD_RENDER=1
       RENDER_OWNER_ID=your-workspace-id
       RENDER_API_KEY=your-private-key

3. Restart with `npm run dev -- --hostname 127.0.0.1`. Open the printed address and use **GitHub** to check your public repository. Expand **Use Render for the original GitHub version** and click **Review new service**. Verify the proposed name, workspace and GitHub version. **Stop here to preview.** This step does not create resources or verify your Render credentials.
4. To publish, review the plan and [Render usage limits](https://render.com/docs/free). Check the consent box and choose **Create service and publish**. Render runs the project remotely and may use account resources. Launchpad requests the Free plan only, turns off automatic releases and sets BIND_HOST to 0.0.0.0. It creates no database and sends no private app settings. Apps that need them require further setup in Render.
5. Keep this tab open to follow the initial build. A link appears only after checking the live version and its homepage. Test it yourself. If the outcome is uncertain, check Render before repeating the request. A failed build can leave a service in the workspace. The generated name is stable per repository and workspace to avoid accidental duplicates.

### Later releases of a newly created service

The first build checks RENDER_GIT_COMMIT against the reviewed version before installing dependencies. This check stays in the service's build command. To allow a different version later, first make sure Auto-Deploy is Off, then replace the build command in Render with `npm install && npm run build --if-present` and save without deploying if offered. Set RENDER_SERVICE_ID locally to the new service ID and use the existing service flow below. Review the updated code before approving a release. A new service does not need to be created for each change.

### Update an existing service

1. Use a test web service you control, connected to the public project you trust. Check the root folder, build and start commands, private settings, and plan in [Render](https://dashboard.render.com/). Creating a service can itself start a deployment. Review any costs first. Set Auto-Deploy to Off if you want each release to wait for your approval. Launchpad does not change this setting.
2. Copy the service ID beginning with `srv-` from its dashboard URL. In your [Render account settings](https://dashboard.render.com/u/settings), create a key limited to the intended workspace with permissions to read the service, trigger deployments and read their status. See the [Render API guide](https://render.com/docs/api).
3. On your laptop, edit the Launchpad project's private `.env.local`. Keep any existing AI settings. Add these lines, replacing the placeholders locally.

       LAUNCHPAD_RENDER=1
       RENDER_SERVICE_ID=srv-your-service-id
       RENDER_API_KEY=your-private-key

4. Restart with `npm run dev -- --hostname 127.0.0.1`. Open the local HTTP address it prints. Keep this configuration on your own machine. Never share the key in chat, in GitHub, in a ZIP, or with a client-side variable. Do not enable it on a public server, behind a proxy or through a tunnel. The local browser checks are not multi-user authentication.
5. In **GitHub**, check the public project homepage. Review any warnings. Expand **Use Render for the original GitHub version** and click **Review deployment** to check which Render destination matches the repository. Stop here for a preview. No publication request has been sent.
6. Only if you want that exact version online, confirm you trust the code and click **Publish now**. Render will run it with the service's existing settings and access to its configured secrets. It can replace the app currently online. Launchpad never runs the project locally. A downloaded fix stays separate until you commit it to the default branch and check that project again.

The preview expires in ten minutes. Launchpad checks the default branch again before [requesting deployment of the specific commit](https://api-docs.render.com/reference/create-deploy). Leave the tab open. Launchpad checks every eight seconds and shows the Render URL after a matching live status. The homepage must respond successfully. If status is interrupted, use **Check status** or open the dashboard. If a publish request times out, look in Render before retrying. Refreshing the page or restarting Launchpad can lose tracking and does not stop a remote build.

## Try project chat

Click the blue **Project chat** button at the bottom right of the homepage. Ask how to make a ZIP, use GitHub or keep credentials private. Choose **Choose ZIP** inside chat and confirm with **Upload and check ZIP**. You can also use the regular ZIP or GitHub form. Press the minus button or Escape to minimize chat. Reopen it to continue in the same tab.

After analysis, use **Open fix review** in chat to inspect available changes. Chat cannot approve or apply edits. If no automatic edits are available, use the checklist. With demo-issues.zip, ask "Which Node.js version?" or "What about the port?" and check for guidance on node -v or process.env.PORT. Try **What’s next?** to walk through the findings. Switch languages to translate local replies and choose the language of future AI replies. Existing AI replies keep their original language. **Clear chat**, checking another project or refreshing the page clears the conversation.

The chat uses local topic matching and the original scan. It recognizes common questions about startup, Node.js, port, host, build, settings, database, fixes, cost and publishing. It can misunderstand a question. The question bubble shows the recognized topic so you can check. It keeps up to 12 turns in the tab. Never enter secrets. Free text is neither stored in the transcript nor sent to a model. The chat cannot run, edit or publish an app. Use the separate review and approval controls for changes.

When optional AI is enabled and fixes are available, **Ask AI to prioritize fixes** sends only supported fix categories for ranking. The chat explains those choices locally. An unavailable service does not prevent local questions.

## Check a public GitHub project

Start the app as above. Choose **GitHub**, paste a public project homepage such as https://github.com/Aaaman2007/dev-forge and click **Check GitHub project**. Expect a readiness checklist for the default branch. If the project has supported fixes, review them and approve a separate ZIP download. Nothing is written to GitHub or deployed. Private projects, specific branches and individual file links are unsupported. Use a ZIP with secrets removed for private projects.

The browser sends an owner and repository name in the X-Launchpad-GitHub header on a bodyless POST to /api/upload. The server requests the public ZIP via api.github.com and accepts one redirect to codeload.github.com for that repository. No access token is needed. GitHub may limit downloads. The same time, size, path and concurrency checks apply as for uploads. Approval fetches the archive again and requires an identical digest. If it changed, review the project again. AI receives only predefined labels, never the repository link or archive.

## Optional AI plan

Local fixes work without a key. To test AI suggestions privately, create **.env.local** at the project root, set **LAUNCHPAD_AI=1** and set **OPENAI_API_KEY** to your own server-side API key. Keep this file out of Git and ZIPs. Restart Next.js on your laptop with `npm run dev -- --hostname 127.0.0.1`. Never put your key in the browser or in a NEXT_PUBLIC_ variable.

### Test AI replies

Open **Project chat** and turn on **AI replies**. This switch appears only when the server is configured. It starts off, and enabling it may incur API charges. Check demo-issues.zip and ask “What about the port?” Then try “Why?”, “Explain more simply” or “Show an example”. Look for a reply labeled **AI**. A failed request gives a labeled local answer. Check the detected topic above the response. If it is wrong, try a specific keyword such as “port” or “database”.

The browser recognizes topics and follow-up styles. The server rebuilds the model input from a fixed vocabulary of scan findings, available repair categories, language, current topic and up to four earlier AI topics from the same scan stage. The model generates the explanation. It does not receive raw chat, files, setting names, secrets or previous reply text. It may miss details in open-ended questions and cannot recall exact wording. Unrecognized and price questions stay local. AI may make mistakes. Check suggestions before changing anything.

### Test fix ranking

After upload, open **Fix Errors & Add Missing Files** and choose **Ask AI for a fix plan**. This optional action may incur API charges. The server sends a sorted subset of seven fixed labels (manifest, start, build, port, host, version, example) to OpenAI using gpt-4.1-mini. The model ranks a subset of those choices. It receives no project files, code, paths, command bodies, environment names or setting values. It cannot run code or invent edits. Choose **Select AI suggestions for review** to replace the selection with the suggested edits. You can change that selection before approval. AI failure leaves manual selection available.

Keep AI off for public hosting until you have authentication and per-user spending controls. Each server process allows ten AI chat requests and five ranking requests per minute across all users. This branch has no login system.

## Edit scope and privacy

The supported changes are a missing start script for one recognizable entry file, a missing Next.js build script, a simple numeric .nvmrc conflict, a direct app.listen or server.listen port or local address in a supported JavaScript entry file, and a new .env.example containing blank names. Ambiguous or unsupported issues remain manual. No actual secret value is generated or configured.

The browser retains a reference to your selected local file until you start another check or leave. The server keeps no project session. Approval sends the original ZIP again, checks its digest, validates the archive again and regenerates the permitted edits. The server rejects stale or unsupported choices. The copy is repacked in memory and scanned before download. Unchanged file contents, including any secrets you included, remain in the copy. ZIP metadata and timestamps can change. The corrected report replaces the original report automatically.

# Deployment issue checks (Phase 9)

## Try the issue detector

Use Node.js 24. Run these commands in the project directory.

    npm ci
    npm run demo:issues
    npm run dev

Open the address printed by Next.js and try these two files in the project directory.

- **demo-issues.zip** shows five items to check first. The Node.js settings disagree, the start script is missing, the port is fixed, the server listens only on localhost and the example settings omit SESSION_SECRET.
- **demo-reviewed.zip** is an independently prepared comparison sample. None of those five warnings should appear. It still needs a private SESSION_SECRET when actually run.

The check runs automatically after ZIP validation. “Fix first” identifies conflicts or unsuitable numeric ports. “Review” flags possible issues such as a development command, a missing entry file, a missing build for Next.js or generated output, a literal --config reference, a local-only listener, or an undocumented required setting. Public-looking secret names also get a warning. Checking a box does not dismiss a finding or change code.

These are static patterns, not a guarantee. Custom scripts, computed paths, indirect port assignments, external build steps and hosting settings can change the outcome. An example file documents a name without proving that its value is configured. Analysis never runs or deploys projects. Optional AI planning and approved fixes are separate actions.


[Render setup and release checks](DEPLOY.md) · [Service configuration](render.yaml)

Find the likely Node.js app folder inside a ZIP. Check the start command, Node.js version settings and database clues, and identify app setting names without executing uploaded code. These settings cannot prove that the app will run.

## Run locally

Use Node.js 24 and npm. From the repository root run:

    npm ci
    npm run dev

Open the local address printed by Next.js. Choose a ZIP and press **Upload and check ZIP**. To test with this repository, run the following in a second terminal in the project directory.

    git archive --format=zip --prefix=demo/ -o /tmp/demo.zip HEAD

Upload /tmp/demo.zip. Expect a likely Node.js project in the demo folder, the command npm start and Node.js 24. A ZIP containing only a text file should instead ask you to include package.json. Stop the server with Ctrl+C.

## Go-live checklist

Run `npm run demo:environment` and upload `demo-environment.zip`. Expect nine steps, including npm start, Node.js 24, PostgreSQL and five settings. Switch between English, हिन्दी and Hinglish without uploading the ZIP again. The names, version settings and start commands stay unchanged.

Project details are informational. No checklist is required to continue. Publishing is a separate action. To check translated recovery instructions, upload a ZIP containing only a text file.

## Detection rules

The server checks for package.json at any depth, skipping node_modules, .git, dist, build, .next, coverage and __MACOSX folders for detection only. All entries still go through ZIP validation. A single UTF-8 JSON object with a recognizable project field is a clue, not proof that the app runs. Multiple candidates or workspaces require clarification. The detector reads at most 1 MiB of manifest data and clears its buffer after the check. Responses include the relative folder path for one likely project, plus selected runtime settings, never raw script bodies.

## Start and version checks

A start script yields a standard launcher based on the declared package manager or a sibling lockfile. The default is npm. The analyzer never returns the script body. Development commands may not work for hosting. A sibling server.js without an explicit start script is only a clue.

The detector compares engines.node and volta.node in package.json with numeric .nvmrc and .node-version settings in the same folder. It flags conflicts rather than choosing a winner. Missing settings, unsupported aliases and unreadable version files can give an unknown result. Version hints are capped at 256 bytes per file. No uploaded scripts are executed or dependencies installed.

## Database check

Run `npm run demo:database` in the project directory. Upload one generated file at a time. These tiny examples only demonstrate database detection, so the start command and Node.js version will be unknown.

| Example | Expected result | Evidence |
| --- | --- | --- |
| demo-mongodb.zip | MongoDB · Likely | Listed package |
| demo-postgresql.zip | PostgreSQL · Detected | Prisma database setting |
| demo-mysql.zip | MySQL · Likely | Driver import |
| demo-sqlite.zip | SQLite · Detected | Prisma database setting |
| demo-unknown.zip | Unknown | No supported clue |

The analyzer checks direct dependencies, literal imports in JavaScript and TypeScript, Prisma datasource providers and literal dialect settings. It can report several possibilities. A detected setting does not prove a connection works. Dynamic settings and unsupported databases may be missed. Unknown does not mean no database is needed.

The source scan uses at most 256 KiB per file and 4 MiB per ZIP. It flags incomplete checks when relevant files exceed these limits. Test and example folders are ignored for database identification. Source buffers are cleared after analysis. No connection is attempted.

## Environment variable names

Run `npm run demo:environment` in the project directory and upload `demo-environment.zip`. The sample uses dummy data. Expect five names.

| Names | Result |
| --- | --- |
| DATABASE_URL, SESSION_SECRET | Likely required |
| PORT | Likely optional |
| NEXT_PUBLIC_TITLE, SUPPORT_EMAIL | Check |

Only include example files with placeholder values. Leave real .env files and credentials out of your ZIP. The scanner reads names from .env.example, .env.sample and .env.template variants, common process.env and import.meta.env references, and Prisma env calls. It ignores real .env files for detection. The upload validator still checks all ZIP entries in memory.

A missing-setting check that throws an error or a Prisma reference suggests a required setting. A simple literal fallback suggests an optional one. Other names need review. Public-looking prefixes get a warning. The scanner uses static patterns and can miss aliases, computed names and complex expressions. It reports at most 100 names and flags known gaps. No setting values are needed in the results.

## Verify

    npm test
    npm run typecheck
    npm run build

## Upload handling

POST /api/upload accepts one raw application/zip request body. No multipart parsing. Request bytes are capped at 20 MiB. Archives allow up to 2,000 entries, 10 MiB per file and 100 MiB total uncompressed. The server checks paths, file types, sizes and CRCs. Only stored and deflated files are supported. Nested archives are treated as ordinary files. Remove node_modules, build outputs and secrets before zipping.

The handler processes one entry at a time in memory. It clears the input buffer in a finally block and releases streams. It does not extract to disk, run code, return file contents or call an AI service. This check does not certify that an app is safe to run.

Each process allows two concurrent checks and 90 upload starts per rolling minute, with a 30-second cooperative timeout. See [hosting and privacy notes](DEPLOY.md) before sharing the service.

## Phase 19 · Vercel sign-in and release checks

Run on a private, single-process loopback server. The existing environment token option still works. For browser sign-in, register a Vercel external integration with permissions for the intended projects, team metadata and deployments. Add billing read access only if needed. Use the same redirect URL in the integration settings and Launchpad. Only use this configuration if Vercel accepts your loopback callback. Otherwise keep using the server token option. Do not expose this development server publicly.

Set the following in your ignored .env.local and restart Launchpad.

    VERCEL_INTEGRATION_SLUG=your-integration-slug
    VERCEL_CLIENT_ID=your-client-id
    VERCEL_CLIENT_SECRET=your-client-secret
    VERCEL_REDIRECT_URI=http://127.0.0.1:3000/api/vercel

Open http://127.0.0.1:3000 and select **Connect Hosting Account** then **Connect with Vercel**. After authorization, check the account and scan the project again. This flow uses a short-lived, single-use state and a browser-bound session. The token stays in server memory for up to an hour. Disconnect removes the local session. Revoke provider permissions separately in Vercel. A configured server token remains available after disconnect. Keep the real publishing checkbox off for simulation.

The account panel requests month-to-date team charges from Vercel's billing API and summarizes recognized usage units. Reports may lag. Missing permissions, incomplete or empty data, unsupported currencies and oversized reports yield no total. This is not an invoice or a remaining quota estimate.

Optional read-only checks apply to all real deployments from this local server. Set up to four safe public paths and expected text. For example, for an app that returns "ready" on /health, add this line to .env.local before restarting.

    LAUNCHPAD_CHECKS='[{"path":"/health","expected":"ready"}]'

Each check requires a successful GET and the literal text within the first 128 KiB. Choose distinctive public markers. Redirects, unavailable pages and missing markers block verification. These checks do not exercise browser interactions or authenticated workflows. No credentials are sent. Leave unset for a homepage check only.

**Fix and Redeploy** selects available repairs that match a recognized failure category. Optional AI planning only receives the category and matching tool names. Review the proposed edits, approve the copy and reassess the result before a new release. Unrecognized failures can still need manual changes. No publishing or paid retries occur automatically.

The automated tests and local integration check use simulated provider responses. A real installation, permissions and public deployment must be verified separately with an authorized account.

## Phase 20 · Repair and verification

Start with the simulation at the top of this file. Use Node 24 and run `npm ci`, `npm test`, `npm run typecheck` and `npm run build`. To test browser interactions without publishing, install Chromium and run `npm run test:browser`. Set CHROMIUM_PATH if Chromium is installed outside /usr/bin/chromium. The test uses a built-in loopback page with a form, button, navigation, API assertion and intentional mismatch. It does not load an upload, use hosting credentials or require a deployed app.

### Repair review

Optional AI selection now checks the recommended fixes for review. The user approves the proposed edits before Launchpad creates and rechecks a separate ZIP. For undeclared imports, Launchpad can restore a direct dependency from an npm v2/v3 lockfile up to 2 MiB. It checks the root version range, matching installed version, registry URL and integrity field shape. This is static evidence only. Confirm the package and its trustworthiness before approval. Conflicting, unsupported, private or transitive-only records are skipped. Missing program logic, secrets and unverifiable versions need manual review. The model cannot execute uploaded code or deploy changes.

### Browser checks on a trusted public release

The optional live browser runner needs Chromium with sandbox support on the Launchpad server. In .env.local set the exact trusted HTTPS provider origin with no trailing slash. Restart before the release check. Use only a dedicated test app with synthetic data and safe read-only routes. Example settings follow.

    CHROMIUM_PATH=/usr/bin/chromium
    LAUNCHPAD_BROWSER_ORIGIN=https://your-approved-site.netlify.app
    LAUNCHPAD_BROWSER_STEPS='[{"action":"fill","label":"Name","text":"Demo"},{"action":"click","label":"Preview"},{"action":"visible","text":"Hello Demo"},{"action":"click","label":"Continue"},{"action":"visible","text":"Next page"},{"action":"api","path":"/health/database","text":"ready"}]'

Select **Run browser checks** under a verified link and confirm. The runner opens the homepage, then runs up to 12 configured steps. Use open with a path to navigate directly. A click uses the accessible button or link name. API checks compare the trimmed response body with the expected text. A database readiness check depends on the app exposing a safe public endpoint. Launchpad never connects directly to a production database. Without custom steps, only page rendering is checked. The runner stops on a failure. Authentication, payments, writes, third-party resources and unconfigured business flows are outside this test. Browser requests are restricted to same-origin GETs and service workers are disabled. Browser isolation is not a substitute for trusting the target. Hosted traffic can consume quotas. Keep these checks off until authorized.

### Railway sign-in and provider usage

The existing token setup remains available. For Railway OAuth use a registered client with the exact loopback redirect if supported. Set RAILWAY_SERVICE_ID and RAILWAY_ENVIRONMENT_ID for the existing test target and add the following settings locally.

    RAILWAY_CLIENT_ID=your-client-id
    RAILWAY_CLIENT_SECRET=your-client-secret
    RAILWAY_REDIRECT_URI=http://127.0.0.1:3000/api/railway

Restart on the matching origin. Choose **Connect Hosting Account**, select Railway, review the project access request and rescan after connecting. Credentials stay on the local server. Sessions expire within one hour. Disconnecting clears the local session. Remove any fallback token to turn off access completely. Render and Netlify still use server-side credentials.

The panel requests available Netlify bandwidth figures, a Render service bandwidth sample, Railway project CPU and memory measurements, and Vercel team charges. Availability depends on provider access and response format. Usage is displayed separately from charges. No price is inferred from usage. Public plan examples are dated snapshots. Always check current account terms before authorizing a release.

Provider integration tests use mock responses. A real account, billing permissions and a public URL have not been verified. No public release is needed for the local tests.
