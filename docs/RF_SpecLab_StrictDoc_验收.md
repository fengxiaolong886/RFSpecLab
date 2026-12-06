# RF SpecLab 第二轮验收 · StrictDoc

使用 Windows 上的 StrictDoc 0.32.1 原版和公开 ACLR 条款，完成了规范对齐样本。项目源码位于 `D:\ProjectCenter\RF-SpecLab\spec-bridge`。内部要求全部为虚构演示数据。

## 打开演示

解压 `RF_SpecLab_StrictDoc_演示.zip` 后打开 `index.html`。进入 **ACLR | 内外部规范映射**，从映射条目点开外部依据或内部要求，再沿反向链接返回。项目级追溯矩阵汇总这些关系。

| 样本 | 已验证 |
| --- | --- |
| `MAP-ACLR-01` | 一对一。固定 5 MHz E-UTRA 配对频谱和低端第一邻道，分别追溯外部测试判据及演示内部阈值。外部测试判据可继续追到 TS 37.104 的最低要求。 |
| `MAP-ACLR-02` | 一对多。一条内部记录要求关联两个各自保留频偏和出处的外部测量点。两个测量点都可以反向追溯。 |
| `MAP-ACLR-03`、`MAP-ACLR-05` | 显示并区分“确认无对应”和“待映射”。前者的确认范围限定在本轮样本。 |
| `MAP-ACLR-04` | 保留 V18.8.0 归档条款及其官方原文入口，另链 V18.9.0 的变化证据。已验证按“需复核”筛选时只返回这条映射。 |

## 复核边界

37.141 表 6.6.4.5.1-2 中，V18.8.0 的 1.28 Mcps UTRA、0.8 MHz、RRC 分支在 V18.9.0 的同表中移除。本轮人工对照并标记映射。原生筛选可以列出已标记的复核项，自动比对标准更新与自动标记仍是待补能力。 [V18.8.0，第 183 页](https://www.etsi.org/deliver/etsi_ts/137100_137199/137141/18.08.00_60/ts_137141v180800p.pdf#page=184) · [V18.9.0，第 181 页](https://www.etsi.org/deliver/etsi_ts/137100_137199/137141/18.09.00_60/ts_137141v180900p.pdf#page=182)

## 本地复现

以下命令启动 StrictDoc 的原生界面。打开 `http://127.0.0.1:18511/` 查看样本，按 `Ctrl+C` 停止服务。

```powershell
Set-Location -LiteralPath 'D:\ProjectCenter\RF-SpecLab'
& '.\work\strictdoc\.venv\Scripts\strictdoc.exe' server '.\spec-bridge' `
  --output-path '.\work\strictdoc\server-export' --host 127.0.0.1 --port 18511
```

以下命令生成只包含待复核映射的静态导出。完整双向追溯使用上面的原生界面或随附的完整演示。

```powershell
& '.\work\strictdoc\.venv\Scripts\strictdoc.exe' export '.\spec-bridge' `
  --output-dir '.\work\strictdoc\review-queue' `
  --filter-nodes 'node["STATUS"] == "需复核"'
```

下一轮沿用这些固定版本的条款证据，验证 TC21 载波配置和 ACLR 独立判定。
