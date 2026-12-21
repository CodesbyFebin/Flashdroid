/* ================= render core ================= */
const IC={
  dash:'<path d="M3 13h8V3H3v10zm10 8h8V11h-8v10zM3 21h8v-6H3v6zm10-12h8V3h-8v6z"/>',
  lock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  layers:'<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  term:'<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  life:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/>',
  phone:'<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12" y2="18"/>',
  dl:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  check:'<polyline points="20 6 9 17 4 12"/>',
  book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  radio:'<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.25a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"/>',
  scroll:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  usb:'<circle cx="10" cy="7" r="1"/><circle cx="18" cy="7" r="1"/><path d="M10 2v7H5v8h4v5h2v-7h5v-3"/>',
  warn:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  x:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  play:'<polygon points="5 3 19 12 5 21 5 3"/>',
  trash:'<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  erase:'<path d="M20 20H7L3 16c-.5-.5-.5-1.5 0-2L12 5l7 7-6 6"/>',
  up:'<polyline points="18 15 12 9 6 15"/>',
  down:'<polyline points="6 9 12 15 18 9"/>',
  search:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  battery:'<rect x="1" y="6" width="18" height="12" rx="2"/><line x1="23" y1="13" x2="23" y2="11"/>',
  cpu:'<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
  power:'<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
  wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  fileup:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  pkgx:'<path d="M21 8v13H3V8"/><polyline points="3 8 6 3 18 3 21 8"/><line x1="12" y1="12" x2="12" y2="17"/><line x1="9" y1="12" x2="15" y2="12"/>',
  chevd:'<polyline points="6 9 12 15 18 9"/>',
  chevu:'<polyline points="18 15 12 9 6 15"/>',
  folder:'<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
};
function icon(name,size,cls){
  size=size||15;
  return '<svg class="'+(cls||'ic')+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[name]||'')+'</svg>';
}
function btn(label,attrs,iconName){
  const cls=(attrs&&attrs['class'])||'btn';
  let html='<button class="'+cls+'"';
  for(const k in attrs){if(k==='class')continue;html+=' '+k+'="'+esc(attrs[k])+'"';}
  html+='>'+(iconName?icon(iconName,13):'')+esc(label)+'</button>';
  return html;
}
const lvlColor=(l)=>l==='OKAY'?'lvl-OKAY':l==='FAIL'?'lvl-FAIL':l==='CMD'?'lvl-CMD':l==='WARN'?'lvl-WARN':l==='SYS'?'lvl-SYS':'lvl-INFO';
function logLine(l){return '<p><span class="t">['+esc(l.t)+']</span> <span class="'+lvlColor(l.level)+'">'+esc(l.level)+'</span> <span style="color:rgba(215,232,221,.85)">'+esc(l.msg)+'</span></p>';}

function renderLogStrip(){
  const n=$id('con-last');
  if(n){const last=S.logs[S.logs.length-1];n.textContent=last?last.level+' '+last.msg:'';}
}
function renderConsole(){
  const box=$id('conlog');
  if(box){
    box.innerHTML=S.logs.slice(-120).map(logLine).join('');
    box.scrollTop=box.scrollHeight;
  }
  const lbox=$id('logs-full');
  if(lbox){lbox.innerHTML=S.logs.map(logLine).join('');lbox.scrollTop=lbox.scrollHeight;}
}
function renderShell(){
  const box=$id('shellout');
  if(!box)return;
  box.innerHTML=S.shellLines.map(l=>{
    let cls='out';
    if(l.startsWith('$'))cls='cmd';
    else if(l.includes('uid=0'))cls='root';
    else if(l.startsWith('error')||l.includes('inaccessible')||l.startsWith('Failure'))cls='err';
    return '<p class="'+cls+'">'+esc(l)+'</p>';
  }).join('');
  box.scrollTop=box.scrollHeight;
}
function renderQueueProgress(){
  const wrap=$id('queue-list');
  if(!wrap)return;
  for(const q of S.queue){
    const p=$id('qprog-'+q.id);
    if(p){p.style.width=q.progress+'%';}
    const pt=$id('qpt-'+q.id);
    if(pt)pt.textContent=q.progress+'% · '+q.speed;
  }
}
function renderShellSection(){
  if(S.section==='shell'){const d=document.querySelector('input[data-role=bloatsearch]');}
  renderAll();
}
function renderAll(){
  const app=$id('app');
  if(!app)return;
  /* update dynamic bits in place where possible */
  renderTopbar();renderStripe();
  const gatesBox=$id('gates-panel');
  if(gatesBox)gatesBox.outerHTML=renderGates();
  renderConsole();renderShell();
  const main=$id('workspace-main');
  if(main)main.innerHTML=renderSection(S.section);
  renderConsole();renderShell();
  /* keep raw console input focus */
  if(S.section==='dashboard'){
    const inp=$id('rawcmd');
    if(inp&&document.activeElement===inp){/* keep */}
  }
}
function goSection(sec){S.section=sec;renderAll();}
function renderTopbar(){
  const t=$id('topbar-inner');
  if(!t)return;
  t.innerHTML=renderTopbarInner();
  bindTopbar();
}
function renderTopbarInner(){
  const badge=modeBadge();
  const badgeCls=S.transport==='sim'?'warn':S.transport==='none'?'bad':'ok';
  let html='';
  html+='<div class="brand"><span class="dot '+(S.transport==='none'?'off':'on pulse')+'"></span>';
  html+='<span class="brand-name mono">FLASH<b>FORGE</b> <i>ULTIMATE 2.8</i></span></div>';
  html+='<span class="tagline mono">by CodesbyFebin · full-stack Android + iOS flashing &amp; repair — device I/O runs on your local backend, nothing leaves this machine</span>';
  html+='<span class="badge '+badgeCls+'">'+esc(badge)+'</span>';
  html+='<span class="devinfo mono" id="devinfo-line">'+esc(deviceCodename()||'unknown')+' · slot '+S.slot+' · '+(S.unlocked?'UNLOCKED':'LOCKED')+(S.rooted?' · ROOT':'')+'</span>';
  html+='<div class="spacer"></div>';
  html+='<div class="btnrow">';
  html+='<button class="btn" id="tb-connect-fb">'+icon('usb',13)+'Connect Fastboot</button>';
  html+='<button class="btn" id="tb-connect-adb">'+icon('phone',13)+'Connect ADB</button>';
  if(S.transport!=='sim'){
    html+='<button class="btn-neon" id="tb-sim">Enable Simulation</button>';
  }else{
    html+='<select id="tb-simdev" class="selectbox" aria-label="Simulated device">';
    for(const k in SIM_DEVICES)html+='<option value="'+k+'"'+(k===S.codename?' selected':'')+'>'+SIM_DEVICES[k].label+'</option>';
    html+='</select>';
    html+='<div class="btnrow" style="border:1px solid var(--line);border-radius:6px;overflow:hidden">';
    html+='<button class="btn" style="border:none;border-radius:0;'+(S.simMode!=='adb'?'background:rgba(45,255,143,.15);color:var(--neon)':'')+'" id="tb-simboot">Bootloader</button>';
    html+='<button class="btn" style="border:none;border-radius:0;'+(S.simMode==='adb'?'background:rgba(45,255,143,.15);color:var(--neon)':'')+'" id="tb-simsys">System/ADB</button>';
    html+='</div>';
  }
  if(S.transport!=='sim'&&S.transport!=='none')html+='<button class="btn-red" id="tb-disc">Disconnect</button>';
  html+='</div>';
  return html;
}
function bindTopbar(){
  const fb=$id('tb-connect-fb');if(fb)fb.onclick=()=>connectReal('fastboot');
  const adb=$id('tb-connect-adb');if(adb)adb.onclick=()=>connectReal('adb');
  const sim=$id('tb-sim');if(sim)sim.onclick=()=>{S.transport='sim';S.simMode='fastboot';log('SYS','Simulation enabled — virtual device attached.');renderAll();};
  const simdev=$id('tb-simdev');if(simdev)simdev.onchange=(e)=>{S.codename=e.target.value;S.rooted=false;log('SYS','simulated device swapped → '+SIM_DEVICES[e.target.value].label);renderAll();};
  const sb=$id('tb-simboot');if(sb)sb.onclick=()=>{S.simMode='fastboot';log('SYS','sim → bootloader (fastboot)');renderAll();};
  const ss=$id('tb-simsys');if(ss)ss.onclick=()=>{S.simMode='adb';log('SYS','sim → system (ADB)');renderAll();};
  const disc=$id('tb-disc');if(disc)disc.onclick=disconnectReal;
}
function renderStripe(){
  const n=$id('mode-stripe');
  if(!n)return;
  if(S.transport==='sim'){n.className='stripe sim';n.innerHTML='<span>⚠ SIMULATION MODE — NO REAL DEVICE IS BEING TOUCHED ⚠</span>';}
  else if(S.transport==='none'){n.className='stripe none';n.innerHTML='<span>REAL MODE · NOT CONNECTED — NOTHING WILL BE FAKED</span>';}
  else{n.className='stripe real';n.innerHTML='<span>● REAL DEVICE CONNECTED (LOCAL BACKEND) — ACTIONS AFFECT REAL HARDWARE</span>';}
  const wm=$id('simwatermark');
  if(wm)wm.style.display=S.transport==='sim'?'flex':'none';
}
function renderGates(){
  const gates=computeGates();
  const pass=gates.every(g=>g.pass);
  let html='<section id="gates-panel" aria-label="Safety and verification engine" class="panel '+(pass?'srch-hl':'')+'" style="'+(pass?'border-color:rgba(45,255,143,.55)':'border-color:rgba(255,176,46,.55)')+'">';
  html+='<div class="flexr mb"><h2 class="sub">'+icon('shield',14)+'SAFETY &amp; VERIFICATION ENGINE</h2>';
  html+='<span class="badge '+(pass?'ok':'bad')+'">'+(pass?'ALL GATES PASS — destructive actions armed':'DESTRUCTIVE ACTIONS BLOCKED')+'</span>';
  html+='<label class="tiny dim" style="margin-left:auto">Firmware vs device: <select id="arb-select" class="selectbox" aria-label="Anti-rollback comparison"><option value="same"'+(S.antiRollback==='same'?' selected':'')+'>same build</option><option value="newer"'+(S.antiRollback==='newer'?' selected':'')+'>newer build</option><option value="older"'+(S.antiRollback==='older'?' selected':'')+'>OLDER build (downgrade)</option></select></label></div>';
  html+='<div class="grid grid-4">';
  for(const g of gates){
    html+='<div class="gate '+(g.pass?'pass':'fail')+'"><h3>'+(g.pass?'<span class="neon">✓</span>':'<span class="red">✗</span>')+esc(g.label)+'<span class="st badge '+(g.pass?'ok':'bad')+'">'+(g.pass?'PASS':'BLOCK')+'</span></h3>';
    html+='<p class="ow">'+esc(g.detail)+'</p>';
    if(!g.pass)html+='<p class="fix">Fix: '+esc(g.fix)+'</p>';
    html+='</div>';
  }
  html+='</div>';
  const consents=[['backup','Backup completed'],['wipe','Data wipe understood'],['codename','Correct codename confirmed'+(deviceCodename()?' ("'+deviceCodename()+'")':'')],['hashVerified','SHA-256 verified against official source']];
  html+='<div class="gateconsent">';
  for(const [id,label] of consents){
    html+='<label class="checkrow"><input type="checkbox" data-consent="'+id+'"'+(S.consent[id]?' checked':'')+'><span>'+esc(label)+'</span></label>';
  }
  if(!checklistDone())html+='<button class="btn" data-goto="dashboard">Finish pre-flight checklist →</button>';
  html+='<button class="btn" data-goto="backup">Backup completeness: '+backupScore()+'% →</button>';
  if(S.lastPlan)html+='<span class="micro cyan ow">Last approved plan: '+esc(S.lastPlan)+'</span>';
  html+='</div>';
  html+='<p class="micro dim mt-s">Execution plan compiler: every flash / erase / unlock / lock / sideload / Odin / root / rescue / debloat first compiles a dry-run plan (steps, mode transitions, expected responses, abort + data-loss points, rollback). Execution unlocks only after you approve it. <b>Two more gates run on the backend</b> — package integrity (MD5 / OTA pre-device / downgrade / board) and capacity &amp; mode (image vs partition size, fastbootd for logical partitions) — and battery plus device identity are read again at the moment of execution.</p>';
  html+='<div class="flexr-tight mt-s" aria-label="Transports">';
  const transports=[['ADB','shell',S.transport==='adb'&&S.adbAuthorized?'LIVE':S.transport==='sim'?'SIMULATION':'GUIDED'],['Fastboot','bootloader',S.transport==='fastboot'?'LIVE':S.transport==='sim'?'SIMULATION':'GUIDED'],['Fastbootd','partitions',S.transport==='fastboot'&&S.realInfo['is-userspace']==='yes'?'LIVE':S.transport==='sim'?'SIMULATION':'GUIDED'],['Sideload','recovery','GUIDED'],['Odin','odin','GUIDED'],['Rescue','rescue','GUIDED']];
  for(const [label,target,badge] of transports){
    html+='<button class="btn" data-goto="'+target+'">'+label+' <span class="'+(badge==='LIVE'?'neon':badge==='SIMULATION'?'amber':'cyan')+'">'+badge+'</span></button>';
  }
  html+='</div>';
  html+='</section>';
  return html;
}
function bindGates(root){
  const arb=root.querySelector('#arb-select');
  if(arb)arb.onchange=(e)=>{S.antiRollback=e.target.value;setGateMsg('');renderAll();};
  root.querySelectorAll('[data-consent]').forEach(cb=>{cb.onchange=(e)=>{S.consent[cb.dataset.consent]=e.target.checked;setGateMsg('');renderAll();};});
  root.querySelectorAll('[data-goto]').forEach(b=>{b.onclick=()=>goSection(b.dataset.goto);});
}
function renderNav(){
  const nav=$id('sidenav');
  if(!nav)return;
  let html='';
  for(const n of NAV){
    html+='<button class="navbtn'+(S.section===n.id?' act':'')+'" data-nav="'+n.id+'">'+icon(n.icon,15)+esc(n.label)+'</button>';
  }
  html+='<div class="navfoot"><p>'+esc(S.storageStatus)+'</p><p>Device I/O runs on the local backend (127.0.0.1). Records, hashes and the receipt chain live in <span class="mono">data/</span> on this machine — no accounts, no cloud.</p><p class="micro dim mono">v__FF_VERSION__ · build __FF_BUILD__</p><button class="btn" id="nav-help">Keyboard shortcuts (?)</button></div>';
  nav.innerHTML=html;
  nav.querySelectorAll('[data-nav]').forEach(b=>{b.onclick=()=>goSection(b.dataset.nav);});
  const h=$id('nav-help');if(h)h.onclick=()=>{S.helpOpen=true;renderAll();};
}
