# SUPREME FX — AI Platform Integration Assessment

Status: assessment only; no external trading service is connected and no trades are enabled by this document.
Target environment: Deriv demo only.
Repository: Gilbertkeos/keos-botz

## Executive decision
Keep Deriv as the sole execution and account authority for the current SUPREME FX demo build. Treat ZaynTrader and Elirox as separate candidate integrations until their actual APIs, supported account types, and demo-mode behavior are verified. Do not route Deriv orders through either service based on branding or website claims alone.

## 1. ZaynTrader (zayntrader.site)
- The exact domain supplied by the project owner could not be retrieved during this assessment.
- Public search surfaced ZynTrader at zyntrader.com, describing white-label brokerage infrastructure (client terminal, CRM/back office, FIX/API bridge, liquidity integrations, copy trading).
- This is not sufficient evidence that zayntrader.site is the same provider, nor that it exposes a retail trading API compatible with Deriv.
- Decision: no SDK, endpoint, credentials, or code integration should be added until the owner supplies the correct accessible product documentation and confirms the legal provider identity.

### Required verification before integration
1. Confirm whether the intended provider is exactly zayntrader.site or zyntrader.com.
2. Obtain official API documentation and sandbox/demo endpoint details from the provider.
3. Verify authentication, market-data permissions, order lifecycle, rate limits, webhooks, and supported asset classes.
4. Confirm whether it is intended as a data/charting source, a brokerage terminal, or an execution venue.
5. Obtain written confirmation that the API can be used with the user's Deriv demo account. Never assume a FIX bridge can execute against Deriv.

## 2. Elirox AI
Public Elirox materials describe DCA, GRID, and TradingView-driven bots, plus an official MCP agent interface. The published MCP documentation identifies a remote endpoint and permission-scoped API keys. It also states that account-changing operations require explicit confirmation.
Important compatibility limitation: public material does not establish that Elirox can connect to or execute trades on Deriv. Its supported broker list and account-connection flow must be checked inside Elirox before any integration is attempted.

### Safe integration path
- Phase A — read-only evaluation: create a separate Elirox demo account; inspect account type, assets, limits, and available permissions. Do not provide API keys in chat, source files, screenshots, or public GitHub.
- Phase B — isolated adapter: only if Elirox confirms Deriv demo compatibility, implement an optional server-side adapter. Store the key in a server-side secret manager/environment, never in NEXT_PUBLIC_* variables or browser storage.
- Phase C — shadow mode: send signals for comparison only; no order placement. Compare symbol mapping, timestamps, prices, and signal decisions against Deriv.
- Phase D — demo execution: only after explicit user approval, verified demo-account identity, order-size limits, and an emergency stop. Keep live-account IDs rejected by the existing demo guard.

## 3. Existing SUPREME FX foundation
The repository is a React/Rsbuild Deriv WebSocket application. Existing source includes:
- src/services/deriv-market-data.service.ts: bounded, sequential OHLC history requests without persistent candle subscriptions.
- src/services/market-signal.service.ts: EMA crossover and RSI analysis returning BUY/SELL/HOLD.
- src/services/market-scanner.service.ts: builds a watchlist from active Deriv symbols.
- src/services/derivws-accounts.service.ts: Deriv account discovery and authenticated WebSocket URL flow.
- README.md: documents a demo-only execution profile, 2% stake cap, and a 4% realized daily stop, while also listing known limitations.
The current signal scanner is analysis-only; do not represent it as an AI model or as connected to Elirox. The README also notes that the current engine is single-contract oriented and that the scanner is not yet wired into the execution loop.

## 4. Proposed target architecture
Deriv demo WebSocket → Market data + symbol validation → SUPREME FX signal engine (EMA/RSI + later validated filters) → Risk gate (demo account, 2% stake ceiling, daily stop, trade cap) → Shadow / approval queue → Deriv demo execution adapter.
Optional providers (disabled by default): ZaynTrader only after official API and identity verification; Elirox AI only after Deriv-demo compatibility verification.
Provider adapters must not bypass the central risk gate. Provider failures, stale prices, unknown symbols, missing account balance, or uncertain account type must produce HOLD / no trade.

## 5. Mandatory safety and engineering requirements
- Demo-only: reject every account that is not positively identified as a Deriv virtual/demo account.
- Live trading: no live-account support, no live credentials, and no live order path in this phase.
- Risk: retain the configured 2% maximum stake ceiling; do not describe it as a guaranteed 2% maximum loss for every contract type.
- Daily stop: preserve the existing 4% realized-loss guard, while documenting that browser-local state is not robust enough for multi-device enforcement.
- Fail closed: no order when risk state, balance, contract specification, price freshness, or provider response is unavailable.
- Secrets: all third-party keys remain server-side; rotate any key accidentally exposed.
- Audit: log provider, account environment (demo only), symbol, signal, risk decision, and order result without logging credentials.
- Tests: mock provider responses; test timeout, malformed data, stale prices, duplicate signals, disconnect/reconnect, risk-limit breach, and live-account rejection.

## 6. Immediate blockers / owner inputs
1. A working official URL or API documentation for the exact zayntrader.site service.
2. Confirmation from Elirox support or its account UI that Deriv demo is a supported broker/account type.
3. A separately created Elirox demo API key with read-only permissions initially. Do not paste it into this repository or chat.
4. Confirmation of the exact Deriv demo account selected in the app through its normal OAuth flow; never share passwords or tokens.

## Conclusion
Proceed now with the native Deriv demo implementation and tests. Keep ZaynTrader and Elirox disabled behind feature flags until their identity, API contracts, and Deriv-demo compatibility are independently verified. This assessment does not connect accounts, launch bots, or place trades.