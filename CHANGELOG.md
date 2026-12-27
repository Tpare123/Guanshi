# 观市 Guanshi v1.8.0 · Windows x64

> **投资有风险，盈亏自负。分析和挂单建议仅供参考。**
> **For reference only. Investing involves risk. You bear all gains and losses.**

## 存储位置

- 右上角齿轮 → 存储位置。打开数据目录，分别更改行情缓存、自选导出的位置，或恢复默认。新位置立即生效，旧文件保留在原处。
- 优先沿用原有数据。新安装一般使用程序旁的 data，程序在 C 盘或安装位置不可写时优先尝试其他固定盘。数据目录的「目录说明.txt」列出了各项用途。
- 下载 **Guanshi-1.8.0-Windows-x64.zip** 和 **SHA256SUMS.txt**。用 PowerShell 的 Get-FileHash 核对哈希。便携版未签名，已在 Windows 11 x64 测试。
- 从 1.7.0 升级请先退出，备份原 data，完整解压新版到新目录。首次启动前复制原 data 到新版 MarketDesk.exe 旁。保留旧程序和备份以便回退。行情时效取决于网络及数据源。

## Storage settings

Open the settings gear to locate your data, change market cache and watchlist export folders independently or restore defaults. Existing files stay in place. Fresh installations prefer a writable location outside C: where available. Existing profiles take priority.

Download the Windows x64 ZIP and compare its PowerShell Get-FileHash output with SHA256SUMS.txt. This unsigned portable build was tested on Windows 11 x64. Exit v1.7.0, back up data, extract the new build separately and copy the data folder next to MarketDesk.exe before first launch. Keep the previous folder and backup for rollback. Quote freshness depends on provider and network availability.

# 观市 Guanshi · v1.7.0

> **投资有风险，盈亏自负。所有投资建议和预测仅供参考，不构成投资建议或收益承诺。**
> **For reference only. Investing carries risk. You are responsible for your gains and losses.**

首个公开 Windows 版本。在右上角点击 GitHub 图标查看制作人、项目主页和发布记录，手动检查最新正式版。支持多市场 K 线、自选分析、合约数据与双向汇率计算。移除公开包的调试映射。数据源可能延迟或不可用，高缩放下建议最大化窗口。

First public Windows release. Open the GitHub panel to check for stable updates manually. Includes multi-market charts, watchlist analysis, derivatives data and FX conversion. Debug maps are excluded. Connectivity varies and high scaling can clip controls.

| Windows x64 | 用途 / Purpose |
|---|---|
| Guanshi-1.7.0-Windows-x64.zip | 未签名便携版，完整解压，启动 MarketDesk.exe / Unsigned portable app, extract and run MarketDesk.exe |
| SHA256SUMS.txt | 使用 PowerShell Get-FileHash 核对 / Compare with Get-FileHash |

升级前退出，备份 data 到新版本目录，保留旧版和原数据以供回退。Exit and copy your backed-up data folder into a fresh extraction. Keep the previous version and its data for rollback.
