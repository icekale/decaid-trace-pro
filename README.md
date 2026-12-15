# Decaid Trace Pro

**Espresso as an instrument.** A quiet, Apple-inspired dashboard for real-time pressure profiling, flow control and shot replay.

<p align="center">
  <img src="media/trace-pro.gif" alt="Trace Pro v0.5.3 · 模拟萃取、逐点回看、曲线库、亮暗切换、三种布局和历史对比" width="960">
</p>

<p align="center"><strong><a href="media/trace-pro.mp4">观看 v0.5.3 完整演示 · Watch the 39-second demo</a> · 1080p</strong> · Recorded with simulated Decaid data from MockDe1 and MockScale</p>

The pressure curve stays front and centre: measured pressure, the recipe target and shaded pressure error, alongside inlet flow, in-cup flow, temperature and cup weight. A five-stage shot switches between flow-controlled pre-infusion and pressure-controlled extraction. Replay the cup, adjust upcoming stages right on the graph, and compare an uncommitted draft against the recorded shot.

**The demo uses Decaid's five-stage “Two spring lever machine to 9 bar” profile as an example.** The target profile, pressure and flow frames, and cup-weight samples are from a simulated Decaid run. The demo is not a live or predicted machine result; final cup weight follows the simulated Decaid scale. Changing a target draws a draft; it does not predict extraction.

## 安装 Trace Pro

[下载 Trace Pro 单一安装包](downloads/Decaid-Trace-Pro.zip?raw=1)

在 Decaid 的 **Launcher → Skins → 齿轮 → Install skin → ZIP file** 直接选择压缩包。安装后打开 **Trace Pro · 全景调压**。旧版用户也要选择这个新入口。Decaid 继续提供原有的曲线、豆子和萃取记录，新皮肤的显示偏好和快捷位在本机单独保存。

分段卡片放不下时，标题旁会标明滑动方向和总段数。窄屏工作栏边缘渐隐时，可左右滑动查看其余操作和设备状态。

首次使用跟随系统外观。点首页右上角 **设置** 旁的太阳或月亮就能切换亮暗。点首页的 **专业 / 经典 / 极简** 按钮，依次切换曲线图、动态杯和大字读数。分段编辑和逐点回看时自动显示专业视图。

## Install on Decaid

1. Download the ZIP above and keep it compressed. In Decaid, open **Launcher → Skins → ⚙ → Install skin → ZIP file**. Choose the file and open the installed skin.
2. Connect the machine and the primary scale in Decaid. For pressure-profile control, check **Launcher → Advanced → Gateway Mode → Tracking** and confirm the displayed recipe, dose, target yield and stages before brewing.
3. Tap the sun or moon next to **设置** for a one-tap theme switch. The skin remembers the choice. Return to the system theme under **设置 → 界面与读数 → 外观 → 跟随系统**.
4. Stage edits, dose, yield and temperature go into a next-cup draft. **应用配方 → 确认应用** updates the current Decaid workflow. Starting requires a separate confirmation. Stop sends the request immediately. A Generic Head Controller (GHC) machine starts from its machine-head button.

Changing Gateway Mode affects **all installed skins**. In `Tracking`, Decaid controls stopping at the saved target yield when a compatible primary scale is connected. `Full` permits a skin to control stopping; this skin intentionally never sends automatic stop, delayed stop or retries. `Disabled` does not permit skin start/profile-apply commands. Respect the mode you normally use with other skins; no skin silently changes it. Keep eyes on the machine. On loss of connection or scale, or an unconfirmed stop, verify the machine at its controls and stop it there if needed. **Never rely on a webpage to stop a machine.**

## 中文设置与曲线库

点首页左上角 **曲线库** 或当前配方名，按中文名、原名或作者搜索。窄屏可左右滑动分类栏。Decaid 0.9.5 的 94 条内置曲线均有中文显示名。曲线库按当前主机的可见记录显示，支持查看缩略图、分类、收藏、最近和自定义曲线。缩略图按各自峰值缩放，便于辨认控流曲线的起伏。

- **选择意式曲线** 点曲线预览各段，选 **载入草稿**，核对粉量、液重、温度和分段后点 **应用配方 → 确认应用**。要保存分段副本，点 **曲线库 → 另存当前曲线**。
- **五个常用位** 点首页的 **＋ 常用** 绑定曲线。点已绑定的位置预览，长按可更换或清空，左右拖动可排序。
- **专用方案** 在曲线库选择手冲与茶、手动、清洁或校准，核对后载入 Decaid。使用相应的专用工具或机头操作。
- **豆子与研磨** 点 **咖啡豆** 或带「豆」标记的当前豆名登记烘焙商、批次、烘焙日期和库存。选用批次后可设置磨豆机和刻度并带入下一杯草稿。库存由你手动更新，点 **调整库存 → 扣除一杯 → 保存批次** 按当前配方粉量扣减。
- **历史与对照** 点 **历史** 选一杯，查看指标、保存评分和口感笔记或复用配方。关联批次的记录可设为该豆最佳。点 **叠加参考曲线** 在专业视图用同色点线对照历史实测数据，点 **参考曲线** 查看差值或移除。差值按表格显示精度，用本页上杯减去所选记录。温度轴按本杯采样确定范围，同色短刻线对应各档水温。首滴时间根据秤重连续上升估算，出液时长从首滴算到当前或萃取结束。
- **设备操作** 首页底部提供蒸汽、热水、冲洗、秤归零、休眠和唤醒。改动参数后先保存，重新打开面板确认启动。运行时可直接点停止。

首页右上角 **设置** 有五个分区。

- **界面与读数** 可选跟随系统、亮色或暗色，切换首页布局，调整读数顺序、精度和自动回看。
- **曲线显示** 可调整线宽、线色、显示通道和压力偏差阈值，也可管理常用位。
- **萃取与秤** 可打开整杯和分段编辑器，调整网关模式、电子秤、热水按重停止和屏幕选项。机器空闲时点 **保存到 Decaid**，这些全局设置对其他皮肤也生效。
- **设备连接** 显示咖啡机、电子秤和网关状态，可重新连接。在水箱加满后标定满水位，百分比按水位高度估算。内嵌模式可返回 Decaid 主界面配对设备。
- **关于与帮助** 提供版本、操作说明、字体许可和离线演示。断开咖啡机后，也可以从首页进入演示。演示中的曲线、豆子、记录和设备读数使用独立示例数据，退出时清空。显示偏好会保留。

常用位、收藏、最近和最佳标记保存在当前设备的皮肤存储中。自定义曲线、豆批次、磨豆机、萃取记录和评分笔记由 Decaid 保存。

## Curve key

- **Solid lines:** samples received from Decaid; missing data is never interpolated.
- The dotted lines in the pressure, inlet flow, cup flow and weight colours show the selected reference shot.
- **Green solid / dashed:** measured and target pressure, in bar. Amber shading marks deviations above the threshold set in 曲线显示 (default 1 bar).
- **Cyan solid / dashed:** measured inlet flow and its flow-control target, in mL/s. A flow target appears only during flow-controlled stages, never as a pressure target.
- **Amber:** cup outflow, in g/s. **Purple:** measured cup weight. **Pink/red:** mix temperature.
- **Dashed lines ahead of the cup:** configured targets and nominal stage durations; stages may end earlier. **Purple line and nodes:** editable next-cup draft only; not measured data or a prediction of a changed recipe.
- Stage cards report their own average target deviation. Pressure error is not a taste score or an extraction-quality guarantee. Replay is in-memory until Decaid delivers the matching saved record. After machine/scale disconnection, the record may be partial.

## Build and tests

Requires **Node.js 22**, Info-ZIP `zip` and `unzip`. From this folder, run `npm test` and `npm run build`.

The build writes a reproducible `downloads/Decaid-Trace-Pro.zip` with the skin ID `trace-pro`. Pass a directory argument to `node build.mjs` to change the output folder. The package includes offline fonts, font and icon licences and fallback CSS for older browsers.
