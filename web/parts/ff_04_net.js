/* ================= state ================= */
const S={
  section:'dashboard',
  transport:'sim',            // sim | fastboot | adb | ios | none
  simMode:'fastboot',         // fastboot | adb | fastbootd | recovery
  simSideload:false,
  codename:'shiba',
  unlocked:false,slot:'a',rooted:false,rootMethod:'',battery:87,
  manualCodename:'',manualModel:'',
  consent:{},expectedHash:{},lockAck:false,
  receipts:[],postChecks:{},backupChecks:{},
  odinSlots:{},odinReport:[],odinCurrentBinary:'',rescueState:'',rescueFileReport:[],
  rootQuiz:{partition:'init_boot',gki:'yes',relock:'no'},
  antiRollback:'same',
  realInfo:{},realName:'',adbAuthorized:false,adbFeatures:'',
  logs:[
    {t:now(),level:'SYS',msg:'Flashdroid 4.1 · Matrix edition · console ready. Backend client starting — simulation works with no hardware at all.'},
  ],
  consoleOpen:true,checks:{},queue:[],busy:false,gateMsg:'',
  partStatus:{},osSearch:'',osFilter:'all',selectedOs:'',overrideCode:'',disableVerity:false,
  preset:null,brandTab:'pixel',shellLines:['Flashdroid ADB shell — type a command or tap a preset.'],
  bloatSel:[],debloated:[],history:[],profiles:[],
  storageStatus:'connecting to backend…',sideloadName:'',
  rootTarget:'init_boot',rootFile:null,copied:'',lastPlan:'',
  rawCmd:'',adbKey:null,adbKeyFp:'',deviceSearch:'',bloatSearch:'',
  probeResults:[],chainStatus:'',rootSlotTarget:'active',rootFileHash:'',stockHash:'',
  moduleList:'',helpOpen:false,driverChecks:{},planReq:null,confirm:null,confirmText:'',
  /* --- backend state (2.6) --- */
  srv:{online:false,version:'',build:'',tools:[],ready:{},missingTools:[],error:''},
  devices:{android:[],ios:[],samsung:[],qualcomm:[],sim:[]},
  device:null,             // selected real device object
  job:null,                // last/active job
  serverGates:null,        // last server-side gate verdict
  ios:{sel:null,info:null,ipsw:null,latest:true},
  events:null,
};
const realRef={device:null,iface:null,epIn:0,epOut:0}; // kept for compatibility: USB now lives in the backend
const checklistRecId={current:null};
let storageWarned=false;
const webUsb=false; /* no longer used for device I/O — the local backend owns USB */

/* ================= logging ================= */
function log(level,msg){
  S.logs.push({t:now(),level,msg:redact(msg)});
  if(S.logs.length>600)S.logs.splice(0,S.logs.length-600);
  renderConsole();renderLogStrip();
}
function logInit(){/* first paint handled by render */}

/* ================= persistence ================= */
async function persistHistory(text){
  const entry={id:'local-'+Date.now(),text,at:new Date().toLocaleString(),saved:false};
  S.history.unshift(entry);if(S.history.length>60)S.history.length=60;
  try{
    const rec=await api('records.create',{collection:'flashdroid',value:{kind:'history',text,at:entry.at}});
    for(const h of S.history)if(h.id===entry.id){h.id=rec.id;h.saved=true;}
    renderAll();
  }catch(e){if(!storageWarned){storageWarned=true;log('WARN','Could not save flash history to the backend store. Entry kept for this session only.');}}
}
function toggleCheck(id){
  S.checks[id]=!S.checks[id];setGateMsg('');
  (async()=>{
    try{
      if(checklistRecId.current)await api('records.replace',{collection:'flashdroid',id:checklistRecId.current,value:{kind:'checklist',checks:S.checks}});
      else{const rec=await api('records.create',{collection:'flashdroid',value:{kind:'checklist',checks:S.checks}});checklistRecId.current=rec.id;}
      S.storageStatus='checklist saved on the backend';
    }catch(e){S.storageStatus='checklist kept for this session (backend unreachable)';}
    renderAll();
  })();
}
async function saveProfile(){
  const name=S.codename+' · '+(S.transport==='sim'?'simulated':'real')+' · '+new Date().toLocaleDateString();
  try{
    const rec=await api('records.create',{collection:'flashdroid',value:{kind:'profile',name,codename:deviceCodename(),unlocked:S.unlocked,slot:S.slot}});
    S.profiles.push({id:rec.id,name,codename:deviceCodename(),unlocked:S.unlocked,slot:S.slot});
    log('OKAY','device profile saved: '+name);renderAll();
  }catch(e){log('FAIL','Profile not saved — backend unreachable.');}
}
async function loadRecords(){
  try{
    const data=await api('records.list',{collection:'flashdroid',limit:100});
    const recs=(data&&data.records)||[];
    const hist=[],profs=[];
    for(const r of recs){
      const v=r.value||r;
      if(v.kind==='checklist'){S.checks=v.checks||{};checklistRecId.current=r.id;}
      if(v.kind==='history')hist.push({id:r.id,text:String(v.text||''),at:String(v.at||''),saved:true});
      if(v.kind==='profile')profs.push({id:r.id,name:v.name,codename:v.codename,unlocked:v.unlocked,slot:v.slot});
      if(v.kind==='receipt'&&v.hash)S.receipts.push({...v,id:r.id,saved:true});
    }
    S.history=hist.slice(0,60);S.profiles=profs.slice(0,12);
    S.storageStatus='records on backend · '+hist.length+' history · '+profs.length+' profiles';
  }catch(e){S.storageStatus='backend unreachable — nothing is being saved';}
}

/* ================= backend client ================= */
const FF_HDR={'x-flashdroid':'1'};
if(['127.0.0.1','localhost','[::1]'].includes(location.hostname)){
 const t=new URLSearchParams(location.hash.slice(1)).get('fd-token');
 if(t){FF_HDR['x-flashdroid-token']=t;history.replaceState(null,'',location.pathname+location.search);}
}
async function ffFetch(pathname,opts){
  opts=opts||{};
  const init={method:opts.method||'GET',headers:{...FF_HDR,...(opts.headers||{})},cache:'no-store'};
  if(opts.json!==undefined){init.headers['content-type']='application/json';init.body=JSON.stringify(opts.json);}
  if(opts.body!==undefined){init.body=opts.body;}
  if(opts.signal)init.signal=opts.signal;
  const res=await fetch(pathname,init);
  const ct=res.headers.get('content-type')||'';
  const data=ct.includes('json')?await res.json():{ok:res.ok,text:await res.text()};
  if(!res.ok&&data&&data.error)throw new Error(data.error);
  if(!res.ok&&!data.error)throw new Error('HTTP '+res.status+' '+pathname);
  return data;
}

async function ffHealth(){
  try{
    const h=await ffFetch('/api/health');
    S.srv={online:true,version:h.version,build:h.build,tools:h.tools||[],ready:h.ready||{},missingTools:h.missingTools||[],error:'',edlEnabled:!!h.edlEnabled,dataDir:h.dataDir};
    S.storageStatus='backend '+h.version+' online · data: '+(h.dataDir||'').split(/[\\/]/).slice(-2).join('/');
    return h;
  }catch(e){
    S.srv={online:false,version:'',build:'',tools:[],ready:{},missingTools:[],error:e.message};
    S.storageStatus='backend offline — start it with: node server/index.js';
    return null;
  }
}

async function ffDevices(detail){
  try{
    const d=await ffFetch('/api/devices'+(detail?'?detail=1':''));
    S.devices=d.devices||{android:[],ios:[],samsung:[],qualcomm:[],sim:[]};
    return S.devices;
  }catch(e){S.devices={android:[],ios:[],samsung:[],qualcomm:[],sim:[]};return S.devices;}
}

function allRealDevices(){
  const d=S.devices||{};
  return [...(d.android||[]),...(d.ios||[]),...(d.samsung||[]),...(d.qualcomm||[])];
}

/* Pick and open a session with a device on the backend. */
async function connectReal(kind){
  const want=kind==='ios'?'ios':kind==='fastboot'?'fastboot':'adb';
  log('SYS','scanning the backend for '+want+' devices…');
  const d=await ffDevices(true);
  if(!S.srv.online){
    log('FAIL','Backend offline. Start it with: node server/index.js (then reload this page). Simulation stays available.');
    renderAll();return null;
  }
  let pool=d.android||[];
  if(want==='fastboot')pool=pool.filter(x=>x.transport==='fastboot'||x.transport==='fastbootd');
  else if(want==='adb')pool=pool.filter(x=>['adb','recovery','sideload'].includes(x.transport));
  else pool=d.ios||[];
  if(pool.length===0){
    const unauth=(d.android||[]).filter(x=>x.state==='unauthorized');
    if(unauth.length)log('FAIL','Device is connected but UNAUTHORIZED — unlock the phone, tap "Allow USB debugging", then retry. Shell stays locked until then.');
    else if(want==='ios')log('FAIL','No iOS device found. For restore, put the iPhone in Recovery/DFU mode and install libimobiledevice (see Drivers & Guide).');
    else log('FAIL','No '+want+' device found. '+(want==='fastboot'?'Boot the phone to the bootloader (Power + Volume Down).':'Enable USB debugging and use a data cable.'));
    renderAll();return null;
  }
  const dev=pool.length===1?pool[0]:pool[0];
  if(pool.length>1)log('WARN',pool.length+' devices found — connecting to '+dev.id+'. Use the device panel on the Dashboard to switch.');
  return selectDevice(dev.id);
}

async function selectDevice(id){
  try{
    const r=await ffFetch('/api/connect',{method:'POST',json:{id}});
    const dev=r.device;
    S.device=dev;
    S.realName=dev.model||dev.productType||dev.serial||dev.udid||dev.port||'device';
    S.codename=dev.codename||dev.productType||S.codename;
    S.slot=dev.slot||'a';
    S.battery=Number.isFinite(dev.battery)&&dev.battery!==null?dev.battery:S.battery;
    if(dev.unlocked!==undefined)S.unlocked=!!dev.unlocked;
    S.realInfo=dev.getvar||S.realInfo;
    S.transport=dev.platform==='ios'?'ios':dev.transport==='fastboot'||dev.transport==='fastbootd'?'fastboot':dev.transport==='adb'?'adb':'none';
    S.adbAuthorized=S.transport==='adb';
    S.ios.sel=dev.platform==='ios'?dev:null;
    log('OKAY','connected: '+dev.platform+' · '+dev.transport+' · '+(dev.codename||dev.productType||dev.model||dev.serial||dev.udid||dev.port)+
      (dev.battery?' · battery '+dev.battery+'%':'')+(dev.unlocked===true?' · unlocked':dev.unlocked===false?' · locked':''));
    if(dev.platform==='ios'){
      try{const inf=await ffFetch('/api/devices/'+encodeURIComponent(dev.id));S.ios.info=inf.device;log('INFO','iOS '+(inf.device.ios||'?')+' · '+(inf.device.productType||'')+' · '+(inf.device.name||''));}catch(e){log('WARN','iOS info: '+e.message);}
    }
    if(S.transport==='fastboot')await runFastboot('getvar:all');
    if(S.transport==='adb'){
      const out=await adbShellOnce('id');
      if(out)log('INFO','adb shell id → '+out.trim());
      const prop=await adbShellOnce('getprop ro.product.device');
      if(prop&&prop.trim())S.realInfo['product']=prop.trim();
    }
    renderAll();
    return dev;
  }catch(e){log('FAIL','connect failed: '+e.message);renderAll();return null;}
}

async function disconnectReal(){
  try{await ffFetch('/api/disconnect',{method:'POST',json:{}});}catch(e){}
  S.device=null;S.transport='none';S.adbAuthorized=false;S.ios.sel=null;S.ios.info=null;
  log('SYS','disconnected. Enable Simulation or connect another device.');
  renderAll();
}

function attachUsbListener(){
  if(typeof EventSource==='undefined'||FF_HDR['x-flashdroid-token'])return;
  try{
    const es=new EventSource('/api/events');
    S.events=es;
    es.addEventListener('devices',(ev)=>{try{const d=JSON.parse(ev.data);S.devices=d.devices||S.devices;renderAll();}catch(e){}});
    es.addEventListener('job',(ev)=>{try{const j=JSON.parse(ev.data);if(S.job&&j.id===S.job.id)S.job=j;renderAll();}catch(e){}});
    es.addEventListener('log',(ev)=>{try{const l=JSON.parse(ev.data);log(l.level||'INFO',l.msg);}catch(e){}});
    es.onerror=()=>{/* browser retries automatically */};
  }catch(e){/* SSE unavailable: polling still works */}
}

/* Read-only fastboot passthrough (getvar & friends). Writes are jobs. */
async function fbSend(cmd){
  if(!S.device||!S.device.serial)throw new Error('no real device selected — connect one first');
  log('CMD','fastboot '+cmd);
  const r=await ffFetch('/api/fastboot/raw',{method:'POST',json:{serial:S.device.serial,args:cmd.split(/\s+/)}});
  const text=String(r.out||'');
  const infos=[];
  for(const line of text.split(/\r?\n/)){
    const t=line.trim();if(!t)continue;
    if(/^\(bootloader\)\s*/.test(t))infos.push(t.replace(/^\(bootloader\)\s*/,''));
    else if(/^(FAILED|OKAY|INFO|DATA)/.test(t))log(t.startsWith('FAILED')?'FAIL':'OKAY',t);
  }
  if(r.code!==0)throw new Error(text.split(/\r?\n/).filter(Boolean).pop()||'fastboot failed');
  return {status:'OKAY',payload:'',infos};
}

async function adbShellOnce(cmd,timeoutMs){
  if(!S.device||!S.device.serial)return null;
  const r=await ffFetch('/api/adb/shell',{method:'POST',json:{serial:S.device.serial,cmd}});
  return r.out!==undefined?String(r.out):null;
}

/* ================= uploads ================= */
async function ffUpload(file){
  const res=await fetch('/api/files/'+encodeURIComponent(file.name),{method:'PUT',headers:FF_HDR,body:file});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||'upload failed');
  return data.file;
}

/* ================= plan → confirm → job ================= */
function ffDeferred(){
  let resolve,reject;
  const p=new Promise((rs,rj)=>{resolve=rs;reject=rj;});
  return {promise:p,resolve,reject};
}

/* A standalone typed-word confirmation overlay: it lives outside #modals-slot so
   re-renders cannot wipe it, and the word is checked again on the server. */
function ffConfirmWord(opts){
  const d=ffDeferred();
  const veil=document.createElement('div');
  veil.className='veil';
  veil.style.cssText='position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  const steps=(opts.steps||[]).map((s,i)=>'<li><b>'+(i+1)+'.</b> '+esc(s.step)+' <span class="dim">→ '+esc(s.expect||'')+'</span></li>').join('');
  veil.innerHTML='<div class="panel" style="max-width:720px;width:100%;max-height:88vh;overflow:auto">'+
    '<h2 class="sub">'+icon('warn',14)+esc(opts.title||'Confirm')+'</h2>'+
    (opts.warning?'<p class="warnline">'+esc(opts.warning)+'</p>':'')+
    (steps?'<ol class="tinylist" style="font-size:12px;line-height:1.6;color:var(--dim);margin:10px 0 14px 18px">'+steps+'</ol>':'')+
    (opts.dataLoss?'<p class="tiny"><b>Data loss:</b> '+esc(opts.dataLoss)+'</p>':'')+
    (opts.rollback?'<p class="tiny"><b>Rollback:</b> '+esc(opts.rollback)+'</p>':'')+
    (opts.word
      ? '<p class="tiny dim mt-s">Type <b class="neon mono">'+esc(opts.word)+'</b> to authorise. The server re-checks this word and every gate before it touches the device.</p>'+
        '<div class="flexr mt-s"><input type="text" id="ffc-input" placeholder="'+esc(opts.word)+'" autocomplete="off" aria-label="Confirmation word"><button class="btn-neon" id="ffc-go" disabled>Execute</button><button class="btn" id="ffc-no">Cancel</button></div>'
      : '<p class="tiny dim mt-s">This operation does not write to the device, so no word is required — approving it still records a receipt.</p>'+
        '<div class="flexr mt-s"><button class="btn-neon" id="ffc-go">Approve</button><button class="btn" id="ffc-no">Cancel</button></div>')+
    '</div>';
  document.body.appendChild(veil);
  const input=veil.querySelector('#ffc-input');
  const go=veil.querySelector('#ffc-go');
  const done=(ok)=>{veil.remove();if(ok)d.resolve(true);else d.resolve(false);};
  if(input){
    input.oninput=()=>{go.disabled=input.value.trim()!==opts.word;};
    input.onkeydown=(e)=>{if(e.key==='Enter'&&!go.disabled)done(true);};
  }else{
    go.disabled=false;
  }
  go.onclick=()=>done(true);
  veil.querySelector('#ffc-no').onclick=()=>done(false);
  setTimeout(()=>{if(input)input.focus();},30);
  return d.promise;
}

/* Plan on the server, ask for the word, then run the job and stream progress. */
async function ffRunOperation(kind,params,opts){
  opts=opts||{};
  if(!S.srv.online)throw new Error('backend offline — start server/index.js');
  let fileId=opts.fileId||null;
  if(opts.file){
    log('SYS','uploading '+opts.file.name+' ('+fmtSize(opts.file.size)+') to the backend…');
    const up=await ffUpload(opts.file);
    fileId=up.id;
    log('OKAY','uploaded · server-computed SHA-256 '+up.sha256);
    if(opts.expectedSha256&&up.sha256.toLowerCase()!==opts.expectedSha256.toLowerCase()){
      throw new Error('SHA-256 mismatch: server computed '+up.sha256+', you supplied '+opts.expectedSha256+'. Nothing was flashed.');
    }
  }
  const body={
    kind, params, deviceId:(S.device&&S.device.id)||opts.deviceId||undefined,
    fileId:fileId||undefined,
    expectedSha256:opts.expectedSha256||undefined,
    hashAcknowledged:!!opts.hashAcknowledged,
    batteryAcknowledged:!!opts.batteryAcknowledged,
    antiRollback:opts.antiRollback||undefined,
    expectCodename:opts.expectCodename||undefined,
    consent:{
      checklist:checklistDone(),
      backup:!!S.consent.backup,
      wipe:!!S.consent.wipe,
      codenameConfirmed:((S.device&&(S.device.codename||S.device.productType||S.device.model))||S.manualCodename||S.codename||'').trim(),
    },
  };
  log('SYS','server plan: '+kind+'…');
  let plan;
  try{plan=await ffFetch('/api/plan',{method:'POST',json:body});}
  catch(e){
    const m=String(e.message||'');
    log('FAIL','plan refused: '+m);
    if(/battery/i.test(m))log('INFO','Battery is not readable over this transport — tick "I checked the battery is above 30%" in the operation panel.');
    throw e;
  }
  S.serverGates=plan.plan&&plan.plan.gates;
  S.lastPlan=plan.plan?plan.plan.id:'';
  log('OKAY','plan '+plan.plan.id+' · '+(plan.plan.steps||[]).length+' steps · gates PASS');
  if(opts.onPlan)opts.onPlan(plan.plan);
  const ok=await ffConfirmWord({title:opts.title||plan.plan.op.label,word:plan.plan.word,warning:opts.warning,
    steps:plan.plan.steps,dataLoss:plan.plan.dataLoss,rollback:plan.plan.rollback});
  if(!ok){log('WARN','cancelled at the confirmation step — nothing was executed');return {cancelled:true};}
  const r=await ffFetch('/api/jobs',{method:'POST',json:{planId:plan.plan.id,word:plan.plan.word,params:plan.plan.params}});
  return ffAwaitJob(r.job.id,opts.onProgress);
}

async function ffAwaitJob(id,onProgress){
  log('SYS','job '+id+' started');
  let seen=0;
  for(;;){
    let j;
    try{j=(await ffFetch('/api/jobs/'+id)).job;}catch(e){throw new Error('lost track of job '+id+': '+e.message);}
    S.job=j;
    const steps=j.steps||[];
    for(;seen<steps.length;seen++)log(steps[seen].level,steps[seen].msg);
    if(onProgress)onProgress(j.progress,j.phase||'');
    renderAll();
    if(j.status==='done'){log('OKAY','job '+id+' finished · receipt '+(j.receipt?('#'+j.receipt.seq+' '+String(j.receipt.hash).slice(0,16)+'…'):'pending'));return j;}
    if(j.status==='failed'){log('FAIL','job '+id+' failed: '+(j.error||'see log'));return j;}
    if(j.status==='cancelled'){log('WARN','job '+id+' cancelled');return j;}
    await sleep(400);
  }
}

/* Run a non-file operation with the same plan → word → job path. */
async function ffQuick(kind,params,opts){
  try{return await ffRunOperation(kind,params,opts||{});}
  catch(e){log('FAIL',e.message||String(e));renderAll();return null;}
}
