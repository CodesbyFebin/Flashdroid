/* ================= section renderers: part 3 ================= */
function secBackup(){
  let html='';
  const bScore=backupScore();
  html+='<div class="panel"><h2 class="sub">PRE-FLASH BACKUP CHECKLIST</h2>';
  html+='<div class="flexr mb"><div class="progress lg ff-1"><div style="width:'+bScore+'%;'+(bScore>=50?'':'background:var(--amber)')+'"></div></div><span class="mono small" style="font-weight:700">'+bScore+'% complete</span></div>';
  html+='<p class="tiny dim mb">Feeds the Consent gate (≥50% required). persist/modem/EFS = irreplaceable per-device calibration/IMEI data; boot/init_boot/vbmeta = your unroot/rollback path; debloat + app-list snapshots = one-click restore.</p>';
  for(const item of BACKUP_ITEMS){
    html+='<label class="checkrow'+(S.backupChecks[item]?' done':'')+'"><input type="checkbox" data-backup="'+esc(item)+'"'+(S.backupChecks[item]?' checked':'')+'><span>'+esc(item)+'</span></label>';
  }
  html+='<p class="tiny dim mt">persist / modem / EFS are per-device and irreplaceable — back them up from a rooted shell or custom recovery before any flash. A manifest records what you backed up; it is not the backup itself.</p>';
  html+='<div class="flexr mt"><button class="btn-neon" id="backup-save">Save backup manifest</button>';
  html+='<button class="btn" id="backup-export">Export manifest JSON</button>';
  html+='<label class="btn" style="cursor:pointer">Import manifest JSON<input type="file" id="backup-import" accept=".json,application/json" style="display:none"></label>';
  html+='<button class="btn" id="backup-audit">Export audit JSON</button></div></div>';
  html+='<div class="panel"><h2 class="sub">RESTORE WORKFLOW</h2><ol class="steps">';
  html+='<li>Import the manifest and confirm codename matches this device (Identity gate).</li>';
  html+='<li>Queue the backup images in Flash OS — hashes are recomputed and compared (Signatures gate).</li>';
  html+='<li>Restore boot/init_boot + vbmeta first, reboot, verify; only then consider system/super.</li>';
  html+='<li>Never restore another device\u2019s persist/modem/EFS. Ever.</li></ol>';
  html+='<button class="btn mt" data-goto="flash">Go to flash queue (same gates apply) →</button></div>';
  return html;
}
function secReceipts(){
  let html='';
  html+='<div class="panel"><h2 class="sub">POST-FLASH VERIFICATION CHECKLIST</h2>';
  for(const item of POSTFLASH){
    html+='<label class="checkrow'+(S.postChecks[item]?' done':'')+'"><input type="checkbox" data-post="'+esc(item)+'"'+(S.postChecks[item]?' checked':'')+'><span>'+esc(item)+'</span></label>';
  }
  html+='<div class="flexr mt"><button class="btn-neon" id="receipt-gen">Generate audit receipt</button>';
  html+='<button class="btn" id="receipt-export-json"'+(S.receipts.length===0?' disabled':'')+'>Export receipts JSON</button>';
  html+='<button class="btn" id="receipt-export-txt"'+(S.receipts.length===0?' disabled':'')+'>Export receipts text</button>';
  html+='<button class="btn" id="receipt-verify"'+(S.receipts.length===0?' disabled':'')+'>Verify hash chain</button>';
  html+='<label class="btn" style="cursor:pointer">Import receipts JSON<input type="file" id="receipt-import" accept=".json,application/json" style="display:none"></label></div>';
  if(S.chainStatus)html+='<p class="mono small mt-s '+(S.chainStatus.startsWith('✓')?'neon':'red')+'">'+esc(S.chainStatus)+'</p>';
  html+='<p class="tiny dim mt">Hash-chained receipts: each carries timestamp, REAL/SIMULATION mode, masked identity, image + SHA-256, gates, approved plan, actions, result, previous receipt hash, and its own SHA-256 over canonical JSON. Simulation receipts are labeled SIMULATION and never presented as real operations.</p></div>';
  html+='<div class="panel"><h2 class="sub">PAST RECEIPTS ('+S.receipts.length+')</h2>';
  if(S.receipts.length===0){html+='<p class="mono small dim">No receipts yet — verify a flash, then generate one.</p>';}
  else{
    html+='<ul class="rlist">';
    for(const r of S.receipts){
      html+='<li class="receipt"><p><span class="dim">'+esc(r.at)+'</span> · <span class="'+(String(r.mode).startsWith('SIM')?'amber':'neon')+'" style="font-weight:700">'+esc(r.mode)+'</span> · <span class="'+(r.saved?'neon':'amber')+'">'+(r.saved?'saved':'session only')+'</span></p>';
      html+='<p>device: '+esc(r.device)+'</p>';
      html+='<p>image: '+esc(r.image)+' · sha256 '+esc(r.sha)+'</p>';
      html+='<p>gates: '+esc(r.gates)+'</p>';
      html+='<p>plan: '+esc(r.plan||'— (legacy)')+'</p>';
      html+='<p>actions: '+esc(r.actions)+'</p>';
      html+='<p>result: '+esc(r.result)+'</p>';
      html+='<p>prevHash: '+esc(r.prevHash||'GENESIS')+' · hash: '+esc(r.hash||'legacy (pre-2.5)')+'</p></li>';
    }
    html+='</ul>';
  }
  html+='</div>';
  return html;
}
function secDevices(){
  let html='';
  html+='<p class="small dim mb">Guidance only — verify against official sources for your exact model/region before acting. No hashes or firmware URLs are invented here.</p>';
  html+='<label class="searchbox mb">'+icon('search',15)+'<input type="search" id="device-search" placeholder="Search brand, model, codename…" value="'+esc(S.deviceSearch)+'"></label>';
  html+='<div class="grid grid-3">';
  for(const d of DEVICE_DB.filter(d=>(d.brand+d.model+d.codename).toLowerCase().includes(S.deviceSearch.toLowerCase()))){
    html+='<article class="devcard'+(deviceCodename()===d.codename?' srch-hl':'')+'">';
    html+='<p class="micro dim">'+esc(d.brand.toUpperCase())+'</p>';
    html+='<h3>'+esc(d.model)+' <span class="codename">'+esc(d.codename)+'</span></h3>';
    html+='<dl><dt>UNLOCK</dt><dd>'+esc(d.unlock)+' · wait: '+esc(d.wait)+'</dd>';
    html+='<dt>ROOT PARTITION</dt><dd class="mono">'+esc(d.rootPart)+'</dd>';
    html+='<dt>RELOCKABLE</dt><dd>'+esc(d.relock)+'</dd>';
    html+='<dt>ANTI-ROLLBACK</dt><dd>'+esc(d.arb)+'</dd>';
    html+='<dt class="red">BRICK TRAPS</dt><dd>'+esc(d.traps)+'</dd>';
    html+='<dt>BLOAT-FREE OS</dt><dd>'+esc(d.roms)+'</dd></dl>';
    html+='<button class="btn mt-s" data-dev="'+esc(d.codename)+'" data-model="'+esc(d.model)+'" data-rootpart="'+esc(d.rootPart)+'">Use as my device →</button>';
    html+='</article>';
  }
  html+='</div>';
  return html;
}
function secDrivers(){
  let html='';
  html+='<div class="panel"><h2 class="sub">DRIVER &amp; CABLE DIAGNOSTICS</h2><dl class="micro" style="display:grid;gap:6px">';
  html+='<div class="kv"><span class="k">Backend</span><span class="'+(S.srv.online?'neon':'red')+'">'+(S.srv.online?('online · v'+esc(S.srv.version)):'OFFLINE — run node server/index.js')+'</span></div>';
  html+='<div class="kv"><span class="k">Secure context</span><span class="'+(window.isSecureContext?'neon':'amber')+'">'+(window.isSecureContext?'yes':'no — localhost still works')+'</span></div>';
  html+='<div class="kv"><span class="k">Browser</span><span class="v ow">'+esc(navigator.userAgent.slice(0,80))+'</span></div>';
  html+='<div class="kv"><span class="k">Transport / interface</span><span class="v">'+esc(modeBadge())+'</span></div></dl>';
  html+='<div class="grid grid-2 mt-s">';
  const items=['Known-good USB data cable (not charge-only)','Direct motherboard port, no hub/dock','Windows: WinUSB bound to Android Bootloader Interface (Zadig), ADB interface separate','Desktop adb/fastboot closed (adb kill-server) — one program owns the interface','Phone in correct mode: bootloader for fastboot, system+debugging for ADB','USB debugging RSA prompt accepted / revoked stale authorizations'];
  for(const item of items){
    html+='<label class="checkrow"><input type="checkbox" data-driver="'+esc(item)+'"'+(S.driverChecks[item]?' checked':'')+'><span class="tiny">'+esc(item)+'</span></label>';
  }
  html+='</div></div>';
  html+='<div class="panel"><h2 class="sub">REQUIREMENTS</h2><ul class="dash">';
  html+='<li>Any modern browser: device I/O happens in the local backend, not in the page. Open <span class="mono cyan">http://127.0.0.1:8756</span> after <span class="mono cyan">node server/index.js</span>.</li>';
  html+='<li><b>Windows:</b> install the Google USB driver, then if the fastboot interface shows as unknown, use Zadig to bind <b>WinUSB</b> to the "Android Bootloader Interface" (Options → List All Devices). ADB and fastboot are different interfaces and may need separate drivers.</li>';
  html+='<li><b>macOS:</b> no drivers needed; if the picker is empty, try another cable/port and make sure no desktop adb server is holding the device (<span class="mono cyan">adb kill-server</span>).</li>';
  html+='<li><b>Linux:</b> add udev rules below, reload udev, replug.</li></ul></div>';
  html+='<div class="panel"><div class="flexr mb"><h2 class="sub" style="margin:0">LINUX UDEV RULES — /etc/udev/rules.d/51-android.rules</h2>';
  html+='<button class="btn" id="udev-copy">'+icon('copy',13)+' Copy</button></div>';
  html+='<pre class="code">'+esc(UDEV)+'</pre>';
  html+='<p class="micro dim mt-s">sudo udevadm control --reload-rules &amp;&amp; sudo udevadm trigger</p></div>';
  html+='<div class="panel tblwrap"><h2 class="sub">'+icon('wrench',14)+'TROUBLESHOOTING</h2>';
  html+='<table class="tbl" style="min-width:520px"><tbody>';
  for(const [a,b] of [
    ['Device not in picker','Wrong mode (fastboot needs bootloader), charge-only cable, hub, or another program (desktop adb/fastboot) holding the interface.'],
    ['< waiting for any device >','Desktop fastboot sees nothing: driver (Windows WinUSB), udev (Linux), or device not actually in bootloader mode.'],
    ['FAIL remote: unknown command','Command not supported by this bootloader (e.g. flashing unlock on Xiaomi/Samsung paths, or old oem commands on new Pixels).'],
    ['FAILED (data transfer failure)','Cable/port instability or image larger than max-download-size. Shorter cable, direct port, check getvar:max-download-size; logical partitions need fastbootd.'],
    ['unauthorized (ADB)','RSA prompt not accepted, or stale keys: Developer options → Revoke USB debugging authorizations, replug, accept prompt.'],
    ['Anti-rollback','Never flash bootloader/firmware older than what the device has run — blown fuses can hard-brick. Match build or go newer.'],
    ['Hard-brick avoidance','Exact codename only · never erase persist/modem/efs · never lock on modified firmware · keep battery >50% · know your factory-image restore path before starting.'],
  ]){
    html+='<tr><td class="mono mono-td"><b>'+a+'</b></td><td class="dim small">'+b+'</td></tr>';
  }
  html+='</tbody></table></div>';
  return html;
}
function secRelease(){
  let html='';
  html+='<div class="panel"><h2 class="sub">FLASHDROID 2.6 — BY CODESBYFEBIN</h2>';
  html+='<p class="small dim">Privacy-first, verified Android maintenance and recovery platform. Files and hashes are processed locally in your browser. Saved records (checklist, history, profiles, manifests, snapshots, receipts) live in this browser\u2019s localStorage on this device only — no uploads, no accounts, nothing private leaves this tab.</p>';
  const swOK='serviceWorker' in navigator;
  html+='<dl class="micro" style="display:grid;gap:6px;margin-top:12px">';
  html+='<div class="kv"><span class="k">Version</span><span>'+VERSION+'</span></div>';
  html+='<div class="kv"><span class="k">PWA installable</span><span>'+(swOK?'service-worker capable — install depends on deployment manifest (GUIDED here)':'not in this context (GUIDED)')+'</span></div>';
  html+='<div class="kv"><span class="k">Standalone mode</span><span>'+(window.matchMedia('(display-mode: standalone)').matches?'yes — installed':'no — browser tab')+'</span></div>';
  html+='<div class="kv"><span class="k">Offline</span><span>'+(navigator.onLine?'online now; single-file build works offline once saved locally':'offline now — single-file build keeps working')+'</span></div>';
  html+='<div class="kv"><span class="k">Build fingerprint</span><span class="v ow">2.5.0-max · gates+plan+hashchain · '+esc(navigator.userAgent.slice(0,40))+'</span></div>';
  html+='<div class="kv"><span class="k">Build</span><span>single-file HTML5 workspace · WebUSB fastboot + full ADB (CNXN/AUTH RSA) · Web Crypto SHA-256 · local ZIP parsing</span></div>';
  html+='<div class="kv"><span class="k">Audit probes</span><span class="v">run from this tab below</span></div></dl>';
  html+='<div class="flexr mt"><button class="btn-neon" id="probes-run">Run audit probes</button>';
  html+='<button class="btn" id="probes-export"'+(S.probeResults.length===0?' disabled':'')+'>Export probe report</button></div>';
  if(S.probeResults.length){
    html+='<div class="mt" style="border:1px solid var(--line);border-radius:8px;padding:12px">';
    for(const p of S.probeResults){
      html+='<p class="tiny" style="margin:4px 0">'+(p.pass?'<span class="neon" style="font-weight:700">✓</span>':'<span class="red" style="font-weight:700">✗</span>')+' <b>'+esc(p.name)+'</b> — <span class="dim">'+esc(p.detail)+'</span></p>';
    }
    html+='</div>';
  }
  html+='</div>';
  html+='<div class="panel tblwrap"><h2 class="sub">UPGRADE ROADMAP — LIVE vs PLANNED</h2>';
  html+='<table class="tbl" style="min-width:560px"><tbody>';
  for(const [phase,deliverable,status] of ROADMAP){
    const cls=status.startsWith('LIVE')?'neon':status.startsWith('PLANNED')?'dim':'amber';
    html+='<tr><td class="mono mono-td cyan" style="font-weight:800">'+phase+'</td><td class="small">'+deliverable+'</td><td class="mono mono-td '+cls+'">'+status+'</td></tr>';
  }
  html+='</tbody></table>';
  html+='<p class="tiny dim mt-s">Honest status: competitive superiority is not claimed. CI/CD, GitHub releases, Hostinger deployment and standalone PWA packaging are planned (P5), not shipped in this build.</p></div>';
  return html;
}
function secLogs(){
  let html='';
  html+='<div class="flexr mb">';
  html+='<button class="btn" id="log-copy">'+icon('copy',13)+' Copy log</button>';
  html+='<button class="btn" id="log-download">Download .txt</button>';
  html+='<button class="btn" id="log-snapshot">Save log snapshot</button>';
  html+='<button class="btn-red" id="log-clear">Clear</button></div>';
  html+='<div class="consolebox"><div id="logs-full" class="conlog">'+S.logs.map(logLine).join('')+'</div></div>';
  html+='<div class="panel"><h2 class="sub">FLASH / ACTION HISTORY</h2>';
  if(S.history.length===0){html+='<p class="mono small dim">Nothing yet — flash, root or debloat something.</p>';}
  else{
    html+='<ul class="history" style="list-style:none;margin:0;padding:0">';
    for(const h of S.history){
      html+='<li><span class="when">'+esc(h.at)+'</span><span class="txt">'+esc(h.text)+'</span><span class="saved '+(h.saved?'ok':'no')+'">'+(h.saved?'saved':'session only')+'</span></li>';
    }
    html+='</ul>';
  }
  html+='<p class="micro dim mt-s" style="display:flex;gap:6px;align-items:center">'+icon('radio',12)+esc(S.storageStatus)+'</p></div>';
  return html;
}

/* ================= modals ================= */
function renderModals(){
  let html='';
  if(S.planReq){
    const p=S.planReq.plan;
    html+='<div class="modal-veil" id="plan-veil"><div class="modal">';
    html+='<div class="flexr"><h2>Execution plan — dry run</h2><span style="margin-left:auto"></span><button class="btn" id="plan-reject-x">'+icon('x',14)+'</button></div>';
    html+='<p class="metaline">'+esc(p.title)+' · <span class="'+(p.mode.includes('SIM')?'amber':'neon')+'" style="font-weight:700">'+esc(p.mode)+'</span> · '+esc(p.at)+'</p>';
    html+='<ol class="steps" style="list-style:none;margin:16px 0 0;padding:0;counter-reset:step">';
    p.steps.forEach((s,i)=>{
      html+='<li class="planstep"><p><span class="mono cyan" style="font-weight:700">'+(i+1)+'.</span> '+esc(s.step)+'</p>';
      html+='<p class="meta">mode: '+esc(s.mode)+' · expect: '+esc(s.expect)+'</p>';
      html+='<p class="abort">abort point: '+esc(s.abort)+'</p></li>';
    });
    html+='</ol>';
    html+='<p class="small amber mt">'+esc(p.dataLoss)+'</p>';
    html+='<p class="small mt-s"><b>Rollback:</b> '+esc(p.rollback)+'</p>';
    html+='<div class="flexr mt"><button class="btn-neon ff-1" id="plan-approve"'+(S.busy?' disabled':'')+'>Approve plan — unlock execution</button>';
    html+='<button class="btn ff-1" id="plan-reject">Reject</button></div>';
    html+='</div></div>';
  }
  if(S.confirm){
    const c=S.confirm;
    html+='<div class="modal-veil" id="confirm-veil"><div class="modal red">';
    html+='<div class="flexr"><h2>'+icon('warn',18)+' '+esc(c.title)+'</h2><span style="margin-left:auto"></span><button class="btn" id="confirm-cancel-x">'+icon('x',14)+'</button></div>';
    html+='<p class="small dim body">'+esc(c.warning)+'</p>';
    html+='<p class="mono small mt">Type <b class="red">'+esc(c.word)+'</b> to proceed'+(S.transport==='sim'?' (simulation — no real device touched)':' on the REAL device')+':</p>';
    html+='<input type="text" id="confirm-text" class="mono ff-1" style="width:100%;letter-spacing:.2em;margin-top:8px" placeholder="'+esc(c.word)+'" aria-label="Type '+esc(c.word)+' to confirm" value="'+esc(S.confirmText)+'">';
    if(c.word==='LOCK'){
      html+='<label class="checkrow mt" style="border:1px solid var(--red);border-radius:8px;padding:12px"><input type="checkbox" id="confirm-lockack"'+(S.lockAck?' checked':'')+'><span class="small"><b class="red">Double consent:</b> I confirm this OS is relockable (100% stock, or GrapheneOS/CalyxOS with its own keys) with stock vbmeta. Locking a non-relockable/custom OS can hard-brick the device.</span></label>';
    }
    html+='<div class="flexr mt"><button class="btn-red ff-1" id="confirm-go"'+(S.confirmText.trim()!==c.word||S.busy||(c.word==='LOCK'&&!S.lockAck)?' disabled':'')+'>Confirm '+esc(c.word)+'</button>';
    html+='<button class="btn ff-1" id="confirm-cancel">Cancel</button></div>';
    html+='</div></div>';
  }
  if(S.helpOpen){
    html+='<div class="modal-veil" id="help-veil"><div class="modal gray">';
    html+='<div class="flexr"><h2>Keyboard shortcuts</h2><span style="margin-left:auto"></span><button class="btn" id="help-close">'+icon('x',14)+'</button></div>';
    html+='<ul class="helpul"><li><kbd>?</kbd> — toggle this help</li><li><kbd>Alt+1…9</kbd> — Dashboard, Bootloader, Flash, Partitions, Root, Shell, Recovery, Devices, Logs</li><li><kbd>Alt+C</kbd> — toggle console</li><li><kbd>Esc</kbd> — close dialog</li><li><kbd>Tab</kbd> / <kbd>Shift+Tab</kbd> — move through controls (all actions are buttons)</li></ul>';
    html+='</div></div>';
  }
  return html;
}
