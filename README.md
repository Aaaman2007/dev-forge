# Launchpad · Phase 3

Find the likely Node.js app folder inside a ZIP. This version checks project structure only. It does not decide how to start the app or whether it can go live.

## Run locally

Use Node.js 24 and npm. From the repository root run:

    npm ci
    npm run dev

Open the local address printed by Next.js. Choose a ZIP and press **Upload and check ZIP**. To test with this repository, run the following in a second terminal in the project directory.

    git archive --format=zip --prefix=demo/ -o /tmp/demo.zip HEAD

Upload /tmp/demo.zip. Expect a likely Node.js project in the demo folder. A ZIP containing only a text file should instead ask you to include package.json. Stop the server with Ctrl+C.

## Detection rules

The server checks for package.json at any depth, skipping node_modules, .git, dist, build, .next, coverage and __MACOSX folders for detection only. All entries still go through ZIP validation. A single UTF-8 JSON object with a recognizable project field is a clue, not proof that the app runs. Multiple candidates or workspaces require clarification. The detector reads at most 1 MiB of manifest data and clears its buffer after the check. Responses include the relative folder path for one likely project, never manifest values.

## Verify

    npm test
    npm run typecheck
    npm run build

## Upload handling

POST /api/upload accepts one raw application/zip request body. No multipart parsing. Request bytes are capped at 20 MiB. Archives allow up to 2,000 entries, 10 MiB per file and 100 MiB total uncompressed. The server checks paths, file types, sizes and CRCs. Only stored and deflated files are supported. Nested archives are treated as ordinary files. Remove node_modules, build outputs and secrets before zipping.

The handler processes one entry at a time in memory. It clears the input buffer in a finally block and releases streams. It does not extract to disk, run code, return file contents or call an AI service. This check does not certify that an app is safe to run.

For local testing, each server process handles up to two uploads at once with a 30-second timeout. Before public deployment, set request size and rate limits at the hosting layer and check its buffering and logging settings.
