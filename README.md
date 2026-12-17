# Caravel

Crypto charting and paper-trading terminal (single-file web app).

Live: Cloudflare Workers (static assets), https://caravel.jf0152194.workers.dev
Auto-deploys from `main` on every push (Workers Builds runs `npx wrangler deploy`,
config in `wrangler.jsonc`, excluded files in `.assetsignore`). No build step.

The old Netlify site (https://jovial-granita-a3dec8.netlify.app) is frozen: `netlify.toml`
tells Netlify to skip every build.

Backend: Supabase (EU Frankfurt). Sign-in links return to `location.origin`, so every
host that serves the app must be listed in Supabase Auth > URL Configuration > Redirect URLs.
