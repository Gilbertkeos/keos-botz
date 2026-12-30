# SUPREME FX — External Integration Assessment

Date: 2026-12-30
Repository: Gilbertkeos/keos-botz
Scope: demo-only integration planning; no live-trading enablement.

## Existing application baseline

SUPREME FX is a React/Rsbuild single-page app using the Deriv WebSocket API. The README documents demo-account enforcement, a maximum 2% stake cap, a 4% daily realized-loss stop, and a manual EMA 9/21 + RSI scanner. The current execution engine is not a multi-market portfolio executor, and the existing proposal/buy flow must not be treated as a general Forex CFD executor.

## ZaynTrader / zayntrader.site — blocked pending identity and API verification

The exact domain supplied by the project owner is `zayntrader.site`. Public searches did not surface verifiable official API documentation for that exact domain. Search results surfaced similarly named but distinct services (Zentrader and ZynTrader); these must not be assumed to be the same provider.

**Do not connect credentials, scrape login pages, automate browser clicks, or send orders to this provider until its identity, official API documentation, demo environment, authentication method, and permitted automation policy are verified.**

Required evidence before implementation:
- Exact official product URL and legal provider identity.
- Official API/WebSocket documentation and supported endpoints.
- Demo/sandbox base URL and test credentials issued by the provider.
- Authentication and token scopes; confirm whether read-only access is possible.
- Symbol/contract mapping, order lifecycle, rate limits, and error codes.
- Written confirmation that third-party automated access is permitted.

## Elirox — integration path identified, user authorization required

Elirox publishes an official agent/MCP integration. Its documented remote MCP endpoint is:
`https://app.elxapi.com/public/v1/mcp`

The documented onboarding flow requires the account owner to create an API key in Elirox under Settings → Elirox Agent → API keys. The key's permissions are selected by the account owner. The public agent kit describes read operations (account, bots, assets, limits, prices and orders) and state-changing operations (launch/stop bots and manage trades); state-changing actions require explicit confirmation.

For SUPREME FX, begin with the minimum read-only permission set in a local/server-side secret store. Do not paste API keys into chat, commit them to Git, or expose them in browser-delivered environment variables. No Elirox account has been connected by this assessment.

## Grok / xAI — integration path identified, API key required

xAI publishes an API supporting text/reasoning and tool/function calling. Recommended design:
- Call Grok only from a trusted backend, never directly from browser code with a secret key.
- Send a bounded, sanitized market snapshot and the scanner's technical indicators.
- Require structured output: BUY / SELL / HOLD, rationale, confidence, invalidation level, and timestamp.
- Treat output as analysis only. Validate schema, freshness, symbol, and risk constraints locally.
- Do not expose any trade-execution tool to Grok in the initial demo phase.

No xAI API key has been configured and no Grok request has been made by this assessment.

## Proposed safe architecture

1. Deriv demo WebSocket remains the source of account and market data for the existing app.
2. A backend integration gateway handles external API credentials and outbound calls.
3. Grok produces advisory analysis only; it cannot call order placement.
4. Elirox begins read-only, separately from Deriv execution. Avoid duplicate or conflicting trade execution between Elirox and the Deriv bot.
5. ZaynTrader remains disabled until the exact provider/API is verified.
6. The existing demo-account guard, stake cap, and daily stop remain mandatory. No live account IDs, live tokens, or live execution path are to be enabled during this work.

## Current status

- Repository baseline inspected.
- Elirox official MCP path documented; connection awaits an owner-created API key and explicit authorization.
- xAI/Grok API path documented; connection awaits an xAI API key stored securely.
- ZaynTrader integration blocked by unverified exact domain/API.
- No external account connected; no trades placed; no live-trading settings changed.
