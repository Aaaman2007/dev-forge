# Launchpad · Phase 2

Check whether a Node.js project ZIP can be read. The app reports a file count or an error. Project detection, checklists and deployment are still upcoming.

## Run locally

Use Node.js 24 and npm. From the repository root run:

    npm ci
    npm run dev

Open http://localhost:3000. Create a small ZIP containing a text file, select it and press **Upload and check ZIP**. Expect “We could read 1 file.” Try renaming a plain text file to .zip and confirm it is rejected. Stop the server with Ctrl+C.

## Verify

    npm test
    npm run typecheck
    npm run build

## Upload handling

POST /api/upload accepts one raw application/zip request body. No multipart parsing. Request bytes are capped at 20 MiB. Archives allow up to 2,000 entries, 10 MiB per file and 100 MiB total uncompressed. The server checks paths, file types, sizes and CRCs. Only stored and deflated files are supported. Nested archives are treated as ordinary files. Remove node_modules, build outputs and secrets before zipping.

The handler processes one entry at a time in memory. It clears the input buffer in a finally block and releases streams. It does not extract to disk, run code, return file contents or call an AI service. This check does not certify that an app is safe to run.

For local testing, each server process handles up to two uploads at once with a 30-second timeout. Before public deployment, set request size and rate limits at the hosting layer and check its buffering and logging settings.
