# stintracing.app — pre-launch site

Static marketing site for Stint: Home, Setup and Pit Strategy, each with a
"notify me at launch" form. Hosted on Vercel; the app itself lives separately at
`app.stintracing.app`.

## Layout

| Path | What it is |
|---|---|
| `index.html`, `setup.html`, `pit-strategy.html` | Built pages (served at `/`, `/setup`, `/pit-strategy`) |
| `src/*.dc.html` | Page sources, exported from the design canvas. **Edit these, not the built pages.** |
| `tools/build.py` | Rebuilds the pages from `src/`: `python3 tools/build.py` |
| `js/dc.js` | Small renderer that runs each page's markup and logic (replaces the canvas runtime) |
| `js/notify.js` | Sends the sign-up forms to `/api/notify` |
| `api/notify.js` | Vercel function: saves sign-ups to Klaviyo |
| `brand/` | Logo and favicon |

`src/`, `tools/` and this README are kept out of deployments by `.vercelignore`.

## Sign-ups

Forms post to `/api/notify`, which creates or updates the Klaviyo profile
(email, first name, source page) and subscribes it to the chosen lists in the
**Stint** Klaviyo account:

| App | List | ID |
|---|---|---|
| Setup | Setup Launch | `THfLkA` |
| Pit Strategy | Pit Strategy Launch | `TCCvZc` |

Both lists use **double opt-in**: Klaviyo emails a confirmation link, and people
join the list only after they click it.

### Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Value |
|---|---|
| `KLAVIYO_PRIVATE_KEY` | Klaviyo private API key with **Lists: write, Profiles: write, Subscriptions: write**. Mark it Sensitive. Never prefix with `NEXT_PUBLIC_` or put it in page code. |
| `KLAVIYO_LIST_SETUP` | Optional. Overrides the Setup list ID. |
| `KLAVIYO_LIST_PIT` | Optional. Overrides the Pit Strategy list ID. |

## Deploy

Vercel project settings: Framework **Other**, no build command, output directory
the repo root. Every push to `main` deploys production.
