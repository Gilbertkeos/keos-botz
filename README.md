# SUPREME FX Trading Bot

A self-hosted, visual trading-bot builder on the Deriv WebSocket API. Drag-and-drop
strategy building with Blockly, an interactive SmartCharts chart, automated strategy
execution, and dashboard/tutorials.

> **Note:** Unlike the other templates in this repo (Rise/Fall, Accumulators, Digits)
> which are **Next.js** apps, the bot is a **[Rsbuild](https://rsbuild.dev) + React
> Router** single-page app. The commands, build output, and environment variables
> below differ accordingly.

## Prerequisites

- Node.js 22.12 or later (matches the `engines` requirement in `package.json`)

## Step 1: Register Your App ID

1. Log in to your Deriv account and go to the [API Token page](https://app.deriv.com/account/api-token) to create a token with the required scopes.
2. Navigate to [App Registration](https://developers.deriv.com/dashboard/) and register a new application.
3. Set the **Redirect URI** to the URL where you will host this app (e.g. `http://localhost:4003` for local development).
4. Copy the **App ID** shown after registration — you will need it in the next step.

## Step 2: Configure `.env`

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
# Required: Deriv app id — drives OAuth login/sign-up and WebSocket connections.
NEXT_PUBLIC_DERIV_APP_ID=your_app_id_here

# Optional: environment + affiliate attribution.
NEXT_PUBLIC_DERIV_ENV=production
NEXT_PUBLIC_DERIV_REFERRAL_LINK=your_referral_link_here

# Optional: Google Drive integration (leave blank to disable).
GD_CLIENT_ID=
GD_APP_ID=
GD_API_KEY=
```

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_DERIV_APP_ID` | Deriv app id issued for your registered app. Drives OAuth login/sign-up and WebSocket connections. Without it, Log in / Sign up stay disabled. |
| `NEXT_PUBLIC_DERIV_ENV` | `production` for live Deriv endpoints; `preview` (or `staging`) for staging. Read by both the bot's URL resolver and `@deriv/core` for OAuth. |
| `NEXT_PUBLIC_DERIV_REFERRAL_LINK` | Affiliate referral link — appended as `affiliate_token` / `utm_campaign` on OAuth (optional). |
| `GD_CLIENT_ID` / `GD_APP_ID` / `GD_API_KEY` | Google Drive integration credentials for saving/loading strategies (optional). |

> These variables are injected at **build time** via Rsbuild's `source.define`
> (see `rsbuild.config.ts`), so re-build after changing them.

## Branding (`brand.config.json`)

The App Builder also writes branding into `brand.config.json`. Relevant `platform` keys:

| Key | Description |
|---|---|
| `platform.name` | In-app display name (header, tab title, favicon). Set in App Builder Customise. Overridden by `NEXT_PUBLIC_DERIV_APP_NAME` when that env var is set. |
| `platform.show_name` | `true` (default) shows the name next to the logo on desktop; `false` hides it |

Tab title and favicon use `NEXT_PUBLIC_DERIV_APP_NAME` when set, otherwise `platform.name` (with a generic fallback), and are not blanked when `show_name` is false. OAuth/consent registration name is separate and is not written into these fields by App Builder.

## Step 3: Local Development

```bash
npm install
npm run dev
```

The app is available at `http://localhost:4003`. (`npm install` and `npm run dev`
also regenerate brand CSS — see Branding below.)

## Step 4: Build for Production

```bash
npm run build
```

This produces a static build in the `dist/` directory (Rsbuild output — there is no
`.next`/`out`). Serve the contents of `dist/` from any web server or static host.
SmartCharts engine assets are copied into `dist/js/smartcharts/` during the build.

## Google Drive integration (optional)

Saving/loading strategies to Google Drive stays disabled unless `GD_CLIENT_ID`,
`GD_APP_ID`, and `GD_API_KEY` are all set. **If it's not set up in your host
environment yet:**

1. **Get the credentials** — follow Google's [Picker set-up guide](https://developers.google.com/workspace/drive/picker/guides/web-picker#set-up-environment):
   enable the **Google Picker API** + **Drive API**, then create an **OAuth 2.0
   Client ID** (Web application) and an **API key**. Use the project number as `GD_APP_ID`.
2. **Authorize your domain** — add your deployed URL (e.g. `https://your-app.vercel.app`)
   to the OAuth client's **Authorized JavaScript origins** (exact origin; no wildcards).
3. **Set them in your host env — not in source** — add the three vars to your host
   (Vercel → Settings → Environment Variables; Heroku → Settings → Config Vars).
   Don't commit them to the repo.
4. **Rebuild** — they're baked in at build time (`source.define`), so trigger a new build/deploy.

> Deploying via Deriv App Builder? Open your app in **Edit** mode and enter these
> three values — App Builder injects them into your host environment for you
> (never into the app source).

## Branding & White-labeling

Branding (logo, primary color, fonts, app name) is driven by **`brand.config.json`**,
not Next.js config:

- **Colors / fonts / app name** — edit `brand.config.json`, then run
  `npm run generate:brand-css` to bake the values into the theme CSS variables. This
  runs automatically on `npm install`, `npm run dev`, and `npm run build`.
- **Logo** — drop a `public/logo.<png|jpg|jpeg|webp>` to set the header logo; it is also
  used as the favicon. Without it, a letter badge (the app name's first letter) is shown.
- **Theme** — a light/dark toggle lives in the header; the chart re-themes with it.

When assembled by the App Builder, these are configured for you (logo upload, color,
font, and app name are injected at deploy time).

## SUPREME FX safety upgrade

This fork/branch adds a guarded demo-trading profile while retaining the existing
Deriv Blockly builder, charts, OAuth flow, and dashboard.

- **Demo-only execution:** the strategy engine rejects account IDs that are not
  Deriv demo IDs beginning with `VRTC` or `VRT`.
- **Stake cap:** every new trade is forced to Stake basis and its stake is capped
  at 2% of the authenticated account's current balance. Smaller requested stakes
  remain smaller. The account balance must be available.
- **Daily stop:** the 4% realized-loss stop is rechecked immediately before every
  contract purchase. The daily ledger is keyed by account and local calendar date
  and saved in browser local storage.
- **Limits:** max-trades and max-loss limits from a Blockly strategy are checked
  independently before every new contract, not only when the bot starts.
- **Market analysis scanner:** the logged-in dashboard includes a manual SUPREME FX scanner. It uses the existing Deriv WebSocket session to request bounded one-shot OHLC history for up to 20 unique watchlist symbols sequentially, without candle subscriptions. The forming final candle is excluded; the EMA 9/21 + RSI engine returns BUY/SELL/HOLD analysis only. Failed requests return HOLD. It does not submit orders or guarantee outcomes.
- **Brand:** app name and theme are updated to SUPREME FX (gold / black).

### Important scope and limitations

The current Deriv Blockly engine runs the strategy against its selected underlying
and contract definition; it is not a portfolio engine that simultaneously opens
three positions across every market. The new EMA/RSI/ATR analysis module is not yet
wired into the Blockly execution loop or a multi-market scanner. Supported symbols
and contract types depend on Deriv's live `active_symbols` and `contracts_for`
responses. A strategy must be configured for each desired market. The existing
trade engine serializes a single active contract, so a three-concurrent-trade feature
has **not** been claimed or enabled. Forex CFD execution requires a separate Deriv
CFD API integration; the current proposal/buy flow must not be treated as a general
Forex CFD executor.

The 2% setting is a **maximum stake**, not a guarantee that every product has a
fixed 2% account-risk outcome. The daily stop uses realized results reported when
contracts close; it cannot cap floating losses before Deriv reports a close. The
daily ledger is browser-local and can be lost if site data is cleared or another
browser/device is used. For stronger enforcement, move risk state to a trusted
server-side service before any live-account release.

This branch intentionally remains demo-only. Do not put account passwords, API
tokens, or other credentials in source control, build variables exposed to the
browser, screenshots, or issue reports. Authenticate through Deriv's OAuth flow.
Test the full workflow on demo and review API permissions before considering any
other deployment. Trading can lose money; no win rate or profit is guaranteed.
