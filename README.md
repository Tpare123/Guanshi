# 观市 Guanshi ｜ Windows 看盘与自选批量分析

[English](README.en.md) · **[下载 Windows x64 便携版](https://github.com/Tpare123/Guanshi/releases/latest)** · [查看模拟结果](#demo) · [问题反馈](https://github.com/Tpare123/Guanshi/issues) · [MIT](LICENSE)

**自选里十几个品种都在涨，哪些还值得点开看？** 观市把 A股、OKX 美股永续合约、加密货币现货和永续合约放进一次扫描。你可以逐行对照趋势方向、挂单条件、扣费后的空间，以及支持这份判断的历史样本。碰到“偏涨、暂不挂单”，点开就能看原因。

> [!CAUTION]
> **投资有风险，盈亏自负。所有预测、投资建议、挂单价、止盈和止损仅供参考，不构成投资建议或收益承诺。程序不下单。**

Windows x64 · 中文界面 · v1.7.0 约 155 MiB · 无需 AI API Key 或交易账户 · 行情需要联网

*Windows watchlist screener for China A-shares, OKX equity perpetuals and crypto. Compare trend signals, fee-adjusted risk/reward and missing evidence in one scan.*

<a id="demo"></a>
## 一次扫描，四个品种，三种需要区别对待的结果

**下图是 v1.7.0 实际界面，使用虚构行情和模拟持仓。品种代码只作界面示例，所有价格均为测试值。** 选择「自选分析 → 长期 · 60根 → 全部市场」。先看最右边两列，再看价格。

![观市自选分析的模拟结果。BTC 和 AAPL 合约偏涨但缺少历史验证，ETH 数据不可用，A 股仅展示趋势。](docs/watchlist-demo-v1.7.0.png)

| 这一行 | 看到了什么 | 复盘时要区分什么 |
| --- | --- | --- |
| BTC 永续、AAPL 永续 | 偏涨，列有试算价，同时显示「样本不足」 | 两个品种故意用了相同的虚构 K 线。能算出价格，不代表历史上有足够的模拟成交支持它。 |
| ETH / USDT | 模拟数据源失败，价格留空 | 缺数据不等于看跌。其余三行仍有结果。 |
| 贵州茅台 | 日线偏涨，非连续交易时段，暂不挂单 | 趋势可以展示。这里未建立 A 股成交执行模型，不能套用永续合约的历史盈利频率。 |

一次操作覆盖三个市场，结果分两张表独立排序。A 股与场内 ETF 单列，美股合约和虚拟币合列。每个品种分别获取快照，**请看时间戳**。截图里的 60 根，在小时图是约 60 小时，在 A 股日线是 60 个交易日。想按相近跨度比较，先分别切换各市场周期。

## 同样偏涨，为什么一次给价格，一次暂缓？

把一个虚构永续合约的参考价固定在 100，支撑固定在 97–98，当前方向与收盘确认都设为偏涨。只移动上方阻力区，运行 [v1.7.0 挂单计算](https://github.com/Tpare123/Guanshi/blob/v1.7.0/shared/order-plan.js) 得到以下输出。

| 阻力区 | 方向输入 | 试算入场 | 止损 | 止盈 | 输出原因 |
| --- | --- | --- | --- | --- | --- |
| 110–111 | 偏涨 | 98 | 96 | 102 | 止损距离为 2，目标距离为 4 |
| 100.5–101.5 | 偏涨 | — | — | — | 近处阻力限制了空间，预估盈亏比低于 1.5 |

这是**规则演示**，不涉及真实标的。第二次的方向没有改变。你可以看到程序具体在哪一步放弃了价格方案。

<details>
<summary>自己复现两行结果（Node.js 24，无需联网取行情）</summary>

把下列代码保存为 v1.7.0 源码根目录下的 `demo.mjs`，执行 `node demo.mjs`。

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

预期先返回 `ready 98 96 102`，再返回 `wait` 和原因。这只测价格方案。完整分析还要检查数据、费用与历史证据。见 [价格测试](tests/order-plan.test.js) 和 [排序测试](tests/watchlist-analysis.test.js)。

</details>

## 哪些时候值得换工具？

| 如果你的日常任务是…… | 可以先选 |
| --- | --- |
| 收盘后逐个翻自选，再拿表格扣手续费，追查为什么没有价格 | **观市**。批量扫描后先看异常行和「依据与限制」，再回图表核对。 |
| 只想偶尔查一笔汇率或一只股票 | 浏览器或现有行情客户端，省去下载桌面程序。 |
| 只需要屏幕边缘的一条加密货币报价带 | [TickerBar](https://github.com/Corporal8065/TickerBar) 的桌面条形界面更贴合这个场景。 |
| 想让大语言模型读资讯、调用工具做研究 | 了解 [go-stock](https://github.com/ArvinLovegood/go-stock)。观市采用本地规则，判断可以逐项追查。 |

## 从第一次打开到复盘一组自选

1. **核对下载。** 在 [正式发布页](https://github.com/Tpare123/Guanshi/releases/latest) 选择 Windows x64 ZIP 和 SHA256SUMS.txt。v1.7.0 可用 PowerShell 执行 `Get-FileHash .\Guanshi-1.7.0-Windows-x64.zip`。核对哈希后完整解压到可写目录，打开 `MarketDesk.exe`。当前版本未签名，哈希只用于核对文件内容。
2. **检查行情。** 右上角「数据源」查看启动测速。A 股按日线、分钟、分时分别选择来源。OKX 线路切换保留同一合约。网络不通、报价过期或显示缓存时，先核对时间再分析。
3. **建立自选。** 搜索名称或代码，加到对应市场。用滚轮缩放、拖动查看历史，按需打开 MA、EMA、BOLL、成交量、MACD、KDJ 或 RSI。美股合约跟踪的是 OKX 永续合约，与持有美股股票有区别。
4. **看单个品种。** 在「趋势分析」或「挂单建议」点击「刷新分析」。短期看 10 根，长期看 60 根，分时按 1 分钟分析。比较实时预判与最近收盘确认，再查看支撑、阻力及历史范围。行情继续走，分析保留手动刷新时的快照。
5. **看全部自选。** 点「自选分析」，按市场和跨度筛选。收起窗口可让本次计算继续，重新打开查看进度。需要新的快照时点「重新分析全部自选」。

## 排序到底在算什么？

> [!WARNING]
> **历史盈利频率不是未来胜率，排序分不是预期收益率。投资有风险，挂单建议仅供参考，盈亏自负。止损可能无法按指定价格成交。**

- **先判断走势。** 比较均线排列、斜率和已确认的高低点，再结合可用的量价证据。图表上隐藏指标不会关闭分析规则。[趋势实现](shared/trend.js)
- **再判断空间。** 可编辑手续费、滑点及适用的资金费预算。费用不改变涨跌方向，但可能使净盈亏比低于 1.5，从而暂缓挂单。[费用计算](shared/fees.js)
- **最后看证据。** 至少 30 笔同向模拟成交才展示历史频率区间。具备有效方案、全期和最近 30 笔扣费后均值都为正时，用历史频率下界、止盈净空间和止损净风险排序。样本不足的试算单独标记。历史模拟没有完整还原每笔盘口、资金费或外部持仓。[历史模拟](shared/order-history.js) · [排序公式](shared/watchlist-analysis.js)

## 常见问题

**有没有不用 AI 密钥的 Windows 看盘软件，能同时看 A股和 OKX？**

观市可以。行情来自第三方网络接口，趋势与挂单规则在本机运行。无需配置大模型、登录交易账户或填写交易密钥。断网后只能利用已缓存的数据，无法获得新报价。

**合约资金费率、持仓量和多空比在哪里看？**

打开永续合约，查看资金费率和结算倒计时。「合约数据」还提供持仓量、历史资金费率、多空账户比、主动买卖量及合约基差。公开带单持仓会自动筛选，可能延迟或缺失。持仓变化不会自动改写上一次手动分析。

**为什么 A 股有趋势却没有挂单价？**

检查交易时段、复权口径和品种类型。指数或复权价格不会直接用作委托价。现货和 A 股不生成开空方案。切换到不复权也不保证出现价格。

**能把 USDT、USDC 换算成人民币吗？**

「汇率」支持法币和稳定币。输入任意一侧金额，另一侧会换算。支持互换和保留小数位设置。交叉汇率可能合并两条报价，采样合成 K 线不等于可成交价格。请求频率也不代表源报价的新鲜度。

**支持哪些电脑？数据放在哪？**

当前发布 Windows x64 中文版，已在 Windows 11 x64 测试。Windows 10 和 ARM 未实机验证。高缩放时可先最大化窗口或减小缩放。自选、设置、缓存保存在程序旁的 `data`。行情服务方可见请求的品种、搜索词和网络地址。手动检查更新访问 GitHub，不发送自选。反馈时请移除账号、代理、私人路径和自选截图。

**如何升级或卸载？**

点右上角 GitHub 标志检查更新。退出程序，备份 `data`，将新版解压到新目录并复制数据。确认正常再清理旧版，回退用原目录和原备份。卸载前先备份，再删除解压目录。

## 开发、许可与反馈

Windows x64、Node.js 24 和 npm。在干净副本依次执行 `npm ci`、`npm test`、`npm run build`、`npm start`。打包 v1.7.0 前，从 [Electron v45.1.0](https://github.com/electron/electron/releases/tag/v45.1.0) 下载 electron-v45.1.0-win32-x64.zip 到 `.downloads`，运行 `npm run package`。脚本核对运行时哈希。

制作人 **Tpare123**，开发使用 Codex 辅助。感谢 Electron、React、TradingView Lightweight Charts 和 GitHub Octicons。行情来源包括腾讯、东方财富、新浪及 OKX 等。使用前请核对所在地与服务方条款。[MIT](LICENSE) 仅覆盖项目原创代码，行情再分发与商标使用权请查阅各自条款。见 [第三方说明](THIRD_PARTY_NOTICES.md)。

如果它帮你省下逐个翻图的时间，欢迎点 Star。欢迎提交 PR，或在 [Issues](https://github.com/Tpare123/Guanshi/issues) 附版本、市场、周期和脱敏复现步骤。

**风险提示　投资有风险，所有分析与建议仅供参考，独立判断，盈亏自负。**
