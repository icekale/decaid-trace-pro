# Trace Pro for Decaid

**Already using Trace Pro?** If you installed via GitHub Release, `main` or `preview`, select **Skins → gear menu → Check for updates** in Decaid. For a fresh install, choose **[GitHub Release](#install-and-try-it)**.

[简体中文说明](README.zh-CN.md)　·　[Manual install (v0.105.0 ZIP)](https://github.com/icekale/decaid-trace-pro/releases/download/v0.105.0/Decaid-Trace-Pro.zip)　·　[中国大陆备用下载](README.zh-CN.md#中国大陆备用下载)　·　[Earlier walkthrough (2 min 20 sec, 1080p, two audio tracks)](https://raw.githubusercontent.com/icekale/decaid-trace-pro/trunk/media/trace-pro.mp4)

## Development build · Automatic sync to Quality Lab

In the browser holding your dial-in log, open **Settings → AI dial-in assistant → Sync automatically to Quality Lab**. Enabling it shares bag names and grinder models for all local drinkers with Decaid. Clients with access to the Decaid store can read these names. Trace Pro updates the lists on save or import, removes this browser's lists when disabled and retries after an outage.

Enable incremental sync in [Quality Lab 0.26.0](https://github.com/icekale/decaid/tree/main/quality_lab). Select the shared names from its bean and grinder lists after the next sync. Quality Lab manages saved batches, grinder defaults and per-shot settings separately.

## Trace Pro v0.105.0

Plan your next grind setting in **Today’s coffee**, compare pressure and flow against a reference shot, and revisit favorites from the bean trends chart. [Release notes and ZIP](https://github.com/icekale/decaid-trace-pro/releases/tag/v0.105.0)

- **After upgrading**, enable **Settings → AI dial-in assistant → Show AI dial-in on the home screen** to add the shortcut to your existing layout. Fresh installs show it by default.
- **Standalone Trace Pro AI users** can keep both skins installed. Disable automatic cleanup in Trace Pro AI and save a JSON copy under **Settings → Display → Export dial-in data** in v0.1.0-alpha.2. In the unified skin open **Settings → AI dial-in assistant → Backup and import**. Select a JSON file or paste the backup and tap **Preview import**. Review the counts and conflicts, then select **Confirm import**. Keep the original installation and backup until you verify the results.
- **Merge behavior** matches people and grinders by ID. Plans follow the recipe, grinder version and batch or bag. Notes use shot IDs and are read only for matching timestamps. Local values take priority. After an import writes data, review and re-enable automatic cleanup under History. Decaid supplies shot history, profiles and inventory. Use **Back up to Decaid** for display preferences, favorites and best-shot marks.

All four layouts support **AI dial-in**. In **Personal log**, choose a drinker and cadence. One shot a day prioritizes a comparable favorite, while consecutive tests prioritize the previous comparable shot. Set up each grinder's burrs, calibration, finer direction, step and RPM, then confirm the actual setting during review. Curve analysis runs locally. Optional online questions support OpenAI, DeepSeek, Claude and custom relays. The tablet can remember the service URL, protocol, model and API key.

## Changes in 0.105.0

- In **Today’s coffee**, choose a drinker and grinder, drag the scale or tap **Finer** or **Coarser**, and save the next shot plan. Expand **What informed this advice** to check the source shots. Confirm what you actually used during review.
- In **AI shot review**, solid lines show the current shot and dashed lines show the selected reference. With pressure and flow visible together, read pressure on the left and inlet and cup flow on the right. Tap a measured window to check averages, temperature and limits. Save your taste comparison to link it to the selected reference.
- **Beans & memory** groups shots by drinker, machine, recipe, bean batch and grinder. For older shots without a batch, use the same bag label in your profile and the shot notes, then confirm the grinder. Tap a trend point to open the original curves. Local queries cover recent shots, favorites and the last adjustment.
- **Ask the assistant** defaults to the question alone. You can add your taste goal to the question or include summaries of up to 12 comparable shots. Shot numbers follow chronological order. The date key stays on your device. Review the request before confirming the send.
- **Fixed-speed grinders** only need a grind setting. If the RPMs entered during shot review differ, the assistant pauses the comparison. With variable-speed grinders, confirm the actual RPM during review.
- **E61 pressure decline (8.4 → 6 bar)** shows measured pressure, inlet flow and cup flow even for a short hold. Bean trends skip deleted shots and continue loading.
- Before **rolling back to v0.104.2 or v0.104.3**, open **AI dial-in** in v0.105.0, then export and keep the JSON file from **Settings → AI dial-in assistant → Backup and import**. Both older versions read profiles, planned settings and standard notes. Only the newer version recognizes paused goals and the shot each plan came from. Editing a note or exporting again in an older version keeps only the fields it supports.
- **After upgrading again**, preview the original v0.105.0 backup. Compatible notes can recover ratings, flavors and feedback tied to a specific comparison shot. If a saved value differs, such as a taste you changed in the older version, the preview flags a conflict. Import keeps the entire local note and skips all backup fields for that shot.

## Changes in 0.104.3

- In **Settings → AI dial-in assistant → Online service settings**, enter your key, switch on **Remember API key on this device** and select **Save settings**. Use **Edit settings** to replace the key or change just the model. **Remove saved key** keeps the service settings. Set up the key for **Transcribe audio** separately.
- Select **Set up by phone** to paste a key on your phone. Scan the QR code, tap **Send to tablet**, then verify the six digits, endpoint and model on the tablet and tap **Confirm and save**.

## Brewing layouts

The animation and screenshots below show earlier releases. The unified version adds a dial-in switch in Settings.

Trace Pro is an espresso skin for Decaid. Track time and yield on the twin dials in **Minimal** or watch the glass fill in **Classic**. In **Pro**, overlay a favorite shot and adjust the pressure and flow curves for your next one.

One ZIP includes all four layouts, light and dark themes, and **English, 简体中文, 繁體中文, Español, 日本語 and 한국어**.

![One shot in Trace Pro v0.100.0, from Minimal’s twin dials to the filling glass in Classic and the pressure decline in Pro, then back to the final yield and a replay from first drop.](media/trace-pro.gif?v=0.100.0)

## Minimal

The orange dot on the timer marks the estimated first drop. The yield dial counts down the grams left and shows a check mark when the shot reaches its goal.

On landscape tablets, tap a milestone in the bottom bar to review the shot at that point. If a stop alert appears, it takes priority in the bar. Tap **Back to live** during a shot to get back to the dials.

<details>
<summary>See the readings at 15.5 seconds</summary>

![Minimal at 15.5 seconds. The left dial marks first drop at 4.3 seconds and the right shows 19.0 g in the cup with 17.0 g left.](media/en-minimal-live.png)

After **15.5 s**, the shot is **17.0 g** short of its **36 g** goal. The traces below show pressure holding near **9 bar** and cup flow steady at **1.65 g/s**.

</details>

## Classic and Pro

| Classic · Watch the pour | Pro · Check the pressure hold |
| --- | --- |
| ![Classic in light mode. The glass is 71% of the way to the target, with a dashed line above the crema.](media/en-classic-light.png) | ![Pro in dark mode. The highlighted hold stage shows 9.05 bar against a 9 bar target, 12 seconds into a 15-second stage.](media/en-pro-live.png) |
| Tap the glass to enlarge it. Scrub the chart after brewing to see the fill level at any point. | Compare the solid trace with the dashed target. Drag a handle up or down to adjust pressure or flow, and sideways to change the stage duration. |

In **Pro**, tap the four corners in the header to hide the toolbar and stage cards and enlarge the chart. During a shot, live weight, the target, stop alerts and **Stop** stay visible. Tap again or press Esc to restore the layout.

The animation and screenshots use the **Daybreak · Lever** profile in the v0.100.0 offline demo. To choose **Pro**, **Classic**, **Minimal** or **Daybreak**, tap the current layout name on the dashboard or open **Settings → Display → Home layout** and select a preview.

<details>
<summary>Minimal on a phone · Portrait and landscape</summary>

<table>
<tr>
<td width="26%"><img src="media/en-minimal-phone.png" alt="Portrait view with the timer beside pressure and the yield dial beside cup flow"></td>
<td width="74%"><img src="media/en-minimal-landscape.png" alt="Landscape view with both dials, stacked pressure and cup flow traces, and the red Stop shot button"></td>
</tr>
</table>

Tall phones pair each dial with its trace. Rotate the phone to see the dials side by side. **Stop shot** stays within reach in either orientation.

</details>

<details>
<summary>After the shot · Check the yield and replay peak pressure</summary>

![The finished shot took 25.8 seconds. The saved yield of 36.1 g reached the goal.](media/en-minimal-dark.png)

With **Replay after brewing** enabled, the dials keep the final readings. The check mark shows that the shot reached its goal. Set a dose to see the brew ratio. Tap **Peak 7.1s** to open the full trace at peak pressure, then **Exit replay** to return to the dials.

</details>

## Full walkthrough · Earlier interface

Same beans, two pressure settings. How different are the yields? Follow a Daybreak · Lever shot, align it with yesterday’s low-pressure shot at first drop, then drag the slider to compare them.

The full demo linked above shows an earlier version of Classic and Pro (MP4, 39 MB). Synthesized Mandarin narration plays by default. In players that support audio selection, choose **Music and effects** for just the pour, shot chime and original score. Both tracks share English and Chinese captions.

**Highlights**　0:06 Profiles · 0:18 Edit pressure · 0:40 Live extraction · 0:45 Cup view · 1:06 Replay first drop · 1:20 Shot recap · 1:36 Compare shots · 1:56 Trends and export · 2:08 Mobile layouts

*Recorded in Trace Pro’s offline demo.*

## Changes in 0.104.2

- If you tap Stop while a brew, steam, hot water or flush request is queued, Trace Pro retries Stop once if the same machine starts that operation on the same connection. After a data gap, tap Stop again if the machine is still dispensing. If the start request loses its reply, the same machine must report idle for 10 continuous seconds before you can start again. Check inventory manually for shots that start after you tap Stop. After a recipe or settings write conflict, check the machine and tap **Reload** before starting again.
- Cleanup calculates the retention period using the earlier of the tablet and Decaid clocks. Routine cleanup pauses if the latest shot has expired too or if at least 20 shots are due for deletion. Review the dates, count and retention period in **History → Auto-cleanup** and confirm again.
- If storage fills up, export your dial-in data from **Backup and import** before closing the skin. The backup includes session edits and recognized feedback from older notes. It reports damaged notes skipped and notes with unrecognized fields removed separately. To replace damaged local data, copy the raw data, select a valid backup, preview the replacement and confirm. Import fills missing fields on matching notes when existing values agree. The preview counts skipped plans above the 60-per-person limit separately.
- **Compare previous** searches across pages for the same machine and beverage. Trends exclude other beverages and records identified as belonging to another machine. Favorite matching starts with the latest eligible shot. The review distinguishes recorded doses from recipe doses.
- Improved light-theme contrast, screen reader labels, dialog focus and compatibility with older WebViews. The assistant flags truncated replies and refusals.

## Changes in 0.104.1

- The Settings gear now has eight evenly spaced teeth and a circular outline in Pro, Classic, Minimal and Daybreak.

<details>
<summary>Earlier releases · 0.104.0 to 0.7.1</summary>

## Changes in 0.104.0

- **AI dial-in** supports multiple grinders, drinkers, favorite shots and next-shot plans. The workspace loads on demand and interrupts analysis and online requests when brewing starts.
- **History** includes usable manual stops and scale-free shots in duration comparisons. Keyboard dictation, main-stage alignment and measured shot differences remain available with the assistant off.
- **Daybreak** improves stage progress, live readings and shot replay.

## Changes in 0.103.3

- **Minimal** makes both dials larger and the time and yield readings bolder. Large dials adapt the scale to the goal, marking a 40 g target in 10 g steps.
- Taller pressure and cup flow charts use heavier lines. On small landscape tablets, the charts stay below the dials when the shot ends.
- On landscape tablets, tap a milestone in the bottom bar to replay it. Milestones move to their own row when a stop alert or a draft for the next shot needs space.

## Changes in 0.103.2

- **Pro** gives pressure and flow curves more space during extraction and replay. A heavier pressure trace stands out against a lighter grid.
- Tap the expand icon in the header to focus on the chart without losing live weight, the target or **Stop**. Tap again or press Esc to return.
- On landscape tablets, shot milestones share a row with other controls when space allows. Stage cards group each target with its duration and average deviation.

## Changes in 0.103.1

- **Classic** moves the glass and readings to the left on landscape tablets, giving pressure, flow and temperature curves more room on the right. Tap the glass to enlarge it or scrub the chart to replay the shot.
- Stage cards span the width below the chart. Swipe through longer profiles to check each stage’s target, duration and average deviation.
- Short screens keep readings in one row during extraction and regroup them with the glass after the shot to leave more room for replay.

## Changes in 0.102.2

- **Classic** puts readings in a single row on short landscape tablets, leaving more room for pressure and flow curves. Stage names, time labels and the replay marker now have space around them.
- The active pressure or flow reading stands out from units and secondary text. Chinese labels use fonts already on the device, with no additional font assets or network requests.
- When comparing a reference shot or running the demo on a landscape tablet, tap first drop, peak pressure or another milestone in the toolbar to replay it. Milestones return below the chart when the shot ends.

## Changes in 0.102.1

- **Pro** gives pressure and flow curves more vertical space by default. More compact readings and stage cards leave room for the trace before, during and after a shot without changing the pressure or time scales.
- Tap **Expand** in the stage editor on phones and tablets to hide readings and drag curve handles. Live yield, stop warnings and the Stop button remain available during a shot.

## Changes in 0.102.0

- **Daybreak** is a new optional layout. Check your recipe against a sunrise, track live curves, yield and ratio while brewing, and review the finished shot. Taste feedback is available once the saved record matches the shot. Notes change only when you save.
- Tap the current layout name or open **Settings → Display → Home layout** to choose from four previews. The picker closes when brewing begins. **Pro remains the default** for new users. Existing layout and theme choices are preserved.
- Refined readings and device status in Pro and Classic. **Settings → Devices → Dashboard confirmations** now lets you turn off the Sleep and Wake prompts independently. Both remain on by default.

## Changes in 0.101.0

- During a shot, replay the trace or edit the next recipe without losing sight of the live yield, current target or Stop button. Warnings beside Stop flag a missing scale or an unconfirmed stop.
- On recognized DE1 models with the stock porcelain tank, the dashboard and device settings estimate water remaining in mL. Full-level calibration stays available above the volume table’s range.
- **Tare** now works with one tap. Sleep and Wake still ask for confirmation.
- Targets and deviations follow pressure or flow control. The editor marks changed stages and shows values and stage order before you apply a draft.
- Filter profiles by source and type, then compare a preview with the current profile. The shot recap offers quick taste feedback that updates notes only when you save.

## Changes in 0.100.2

- The Stop shot button uses a darker red so its white label retains at least 4.5:1 contrast, including hover and pressed states, in all three layouts and both themes.
- Curve-editing handles share a minimum 44 × 44 px touch area, including the compatibility stylesheet used by older WebViews.

## Changes in 0.100.1

- Tap the standby screen once in the Decaid app to wake the coffee machine and return to the dashboard.
- On Android and iOS, Trace Pro rechecks the machine when you unlock the screen or return to the app. It waits up to 15 seconds for the same machine to reconnect and report that it is asleep.

## Changes in 0.100.0

- **Minimal** marks the estimated first drop on the timer. The yield dial shows how many grams are left or over the target. A check mark appears when the measured yield reaches the goal.
- When the shot ends, the yield dial shows the brew ratio if the recipe includes a dose. The pressure and cup flow traces stay in view.
- On tall phones, the timer sits beside pressure and the yield dial beside cup flow. The dials use fewer ticks at smaller sizes and follow the system’s reduced motion setting.

## Changes in 0.99.0

- **Classic** pairs a glass with brass graduations and large readings for shot time, net yield and brew ratio. Tap the glass to enlarge it or scrub the chart to see the fill level at an earlier point.
- **Pro** labels stage targets before a shot and highlights the current stage on the chart and on its card during extraction. In replay, the crosshair shows measured pressure or inlet flow at the selected time.
- Drag a stage handle to see how much the target and duration have changed. On phones in landscape, the chart and the start or stop button share the available height.

## Changes in 0.98.1

- Japanese distinguishes espresso preinfusion from pour-over bloom. Korean labels distinguish dark and very dark roasts, calibration and compensation, and stage numbers and totals. Spanish distinguishes flow into the cup from stage conditions.
- Stage names now follow the pump mode for flow and pressure declines. Specialty profile previews include mL/s or bar for each target.
- The editor explains how stage weight advances the recipe and where to set the final stop weight. Save confirmations now name the operation in a complete sentence.

## Changes in 0.98.0

- Choose **Español**, **日本語** or **한국어** in **Settings → Display → Language**. Trace Pro also recognizes regional variants when you follow the system language.
- Search the 94 stock profiles in Decaid 0.9.5 by name in any of the six languages or by author. Spanish searches work with or without accents.
- The ZIP now includes the [MIT license](LICENSE). The installation guide recommends **GitHub Release** for new users.

## Changes in 0.9.7

- On Android and iOS, Trace Pro now tries to wake the machine once when you unlock your device and return to Decaid or switch back from another app. The machine must have been idle or asleep when you left, and the same machine must be asleep when you return.
- When the machine sleeps, Trace Pro shows the default Streamline.js standby image bundled with Decaid, along with the time and date. Tap to check the panel while the machine sleeps. The standby screen returns after 30 seconds of inactivity.

## Changes in 0.9.6

- **History** opens faster. Trace Pro reads shot summaries in batches where Decaid supports it and falls back to single reads on older versions. Closing the panel cancels reads still waiting. **Filters** loads its choices only when you open it.
- A live shot's statistics are now added up reading by reading instead of recalculated for the whole shot each time.
- **Profiles** draws previews only as rows scroll into view and reuses rows when you search or switch tabs. **Pinned profiles** fetch only their current version.
- While the machine is idle, live readings update without repainting the charts, and scrubbing a shot draws once per frame. Older tablets stay more responsive.

## Changes in 0.9.5

- When Decaid stops or aborts a shot itself, for example at its target volume or weight, Trace Pro no longer flashes the manual-stop warning while the machine winds down. If the machine is still pouring 4 seconds later, the warning appears.
- The **Profile not synced** block on Brew now clears as soon as Decaid stops reporting a failed profile upload. You no longer need to reload the page.

## Changes in 0.9.4

- **Classic** now shows a bottomless pour: the stream falls straight into a plain glass, with no spout or lettering.
- Start and Stop are safer on a slow or dropped connection. Pressing **Stop** during the start check cancels that start. If a start request goes unanswered, Trace Pro warns that it may still run, keeps **Stop** available and blocks a second start. Delayed or replayed machine and scale readings no longer confirm a stop or allow a start, and Stop never wakes a sleeping machine.
- Trace Pro asks you to stop manually when Decaid is not tracking the shot or tracking is unconfirmed, for example after a mid-shot reconnect or in Full or unknown gateway mode. Brew waits while Decaid reports that the profile has not reached the machine. Steam stays off when its target is below 135 °C.
- A reconnect no longer merges two shots into one curve, and the next shot's preheat no longer takes over the previous shot's stock deduction. A cup change hidden by a short scale dropout now marks the yield as uncertain.
- **Discard changes** also cancels a save that is still checking the record, and changing only the rating keeps your notes. Hot water shows its target temperature. Bengle pressure stages keep a 20 mL/s flow limiter. Saving a copy of an archived or deleted profile now tells you so instead of reporting it as added.

## Changes in 0.9.3

- In **History → Auto-cleanup**, review the preview and choose **Enable auto-cleanup → Allow auto-cleanup**. You can save a rule even when no shots have expired or the machine is asleep or heating. Deletion still waits for the machine to be idle and Trace Pro to be in the foreground.
- After reconnecting, tap **Reload** to review a fresh preview. Trace Pro keeps the selected period for the same machine and asks you to choose again if you switch machines.

## Changes in 0.9.2

- **Minimal** uses separate dials for time and net yield. The timer marks first drop and the yield dial shows progress toward the shot target.
- Pressure and cup flow now show their trends alongside peak pressure and average cup flow. With all five slots empty, the toolbar shows a single **Pin a profile** action.

## Changes in 0.9.1

- **History** previews pressure, inlet flow and cup flow together. Open a shot or **Shot recap** to see all five measured curves, including temperature and net yield. Solid lines show measurements and dashes show recorded pressure or flow targets.
- Choose a shot in History and tap **Overlay reference**. Open another shot to see the reference in matching dotted lines. Drag across the chart to compare both shots at the same elapsed time. The selected shot’s readings appear above the reference readings. A dash marks missing samples or time beyond the end of a shot. Tap a reading, the target or the reference name to toggle its curves. At least one measured channel stays visible.

## Changes in 0.9.0

- **History** shows a measured pressure thumbnail when samples are available. Open a shot or **Shot recap**, select pressure, inlet flow, cup flow, water temperature or net yield, then drag across the graph or move the slider to inspect all readings at that time. Gaps stay blank. Older records without samples still support ratings and notes.
- **History → Auto-cleanup** is off by default. Choose a retention period, review the dates, profiles and count, then tap **Enable auto-cleanup**.

## Changes in 0.8.1

- Trace Pro goes black and pauses chart rendering when the machine sleeps, whether automatically or manually. A scheduled wake or a wake at the machine restores the panel.
- Tap the black screen to view the panel while the machine stays asleep. Choose **Wake → Confirm Wake** to wake the machine. After 30 seconds of inactivity, the panel goes black again if the machine is still asleep.
- On supported devices, the embedded Decaid view dims to minimum brightness during sleep. To let the tablet lock on its normal timeout, open **Settings → Brew & scale** while idle, turn off **Keep display awake** and choose **Save to Decaid**.

## Changes in 0.8.0

- **Replay after brewing** keeps the measured curve until the next shot starts. It returns after rinsing, steaming or dispensing hot water.
- **History → Manage** supports selecting across pages, selecting a page, exporting the selection and deleting multiple shots. The confirmation highlights best shots and the reference.
- **Settings → Display → Shot sound** offers five sounds with a preview.

## Changes in 0.7.5

- **Revert one parameter.** To undo a preinfusion time change and keep the new target yield, tap **Revert** in the editor, then **Revert** beside **Max time** under **Preinfusion**. To discard the whole draft, including profile selection and changes to the stage list or order, choose **Revert all** and confirm.
- **Traditional Chinese.** Choose **Settings → Display → Language → 繁體中文**. Search the library using either Chinese script, the original profile name or the author.
- Fixed redundant stage temperature entries such as **94 °C → 94 °C** after reverting water temperature in older profiles.
- Fixed an intermittent chart drawing error when opening the skin in older browsers.

## Changes in 0.7.4

- In landscape, the panel keeps its width when the numeric keyboard opens during stage or recipe editing. If space is tight, the page scrolls to keep the active field and its unit above the keyboard.
- If you start a shot from the group head while editing, the active field moves up to make room for the Stop button.
- Your draft stays in place when you switch between target and duration, dismiss the keyboard or rotate the screen. After rotation the panel adapts to the new screen width.

## Changes in 0.7.3

- **Classic** now centers a handleless glass in both the standard and expanded views. The glass is slightly wider on narrow screens to make the liquid level and target easier to see.

## Changes in 0.7.2

- **Classic** adds an expandable cup. The level follows net yield and a check marks the target when reached. Idle scale weight stays out of shot progress.
- **Replay** keeps the cup in sync with the chart. Tap the first drop, brew, peak or decline time to inspect that moment. Tap it again to return.
- **Minimal** shows first drop, flow time and small yield, pressure and cup flow charts below the large readings.

## Changes in 0.7.1

- Scheduled wake now shows **Scheduled ready**. The same checks for a fresh machine snapshot, the workflow, group-head controls and scale apply to both ready states. While the skin is visible, a tap or keypress signals activity to Decaid at most once every 30 seconds.
- Each shot waits for its own saved record, even when the next shot has started. **Check stock** lists unresolved shots until you acknowledge them. Planned use without a scale, an unlinked batch and DYE2 management have separate status messages.
- Turning on **Deduct after a shot** designates this browser as the writer. To move it, enable the switch on the new device and confirm **Switch device**. Keep the designated device open. While assigned, only that device can deduct a shot manually. Upgrade all clients before switching. **Archive deductions** combines up to 100 completed entries older than 90 days per run and keeps their IDs for duplicate checks. Pending writes remain available for reconciliation.
- Backgrounding keeps open forms in this session. Reopening the same shot, bean or batch after the machine starts restores unsaved fields. Closing a modified form asks before discarding edits. Review restored values when a record changed elsewhere. Reloading or leaving the skin ends the session.
- Independent recipe edits merge automatically. Use **Resolve** for overlapping edits, then review the draft before applying. To save a separate profile, choose **Profiles → Save a copy**.
- History and trends cache up to 500 shot summaries by ID and modification time. Full JSON loads on export. The profile library refreshes recent usage on each visit and rechecks older pages after five minutes. Live charts reuse the grid between scale changes.

</details>

## Install and try it

For a first install, we recommend **GitHub Release**. Decaid downloads the latest stable version and lets you update it in the app. Manual ZIP installs require downloading and installing a new ZIP for each update. If you already have Trace Pro, see [Update or switch sources](#update-or-switch-sources). Screenshots show Decaid 0.9.5 on Linux.

### 1. Return to the Decaid dashboard

Open the **Decaid app**. From the espresso screen on Android, swipe inward from either side or tap the system Back button. On iPhone or iPad, swipe right from the left edge. If you see the device scan during first setup, choose **Skip device setup** to pair later.

Scroll down to the grid and tap the palette icon labeled **Skins** to open **Web Interface**. Its position depends on screen width and whether the dashboard shows Notifications.

<img src="media/install-dashboard.png" width="625" alt="Decaid dashboard with the Skins palette icon at the left of the second row in this layout">

### 2. Install via GitHub Release

Tap the gear at the top right of **Web Interface** and choose **Install skin → GitHub Release**.

Enter `icekale/decaid-trace-pro` in **Repository**, leave **Asset name (optional)** blank and tap **Install**. If Decaid cannot find the repository or download, remove any URL prefix, `.git` suffix or trailing slash.

<img src="media/install-github.png" width="375" alt="GitHub Release dialog with icekale/decaid-trace-pro in Repository and the optional asset name blank">

<details>
<summary>Alternative installation via GitHub Branch</summary>

Choose **Install skin → GitHub Branch**, enter `icekale/decaid-trace-pro` in **Repository**, leave **Branch** set to `main` and tap **Install**. The `main` branch tracks stable releases. The `preview` branch also receives newer prereleases. The repository opens on `trunk`, the development branch.

<img src="media/install-menu.png" width="625" alt="The Install skin menu with GitHub Branch highlighted between GitHub Release and ZIP file">

<img src="media/install-branch.png" width="365" alt="GitHub Branch dialog with icekale/decaid-trace-pro in Repository and main in Branch">

</details>

**Local ZIP**　[Download Decaid-Trace-Pro.zip](https://github.com/icekale/decaid-trace-pro/releases/download/v0.105.0/Decaid-Trace-Pro.zip) on the device running Decaid and keep it compressed. Choose **Install skin → ZIP file**, open Downloads and select the file.

**v0.105.0 SHA-256**　`664eb3f60822616398466995b17fb205f1e3ded6e60dd6a17218f89c21c4fdd5`

**Earlier versions**　On Decaid 0.8.1–0.8.8, tap **+ → ZIP file** at the top right. On 0.8.0, open the **Active Skin** dropdown and scroll to **Install from .zip...**

### 3. Open Trace Pro

After a GitHub install, wait for **Skin installed from GitHub**, then select **Trace Pro · 全景调压** under **Active Skin**. A local ZIP install selects it automatically. Tap **Go to skin** or **Open in Browser** on Linux.

<img src="media/install-active.png" width="625" alt="Active Skin shows Trace Pro · 全景调压 v0.7.5 above the Open in Browser button on Linux">

### Update or switch sources

- **GitHub Release or GitHub Branch**　Tap the gear → **Check for updates**. Decaid treats Release and Branch as separate sources, even for the same repository. If you installed from `main`, you can keep updating from that branch.
- **Local ZIP**　Download the new ZIP and install it again using **ZIP file**.
- **Switching sources**　If you see `already installed from`, Decaid has a copy from another source. To switch, first choose **Settings → Display → Favorites and bookmarks → Back up to Decaid** in Trace Pro. Once you can access the new source, open **Active Skin** in Decaid, tap the trash icon beside Trace Pro, confirm **Remove**, then repeat step 2. If needed, use **Restore from Decaid** under **Favorites and bookmarks**.

### First use

**Language**　Choose **Settings → Display → Language**. In Chinese, open **設定 → 介面與讀數 → 語言** or **设置 → 界面与读数 → 语言**. In Spanish, Japanese or Korean, follow the menu labels below.

- **Español** · Ajustes → Pantalla → Idioma
- **日本語** · 設定 → 表示 → 言語
- **한국어** · 설정 → 화면 → 언어

**System default**　Traditional Chinese and Cantonese locales use Traditional Chinese. An explicit Simplified Chinese script takes priority. Other Chinese locales use Simplified Chinese. Trace Pro recognizes regional variants of Spanish, Japanese and Korean. Other languages use English. Your manual choice is saved on this device.

**Offline demo**　Disconnect the machine in Decaid and select **Settings → About → Enter demo**. Try a profile, pull a simulated shot and open History. Exiting clears the sample data and keeps your display preferences.

For a connected machine, pair it and the primary scale in Decaid. While idle, check **Settings → Brew & scale → Gateway mode → Tracking → Save to Decaid**. This setting applies to every installed skin. [Machine controls and stopping](#machine-controls-and-stopping)

## From a profile to the next shot

| Choose a profile | Edit a stage |
| --- | --- |
| ![Profiles with filter tabs, previews and peak values](media/en-profiles-dark.png) | ![Dragging the pressure hold node shows changes in pressure and duration](media/en-editor-dark.png) |
| Tap **Profiles** or the profile name. Search by original name, translated name or author, then select **Load draft**. | Tap a stage. Drag its purple node vertically for pressure or flow, horizontally for duration. Use the stepper buttons for fine adjustments. |

When editing a stage on a phone or tablet, tap **Expand** to hide the readings and give the chart more room. Tap it again to restore the readings. Stop and warnings stay visible during a shot. Hold a purple handle to see the stage, target and duration. As you drag, the numbers in parentheses show how much each value has changed since you started dragging. Where handles overlap, the closest center wins. You can also select the exact stage from its card.

**Set the whole recipe** by tapping the dose, yield and temperature at the top. Check the stage limits, then choose **Apply → Apply recipe** to update the Decaid workflow. **Brew → Start** is a separate confirmation. To keep a variation, use **Profiles → Save a copy**.

**Revert one parameter.** Tap **Revert** at the bottom of the editor. If you changed preinfusion from 5 to 8 seconds and target yield from 36 to 40 g, tap **Revert** beside **Preinfusion → Max time · 8 s → 5 s**. The target yield stays at 40 g. For profiles with the same name and stage count, the apply dialog compares the draft with the current workflow. Reverting an individual edit still restores the value from the loaded profile. To discard the whole draft, tap **Revert all** and confirm.

**Keep five profiles within reach.** Tap an empty pin to assign a profile. Hold a pin to replace or clear it, or drag it to reorder. On a small screen, select an assigned pin in **Settings → Chart → Pinned profiles** and tap **Move left** or **Move right**. You can search all 94 stock profiles from Decaid 0.9.5 in any of the six languages. For example, search for *palanca tradicional* or *전통 레버* to find *Traditional lever machine*. Custom names, beans and notes keep their original spelling. The library opens on Espresso. Swipe the category bar for pour-over, tea and service profiles. Those use their dedicated Decaid tools or machine controls.

Open **···** beside a profile to review its versions or copy it to a draft. Change a stage and save a copy to keep the previous version. Decaid reuses profiles with identical execution parameters. Rename or archive custom profiles here and use **Archived** to bring them back. Usage counts and the latest rating come from shot history.

## AI barista and local review

Open **Shot recap** or choose a shot in **History → AI barista**. Check total time, estimated first drop, flow time and the stop reason. Tap a time window to inspect the measured traces. Toggle **Review saved shots automatically** under Display in Settings.

Classic Italian espresso focuses on the 9 bar hold. For **Gentle and sweet** and **Best overall pressure profile** (8.4 → 6 bar), compare the hold, time spent in the decline and pressure at the end of the shot. Adaptive v3 shows the last inlet reading before flow control and the initial flow target. The scale measures cup flow separately. Temperature follows the stage sensor. The review matches recipe steps, keeps the saved profile title and labels inferred legacy stages. Other recipes get general guidance.

Use **Dictate a note** to type or dictate with your keyboard. **Extract details** can prefill readings from Chinese dictation. Check the dial, RPM, roast (five levels from light to dark) and which direction grinds finer, then **Save local notes**. Use a shared bag label for shots without batch IDs. Exclude interrupted or test shots with a reason.

Local notes live in this browser’s Trace Pro site data. Deleting a shot in Trace Pro removes its local note. Deleting the shot elsewhere can leave the note on this device. Clearing site data removes both notes and local settings. Demo notes and notes saved while storage is unavailable last for the session. Save and export Decaid ratings and notes separately.

With the assistant off, shot history still offers keyboard dictation, measured differences between shots and main-stage alignment. With the assistant on, the analysis center includes valid manually stopped shots and shots without a scale in average duration. Comparisons show available measurements. Automatic favorite matching and grind suggestions skip these shots.

**History → Analysis center** reviews the current page. Use **Manage → Analyze selection** for shots across pages. Filter by profile, roast (including custom batch labels) or batch, select A and B and compare **Pressure, inlet and cup flow**. Align the main stage when both shots have a matching stage type. **Compare with a favorite from this batch** pairs the latest eligible shot (B) with the most recent earlier shot (A) you marked for repetition in local notes. Both shots must be in the filtered set and share a batch and recipe. Returning to the analysis center reuses the summaries and filters. Each comparison checks both records again.

**Ask the assistant** offers a local reading and optional API calls to OpenAI, DeepSeek, Claude or a custom relay. Use a CORS-enabled service. Direct Claude requests use x-api-key for keys starting with sk-ant-api and Bearer for other tokens. You can also select either method manually. OpenAI, DeepSeek and relays use Bearer. You can save the method. By default, credentials last only while the panel is open. For a relay, enter its HTTPS base URL (e.g. `https://relay.example/v1`), protocol and model. **Test connection** sends a fixed phrase. Questions default to text only. Optionally include a summary of one or two shots with measurements and confirmed feedback. Check **Preview request** before **Confirm and send**. Responses are plain text. Machine controls stay with the operator.

**Remember a key on your personal tablet**. Trace Pro uses AES-256-GCM to encrypt keys in the skin’s IndexedDB. Questions and transcription each have their own key, bound to the provider, endpoint, protocol and authentication method. Enter the key again after changing these settings. Saved keys survive panel closure, brewing and app restarts. Trace Pro decrypts the key when you test or confirm a request and excludes it from backups and exports. Anyone using this skin on your device and code running on its origin can use the key. Clearing site data or switching browsers requires a new setup. Where encrypted storage is unavailable, enter a temporary key for the current panel.

**Set up by phone**. Connect both devices to the same trusted Wi-Fi. In **Online service settings** or **Transcribe audio**, select **Set up by phone**. Keep the tablet on this screen. Open the QR code with your phone camera, choose the service, paste the key and tap **Send to tablet**. Check that the six digits, endpoint and model match on both devices, then tap **Confirm and save** on the tablet. This replaces the saved key for that feature. Pairing ends after three minutes, when brewing starts or when the tablet leaves this screen.

Decaid serves the phone page over local HTTP. The QR code contains temporary pairing data. The phone encrypts the settings for the tablet before handing them to Decaid. The tablet requests deletion of the temporary record on receipt or cancellation. A lost connection can leave encrypted data in Decaid storage. The tablet discards the temporary private key when pairing ends.

In the embedded Decaid view use keyboard dictation. **Transcribe audio** lets you separately choose OpenAI or a compatible relay. Confirm to send the selected clip and transcription parameters, then edit the text. If you edit the draft while waiting, review the result and choose **Append transcript**. The keyboard and API process audio separately. Tests, questions and transcription may incur charges. Closing the panel, backgrounding the page, losing the connection, switching machines or starting a shot clears temporary tokens and aborts pending requests.

## Compare two shots

Open **History → Filters** to narrow the list by beans, batch, grinder, a profile chosen from your history or rating. Keywords search partial profile names and tasting notes. Select a shot, tap **Compare as A**, then choose B. Align the curves by start or first drop and drag the cursor to read both samples. Gaps and missing values show a dash. Set either shot as a reference to keep it across restarts.

**Shot recap** appears in the toolbar after a complete shot with measured yield has been saved. Review target error, rate the shot, add notes or compare with the previous shot. **Brew again** opens the usual confirmation for the current recipe. **History → Trends** shows 7 or 30 local calendar days. Variation is the population standard deviation of available values. Coffee usage uses the recorded dose or the recipe dose.

Apply any filters first, then open **History → Manage**. Choose shots individually or use **Select page**. The selection follows you across pages. **Export selected** saves a CSV summary or JSON with the original records and samples. Tap **Delete** to review the count, dates, profiles, best shots and reference before confirming. Deletion is permanent and stock deductions stay in effect. Unconfirmed shots stay selected for review and retry.

You can also export a page, a pair or a reporting period as CSV or JSON. Open a single shot for a PNG pressure chart. In a WebView that blocks downloads, select the text or save the image from the preview.

**History → Auto-cleanup** can keep the last 7, 30, 90, 180 or 365 days. Review the preview, tap **Enable auto-cleanup**, then **Allow auto-cleanup** in Trace Pro. No system file permission is needed. You can save a rule even if no shots have expired or the machine is asleep or heating. After a connection change, tap **Reload** to review a fresh preview. Select a new period if you switched machines.

Cleanup runs only while Trace Pro is in the foreground and the machine is idle. It checks every 24 hours after the first run. A missed check runs when the idle dashboard is next visible. Open the same menu to see the active rule and last result or turn cleanup off.

Cleanup permanently deletes expired espresso records, samples, ratings and notes for the selected machine from Decaid, including shots outside the current filters. Stock deductions stay in effect. It keeps the latest shot, the dashboard replay, best shots, favorites marked for repetition and the reference on this device. It skips records without a valid timestamp or matching machine serial number. Cleanup settings stay in this browser and protection uses local marks. Unconfirmed deletions are retried at the next check.

**Settings → Display → Replay after brewing** is on by default. The measured curve stays on the dashboard until the next extraction begins and returns after rinsing, steaming or dispensing hot water. Tap **Next shot** to preview the recipe and **Last shot** to switch back. On reopening, Trace Pro restores the latest Decaid record if it is an espresso shot with usable samples and a matching machine serial number.

Drag across the chart to inspect a sample. Open **History**, select an earlier shot and tap **Overlay reference**. Tap **Reference** on the dashboard to see the numbers or remove the overlay.

| Solid lines show this shot. Dots show the reference. | Change = last shot on this screen − selected shot |
| --- | --- |
| ![Pressure, inlet flow, cup flow and weight aligned by elapsed time](media/en-overlay-light.png) | ![First drop, peak pressure, average flow, duration, flow time and yield](media/en-comparison-light.png) |

In this example, first drop arrived **0.8 s earlier** and peak pressure rose **2.50 bar**. The last shot also yielded 5.0 g less. Choose **Reuse recipe** in the earlier record to bring its profile, dose, yield and grinder settings into a new draft. If the historical dose or yield is missing, the confirmation lists values carried over from the current workflow. An explicit 0 g still disables weight-based stopping.

<details>
<summary>How to read the chart</summary>

- **Solid lines** map pressure (green, bar), inlet flow (blue, mL/s), cup flow (amber, g/s), yield (violet, g) and mix temperature (pink, °C). Tap inlet flow, cup flow, temperature or yield to toggle its trace. Missing samples leave gaps.
- **Dashed lines** show the active pressure or inlet-flow target. The plan ahead uses the configured maximum stage times. Exit conditions may shorten a stage.
- **Amber shading** marks pressure error above the threshold in **Settings → Chart**. Each stage card shows its own average absolute error in the active control unit.
- **Flow control** shows **Check** when inlet flow differs from the target by more than 0.5 mL/s. If pressure has reached the stage cap and flow is more than 0.5 mL/s below target, the display shows **Pressure cap** instead.
- **Purple nodes** show the next-shot draft. The recorded shot stays available beneath the edit. **Dotted lines** add reference pressure, inlet flow, cup flow and yield. The temperature axis follows this shot alone.
- **First drop** is estimated from sustained weight gain. **Flow time** starts then. The comparison uses the displayed precision. A disconnected scale or machine can leave an incomplete record.

</details>

**Reading yield.** After swapping cups before flow, allow the scale to settle. A sudden weight change after first drop can make net yield and average cup flow unreliable. Missing estimates appear as “—”. Leave the cup in place for up to four seconds after stopping to capture a stable yield including drips. The dashboard and history prefer a positive saved yield. When the saved value appears to include the cup and final drips, Trace Pro estimates net yield from the samples. A history record without settling samples uses the last measured net yield, which can be lower than the settled dashboard value. An implausible increase across a scale outage leaves yield and average cup flow blank. Trace Pro retries when Decaid takes longer to save a shot.

## Set up the dashboard

Tap the current layout name while idle to open the four previews. The check mark shows your selection. The picker closes when brewing starts. Trace Pro remembers your layout on this device independently of the light, dark or system theme. New installations and reset settings use **Pro**. Editing opens the full-width Pro chart. The sun or moon beside **Settings** changes the theme in one tap.

- **Daybreak**. Check the current profile, dose, target yield, brew temperature and maximum time against the sunrise. Tap the numbers to edit the recipe. During a shot, follow the stages, chart, yield gauge and brew ratio. Tap **Replay chart** in the header or a milestone below the chart to review a moment. The timer and yield stay live, and **Stop** remains available. **Edit next shot** opens a draft you can apply once the machine is idle. With automatic replay enabled, a completed shot shows a summary and **Brew again**. Taste feedback appears once the saved record matches this shot. Choose a response, review your notes and save them in the recap.

- **Pro**. On wide screens the default layout groups the active pressure or inlet flow reading with its target and deviation. Hiding or reordering readings takes precedence over this grouping. Tap a reading with an eye icon to toggle its trace without hiding the value. Before brewing, the chart labels pressure and inlet flow targets where space allows. During a shot, the strip above the chart and the stage card highlight the same stage. A reading of **4.9 / 5 s** means that 4.9 seconds separate the first and latest samples in a stage with a 5-second limit. In replay the stage times follow the cursor. The crosshair shows measured pressure or inlet flow for the selected sample. When the channel is hidden or the sample is missing, the cursor shows time alone.
- **Classic**. Before brewing, check the recipe’s maximum time and target yield by the glass and the scale weight in the footer. During a shot, the large digits show elapsed time and net yield. Set a dose to see the brew ratio. The brass arc and percentage track progress toward the dashed line. A check appears at the goal. Turning off stop by weight hides the target markings. The stream and ripples in the crema follow cup flow and stay still with reduced motion enabled. Tap the glass to enlarge it and tap again to shrink it. Tablets keep the chart in view. On phones the glass fills the chart area. Custom colors in **Chart** take precedence over the Classic palette.
- **Replay**. Drag the chart or tap the first drop, brew, peak or decline time. In Pro on wide screens, these markers sit beside the timer during extraction. In Classic on landscape tablets, look in the toolbar when using a reference shot or the demo. If extraction is still in progress, the **Live** timer and yield keep updating while the chart cursor marks the selected time. Classic shows the cup level and readings at the selected moment. Minimal and the Daybreak summary temporarily open the Pro chart. Tap the selected time again or choose **Exit replay** to return. Switching to Minimal or Daybreak also exits replay.
- **[Minimal](#minimal)**. At rest, check the scale weight, maximum profile time and target yield. During a shot the timer marks the estimated first drop and flow time, extending its range in one-minute increments. The yield dial shows progress, grams left or over, and a check mark at the goal. After the shot it shows the brew ratio when the recipe includes a dose. With reduced motion enabled, the arcs update directly with each sample. Tall phones pair time with pressure above yield and cup flow. Scroll down for shortcuts on very short landscape screens.

[Compare Classic and Pro during the shot](#classic-and-pro)

[Watch the cup fill at 3× speed, then replay first drop, peak pressure and decline (14 seconds with sound)](https://raw.githubusercontent.com/icekale/decaid-trace-pro/trunk/media/trace-pro-cup.mp4)

- **Beans** tracks roast batches, roast date, grinder and setting. Select **Use batch** to prepare the next shot. Check remaining doses, reuse a grind setting and see the top-rated shot. The low-stock threshold defaults to 54 g. Use **Adjust stock** for corrections.
- **Stock deduction** in Trace Pro is off by default. When DYE2 manages inventory, Trace Pro leaves deductions to DYE2. Otherwise confirm a deduction in the shot details or enable **Settings → Display → Deduct after a shot** on one device. Trace Pro uses the saved shot ID and the observed pouring stage, even without a scale. Keep the skin open through saving. Interrupted sessions or missing records can require a manual stock check. If a write is uncertain, check the batch balance. Decaid offers no atomic cross-device stock update.
- **History** stores ratings and tasting notes. Mark a favorite shot for a bean to find it again from the bean details.
- **Shot sound** is on by default. In **Settings → Display → Shot sound**, choose Classic ding, Soft bell, Wood tap, Double chime or Rising trio and tap **Preview sound**. Muting keeps your choice. Trace Pro tries to enable audio on opening or resuming, including for shots started at the group head. If the browser requires a gesture, tap the page or choose **Preview sound**. The selected sound plays once after sustained weight gain, a matching shot completion event and an idle machine. Preheat cancellations, maintenance, disconnects and history playback stay silent. The demo supports the same sounds. Use your device’s media volume.
- **Display** controls language, theme, layout, reading visibility and order, precision, focus during shots and automatic replay. **Chart** controls trace visibility, colors, line weight, pressure error and pins. **Devices** shows connections and offers tank-level calibration after a refill.
- **Water remaining** appears beside the level and in **Settings → Devices** on recognized DE1 models with the stock porcelain tank, including DE1 PRO. Trace Pro adds 5 mm to the reported level, rounds down to whole millimeters and looks up the volume in Decent’s CAD table. For example, 48 mm gives ≈1559 mL. Above the table range, the estimate stays at ≈2058 mL and the raw level remains available for calibration. The tank gauge uses estimated volume until you calibrate it, then shows the percentage of full height. Calibration does not change the milliliter estimate. The refill warning uses the raw level. Bengle and unknown models show the level alone. [Tank comparison](https://decentespresso.com/compare) · [Height correction](https://github.com/decentespresso/de1app/blob/2748bbcd98fb5db5ee3055fece9b9ae3c915fce6/de1plus/de1_comms.tcl#L559-L565) · [Volume table](https://github.com/decentespresso/de1app/blob/2748bbcd98fb5db5ee3055fece9b9ae3c915fce6/de1plus/vars.tcl#L4285-L4367)

Decaid stores profiles, beans, batches, grinders and shot records. This device stores display preferences, pins, favorites, recently used profiles and best-shot marks under the skin ID `trace-pro`. Before switching tablets or browsers, choose **Settings → Display → Favorites and bookmarks → Back up to Decaid**. Connect to the same Decaid instance and choose **Restore from Decaid** to recover pins, favorites, recent profiles and best-shot marks. Each backup replaces the previous one. If this device has no pins, favorites or best-shot marks, Trace Pro asks again before replacing the backup, even when recent profiles are present. New backups include display preferences, colors, sound, tank calibration and the reference shot. After restoring on another device, check tank calibration and enable automatic deduction only on your chosen device. Earlier backups restore bookmarks only.

## Machine controls and stopping

Trace Pro uses **Tracking** to apply recipes and start shots. Decaid handles the saved yield target with a compatible primary scale. In **Full** mode, the skin is responsible for stopping and Trace Pro requires manual stopping. **Disabled** blocks applying profiles and starting shots. On GHC machines, use the group-head button to start.

**Stop** stays available while a start is pending. If live data stalls, Trace Pro first checks that Decaid is connected to the same machine serial number. A Bluetooth disconnect during a shot triggers a warning. Reconnecting the same machine preserves the trace with a gap. Changing machines clears the trace. Steam shutdown allows up to eight seconds for confirmation. **Machine stopped** requires an idle snapshot. If a recipe write is unconfirmed, check the machine and recipe and use **Reload** in the message bar. Watch the machine during extraction. If the connection or scale drops, or a stop is unconfirmed, check the machine and stop it at its controls if needed. For steam, hot water and flushing, save changed settings and reopen the panel to start. On the dashboard, **Tare** acts immediately.

**Sleep and wake**　In **Settings → Devices → Dashboard confirmations**, you can turn off **Confirm before sleep** and **Confirm before waking** independently. Both are on by default. Turning either off makes the corresponding dashboard button send its request with one tap. Changes take effect immediately and do not affect standby taps or automatic wake.

When the machine reports sleep, Trace Pro shows the default Streamline.js standby image bundled with Decaid, whether sleep started automatically or manually. The time and date appear at the bottom even if the image is unavailable. On supported devices, the embedded Decaid view caps standby brightness at 10% and restores the previous brightness when the panel returns. In the Decaid app, tap the standby screen once to wake the machine and return to the panel. In a browser, tapping opens the panel. While the machine sleeps, the standby screen returns after 30 seconds of inactivity. A scheduled wake or a wake at the machine restores the panel automatically.

On Android and iOS, Trace Pro waits up to 15 seconds for the machine's status and serial number when you unlock the device and return to Decaid or switch back from another app. If the machine was idle or asleep when you left and the same machine is asleep when you return, Trace Pro sends one wake request. To wake the machine manually, tap **Wake** at the bottom and confirm if prompted.

To let the tablet lock on its normal timeout while the machine sleeps, open **Settings → Brew & scale** while idle, turn off **Keep display awake** and choose **Save to Decaid**. This setting applies to all skins.

## Compatibility and build

Verified with Decaid 0.9.5 using MockDe1 and MockScale. Layout checks cover 320–1280 CSS pixels and the fallback stylesheet. Chromium 88 is the estimated minimum for the fallback. Physical hardware and older Android WebViews still need device testing.

With Node.js 22 and Info-ZIP (`zip` and `unzip`), run the following from the repository root.

```sh
npm ci
npm test
npm run build
```

The reproducible build writes [downloads/Decaid-Trace-Pro.zip](downloads/Decaid-Trace-Pro.zip) with all six languages and local fonts. The ZIP includes the [MIT license for Trace Pro](LICENSE) and the separate [font and icon licenses](src/FONT-LICENSES.txt).
