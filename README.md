# Deriv Trading Bot

A self-hosted, visual trading-bot builder on the Deriv WebSocket API. Drag-and-drop
strategy building with Blockly, an interactive SmartCharts chart, automated strategy
execution, and dashboard/tutorials.

> **Note:** Unlike the other templates in this repo (Rise/Fall, Accumulators, Digits)
> which are **Next.js** apps, the bot is a **[Rsbuild](https://rsbuild.dev) + React
> Router** single-page app. The commands, build output, and environment variables
> below differ accordingly.

## Prerequisites

- Node.js 18.18 or later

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
NEXT_PUBLIC_DERIV_APP_ID=your_app_id_here
NEXT_PUBLIC_DERIV_ENV=production
NEXT_PUBLIC_DERIV_REFERRAL_LINK=your_referral_link_here
GD_CLIENT_ID=
GD_APP_ID=
GD_API_KEY=
```

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_DERIV_APP_ID` | Deriv app id issued for your registered app. Drives OAuth login/sign-up and WebSocket connections. Without it, Log in / Sign up stay disabled. |
| `NEXT_PUBLIC_DERIV_ENV` | `production` for live Deriv endpoints; `preview` (or `staging`) for staging. |
| `NEXT_PUBLIC_DERIV_REFERRAL_LINK` | Affiliate referral link — optional. |
| `GD_CLIENT_ID` / `GD_APP_ID` / `GD_API_KEY` | Google Drive integration credentials for saving/loading strategies (optional). |

> These variables are injected at **build time** via Rsbuild's `source.define`,
> so re-build after changing them.

## Branding (`brand.config.json`)

The App Builder also writes branding into `brand.config.json`. Relevant `platform` keys:

| Key | Description |
|---|---|
| `platform.name` | In-app display name (header, tab title, favicon). |
| `platform.show_name` | `true` (default) shows the name next to the logo on desktop; `false` hides it. |

## Step 3: Local Development

```bash
npm install
npm run dev
```

The app is available at `http://localhost:4003`.

## Step 4: Build for Production

```bash
npm run build
```

This produces a static build in the `dist/` directory. Serve the contents of `dist/`
from any web server or static host.

## Google Drive integration (optional)

Saving/loading strategies to Google Drive stays disabled unless `GD_CLIENT_ID`,
`GD_APP_ID`, and `GD_API_KEY` are all set. Keep these credentials in the host's
environment settings; do not commit them to source control.

## Branding & White-labeling

Branding (logo, primary color, fonts, app name) is driven by **`brand.config.json`**:

- **Colors / fonts / app name** — edit `brand.config.json`, then run
  `npm run generate:brand-css`.
- **Logo** — add `public/logo.<png|jpg|jpeg|webp>`; without it, a letter badge is shown.
- **Theme** — a light/dark toggle lives in the header.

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
  independently before every new contract.
- **Strategy calculations:** tested EMA, RSI, and ATR calculations provide
  scalping (9/21 EMA) and day-trading (20/50 EMA) presets.
- **Deriv market-data adapter:** `supreme-fx-market-data.js` requests OHLC history
  through an existing authorized Deriv API instance, validates candle values,
  excludes the still-forming candle, and returns a BUY/SELL/HOLD analysis snapshot.
  It makes a one-shot history request; it does not create another socket, subscribe
  to a live stream, or place/modify orders.
- **Brand:** app name and theme are updated to SUPREME FX (gold / black).

### Important scope and limitations

The new market-data adapter is a tested integration boundary, not yet a visible
dashboard feature or automatic trading trigger. It must be called by a UI/controller
with the app's existing authorized API instance and a selected Deriv symbol/timeframe.
The EMA/RSI/ATR analysis is not yet wired into the Blockly execution loop or a
multi-market scanner. Signals are informational and are not independently validated
for profitability or future performance.

The current Deriv Blockly engine runs the strategy against its selected underlying
and contract definition; it is not a portfolio engine that simultaneously opens
multiple positions across every market. Supported symbols and contract types depend
on Deriv's live `active_symbols` and `contracts_for` responses. Forex CFD execution
requires a separate Deriv CFD API integration; the current proposal/buy flow is not a
general Forex CFD executor.

The 2% setting is a **maximum stake**, not a guarantee that every product has a fixed
2% account-risk outcome. The daily stop uses realized results reported when contracts
close; it cannot cap floating losses before Deriv reports a close. The daily ledger
is browser-local and can be lost if site data is cleared or another browser/device
is used. Stronger enforcement requires trusted server-side risk state.

This branch intentionally remains demo-only. Do not put account passwords, API
tokens, or other credentials in source control or browser-exposed build variables.
Authenticate through Deriv's OAuth flow. Test on demo and review API permissions
before considering any other deployment. Trading can lose money; no win rate or
profit is guaranteed.
