# Private production build and release procedure

Use Node 24. Start in a clean checkout of development/launchpad-hosting. Local inspection and simulation need no hosting account.

```sh
npm ci
npm run typecheck
npm test
npm audit --omit=dev
npm run build
export CHROMIUM_PATH=/usr/bin/chromium
npm run test:browser
node scripts/test-integration.mjs
npm start -- --hostname 127.0.0.1
```

Set CHROMIUM_PATH to an installed executable. The integration script reads the public Aaaman2007/todo-app repository. For offline UI tests run `OFFLINE_FIXTURES=1 node scripts/test-integration.mjs` instead. This skips the network and Flask download scenario. Run fixtures without hosting credentials.

Open http://127.0.0.1:3000. Select GitHub and check https://github.com/Aaaman2007/todo-app. Review Flask, SQLite, required settings and storage guidance. Choose Deploy My App and Run simulation. Expect a package count, no public URL and no provider release. For a broken ZIP use the README Flask example. Review and approve, download and undo.

## Optional configuration

Use .env.example as a reference. Copy only the fields you need to your private .env.local. Restart after server configuration changes. Account mode disables shared hosting keys. For social login register the callback http://127.0.0.1:3000/api/workspace/social with the relevant identity provider. Create a local account, open Activity and link your identity. For hosting OAuth configure each provider separately with the matching callback shown in .env.example. Local developer callback support and account permissions must be verified with each provider.

## Publishing a reviewed application

Follow [provider setup](PROVIDER_SUPPORT.md). Verify costs and get explicit approval for the selected source, service, destination and public exposure. Stop when a required no-charge guarantee is unavailable. For SQLite back up the database, verify persistent storage and set the database path to the mounted directory. Creating a volume never migrates existing rows. Test restore and persistence separately.

After approval, watch provider status. Verify the expected page, relevant read-only API responses and explicitly authorized browser tests. An accessible URL does not prove login, payment or database behavior. If tracking stops, reconnect to the same destination and use Activity → Recheck status. An owned release still building can resume bounded polling without publishing again.

## Public Launchpad deployment

Blocked. This build is intentionally loopback-only. Complete the gates in SECURITY.md before deploying Launchpad itself. Then use a private staging environment, verified HTTPS OAuth callbacks, independently isolated workers, backed-up storage, monitored secret management and a tested rollback. Require security review and a separate public release decision before routing traffic.
