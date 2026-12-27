# Guanshi 观市 | Windows watchlist screener for A-shares, OKX perpetuals and crypto

[简体中文](README.md) · **[Download Windows x64](https://github.com/Tpare123/Guanshi/releases/latest)** · [Sample scan](#demo) · [Issues](https://github.com/Tpare123/Guanshi/issues) · [MIT](LICENSE)

**Your watchlist is green. Which charts deserve a closer look?** Scan mainland Chinese stocks, OKX equity perpetuals, crypto spot pairs and swaps in one pass. See the trend, conditional entry, upside after fees and evidence behind each result side by side. A bullish trend can still produce a “wait” decision, with a reason you can inspect.

> [!CAUTION]
> **Investing involves risk. Forecasts, trade ideas, entries, targets and stops are for reference only. Nothing here constitutes investment advice or a return guarantee. You bear all gains and losses. Guanshi never places orders.**

Windows x64 · Chinese interface · v1.8.0 portable ZIP, about 155 MiB · No AI API key or trading account required · Internet needed for fresh quotes

<a id="demo"></a>
## One scan, four instruments, three different outcomes

**Actual v1.7.0 output with synthetic candles and simulated positions. The symbols are labels. None of the prices are market quotes.** Choose 自选分析 → 长期 · 60根 → 全部市场 (Watchlist analysis → Long horizon, 60 bars → All markets). Start with the two columns on the right.

![Synthetic Guanshi scan. BTC and AAPL lack historical evidence, ETH data is unavailable, and the A-share row shows trend only.](docs/watchlist-demo-v1.7.0.png)

| Row | What happened | How to read it |
| --- | --- | --- |
| BTC and AAPL perpetuals | Bullish, with trial levels and 样本不足 (insufficient sample) | Both used the same synthetic candles on purpose. A calculated level can exist without enough historical fills to evaluate it. |
| ETH / USDT | Simulated feed failure, empty prices | Missing data is distinct from a bearish reading. The other three rows still complete. |
| Kweichow Moutai | Bullish on daily bars, outside continuous trading hours, no order | The A-share row reports the trend. There is no A-share execution model for estimating a historical fill record. |

The scan ranks mainland stocks and exchange-traded funds separately from US equity perpetuals and crypto. Each row carries its own timestamp and interval. **60 hourly bars span about 60 hours. 60 daily A-share bars span 60 trading days.** Set comparable intervals first if you want similar horizons.

## Same bullish signal, different order decision

Hold the reference price at 100, support at 97–98 and both the live and confirmed directions at bullish. Move only the resistance zone. These are the outputs of the [v1.7.0 order planner](https://github.com/Tpare123/Guanshi/blob/v1.7.0/shared/order-plan.js) for a fictional perpetual.

| Resistance | Input | Trial entry | Stop | Target | Decision |
| --- | --- | --- | --- | --- | --- |
| 110–111 | Bullish | 98 | 96 | 102 | Two units at risk for four units of potential upside |
| 100.5–101.5 | Bullish | — | — | — | Wait. Nearby resistance cuts reward/risk below 1.5 |

<details>
<summary>Reproduce both rows with Node.js 24, without market access</summary>

Save this as `demo.mjs` in the v1.7.0 source root and run `node demo.mjs`.

```js
import { buildOrderPlan } from './shared/order-plan.js'
const x = {
  direction: 'up', confirmedDirection: 'up', referencePrice: 100,
  atr: 2, fast: 98, market: 'crypto', kind: 'swap',
  actualAdjustment: 'none', tickSize: 0.1, horizon: 10
}
for (const low of [110, 100.5]) {
  const zones = { support: [{low: 97, high: 98}], resistance: [{low, high: low + 1}] }
  const p = buildOrderPlan({...x, zones})
  console.log(low, p.status, p.entry, p.stopLoss, p.takeProfit, p.reason)
}
```

Expect `ready 98 96 102` followed by `wait` and a reason in Chinese. This isolates the price rule. Full analysis also checks data quality, costs and historical evidence. See the [order tests](tests/order-plan.test.js) and [ranking tests](tests/watchlist-analysis.test.js).

</details>

## When would I choose this?

| Your usual workflow | A good starting point |
| --- | --- |
| Open charts one by one, subtract fees in a spreadsheet, then revisit skipped setups | **Guanshi**. Scan first, expand 依据与限制 (reasons and limitations) and revisit the relevant charts. |
| Check one stock or convert one amount occasionally | A browser or your existing quote app saves a desktop download. |
| Keep a narrow crypto price strip on screen | [TickerBar](https://github.com/Corporal8065/TickerBar) focuses on that desktop layout. |
| Use language models for news research and tool calls | Explore [go-stock](https://github.com/ArvinLovegood/go-stock). Guanshi uses inspectable local rules. |

## First run and Chinese controls

1. Get the Windows ZIP and SHA256SUMS.txt from [Releases](https://github.com/Tpare123/Guanshi/releases/latest). For v1.8.0, compare `Get-FileHash .\Guanshi-1.8.0-Windows-x64.zip` in PowerShell with the checksum. The build is unsigned. A hash verifies file consistency only. Extract fully to a writable folder and open `MarketDesk.exe`.
2. Open 数据源 (Data sources) for startup latency tests. A-share daily, minute and intraday sources are selected separately. OKX routing keeps the contract unchanged. Check timestamps and cache warnings when a route fails.
3. Search by name or symbol and add to 自选 (Watchlist). Scroll to zoom and drag to review older bars. Toggle MA, EMA, Bollinger Bands, volume, MACD, KDJ and RSI. US equity perpetual contracts differ from share ownership.
4. Open 趋势分析 (Trend) or 挂单建议 (Order ideas) and select 刷新分析 (Refresh analysis). Short and long mean 10 and 60 bars. The intraday line uses one-minute bars. Compare the live estimate with the last closed bar, support, resistance and historical range. The quote keeps moving while the analysis snapshot stays fixed.
5. Select 自选分析 (Watchlist analysis), filter by market and horizon, and expand individual rows. Collapse the panel to keep the scan running. Select 重新分析全部自选 to request fresh snapshots.

## What determines the ranking?

> [!WARNING]
> **Historical frequencies are not future win probabilities. Ranking scores are not expected returns. Trade ideas are for reference only. Stops may fill at worse prices. You are responsible for losses.**

- **Direction.** The [trend engine](shared/trend.js) combines moving average alignment, slope and confirmed swings with available volume evidence. Hiding chart indicators does not disable the rules.
- **Room after costs.** Editable fees, slippage and applicable funding allowances affect net reward/risk. They can block an order below 1.5 without changing the direction. See [cost calculations](shared/fees.js).
- **Evidence.** The interval needs at least 30 simulated fills in the same direction. Eligible plans need positive mean net results both overall and over the latest 30. The score combines a lower bound on historical profit frequency with net upside and downside. Trial plans with insufficient samples are labelled. Historical simulation cannot reconstruct every order book, funding payment or external position. See [history](shared/order-history.js) and [ranking](shared/watchlist-analysis.js).

## Frequently asked questions

**Can I scan A-shares and OKX without an AI subscription?**

Yes. The rules run locally without a model or exchange credentials. Providers receive quote requests over the network. Offline use is limited to cached data.

**Where are funding rates, open interest and long/short ratios?**

Perpetuals show funding and a settlement countdown. 合约数据 (Contract data) adds open interest, historical funding, long/short account ratios, taker buy/sell volume and basis. Public lead-trader positions are selected automatically and may lag or be incomplete. Updates to these positions do not rewrite a manual snapshot.

**Why does a bullish A-share show no order price?**

Check trading hours, instrument type and price adjustment. Indices and adjusted equity prices cannot produce executable levels. Neither spot nor A-shares receive short entries. Unadjusted prices alone do not guarantee a plan.

**Can I convert USDT and USDC to CNY?**

Use 汇率 (FX). Edit either amount, swap currencies or change decimal precision. Cross rates may combine two feeds. Sampled candles and indicative rates can differ from executable prices. Polling frequency does not guarantee fresh quotes.

**What systems are supported and where is my data?**

Windows x64 with a Chinese UI. Tested on Windows 11 x64. Windows 10 and ARM remain unverified. If scaling clips controls, maximize the window or lower display scaling. Watchlists, preferences and caches normally live in `data` beside the executable. Quote providers can see your network address, requested symbols and queries. Manual update checks contact GitHub without sending watchlists. Remove accounts, proxy settings, paths and personal watchlists before sharing screenshots.

**How do I update or uninstall?**

Click the GitHub icon at top right to check releases. Exit, back up `data`, extract a new copy separately and copy the data across. Retain the previous folder and backup for rollback. Back up your files before removing the extracted directory to uninstall.

## Storage in v1.8.0

Open the top-right settings gear → 存储位置 (Storage). Open the data folder, choose separate locations for market cache and watchlist exports, or restore defaults. Choose a parent directory. Changes apply immediately in dedicated subfolders. Old files stay in place. Reconnect an offline drive or reset the path.

Existing profiles are retained. The default is `data` next to the executable. New installations on C: or in a read-only location try another writable fixed drive first. Check the actual path in Settings. Read 目录说明.txt inside the data folder. Back up the active profile, any 数据位置.json redirect and external exports separately. Keep these files private. Copy the old data folder before first launch when upgrading from v1.7.0.

## Build, license and feedback

Use Node.js 24 and npm on Windows x64. In a clean copy run `npm ci`, `npm test`, `npm run build`, then `npm start`. To package v1.8.0, place the official [Electron v45.1.0](https://github.com/electron/electron/releases/tag/v45.1.0) electron-v45.1.0-win32-x64.zip in `.downloads` and run `npm run package`. The script verifies the runtime checksum.

Created by **Tpare123** with Codex assistance. Thanks to Electron, React, TradingView Lightweight Charts and GitHub Octicons. Sources include Tencent, Eastmoney, Sina and OKX. Check local availability and provider terms. The [MIT license](LICENSE) covers original code only. Data redistribution and trademarks are subject to separate terms. See [third-party notices](THIRD_PARTY_NOTICES.md).

If Guanshi saves you a round of chart switching, a Star is welcome. Contributions and [issues](https://github.com/Tpare123/Guanshi/issues) with the version, market, interval and redacted steps are welcome.

**For reference only. Investing involves risk. You bear your own gains and losses.**
