/* ================= section renderers: part 1 ================= */
function renderSection(sec){
  let html='<h1 class="page">'+esc(TITLES[sec]||sec)+'<i class="blink">_</i></h1>';
  if(sec==='dashboard')html+=secDashboard();
  else if(sec==='bootloader')html+=secBootloader();
  else if(sec==='flash')html+=packagePanel()+secFlash();
  else if(sec==='partitions')html+=secPartitions();
  else if(sec==='root')html+=secRoot()+realRootPanel();
  else if(sec==='shell')html+=secShell();
  else if(sec==='recovery')html+=secRecovery();
  else if(sec==='odin')html+=secOdin()+odinRealPanel();
  else if(sec==='ios')html+=secIos();
  else if(sec==='rescue')html+=secRescue();
  else if(sec==='backup')html+=secBackup();
  else if(sec==='receipts')html+=secReceipts();
  else if(sec==='devices')html+=secDevices();
  else if(sec==='drivers')html+=secDrivers();
  else if(sec==='release')html+=secRelease();
  else if(sec==='logs')html+=secLogs();
  return html;
}
function infoGrid(){
  if(S.transport==='sim'){
    const d=SIM_DEVICES[S.codename];
    return [['product / codename',S.codename],['unlocked',S.unlocked?'yes':'no'],['current slot',S.slot],
      ['serial (masked)',maskSerial(d.serial)],['max-download-size','0x10000000 (256 MB)'],
      ['partition-size:boot','0x6000000'],['partition-size:init_boot','0x800000'],['partition-type:boot','raw'],
      ['battery',S.battery+'%'],['Android',d.android],['root',S.rooted?'yes ('+(S.rootMethod||'patched boot')+')':'no'],
      ['fingerprint',d.fp]];
  }
  return [['product / codename',S.realInfo['product']||'— run getvar:all'],['unlocked',S.realInfo['unlocked']||'—'],
    ['current slot',S.realInfo['current-slot']||'—'],['serial (masked)',S.realInfo['serialno']?maskSerial(S.realInfo['serialno']):'—'],
    ['max-download-size',S.realInfo['max-download-size']||'—'],['is-userspace (fastbootd)',S.realInfo['is-userspace']||'—'],
    ['partition-size:boot',S.realInfo['partition-size:boot']||'— (getvar:all)'],['partition-size:super',S.realInfo['partition-size:super']||'—'],['version-bootloader',S.realInfo['version-bootloader']||'—'],
    ['device',S.realName||'—'],['battery','— (ADB only)'],['Android','— (ADB getprop)']];
}
function secDashboard(){
  let html='';
  const simDev=SIM_DEVICES[S.codename];
  html+='<div class="grid grid-3">';
  html+='<div class="panel statcard"><p class="lbl">CONNECTION</p><p class="val neon ow">'+esc(modeBadge())+'</p><p class="sub">'+(S.transport==='sim'?'Virtual device — every workflow is testable, nothing real is touched.':S.transport==='none'?'Connect via USB or enable Simulation.':'Real hardware driven by the local backend.')+'</p></div>';
  html+='<div class="panel statcard"><p class="lbl">BOOTLOADER</p><p class="val '+(S.unlocked?'amber':'neon')+'">'+icon(S.unlocked?'unlock':'lock',16)+(S.unlocked?'UNLOCKED':'LOCKED')+'</p><p class="sub">Active slot <b>'+S.slot+'</b> · Root: <b>'+(S.rooted?'yes ('+esc(S.rootMethod||'patched boot')+')':'no')+'</b></p></div>';
  html+='<div class="panel statcard"><p class="lbl">'+icon('battery',12)+' BATTERY</p><p class="val">'+(S.transport==='sim'?S.battery+'%':'—')+'</p><div class="battbar"><div style="width:'+(S.transport==='sim'?S.battery:0)+'%"></div></div></div>';
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">'+icon('cpu',14)+'DEVICE INFO '+(S.transport==='sim'?'<span class="badge warn">[SIMULATED]</span>':'')+'</h2>';
  html+='<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">';
  for(const [k,v] of infoGrid())html+='<div class="inforow"><span class="k">'+esc(k)+'</span><span class="v ow">'+esc(v)+'</span></div>';
  html+='</div><div class="flexr mt">';
  html+='<button class="btn" data-fbcmd="getvar:all"'+(S.busy?' disabled':'')+'>getvar:all</button>';
  html+='<button class="btn" data-fbcmd="getvar:unlocked">getvar:unlocked</button>';
  html+='<button class="btn" data-fbcmd="getvar:current-slot">getvar:current-slot</button>';
  html+='<button class="btn" data-fbcmd="getvar:is-userspace">fastbootd?</button>';
  html+='<button class="btn" id="save-profile">Save device profile</button>';
  html+='</div>';
  if(S.profiles.length>0){
    html+='<div class="flexr mt-s">';
    for(const p of S.profiles){
      html+='<button class="btn" data-profile="'+esc(p.id)+'">'+esc(p.name)+'</button>';
    }
    html+='</div>';
  }
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">DEVICE INTELLIGENCE — MANUAL IDENTITY FALLBACK</h2>';
  html+='<p class="tiny dim mb">No device connected, or a device in a mode that cannot report identity? Enter it manually — gates use this, and receipts record that it was manual. getvar fields read live: product, unlocked, current-slot, battery-voltage, version-bootloader, is-userspace (fastbootd).</p>';
  html+='<div class="flexr">';
  html+='<input type="text" id="manual-model" placeholder="Model e.g. Pixel 8" aria-label="Manual model" value="'+esc(S.manualModel)+'">';
  html+='<input type="text" id="manual-code" placeholder="Codename e.g. shiba" aria-label="Manual codename" value="'+esc(S.manualCodename)+'">';
  if(S.manualCodename)html+='<button class="btn" id="clear-manual">Clear manual identity</button>';
  html+='<label class="tiny mono">Battery '+S.battery+'% <input type="range" min="1" max="100" value="'+S.battery+'" id="battery-range" aria-label="Battery percent"></label>';
  if(S.battery<30)html+='<span class="badge bad">⚠ BELOW 30% — DESTRUCTIVE ACTIONS BLOCKED</span>';
  html+='</div>';
  if(S.realInfo['version-bootloader'])html+='<p class="micro dim mt-s">bootloader: '+esc(S.realInfo['version-bootloader'])+' · battery-voltage: '+esc(S.realInfo['battery-voltage']||'—')+' · is-userspace: '+esc(S.realInfo['is-userspace']||'—')+'</p>';
  html+='</div>';
  html+='<div class="panel'+(checklistDone()?' srch-hl':'')+'"><h2 class="sub">PRE-FLIGHT CHECKLIST</h2>';
  html+='<p class="tiny dim mb">Unlock, erase and flashing stay gated until every item is ticked. '+(checklistDone()?'<span class="neon mono">All clear — dangerous actions unlocked.</span>':'')+'</p>';
  for(const c of CHECKS){
    html+='<label class="checkrow'+(S.checks[c.id]?' done':'')+'"><input type="checkbox" data-check="'+c.id+'"'+(S.checks[c.id]?' checked':'')+'><span>'+esc(c.label)+'</span></label>';
  }
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">RAW FASTBOOT CONSOLE <span class="badge '+(S.transport==='fastboot'?'ok':S.transport==='sim'?'warn':'info')+'">'+(S.transport==='fastboot'?'LIVE':S.transport==='sim'?'SIMULATION':'GUIDED')+'</span></h2>';
  html+='<p class="tiny dim mb">Full transcript in the console below (serials masked). Destructive raw commands still route through gates + plan + type-to-confirm — use the Bootloader/Partitions tabs for those.</p>';
  html+='<form class="flexr" id="raw-form"><span class="mono cyan">fastboot</span><input type="text" id="rawcmd" class="inputgrow" placeholder="getvar:all" aria-label="Raw fastboot command" value="'+esc(S.rawCmd)+'"><button class="btn-neon" type="submit">Send</button></form>';
  html+='<div class="flexr-tight mt-s">';
  for(const c of ['getvar:all','getvar:product','getvar:unlocked','getvar:current-slot','getvar:is-userspace','getvar:max-download-size','getvar:battery-voltage','getvar:version-bootloader','flashing get_unlock_ability','continue','reboot','reboot-bootloader','reboot-fastboot','reboot-recovery']){
    html+='<button class="btn btn-sm" data-fbcmd="'+c+'">'+c+'</button>';
  }
  html+='</div></div>';
  html+='<div class="panel"><h2 class="sub">'+icon('power',14)+'QUICK ACTIONS</h2><div class="flexr">';
  html+='<button class="btn" data-fbcmd="reboot">Reboot system</button>';
  html+='<button class="btn" data-fbcmd="reboot-bootloader">Reboot bootloader</button>';
  html+='<button class="btn" data-fbcmd="reboot-fastboot">Reboot fastbootd</button>';
  html+='<button class="btn" data-fbcmd="reboot-recovery">Reboot recovery</button>';
  html+='<button class="btn-neon" data-goto="flash">Flash a bloat-free OS →</button>';
  html+='<button class="btn-neon" data-goto="root">Root Lab →</button>';
  html+='</div></div>';
  return html;
}
function secBootloader(){
  let html='';
  html+='<div class="panel" style="text-align:center;padding:32px 16px">';
  html+=(S.unlocked?icon('unlock',44,'ic')+'':'')+''+(S.unlocked?'':icon('lock',44,'ic'));
  html+='<p class="mono" style="font-size:22px;font-weight:800;letter-spacing:.14em;margin:12px 0 8px" class=" '+(S.unlocked?'amber':'neon')+'">'+(S.unlocked?'BOOTLOADER UNLOCKED':'BOOTLOADER LOCKED')+'</p>';
  html+='<p class="small dim" style="max-width:560px;margin:0 auto">'+(S.unlocked?'Custom images can be flashed. Verified boot is not enforcing stock signatures.':'Only OEM-signed images can be flashed. Unlocking wipes all user data.')+'</p>';
  html+='<div class="flexr" style="justify-content:center;margin-top:20px">';
  html+='<button class="btn-red" data-ask="unlock"'+(S.busy?' disabled':'')+'>flashing unlock</button>';
  html+='<button class="btn" data-ask="lock"'+(S.busy?' disabled':'')+'>flashing lock</button>';
  html+='<button class="btn" data-ask="unlockc"'+(S.busy?' disabled':'')+'>unlock_critical</button>';
  html+='<button class="btn" data-ask="lockc"'+(S.busy?' disabled':'')+'>lock_critical</button>';
  html+='<button class="btn" data-ask="oemunlock"'+(S.busy?' disabled':'')+'>oem unlock (legacy)</button>';
  html+='</div>';
  html+='<p class="micro dim" style="margin-top:16px">First enable: Settings → Developer options → OEM unlocking + USB debugging. '+(!checklistDone()?'<span class="amber">Checklist incomplete — buttons will route you to the Dashboard.</span>':'')+'</p>';
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">BRAND UNLOCK GUIDES — THE HONEST VERSION</h2>';
  html+='<div class="flexr-tight mb brandtabs">';
  for(const [id,label] of [['pixel','Pixel / Nothing / OnePlus'],['xiaomi','Xiaomi / POCO / Redmi'],['samsung','Samsung'],['moto','Motorola / Sony'],['realme','Realme / Oppo']]){
    html+='<button class="'+(S.brandTab===id?'btn-neon':'btn')+'" data-brand="'+id+'">'+label+'</button>';
  }
  html+='</div><div class="small" style="line-height:1.7">';
  if(S.brandTab==='pixel'){
    html+='<p>Straightforward fastboot unlock. Enable OEM unlocking, boot to bootloader (Power + Volume Down, or <span class="mono cyan">adb reboot bootloader</span>), connect here, run <span class="mono cyan">flashing unlock</span>, confirm on-device. Nothing and most OnePlus models work the same way.</p><p class="dim">Carrier-locked variants (e.g. Verizon Pixels) have OEM unlocking greyed out permanently — no tool fixes that.</p>';
  }else if(S.brandTab==='xiaomi'){
    html+='<p><b class="amber">Fastboot alone cannot unlock Xiaomi.</b> You must bind your Mi-account (Developer options → Mi Unlock status), then use Xiaomi\u2019s official Mi Unlock tool on Windows and wait out the enforced waiting period (often 72–360 hours). Only after that does the device accept unlock.</p><p class="dim">Once unlocked, everything else here (flashing, root, custom ROMs) works normally over fastboot.</p>';
  }else if(S.brandTab==='samsung'){
    html+='<p><b class="amber">Samsung has no fastboot.</b> Unlocking = OEM unlocking toggle + long-press Volume Up in Download Mode. Flashing is done with Odin (Windows) or Heimdall, not fastboot — the backend drives Heimdall on the host; automatic Odin .tar.md5 unpacking is not implemented.</p><p class="red">Unlocking trips Knox permanently (0x1): Samsung Pay/Wallet, Secure Folder and some features die forever, even after relocking.</p>';
  }else if(S.brandTab==='moto'){
    html+='<p>Motorola and Sony issue per-device unlock codes from their websites. Get the code (<span class="mono cyan">fastboot oem get_unlock_data</span> on Motorola), submit it, then run <span class="mono cyan">fastboot oem unlock &lt;CODE&gt;</span>. Warranty is typically voided by requesting the code.</p>';
  }else if(S.brandTab==='realme'){
    html+='<p>Realme/Oppo require the official Deep Testing (in-depth test) app for your exact model/region, approval, then <span class="mono cyan">flashing unlock</span> in bootloader. Many newer/region-locked models are never approved.</p>';
  }
  html+='</div></div>';
  return html;
}
function secFlash(){
  let html='';
  html+='<div class="panel tblwrap"><h2 class="sub">VERIFIED ROM CATALOG</h2>';
  html+='<p class="tiny dim mb">No invented hashes or firmware URLs. Download only from the official domain, then paste the publisher\u2019s SHA-256 beside your queued file — the Signatures gate blocks on mismatch.</p>';
  html+='<table class="tbl" style="min-width:760px"><thead><tr><th>OS</th><th>DEVICE FAMILIES</th><th>OFFICIAL SOURCE</th><th>RELOCKABLE</th><th>ROOT</th><th>GAPPS / MICROG</th><th>VERIFICATION</th></tr></thead><tbody>';
  for(const c of CATALOG){
    html+='<tr><td><b>'+esc(c.name)+'</b></td><td class="dim">'+esc(c.families)+'</td><td><span class="mono cyan">'+esc(c.domain)+'</span></td><td>'+esc(c.relock)+'</td><td>'+esc(c.root)+'</td><td>'+esc(c.gapps)+'</td><td class="dim">'+esc(c.verification)+'</td></tr>';
  }
  html+='</tbody></table></div>';
  html+='<div class="panel"><h2 class="sub">COMPATIBILITY MATCHER — "'+esc(deviceCodename()||'no codename')+'"</h2>';
  const match=ROM_MATCH[deviceCodename()];
  if(match){
    html+='<div class="flexr-tight">';
    for(const c of CATALOG){
      const ok=match.includes(c.name);
      html+='<span class="codematch '+(ok?'ok':'no')+'">'+(ok?'✓ MATCH':'✗ no')+' · '+esc(c.name)+'</span>';
    }
    html+='</div>';
  }else{
    html+='<p class="small amber">No verified match data for "'+esc(deviceCodename())+'" — verdict: UNKNOWN. Check the Device Database and the ROM\u2019s official device list for the exact codename before downloading anything.</p>';
  }
  html+='<p class="tiny dim mt-s">Matcher is guidance — the official ROM device page for your exact codename is authoritative. Update cadence: GrapheneOS/CalyxOS weekly–monthly security OTAs; LineageOS weekly builds; /e/OS &amp; iodéOS monthly-ish; stock per OEM.</p></div>';
  html+='<div class="flexr mb">';
  html+='<label class="searchbox">'+icon('search',15)+'<input type="search" id="os-search" placeholder="Search bloat-free OS…" value="'+esc(S.osSearch)+'"></label>';
  for(const f of ['all','privacy','performance','customization','gapps-free']){
    html+='<button class="'+(S.osFilter===f?'btn-neon':'btn')+'" data-osfilter="'+f+'">'+f+'</button>';
  }
  html+='</div>';
  if(S.selectedOs)html+='<p class="mono cyan small mb">Target OS: '+esc(S.selectedOs)+' — download the build for codename "'+esc(deviceCodename())+'" from its official site, then drop the images below.</p>';
  const filtered=OSES.filter(o=>(S.osFilter==='all'||o.tags.includes(S.osFilter))&&(o.name.toLowerCase().includes(S.osSearch.toLowerCase())||o.note.toLowerCase().includes(S.osSearch.toLowerCase())));
  html+='<div class="grid grid-3">';
  for(const o of filtered){
    html+='<article class="oscard'+(S.selectedOs===o.name?' sel':'')+'">';
    html+='<h3>'+esc(o.name)+'<span class="site">'+esc(o.site)+'</span></h3>';
    html+='<p class="note">'+esc(o.note)+'</p>';
    html+='<div class="kv"><span class="k">Android</span><span>'+esc(o.android)+'</span></div>';
    html+='<div class="kv"><span class="k">Bloat score</span><span class="'+(o.bloat<=1?'neon':'amber')+'">'+o.bloat+'/10</span></div>';
    html+='<div class="kv"><span class="k">GApps</span><span class="v ow">'+esc(o.gapps)+'</span></div>';
    html+='<div class="kv"><span class="k">Root</span><span class="v ow">'+esc(o.root)+'</span></div>';
    html+='<div class="kv"><span class="k">Updates</span><span class="v ow">'+esc(o.update)+'</span></div>';
    html+='<button class="btn" data-os="'+esc(o.name)+'">Flash '+esc(o.name)+' →</button>';
    html+='</article>';
  }
  if(filtered.length===0)html+='<p class="mono small dim">No OS matches that search/filter.</p>';
  html+='</div>';
  html+='<div class="panel"><h2 class="sub">PRESET FLASH SEQUENCES</h2><div class="flexr">';
  html+='<button class="btn" data-preset="rom">ROM fastboot package</button>';
  html+='<button class="btn" data-preset="recovery">Recovery + ROM sideload</button>';
  html+='<button class="btn" data-preset="stock">Return to stock</button>';
  html+='</div>';
  if(S.preset){
    html+='<div class="mt" style="border:1px solid var(--line);border-radius:8px;padding:12px"><p class="mono small cyan"><b>'+esc(S.preset.title)+'</b></p><ol class="steps">';
    for(const s of S.preset.steps)html+='<li>'+esc(s)+'</li>';
    html+='</ol></div>';
  }
  html+='</div>';
  /* flash queue */
  html+='<div class="panel" id="flashqueue-panel"><h2 class="sub">'+icon('fileup',14)+'FLASH QUEUE</h2>';
  html+='<p class="tiny dim mb">Drag &amp; drop .img files here (sparse images auto-expand). Target partition is auto-detected from the filename. Files stay in this browser.</p>';
  html+='<input type="file" id="queue-file" multiple accept=".img,.bin,.zip" style="display:none">';
  html+='<div class="flexr mb">';
  html+='<button class="btn" id="queue-add">Add image files…</button>';
  html+='<button class="btn-neon" id="queue-flash"'+(S.busy||S.queue.length===0?' disabled':'')+'>'+icon('play',13)+'Flash All ('+S.queue.length+')</button>';
  html+='<button class="btn" id="queue-clear"'+(S.queue.length===0?' disabled':'')+'>Clear queue</button>';
  html+='<label class="checkrow"><input type="checkbox" id="disable-verity"'+(S.disableVerity?' checked':'')+'><span class="tiny">Disable verity/verification (needs your vbmeta.img)</span></label>';
  html+='</div>';
  const blocked=blockedItems();
  if(blocked.length>0){
    html+='<div style="border:1px solid var(--red);border-radius:8px;padding:12px;margin-bottom:12px">';
    html+='<p class="mono small red"><b>'+icon('warn',14)+' CODENAME MISMATCH</b> — '+blocked.map(b=>esc(b.name)).join(', ')+' name(s) a different device than "'+esc(deviceCodename())+'". Wrong-device images brick phones.</p>';
    html+='<label class="flexr tiny" style="margin-top:8px">Override — type device codename: <input type="text" id="override-code" placeholder="'+esc(deviceCodename())+'" value="'+esc(S.overrideCode)+'">';
    if((S.overrideCode||'').trim()===deviceCodename())html+='<span class="amber mono">override armed — you own the consequences</span>';
    html+='</label></div>';
  }
  if(S.queue.length===0){
    html+='<div class="dropzone" id="dropzone">queue empty — drop boot.img / init_boot.img / vbmeta.img / super.img …</div>';
  }else{
    html+='<div id="queue-list">';
    S.queue.forEach((q,idx)=>{
      html+='<div class="qitem"><div class="qhead">';
      html+='<span class="nm ow">'+esc(q.name)+'</span><span class="mono tiny dim">'+fmtSize(q.size)+'</span>';
      html+='<select class="selectbox" data-qpart="'+q.id+'" aria-label="Partition for '+esc(q.name)+'">';
      const allParts=[...PARTITIONS,'abl','xbl','tz','hyp','keymaster'];
      for(const p of allParts)html+='<option value="'+p+'"'+(q.partition===p?' selected':'')+'>'+p+'</option>';
      html+='</select>';
      html+='<span class="mono tiny '+(q.status==='done'?'neon':String(q.status).startsWith('FAILED')?'red':'dim')+'">'+esc(q.status)+'</span>';
      html+='<span style="margin-left:auto" class="flexr-tight">';
      html+='<button class="btn btn-sm" data-qmove="up:'+q.id+'"'+(idx===0?' disabled':'')+'>'+icon('up',13)+'</button>';
      html+='<button class="btn btn-sm" data-qmove="down:'+q.id+'"'+(idx===S.queue.length-1?' disabled':'')+'>'+icon('down',13)+'</button>';
      html+='<button class="btn-red btn-sm" data-qmove="del:'+q.id+'">'+icon('trash',13)+'</button>';
      html+='</span></div>';
      html+='<p class="micro dim ow mt-s">verification report · '+esc(q.kind||'image')+(q.sparse?' · sparse':'')+' · '+fmtSize(q.size)+' → '+esc(q.partition)+' · sha256 '+esc(q.sha)+'</p>';
      for(const fl of (q.flags||[]))html+='<p class="flag">⚠ '+esc(fl)+'</p>';
      for(const r of (q.report||[]))html+='<p class="report">'+esc(r)+'</p>';
      if(q.zipEntries&&q.zipEntries.length)html+='<p class="micro dim ow">ZIP entries ('+q.zipEntries.length+'): '+esc(q.zipEntries.slice(0,10).join(' · '))+(q.zipEntries.length>10?' …':'')+'</p>';
      html+='<div class="hashrow"><span>Expected SHA-256 (official source):</span>';
      html+='<input type="text" data-exphash="'+q.id+'" placeholder="paste publisher hash…" aria-label="Expected SHA-256 for '+esc(q.name)+'" value="'+esc(S.expectedHash[q.id]||'')+'">';
      const e=(S.expectedHash[q.id]||'').trim();
      if(e)html+=e.toLowerCase()===q.sha.toLowerCase()?'<span class="neon mono" style="font-weight:700">✓ HASH MATCH</span>':'<span class="red mono" style="font-weight:700">✗ HASH MISMATCH — BLOCKED</span>';
      html+='</div>';
      if(q.progress>0||q.status==='flashing'){
        html+='<div class="mt-s"><div class="progress"><div id="qprog-'+q.id+'" style="width:'+q.progress+'%"></div></div><p class="micro dim mt-s" id="qpt-'+q.id+'">'+q.progress+'% · '+esc(q.speed)+'</p></div>';
      }
      html+='</div>';
    });
    html+='</div>';
  }
  html+='<p class="mono small amber mt-s" style="display:flex;gap:6px">'+icon('warn',13)+' Anti-rollback: flashing older bootloader/firmware than the device has run can permanently brick it (blown fuses). Match or exceed your current build.</p>';
  html+='</div>';
  return html;
}
function secPartitions(){
  let html='';
  html+='<div class="panel"><h2 class="sub">FASTBOOTD — DYNAMIC PARTITIONS <span class="badge '+(S.transport==='sim'?'warn':'info')+'">'+(S.transport==='sim'?'SIMULATION':'GUIDED / LIVE when is-userspace=yes')+'</span></h2>';
  html+='<p class="small dim">system / vendor / product / odm live inside <span class="mono cyan">super</span> and can only be flashed in userspace fastbootd (<span class="mono cyan">fastboot reboot fastboot</span>), never bootloader fastboot. Payload packages (payload.bin) belong to the <span class="mono cyan">fastboot update</span> / OTA workflow — queueing one flags it instead of flashing the zip to a partition. Resizing logical partitions without the ROM\u2019s super_empty.img is a classic soft-brick.</p>';
  html+='<div class="flexr mt"><button class="btn" data-fbcmd="reboot-fastboot">Reboot to fastbootd</button><button class="btn" data-fbcmd="getvar:is-userspace">Check is-userspace</button></div></div>';
  html+='<div class="panel"><h2 class="sub">A/B SLOT SWITCHER</h2><div class="slotline">';
  html+='<span class="mono small">Current slot: <b class="neon">'+S.slot+'</b></span>';
  html+='<button class="'+(S.slot==='a'?'btn-neon':'btn')+'" data-fbcmd="set_active:a">set_active:a</button>';
  html+='<button class="'+(S.slot==='b'?'btn-neon':'btn')+'" data-fbcmd="set_active:b">set_active:b</button>';
  html+='<span class="tiny dim">Switching to an unbootable slot = bootloop until you switch back in bootloader.</span>';
  html+='</div></div>';
  html+='<input type="file" id="part-file" accept=".img,.bin" style="display:none">';
  html+='<div class="panel tblwrap"><table class="tbl" style="min-width:560px"><thead><tr><th>PARTITION</th><th>SLOTS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>';
  for(const p of PARTITIONS){
    html+='<tr class="slottr"><td class="mono mono-td"><b>'+p+'</b>'+(PROTECTED.includes(p)?'<span class="protected-tag">DO NOT ERASE</span>':'')+'</td>';
    html+='<td class="mono mono-td dim">'+(AB_PARTS.includes(p)?p+'_a / '+p+'_b':'—')+'</td>';
    html+='<td class="mono mono-td dim ow">'+esc(S.partStatus[p]||'—')+'</td>';
    html+='<td><div class="flexr-tight">';
    html+='<button class="btn btn-sm" data-partflash="'+p+'"'+(S.busy?' disabled':'')+'>Flash…</button>';
    html+='<button class="btn-red btn-sm" data-parterase="'+p+'"'+(S.busy||PROTECTED.includes(p)?' disabled':'')+(PROTECTED.includes(p)?' title="Blocked: erasing persist/modem destroys calibration/IMEI data permanently"':'')+'>Erase</button>';
    html+='</div></td></tr>';
  }
  html+='</tbody></table>';
  html+='<p class="tiny dim mt">persist / modem / efs hold per-device calibration and IMEI data. Erase is blocked here by design — no ROM install needs it, and it cannot be undone without your own backup.</p></div>';
  return html;
}
