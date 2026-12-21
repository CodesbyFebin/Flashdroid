/* ================= section renderers: part 2 ================= */
function secRoot(){
  let html='';
  html+='<div class="panel"><h2 class="sub">ROOT DECISION HELPER</h2><div class="flexr">';
  html+='<label class="tiny">Root partition <select id="rootquiz-part" class="selectbox"><option value="init_boot"'+(S.rootQuiz.partition==='init_boot'?' selected':'')+'>init_boot (launched Android 13+)</option><option value="boot"'+(S.rootQuiz.partition==='boot'?' selected':'')+'>boot (older launch)</option></select></label>';
  html+='<label class="tiny">GKI kernel? <select id="rootquiz-gki" class="selectbox"><option value="yes"'+(S.rootQuiz.gki==='yes'?' selected':'')+'>Yes — GKI 2.0</option><option value="no"'+(S.rootQuiz.gki==='no'?' selected':'')+'>No / unsure</option></select></label>';
  html+='<label class="tiny">Plan to relock? <select id="rootquiz-relock" class="selectbox"><option value="no"'+(S.rootQuiz.relock==='no'?' selected':'')+'>No</option><option value="yes"'+(S.rootQuiz.relock==='yes'?' selected':'')+'>Yes, eventually</option></select></label>';
  html+='</div>';
  html+='<p class="small mt" style="border:1px solid rgba(45,255,143,.4);border-radius:8px;padding:12px">';
  if(S.rootQuiz.relock==='yes'){
    html+='<b class="amber">Relock intention changes everything:</b> root and a locked bootloader conflict unless your OS supports custom verified-boot keys (GrapheneOS/CalyxOS — which do not support root). Recommendation: pick relockable OS <i>or</i> root, not both. If root wins, Magisk on '+S.rootQuiz.partition+' is the most reversible.';
  }else if(S.rootQuiz.gki==='yes'){
    html+='<b class="neon">KernelSU</b> fits: GKI kernel + '+S.rootQuiz.partition+'. Kernel-level root, per-app profiles. Magisk remains the fallback if your kernel build is not actually GKI-clean; APatch if KernelSU has no build for your kernel version.';
  }else{
    html+='<b class="neon">Magisk</b> fits: patch '+S.rootQuiz.partition+' in the Magisk app. No GKI means KernelSU needs a device-specific kernel; APatch is the alternative when ramdisk patching fails.';
  }
  html+='</p></div>';
  html+='<div class="grid grid-3">';
  const methods=[
    {name:'Magisk',desc:'Patches boot/init_boot ramdisk. Modules, Zygisk, deny-list. The default choice; survives via OTA re-install-to-inactive-slot.',file:'magisk_patched-*.img'},
    {name:'KernelSU',desc:'Kernel-level root with per-app profiles. Needs a GKI kernel (most Android 13+ launches) or a KernelSU-built kernel for your device.',file:'kernelsu_patched boot image'},
    {name:'APatch',desc:'KernelPatch-based; patches the kernel image inside boot. Works where Magisk ramdisk patching does not.',file:'apatch_patched boot image'},
  ];
  for(const m of methods){
    html+='<article class="panel"><h3 style="margin:0;font-size:16px;font-weight:700;display:flex;gap:8px;align-items:center">'+icon('shield',18)+' '+m.name+'</h3>';
    html+='<p class="tiny dim mt-s">'+m.desc+'</p><ol class="steps">';
    html+='<li>Extract <span class="mono cyan">boot.img</span> or <span class="mono cyan">init_boot.img</span> from your exact ROM build</li>';
    html+='<li>Install the '+m.name+' manager APK on the phone, patch the image there</li>';
    html+='<li>Pull the patched image ('+m.file+') to this computer</li>';
    html+='<li>Drop it in the flash zone below</li>';
    html+='<li>Reboot, open manager, finish setup if asked</li>';
    html+='<li>Verify root below</li></ol></article>';
  }
  html+='</div>';
  html+='<div class="panel"><p class="small"><b>boot or init_boot?</b> Devices that <i>launched</i> with Android 13+ (Pixel 7/8/9, most 2023+ phones) put the generic ramdisk in <span class="mono cyan">init_boot</span> — patch that. Older launches patch <span class="mono cyan">boot</span>. If your ROM zip contains init_boot.img, that is your answer. Patching the wrong one simply does nothing (or bootloops — reflash stock to recover).</p></div>';
  html+='<div class="panel" id="root-dropzone-panel"><h2 class="sub">PATCHED IMAGE FLASH ZONE</h2>';
  html+='<div class="flexr">';
  html+='<label class="btn" style="cursor:pointer">Choose patched .img<input type="file" id="root-file" accept=".img" style="display:none"></label>';
  html+='<select id="root-target" class="selectbox" aria-label="Root target partition"><option value="init_boot"'+(S.rootTarget==='init_boot'?' selected':'')+'>init_boot (Android 13+ launches)</option><option value="boot"'+(S.rootTarget==='boot'?' selected':'')+'>boot (older launches)</option></select>';
  html+='<span class="mono tiny dim ow">'+(S.rootFile?esc(S.rootFile.name)+' · '+fmtSize(S.rootFile.size):'no file staged — or drop it here')+'</span>';
  html+='</div>';
  html+='<div class="flexr mt">';
  html+='<button class="btn-neon" id="root-flash"'+(S.busy||!S.rootFile?' disabled':'')+'>Flash patched '+S.rootTarget+'</button>';
  html+='<button class="btn" id="root-bootonce"'+(S.busy||!S.rootFile?' disabled':'')+'>Boot once without flashing (fastboot boot)</button>';
  html+='<button class="btn" id="root-verify">Verify root (su -c id)</button>';
  html+='</div>';
  html+='<p class="mono small mt-s">Root status: '+(S.rooted?'<span class="neon" style="font-weight:700">ROOTED ('+esc(S.rootMethod||'patched boot')+')</span>':'<span class="dim">not rooted</span>')+'</p>';
  html+='<div class="flexr mt-s">';
  html+='<label class="tiny">Slot target <select id="root-slot" class="selectbox"><option value="active"'+(S.rootSlotTarget==='active'?' selected':'')+'>active slot ('+S.slot+')</option><option value="inactive"'+(S.rootSlotTarget==='inactive'?' selected':'')+'>inactive slot ('+(S.slot==='a'?'b':'a')+')</option><option value="both"'+(S.rootSlotTarget==='both'?' selected':'')+'>both slots (_a and _b)</option></select></label>';
  html+='<button class="btn" id="root-hashcheck"'+(!S.rootFile?' disabled':'')+'>Verify patch (hash)</button>';
  html+='<input type="text" id="stock-hash" class="inputgrow" placeholder="stock boot/init_boot SHA-256 (input)" aria-label="Stock image hash" value="'+esc(S.stockHash)+'">';
  html+='</div>';
  if(S.rootFileHash)html+='<p class="micro cyan mt-s ow">patched output sha256 '+S.rootFileHash+(S.stockHash.trim()?(S.rootFileHash===S.stockHash.trim().toLowerCase()?' <span class="red" style="font-weight:700">= stock — NOT patched</span>':' <span class="neon" style="font-weight:700">≠ stock — patch present</span>'):'')+'</p>';
  html+='<p class="tiny dim mt-s">Stock extraction: factory zip → image-*.zip → boot/init_boot.img; OTA payload → payload-dumper-go extract boot/init_boot. Kernel version: Settings → About → Kernel, or <span class="mono cyan">uname -r</span> (GKI = 5.10+ android12+ common kernel). Flashing both slots: queue the image twice as '+S.rootTarget+'_a / '+S.rootTarget+'_b via Partitions, or approve the plan and repeat after set_active.</p></div>';
  html+='<div class="panel"><h2 class="sub">MODULE BACKUP + BOOTLOOP RESCUE</h2>';
  html+='<textarea id="module-list" class="mono ff-1" style="width:100%;min-height:72px" placeholder="Module list, one per line (Magisk/KernelSU/APatch modules + versions)" aria-label="Module backup list">'+esc(S.moduleList)+'</textarea>';
  html+='<div class="flexr mt-s">';
  html+='<button class="btn" id="module-save">Save module list</button>';
  html+='<button class="btn" id="module-export">Export module list</button>';
  html+='<button class="btn-red" id="root-rescue">Bootloop rescue plan</button>';
  html+='</div></div>';
  html+='<div class="panel"><h2 class="sub">UNROOT</h2><p class="small dim">Flash the <b style="color:var(--ink)">stock</b> boot/init_boot from your exact build (Partitions tab or queue), restore stock vbmeta if you disabled verity, then reboot. Magisk also has "Uninstall → Restore Images" inside the app. Root checks (Play Integrity) may still fail on an unlocked bootloader even unrooted.</p></div>';
  return html;
}
function secShell(){
  let html='';
  html+='<div class="consolebox"><div id="shellout" class="shellout">'+S.shellLines.map(l=>'<p>'+esc(l)+'</p>').join('')+'</div>';
  html+='<form class="flexr mt" id="shell-form"><span class="mono neon">$</span><input type="text" id="shell-input" class="inputgrow" placeholder="adb shell command…" aria-label="ADB shell command"><button class="btn-neon" type="submit">Run</button></form>';
  html+='<div class="flexr-tight mt-s">';
  for(const c of SHELL_PRESETS)html+='<button class="btn btn-sm" data-shell="'+esc(c)+'">'+esc(c)+'</button>';
  html+='</div></div>';
  html+='<div class="panel"><h2 class="sub">ADB ACTIONS</h2><div class="flexr">';
  html+='<button class="btn" data-shell="reboot bootloader">Reboot bootloader</button>';
  html+='<button class="btn" data-shell="reboot recovery">Reboot recovery</button>';
  html+='<button class="btn" id="adb-reboot-sys">Reboot system</button>';
  html+='<label class="btn" style="cursor:pointer">Install APK (Magisk/KernelSU/APatch)…<input type="file" id="apk-file" accept=".apk" style="display:none"></label>';
  html+='<label class="btn" style="cursor:pointer">Push file to /sdcard/Download/…<input type="file" id="push-file" style="display:none"></label>';
  html+='</div>';
  html+='<p class="tiny dim mt">Real ADB runs on the local backend (<span class="mono cyan">adb -s &lt;serial&gt; shell</span>) — no WebUSB, so it works in any browser. The shell is read-only by design: state-changing commands (uninstall, install, push, sideload) run as gated jobs with receipts. Simulation ADB is state-aware. Transcript serials are masked.</p>';
  html+='<div class="flexr mt-s">';
  html+='<button class="btn" id="adb-genkey">ADB authorization help</button>';
  if(S.device)html+='<span class="micro cyan ow">session: '+esc(S.device.transport)+' · '+(S.adbAuthorized?'authorized':'not authorized')+' · '+(S.srv.online?'backend online':'backend offline')+'</span>';
  html+='<button class="btn" data-shell="pm list packages -3">Package list</button>';
  html+='<button class="btn" id="adb-appops">Permission / appops guidance</button>';
  html+='<button class="btn" id="adb-logcat">Logcat capture guidance</button>';
  html+='<button class="btn" id="adb-pushpull">Push/pull planning</button>';
  html+='</div></div>';
  html+='<div class="panel"><h2 class="sub">'+icon('pkgx',14)+'DEBLOAT — BLOAT-FREE WITHOUT FLASHING</h2>';
  html+='<p class="tiny dim mb">Runs <span class="mono cyan">pm uninstall --user 0 &lt;pkg&gt;</span> — reversible, no root, no unlock. "Caution" items are wired into the OEM skin; removing them can break features. Restore uses <span class="mono cyan">pm install-existing</span>.</p>';
  html+='<label class="searchbox mb" style="max-width:420px">'+icon('search',14)+'<input type="search" id="bloat-search" placeholder="Search packages…" value="'+esc(S.bloatSearch)+'"></label>';
  html+='<div class="grid grid-2" style="max-height:290px;overflow-y:auto;padding-right:4px">';
  for(const b of BLOAT.filter(b=>(b.name+b.pkg).toLowerCase().includes(S.bloatSearch.toLowerCase()))){
    const gone=S.debloated.includes(b.pkg);
    html+='<label class="bloatrow'+(gone?' gone':'')+'"><input type="checkbox" data-bloat="'+b.pkg+'"'+(S.bloatSel.includes(b.pkg)?' checked':'')+'>';
    html+='<span><span class="nm">'+esc(b.name)+(gone?' <span class="micro neon">REMOVED</span>':'')+'</span>';
    html+='<span class="pkg">'+esc(b.pkg)+'</span>';
    html+='<span class="risk '+(b.risk==='safe'?'neon':'amber')+'">'+b.risk+'</span></span></label>';
  }
  html+='</div>';
  html+='<div class="flexr mt-s">';
  html+='<button class="btn-neon" id="bloat-run"'+(S.busy?' disabled':'')+'>Debloat selected ('+S.bloatSel.length+')</button>';
  html+='<button class="btn" id="bloat-restore"'+(S.busy?' disabled':'')+'>Restore selected</button>';
  html+='<button class="btn" id="bloat-safe">Profile: Safe</button>';
  html+='<button class="btn" id="bloat-med">Profile: Medium</button>';
  html+='<button class="btn" id="bloat-max">Profile: Maximal</button>';
  html+='<button class="btn" id="bloat-export">Export snapshot JSON</button>';
  html+='<label class="btn" style="cursor:pointer">Import snapshot<input type="file" id="bloat-import" accept=".json,application/json" style="display:none"></label>';
  html+='<button class="btn" id="bloat-script"'+(S.bloatSel.length===0?' disabled':'')+'>Export ADB script</button>';
  html+='</div></div>';
  return html;
}
function secRecovery(){
  let html='';
  html+='<div class="panel"><h2 class="sub">REBOOT TARGETS</h2><div class="flexr">';
  html+='<button class="btn" data-fbcmd="reboot-recovery">fastboot reboot-recovery</button>';
  html+='<button class="btn" id="rec-sideload">adb reboot sideload</button>';
  html+='<button class="btn" data-fbcmd="reboot-bootloader">Back to bootloader</button>';
  html+='</div><p class="mono tiny dim mt-s">Current mode: '+esc(modeBadge())+'</p></div>';
  html+='<div class="panel"><h2 class="sub">CUSTOM RECOVERY (TWRP / ORANGEFOX / LINEAGE RECOVERY)</h2><ol class="steps">';
  html+='<li>Download the recovery image for your exact codename from the project\u2019s official site.</li>';
  html+='<li>A/B devices usually have no recovery partition — recovery lives in boot/vendor_boot. Prefer <span class="mono cyan">fastboot boot recovery.img</span> first (Root Lab "boot once"), then "Flash current TWRP" inside it if offered.</li>';
  html+='<li>Devices with a recovery partition: flash it in the Partitions tab, then reboot straight into recovery (don\u2019t boot system first or stock recovery restores itself).</li>';
  html+='<li>Lineage Recovery is the safe default for LineageOS-family ROMs and OTA sideloads.</li>';
  html+='</ol></div>';
  html+='<div class="panel"><h2 class="sub">OTA ZIP SIDELOAD</h2>';
  html+='<p class="small dim">Honest limit: streaming a multi-GB OTA zip through WebUSB sideload is unreliable, so Flashdroid does not pretend to do it. Pick the zip to generate the exact desktop command:</p>';
  html+='<div class="flexr mt"><label class="btn" style="cursor:pointer">Choose ROM .zip<input type="file" id="sideload-file" accept=".zip" style="display:none"></label>';
  html+='<code class="code-inline">adb sideload '+(S.sideloadName?esc(S.sideloadName):'rom.zip')+'</code>';
  html+='<button class="btn" id="sideload-copy">'+icon('copy',13)+' Copy command</button></div>';
  html+='<p class="tiny dim mt">In simulation: "adb reboot sideload" above moves the virtual device to recovery so the flow is rehearsable end-to-end. Sideload is <b>LIVE only if an ADB sideload service is actually connected</b> — otherwise GUIDED with the streaming plan below.</p>';
  html+='<button class="btn-neon mt-s" id="sideload-plan">Compile sideload plan</button></div>';
  return html;
}
function secOdin(){
  let html='';
  html+='<div class="panel"><p class="mono small"><span class="cyan" style="font-weight:700">GUIDED</span> <span class="dim">— Samsung has no fastboot and this browser build does not speak the Odin protocol. Flashdroid validates your slot files and gates the workflow; the actual write happens in Odin (Windows) or Heimdall. Nothing here fakes a Samsung flash.</span></p>';
  html+='<ol class="steps"><li>Power off → hold Volume Up + Volume Down → plug USB → long-press Volume Up to enter Download Mode.</li>';
  html+='<li>Confirm model + CSC region + bootloader revision match the firmware exactly. Downgrading bootloader rev is blocked by the device.</li>';
  html+='<li>Load slots below for validation, then load the same files in Odin. Never tick re-partition unless you have the correct PIT.</li></ol></div>';
  html+='<div class="panel"><h2 class="sub">SLOT VALIDATION</h2>';
  for(const slotName of ['BL','AP','CP','CSC','HOME_CSC']){
    const name=S.odinSlots[slotName]||'';
    const ok=name?(name.toUpperCase().startsWith(slotName+'_')||name.toUpperCase().startsWith(slotName+'.')):null;
    html+='<div class="odinslot"><span class="slotname">'+slotName+'</span>';
    html+='<label class="btn" style="cursor:pointer">Choose file<input type="file" data-odinslot="'+slotName+'" accept=".tar,.md5,.lz4" style="display:none"></label>';
    html+='<span class="mono tiny ow">'+(name?esc(name):'empty')+(ok===true?' <span class="neon" style="font-weight:700">✓ slot match</span>':'')+(ok===false?' <span class="red" style="font-weight:700">✗ wrong slot file</span>':'')+'</span></div>';
  }
  html+='<p class="small mt" style="border:1px solid rgba(255,176,46,.5);border-radius:8px;padding:12px"><b class="amber">CSC vs HOME_CSC:</b> CSC wipes all data and resets region settings. HOME_CSC keeps data — only safe for same-region updates. Flashing both, or HOME_CSC across regions, causes bootloops. Pick exactly one.</p>';
  html+='<div class="flexr mt-s"><label class="tiny">Current binary rev <input type="text" id="odin-binary" class="selectbox" style="width:70px" inputmode="numeric" placeholder="e.g. 5" value="'+esc(S.odinCurrentBinary)+'"></label>';
  html+='<span class="micro dim">Thor protocol write: <span class="cyan" style="font-weight:700">GUIDED</span> (not claimed LIVE)</span></div>';
  if(S.odinReport.length>0)html+='<pre class="code mt-s">'+esc(S.odinReport.join('\n'))+'</pre>';
  html+='<p class="tiny dim mt-s">PIT: partition table file — only with re-partition, only the exact PIT for your model/storage. Wrong PIT = brick. Leave re-partition unticked for normal firmware.</p>';
  html+='<button class="btn-neon mt-s" id="odin-plan"'+((S.odinSlots.BL||S.odinSlots.AP)?'':' disabled')+'>Compile Odin plan + validate'+(gatesPass()?'':' (gates blocked)')+'</button></div>';
  return html;
}
function secRescue(){
  let html='';
  html+='<div class="panel"><h2 class="sub">WHAT DOES THE DEVICE SHOW / HOW DOES IT ENUMERATE?</h2>';
  html+='<p class="tiny dim mb">Pick the state you actually observe. Advanced modes are authorized/expert only — Flashdroid routes you, it does not bypass device authorization.</p>';
  html+='<div class="triagebtns">';
  for(const [id,label] of [['adb','Boots / USB debugging prompt'],['recovery','Recovery menu'],['sideload','Recovery: "Now send the package"'],['fastboot','Bootloader / fastboot screen'],['fastbootd','fastbootd screen'],['download','Samsung Download Mode'],['edl','Black screen, PC sees QDLoader 9008'],['brom','Black screen, PC sees MTK USB / BROM'],['dead','Nothing at all']]){
    html+='<button class="'+(S.rescueState===id?'btn-neon':'btn')+'" data-rescue="'+id+'">'+label+'</button>';
  }
  html+='</div>';
  if(S.rescueState){
    html+='<div class="mt" style="border:1px solid rgba(56,225,255,.4);border-radius:8px;padding:16px" class="small">';
    const bodies={
      adb:'<b class="neon">ADB path.</b> Accept the RSA prompt, back up first (Backup tab), then <span class="mono cyan">adb reboot bootloader/recovery</span> as needed. Debloat needs no unlock.',
      recovery:'<b class="neon">Recovery path.</b> Try "Reboot system" once. If bootlooping after an update: wipe cache (if offered) → sideload the same-or-newer OTA → factory reset only as last resort (wipes data).',
      sideload:'<b class="neon">Sideload path.</b> Validate the ZIP in Recovery &amp; Sideload, confirm codename + no downgrade, then <span class="mono cyan">adb sideload rom.zip</span> from desktop.',
      fastboot:'<b class="neon">Fastboot path.</b> Connect here, run getvar:all, verify identity gate, reflash stock boot/vbmeta first — most bootloops are a bad boot image, not a dead phone.',
      fastbootd:'<b class="neon">Fastbootd path.</b> Dynamic partitions are reachable. Reflash super/logical partitions from the exact ROM package; do not resize logical partitions ad-hoc.',
      download:'<b class="neon">Samsung Download Mode.</b> Use the Odin tab validation, then Odin/Heimdall with exact model/CSC firmware. HOME_CSC to keep data on same-region updates.',
      edl:'<b class="amber">Qualcomm EDL 9008 — authorized/expert only.</b> This needs OEM-authorized firehose programmers / service tooling. Flashdroid will not provide bypass loaders. Route: OEM service center or the manufacturer\u2019s authorized rescue tool. Check first whether it is simply a drained battery + forced reboot (hold Power 20–30s).',
      brom:'<b class="amber">MediaTek BROM — authorized/expert only.</b> Use the OEM SP Flash Tool package for your exact model with its scatter file and auth file if required. Wrong preloader = dead device. Flashdroid does not bypass SLA/DAA authorization.',
      dead:'<b class="amber">No enumeration.</b> Charge 30+ min on a wall charger, try forced reboot combos (Power 20–30s; Power+Vol Down), different cable/port, check Device Manager / lsusb for 9008 or MTK entries, then re-triage above.',
    };
    html+='<p class="small" style="line-height:1.7">'+bodies[S.rescueState]+'</p></div>';
  }
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">USB ID RECOGNITION (GUIDANCE)</h2><ul class="dash mono" style="font-size:11px">';
  html+='<li>Qualcomm EDL: VID 05c6 · PID 9008 (QDLoader) — authorized firehose only</li>';
  html+='<li>MediaTek BROM: VID 0e8d · PID 0003 · Preloader PID 2000 — OEM auth file may be required</li>';
  html+='<li>Samsung Download: VID 04e8 · PID 685d</li>';
  html+='<li>Google fastboot: VID 18d1 · PID 4ee0/4ee1 · ADB PID 4ee2/4ee7</li></ul>';
  html+='<p class="tiny red mt-s">Stop conditions: unknown codename, downgrade firmware, another device\u2019s persist/EFS, unauthorized EDL/BROM. No FRP bypass, no IMEI repair, no network unlock — ever.</p>';
  html+='<div class="flexr mt-s"><label class="btn" style="cursor:pointer">Validate firehose / scatter file<input type="file" id="rescue-file" style="display:none"></label></div>';
  for(const r of S.rescueFileReport)html+='<p class="micro cyan mt-s ow">'+esc(r)+'</p>';
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">UNBRICK PLAYBOOKS → PLAN COMPILER</h2><div class="grid grid-2">';
  for(const [title,body] of PLAYBOOKS){
    html+='<button class="playbook" data-playbook="'+esc(title)+'"><span class="t">'+esc(title)+'</span><span class="b">'+esc(body)+'</span></button>';
  }
  html+='</div></div>';
  return html;
}
