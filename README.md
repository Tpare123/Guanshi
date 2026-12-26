# 观市 · Guanshi

> [!CAUTION]
> **投资有风险，入市需谨慎。所有投资建议、趋势预测、挂单、止盈和止损示例仅供参考，不构成投资建议或收益承诺。请独立判断，盈亏自负。**

[English](README.en.md) · [下载 Windows x64 正式版](https://github.com/Tpare123/Guanshi/releases/latest) · [反馈](https://github.com/Tpare123/Guanshi/issues) · [MIT](LICENSE)

![Windows x64](https://img.shields.io/badge/Windows-x64-1674b9) ![v1.7.0](https://img.shields.io/badge/v1.7.0-stable-387860)

在同一个 Windows 桌面窗口里看 A 股、美国股票永续合约、数字资产和外汇。你可以先看一张 5 分钟 K 线，手动刷新趋势分析，再切到自选分析对比不同标的。美国股票永续合约与交易所上市股票存在区别。

## 快速上手

1. 从发布页下载 Guanshi-1.7.0-Windows-x64.zip 和 SHA256SUMS.txt。在 PowerShell 用 `Get-FileHash .\Guanshi-1.7.0-Windows-x64.zip` 核对。程序未签名，文件哈希只用于核对内容。
2. 完整解压到可写文件夹，打开 MarketDesk.exe。推荐 Windows 11 x64。无需登录、交易密钥或付费 AI 服务。
3. 打开右上角“数据源”看测速结果。选市场，搜索代码或名称，加入自选。滚轮缩放、拖动查看历史，按需启用 MA、MACD 等指标。
4. 点击右上角 GitHub 标志手动检查更新。退出后解压新版到新目录，备份并复制旧版 data 文件夹，验证后再清理旧版。回退使用原目录和对应备份。卸载前先备份，再删除解压目录。

## 如何阅读分析

> [!WARNING]
> **投资有风险，盈亏自负。预测与挂单建议仅供参考。杠杆可能放大亏损，止损价不保证成交。**

- 短期、长期分别对应当前周期的 10 根和 60 根 K 线。结合均线、波动、转折、成交量等展示依据。图表更新时手动分析保留快照，请核对分析时间。
- 自选分析分 A 股与美股合约／数字资产两表。排序、历史模拟与区间覆盖率不能代表未来胜率。样本、流动性或证据不足时可能没有可用方案。
- 合约数据含资金费率、持仓量、多空比例、主动买卖量和基差。公开带单持仓可能延迟或不完整。费用可编辑，实际费率、滑点和资金费可能不同。
- 汇率支持法币与稳定币、双向计算和精度设置。交叉报价和采样合成 K 线可能与实际成交存在差异。

## 数据、隐私与限制

本地保存自选、偏好和缓存于程序旁的 data 目录。程序直接向第三方请求所选标的、搜索词等行情信息，服务方可见网络地址。请勿分享 data、代理配置或未脱敏截图。检查更新访问 GitHub 公开接口，不发送自选。软件不连接交易账户、不执行下单。

行情来源包括腾讯、东方财富、新浪及 OKX 等，详见 [第三方说明](THIRD_PARTY_NOTICES.md)。使用前确认所在地及数据提供方的使用条件。MIT 仅涵盖本项目原创代码，不授予行情再分发或商标使用权。网络受限、休市或源时间滞后时请核对时间和缓存标记。直连可用性因网络而异。高缩放下若按钮超出屏幕，请调低显示缩放。

## 本地构建与参与

Windows x64、Node.js 24 和 npm。执行 `npm ci`、`npm test`、`npm run build`，再用 `npm start`。打包前从 Electron 官方 Releases 下载与锁文件一致的 electron-v45.1.0-win32-x64.zip 到 .downloads 文件夹，运行 `npm run package`。脚本会校验运行时哈希。请在干净目录构建。

制作人 **Tpare123**，开发使用 Codex 辅助。感谢 Electron、React、TradingView Lightweight Charts 和 GitHub Octicons。欢迎 Star、提交 PR 或 [Issue](https://github.com/Tpare123/Guanshi/issues)，附版本与脱敏复现步骤。

**风险提示　所有分析仅供学习参考，投资有风险，盈亏自负。**
