/* ================= iOS: restore, recovery & repair ================= */
/* Honest scope, stated in the UI too:
   - "Flashing" an iPhone means restoring an Apple-signed IPSW in Recovery/DFU.
     Unsigned firmware cannot be installed on any modern device; the signing
     check happens at Apple (TSS), not here.
   - The restore runs on this host through idevicerestore + libimobiledevice.
     It needs USB access, which a browser does not have.
   - Nothing here bypasses Activation Lock or iCloud: that is an Apple account
     matter, not a flashing operation. */

function iosTools(){
  return (S.srv.tools||[]).filter(t=>t.group==='ios');
}
function iosReady(){return !!S.srv.online&&iosTools().every(t=>t.available);}
function iosDevice(){return S.ios.sel||null;}

function secIos(){
  let html='';
  const tools=iosTools();
  const dev=iosDevice();
  const info=S.ios.info||{};
  html+='<div class="panel"><h2 class="sub">'+icon('phone',14)+'iOS RESTORE — WHAT THIS ACTUALLY DOES</h2>';
  html+='<p class="tiny">This tab drives <span class="mono cyan">idevicerestore</span> and <span class="mono cyan">libimobiledevice</span> on the machine running the backend. A restore is a real firmware install: it wipes the device, installs an <b>Apple-signed</b> IPSW, and Apple\'s TSS server decides whether that build is still allowed. No tool — including this one — can install an unsigned iOS build, downgrade past the signing window, or remove Activation Lock.</p>';
  html+='<div class="grid grid-3 mt-s">';
  html+='<div class="panel statcard"><p class="lbl">BACKEND</p><p class="val '+(S.srv.online?'neon':'red')+'">'+(S.srv.online?'ONLINE':'OFFLINE')+'</p><p class="sub">'+(S.srv.online?'v'+esc(S.srv.version)+' · '+esc(S.srv.build||''):'run node server/index.js')+'</p></div>';
  html+='<div class="panel statcard"><p class="lbl">iOS TOOLCHAIN</p><p class="val '+(iosReady()?'neon':'amber')+'">'+(iosReady()?'READY':tools.filter(t=>t.available).length+'/'+tools.length)+'</p><p class="sub">libimobiledevice · irecovery · idevicerestore</p></div>';
  html+='<div class="panel statcard"><p class="lbl">SELECTED</p><p class="val">'+esc(dev?(dev.productType||dev.model||dev.udid||'device'):'none')+'</p><p class="sub">'+esc(dev?((dev.ios?'iOS '+dev.ios+' · ':'')+(dev.transport||'')):'connect a device below')+'</p></div>';
  html+='</div></div>';

  /* tool readiness */
  html+='<div class="panel"><h2 class="sub">HOST TOOLCHAIN</h2><div class="grid grid-2">';
  for(const t of tools){
    html+='<div class="inforow"><span class="k">'+esc(t.id)+'</span><span class="v '+(t.available?'neon':'red')+'">'+(t.available?'installed':'MISSING')+'</span></div>';
    if(!t.available)html+='<div class="inforow"><span class="k"></span><span class="v dim mono" style="font-size:11px">'+esc(t.install||'')+'</span></div>';
  }
  html+='</div>';
  if(!tools.length)html+='<p class="tiny dim">Backend offline — start it to see the toolchain.</p>';
  html+='<p class="tiny dim mt-s">Linux: <span class="mono cyan">sudo apt install libimobiledevice-utils libirecovery-utils idevicerestore</span> · macOS: <span class="mono cyan">brew install libimobiledevice idevicerestore libirecovery</span> · Windows: run the backend in WSL2 with USB passthrough (usbipd).</p></div>';

  /* devices */
  html+='<div class="panel"><h2 class="sub">DEVICES ON USB <button class="btn btn-sm" onclick="ffIosScan()">Rescan</button></h2>';
  const list=(S.devices.ios||[]);
  if(!list.length)html+='<p class="tiny dim">No iOS device found. Plug the iPhone in with a data cable, unlock it, and tap <b>Trust</b>. For a restore, put it in Recovery mode: hold Side + Volume Down until the recovery screen appears (DFU: Side + Volume Down 10s, then Volume Down 5s).</p>';
  else{
    html+='<div class="grid grid-2">';
    for(const d of list){
      const sel=dev&&dev.id===d.id;
      html+='<div class="panel" style="'+(sel?'border-color:rgba(45,255,143,.55)':'')+'">';
      html+='<p class="mono" style="font-size:12px">'+esc(d.productType||d.model||'iOS device')+' <span class="badge '+(d.transport==='normal'?'ok':'warn')+'">'+esc(d.transport||'?')+'</span></p>';
      html+='<p class="micro dim mono">'+(d.udid?('udid '+esc(maskSerial(d.udid))):('ecid '+esc(d.ecid||'—')))+(d.ios?' · iOS '+esc(d.ios):'')+(d.battery?' · battery '+d.battery+'%':'')+'</p>';
      html+='<div class="flexr mt-s">';
      html+='<button class="btn'+(sel?'-neon':'')+'" onclick="ffIosSelect(\''+esc(d.id)+'\')">'+(sel?'Selected':'Select')+'</button>';
      if(d.transport==='normal'){
        html+='<button class="btn" onclick="ffIosPair()">Pair / trust</button>';
        html+='<button class="btn" onclick="ffIosEnterRecovery()">Recovery mode</button>';
        html+='<button class="btn" onclick="ffIosDiag(\'restart\')">Restart</button>';
        html+='<button class="btn" onclick="ffIosDiag(\'shutdown\')">Shutdown</button>';
      }else{
        html+='<button class="btn" onclick="ffIosExitRecovery()">Exit '+esc(d.transport)+'</button>';
      }
      html+='</div></div>';
    }
    html+='</div>';
  }
  html+='</div>';

  /* restore */
  html+='<div class="panel"><h2 class="sub">'+icon('zap',14)+'RESTORE FIRMWARE</h2>';
  html+='<p class="tiny dim mb">Pick an IPSW you downloaded (ipsw.me lists which builds Apple still signs), or let idevicerestore fetch the latest signed build for the connected model.</p>';
  html+='<div class="flexr">';
  html+='<label class="btn" style="cursor:pointer">Choose IPSW…<input type="file" id="ios-ipsw" accept=".ipsw" style="display:none" onchange="ffIosPick(this)"></label>';
  html+='<span class="micro mono">'+(S.ios.ipsw?esc(S.ios.ipsw.name)+' · '+fmtSize(S.ios.ipsw.size):'no file selected')+'</span>';
  html+='</div>';
  html+='<div class="flexr mt-s"><label class="tiny mono"><input type="checkbox" id="ios-latest" '+(S.ios.latest?'checked':'')+' onchange="S.ios.latest=this.checked"> use the latest signed IPSW (ignore the file above)</label></div>';
  html+='<div class="flexr mt-s"><input type="text" id="ios-sha" placeholder="expected SHA-256 (optional but recommended)" value="'+esc(S.ios.sha||'')+'" oninput="S.ios.sha=this.value" style="min-width:340px"></div>';
  html+='<div class="flexr mt-s">';
  html+='<label class="checkrow'+(S.consent.backup?' done':'')+'"><input type="checkbox" '+(S.consent.backup?'checked':'')+' onchange="S.consent.backup=this.checked;renderAll()"><span>I have a backup (iCloud or Finder) — a restore erases the device</span></label>';
  html+='<label class="checkrow'+(S.consent.wipe?' done':'')+'"><input type="checkbox" '+(S.consent.wipe?'checked':'')+' onchange="S.consent.wipe=this.checked;renderAll()"><span>I understand this wipes all data</span></label>';
  html+='</div>';
  html+='<div class="flexr mt-s"><button class="btn-neon" onclick="ffIosRestore()">Plan &amp; restore</button>';
  html+='<button class="btn" onclick="ffIosActivate()">Activate (after restore)</button>';
  html+='<button class="btn" onclick="ffQuick(\'ios.diagnostics\',{udid:(S.ios.sel&&S.ios.sel.udid)||\'\',action:\'restart\'})">Reboot iOS</button></div>';
  html+='<p class="tiny dim mt-s">Activation Lock and iCloud lock are Apple account matters. If the device asks for a previous owner\'s Apple ID, no restore removes that — only the owner (or Apple with proof of purchase) can.</p></div>';

  html+=shshPanel();

  /* info */
  if(info&&Object.keys(info).length){
    html+='<div class="panel"><h2 class="sub">DEVICE REPORT</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">';
    for(const k of ['name','productType','model','ios','serial','battery','udid','transport','ecid','cpid','bdid']){
      if(info[k]!==undefined&&info[k]!==''&&info[k]!==null)html+='<div class="inforow"><span class="k">'+esc(k)+'</span><span class="v ow">'+esc(String(info[k]))+'</span></div>';
    }
    html+='</div></div>';
  }

  /* rescue guidance */
  html+='<div class="panel"><h2 class="sub">REPAIR PATHS BY SYMPTOM</h2><div class="tinylist" style="font-size:12px;line-height:1.7;color:var(--dim)">';
  html+='<p><b class="neon">Stuck on the Apple logo / boot loop</b> → Recovery mode, then restore. idevicerestore keeps user data only with an update-style restore, which needs the same iOS build.</p>';
  html+='<p><b class="neon">Recovery screen loop ("connect to computer")</b> → Exit Recovery first (irecovery -n). If it returns, the firmware is damaged: restore.</p>';
  html+='<p><b class="neon">DFU black screen</b> → DFU is the only state where a full restore can start on a device with a broken boot chain. Detect it with <span class="mono cyan">irecovery -q</span> (MODE: DFU).</p>';
  html+='<p><b class="neon">Error 4013 / 9 / 4005</b> → these are Apple-side or cable/hardware errors. Try another cable and port, another machine, then a DFU restore. Error 9 usually means the USB connection dropped mid-restore.</p>';
  html+='<p><b class="neon">Error 3194 / "not signed"</b> → Apple stopped signing that build. Use the latest signed IPSW; there is no bypass.</p>';
  html+='<p><b class="neon">Battery / no power</b> → charge for 30 minutes first; a device below a few percent will drop off USB mid-restore.</p>';
  html+='</div></div>';
  return html;
}

/* ---------- actions (called from inline handlers) ---------- */
async function ffIosScan(){
  await ffDevices(true);
  log('SYS','rescanned USB for iOS devices');
  renderAll();
}

async function ffIosSelect(id){
  const d=(S.devices.ios||[]).find(x=>x.id===id);
  if(!d)return;
  S.ios.sel=d;S.transport='ios';S.device=d;
  S.codename=d.productType||d.codename||d.model||'';
  try{await ffFetch('/api/connect',{method:'POST',json:{id}});}catch(e){log('WARN','session: '+e.message);}
  try{const r=await ffFetch('/api/devices/'+encodeURIComponent(id));S.ios.info=r.device;S.ios.sel=r.device;}catch(e){S.ios.info=d;}
  log('OKAY','iOS device selected: '+(d.productType||d.model||d.udid||d.ecid));
  renderAll();
}

function ffIosPick(input){
  const f=(input.files||[])[0];input.value='';
  if(!f)return;
  S.ios.ipsw=f;S.ios.latest=false;
  log('INFO','IPSW selected: '+f.name+' ('+fmtSize(f.size)+') — the server will hash it after upload');
  renderAll();
}

async function ffIosPair(){await ffQuick('ios.pair',{udid:(S.ios.sel&&S.ios.sel.udid)||''},{title:'Pair iOS device'});}
async function ffIosEnterRecovery(){await ffQuick('ios.enter-recovery',{udid:(S.ios.sel&&S.ios.sel.udid)||''},{title:'Enter recovery mode'});}
async function ffIosExitRecovery(){await ffQuick('ios.exit-recovery',{},{});}
async function ffIosDiag(action){await ffQuick('ios.diagnostics',{udid:(S.ios.sel&&S.ios.sel.udid)||'',action},{title:'iOS '+action});}
async function ffIosActivate(){await ffQuick('ios.activate',{udid:(S.ios.sel&&S.ios.sel.udid)||''},{title:'Activate iOS device'});}

async function ffIosRestore(){
  const dev=S.ios.sel;
  if(!dev){log('FAIL','Select an iOS device first (Rescan if it is not listed).');return;}
  const useLatest=S.ios.latest||!S.ios.ipsw;
  const params={udid:dev.udid||'',latest:useLatest};
  try{
    const job=await ffRunOperation('ios.restore',params,{
      file:useLatest?null:S.ios.ipsw,
      expectedSha256:(S.ios.sha||'').trim()||undefined,
      hashAcknowledged:!S.ios.sha,
      title:'Restore iOS '+(dev.productType||''),
      warning:'A restore erases the device. Apple must still be signing the build.',
      onProgress:(pct,phase)=>{if(S.ios.sel)S.ios.progress={pct,phase};},
    });
    if(job&&job.status==='done')log('OKAY','iOS restore finished — device should be at the Hello screen');
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}
