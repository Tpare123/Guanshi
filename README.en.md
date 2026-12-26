# Guanshi · 观市

> [!CAUTION]
> **Investing involves risk. All forecasts, trade ideas, entry levels, targets and stops are for reference only. Nothing here constitutes investment advice or a guarantee. You bear your own gains and losses.**

[简体中文](README.md) · [Windows x64 download](https://github.com/Tpare123/Guanshi/releases/latest) · [Issues](https://github.com/Tpare123/Guanshi/issues) · [MIT](LICENSE)

**v1.7.0** · A Chinese-language desktop dashboard for A-shares, US equity perpetual contracts, crypto and FX. Equity perpetuals differ from owning shares. No trading account, order execution or paid AI service is required.

## First run

Download Guanshi-1.7.0-Windows-x64.zip and SHA256SUMS.txt. Compare the PowerShell output of `Get-FileHash .\Guanshi-1.7.0-Windows-x64.zip` with the checksum. This build is unsigned. Extract to a writable folder and run MarketDesk.exe on Windows 11 x64. Use 数据源 to check connectivity, then search for a symbol, add it to your watchlist and select a chart interval. Try MA and MACD.

Click the GitHub icon to check stable releases on demand. Exit, back up data, extract the new release separately and copy your data folder across. Keep the original folder for rollback. To uninstall, back up your data and remove the extracted folder.

## Reading the charts

> [!WARNING]
> **Trade suggestions are illustrative only. Leverage amplifies losses and stop orders may not fill as expected. You bear the risk.**

Short and long horizons cover 10 and 60 bars of the selected interval. Refresh analysis manually to review trend, volatility, volume and historical ranges. Watchlist results separate A-shares from perpetuals and crypto. Historical outcomes and rankings cannot predict profits. Fees are editable. Public trader positions, funding, open interest, long/short ratios, taker flows and basis can be incomplete. FX supports two-way conversion, configurable precision, cross rates and sampled candles.

## Limits and privacy

The data folder stores local preferences, watchlists and caches. Quotes and searches contact external providers directly, exposing network addresses and requested symbols. Update checks contact GitHub without sending watchlists. Keep settings, proxies and raw screenshots private. See [third-party notices](THIRD_PARTY_NOTICES.md). Check applicable provider terms and local availability. MIT covers original code only. Quotes can lag, networks may block endpoints and high display scaling can hide controls.

## Build and contribute

On Windows x64 with Node.js 24, run `npm ci`, `npm test`, `npm run build` and `npm start`. For packaging put the official electron-v45.1.0-win32-x64.zip in .downloads and run `npm run package` in a clean project copy.

Created by Tpare123 with Codex assistance. Thanks to Electron, React, TradingView Lightweight Charts and GitHub Octicons. Stars, pull requests and redacted bug reports are welcome.

**For reference only. Investing involves risk. You are responsible for your own decisions and losses.**
