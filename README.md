# Caravel

Paper trading on live crypto prices. Phone-first app (Fleet × Meridian design).

- `index.html` + `app.css` + `app.js`: the app (Home, Perps, League, Profile, side drawer).
- `pro.html`: the previous full terminal, opened from a coin's ⋯ menu as "Advanced chart"
  (drawing tools, indicators, replay). Both share the same saved account (localStorage `nova.v1`).
- `cloud.js`: optional Supabase sync of that account.

Live: Cloudflare Workers (static assets), https://caravel.jf0152194.workers.dev
Auto-deploys from `main` on every push (Workers Builds runs `npx wrangler deploy`,
config in `wrangler.jsonc`, excluded files in `.assetsignore`). No build step.

The old Netlify site (https://jovial-granita-a3dec8.netlify.app) is frozen: `netlify.toml`
tells Netlify to skip every build.

Backend: Supabase (EU Frankfurt). Sign-in links return to `location.origin`, so every
host that serves the app must be listed in Supabase Auth > URL Configuration > Redirect URLs.
