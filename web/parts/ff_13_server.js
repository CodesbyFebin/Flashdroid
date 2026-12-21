/* ================= backend status, real device panel, active job ================= */
function srvDot(){return S.srv.online?'neon':'red';}

function serverPanel(){
  const d=S.devices||{};
  const all=allRealDevices();
  const job=S.job;
  let html='<div class="panel'+(S.srv.online?'':' ')+'" style="'+(S.srv.online?'':'border-color:rgba(255,64,64,.5)')+'">';
  html+='<h2 class="sub">'+icon('cpu',14)+'LOCAL BACKEND <span class="badge '+(S.srv.online?'ok':'bad')+'">'+(S.srv.online?'ONLINE v'+esc(S.srv.version):'OFFLINE')+'</span> <button class="btn btn-sm" onclick="ffScanAll()">Rescan devices</button></h2>';
  if(!S.srv.online){
    html+='<p class="warnline">'+icon('warn',13)+' The backend is not reachable. Real flashing needs it: <span class="mono cyan">node server/index.js</span> then open <span class="mono cyan">http://127.0.0.1:8756</span>. Simulation works without it.</p>';
  }else{
    const groups=[['android','Android (adb/fastboot)'],['ios','iOS (libimobiledevice)'],['samsung','Samsung (heimdall)'],['qualcomm','Qualcomm EDL']];
    html+='<div class="grid grid-2">';
    for(const [key,label] of groups){
      const list=(d[key]||[]).filter(x=>!(key==='android'&&x.transport==='sim'));
      html+='<div class="inforow"><span class="k">'+esc(label)+'</span><span class="v '+(list.length?'neon':'dim')+'">'+(list.length?list.length+' connected':'none')+'</span></div>';
    }
    html+='</div>';
    if(all.length){
      html+='<div class="grid grid-2 mt-s">';
      for(const dev of all){
        const sel=S.device&&S.device.id===dev.id;
        html+='<div class="panel" style="'+(sel?'border-color:rgba(45,255,143,.55)':'')+'">';
        html+='<p class="mono" style="font-size:12px">'+esc(dev.codename||dev.productType||dev.model||dev.serial||dev.udid||dev.port||'device')+' <span class="badge '+(sel?'ok':'info')+'">'+esc(dev.transport||'?')+'</span>'+(dev.state==='unauthorized'?' <span class="badge bad">UNAUTHORIZED</span>':'')+'</p>';
        html+='<p class="micro dim mono">'+esc(dev.platform)+(dev.serial?' · serial '+esc(maskSerial(dev.serial)):'')+(dev.udid?' · udid '+esc(maskSerial(dev.udid)):'')+(dev.battery?' · battery '+dev.battery+'%':'')+(dev.unlocked===true?' · unlocked':dev.unlocked===false?' · locked':'')+(dev.detailError?' · '+esc(dev.detailError):'')+'</p>';
        html+='<div class="flexr mt-s"><button class="btn'+(sel?'-neon':'')+'" onclick="ffConnect(\''+esc(dev.id)+'\')">'+(sel?'Connected':'Connect')+'</button>';
        if(dev.state==='unauthorized')html+='<span class="micro amber">tap “Allow USB debugging” on the phone</span>';
        html+='</div></div>';
      }
      html+='</div>';
    }else{
      html+='<p class="tiny dim mt-s">No device on USB. Android: enable Developer options → USB debugging (or hold Power + Volume Down for the bootloader). iPhone: plug in, unlock, tap Trust — or hold Side + Volume Down for recovery mode.</p>';
    }
    const missing=(S.srv.missingTools||[]);
    if(missing.length){
      html+='<details class="mt-s"><summary class="tiny dim">missing host tools ('+missing.length+') — install commands</summary><div class="tinylist" style="font-size:11.5px;line-height:1.7">';
      for(const m of missing)html+='<p class="mono"><b class="cyan">'+esc(m.id)+'</b> — '+esc(m.purpose)+'<br><span class="dim">'+esc(m.install)+'</span></p>';
      html+='</div></details>';
    }
  }
  if(job&&(job.status==='running'||job.status==='queued')){
    html+='<div class="panel mt-s" style="border-color:rgba(45,255,143,.5)"><h2 class="sub">ACTIVE JOB · '+esc(job.title)+' <span class="badge ok">'+esc(job.status)+'</span></h2>';
    html+='<div class="battbar"><div style="width:'+(job.progress||0)+'%"></div></div>';
    html+='<p class="micro mono mt-s">'+esc(job.phase||'')+' · '+job.progress+'% · '+esc(job.kind)+'</p>';
    html+='<div class="flexr mt-s"><button class="btn-red" onclick="ffCancelJob(\''+esc(job.id)+'\')">Cancel job</button></div></div>';
  }
  html+='</div>';
  return html;
}

async function ffScanAll(){
  await ffHealth();
  await ffDevices(true);
  log('SYS','device scan complete · '+(allRealDevices().length)+' real device(s)');
  renderAll();
}

async function ffConnect(id){await selectDevice(id);}

async function ffCancelJob(id){
  try{await ffFetch('/api/jobs/'+encodeURIComponent(id)+'/cancel',{method:'POST',json:{}});log('WARN','cancel requested for job '+id);}
  catch(e){log('FAIL',e.message);}
}

/* Receipts straight from the backend (server-side hash chain). */
async function ffLoadReceipts(){
  try{
    const r=await ffFetch('/api/receipts');
    S.receipts=(r.receipts||[]).map(x=>({...x,id:'srv-'+x.seq,saved:true}));
    S.chainStatus=r.verify&&r.verify.ok?('chain OK · '+r.verify.count+' receipts · head '+String(r.verify.head).slice(0,16)+'…'):('CHAIN BROKEN — '+(r.verify&&r.verify.reason));
    log(r.verify&&r.verify.ok?'OKAY':'FAIL',S.chainStatus);
  }catch(e){log('FAIL','receipts: '+e.message);}
  renderAll();
}
