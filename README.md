# Caravel

Crypto charting and paper-trading terminal (single-file web app).

Live: Cloudflare Pages (`*.pages.dev`), auto-deploys from the `main` branch on every push.
No build step: build command `exit 0`, output directory = repository root.

The old Netlify site (https://jovial-granita-a3dec8.netlify.app) is frozen: `netlify.toml`
tells Netlify to skip every build.

Backend: Supabase (EU Frankfurt). Sign-in links return to `location.origin`, so every
host that serves the app must be listed in Supabase Auth > URL Configuration > Redirect URLs.
