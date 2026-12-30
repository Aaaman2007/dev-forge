# Launchpad · Phase 1

This is a preview homepage. It cannot receive or analyze projects.

Use Node.js 24 with npm. In the extracted deployment-assistant folder run:

    npm ci
    npm run dev

Open http://localhost:3000 (or the local address printed by Next.js).
Look for “Get your app ready to go live.” and a note about future uploads.
Narrow your browser window to check that the text fits. Stop with Ctrl+C.

Run `npm run typecheck` and `npm run build` to verify the setup.
Both should exit successfully. No API keys or environment variables are needed.

- app/page.tsx contains the homepage and paper plane.
- app/layout.tsx sets the language and page title.
- app/globals.css imports Tailwind and sets the page background.
