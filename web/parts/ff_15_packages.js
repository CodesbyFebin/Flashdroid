/* ================= package lab, real root pipeline, Odin, SHSH (2.7) ================= */
/* Everything here talks to the backend: inspect → plan → typed word → job. The
   page never decides whether an operation is safe; it renders what the server
   answered. */

Object.assign(S, {
  pkg: { file: null, info: null, partitions: [], selected: [], busy: false },
  extracted: [],
  root: { stockFile: null, patchedFile: null, partition: 'boot', stock: null },
  odin: { file: null, info: null, batteryAck: false },
  shsh: { product: '', ios: '', ecid: '' },
});

/* ---------- helpers ---------- */
function ffGateList(gates){
  if(!gates||!gates.length)return '';
  let html='<div class="grid grid-2 mt-s">';
  for(const g of gates){
    html+='<div class="inforow"><span class="k">'+esc(g.label)+'</span><span class="v '+(g.pass?'neon':'red')+'">'+(g.pass?'PASS':'BLOCK')+'</span></div>';
    html+='<div class="inforow"><span class="k"></span><span class="v dim" style="font-size:11.5px">'+esc(g.detail||'')+'</span></div>';
  }
  html+='</div>';
  return html;
}

function ffPkgKindBadge(kind){
  const map={'ota-payload':'OTA (payload.bin)','fastboot-package':'fastboot package','image-zip':'image zip','odin-tar':'Odin tar.md5','payload':'payload.bin','sparse-image':'sparse image','boot-image':'boot image','raw-image':'raw image','gzip':'gzip','unknown':'UNKNOWN'};
  return map[kind]||kind||'?';
}

/* ---------- package panel (Flash OS tab) ---------- */
function packagePanel(){
  const p=S.pkg||{};
  const info=p.info;
  let html='<div class="panel" style="border-color:rgba(45,255,143,.35)"><h2 class="sub">'+icon('pkgx',14)+'PACKAGE LAB — OTA / FACTORY / ODIN <span class="badge info">BACKEND</span></h2>';
  html+='<p class="tiny dim mb">Drop the file the vendor gave you. The backend identifies it by its contents (not its name), parses the OTA metadata or payload manifest, hashes it, and only then offers the operations that fit. Wrong-device and downgrade packages are refused by the package gate.</p>';
  html+='<div class="flexr"><label class="btn" style="cursor:pointer">Choose package…<input type="file" id="pkg-file" style="display:none" onchange="ffPickPackage(this)" accept=".zip,.bin,.tar,.md5,.img,.tar.gz"></label>';
  html+='<span class="micro mono">'+(p.file?esc(p.file.name)+' · '+fmtSize(p.file.size):'no package selected')+'</span>';
  if(p.file)html+='<button class="btn" onclick="ffInspectPackage()">Inspect</button>';
  html+='</div>';
  if(p.busy)html+='<p class="tiny amber mt-s">working…</p>';
  if(info){
    html+='<div class="grid grid-3 mt-s">';
    html+='<div class="panel statcard"><p class="lbl">TYPE</p><p class="val ow" style="font-size:15px">'+esc(ffPkgKindBadge(info.kind))+'</p><p class="sub">'+esc(fmtSize(info.size))+'</p></div>';
    html+='<div class="panel statcard"><p class="lbl">IMAGES</p><p class="val">'+((info.partitions||[]).length)+'</p><p class="sub">'+((info.partitions||[]).map(x=>esc(x.partition||x.name)).slice(0,6).join(', ')||'none')+'</p></div>';
    html+='<div class="panel statcard"><p class="lbl">INTEGRITY</p><p class="val '+(info.md5?(info.md5.ok?'neon':'red'):'')+'">'+(info.md5?(info.md5.ok?'MD5 OK':'MD5 BAD'):'—')+'</p><p class="sub">'+((info.warnings||[]).length?((info.warnings||[]).length+' warning(s)'):'no warnings')+'</p></div>';
    html+='</div>';
    if(info.ota){
      html+='<div class="panel mt-s"><h2 class="sub">OTA METADATA</h2><div class="grid grid-2">';
      for(const [k,v] of [['pre-device',info.ota.preDevice],['post-build',info.ota.postBuild],['pre-build',info.ota.preBuild],['downgrade flag',info.ota.downgrade],['post-timestamp',info.ota.postTimestamp],['type',info.ota.type]]){
        if(v)html+='<div class="inforow"><span class="k">'+esc(k)+'</span><span class="v ow" style="font-size:11.5px">'+esc(String(v))+'</span></div>';
      }
      html+='</div></div>';
    }
    if(info.androidInfo){
      html+='<details class="mt-s"><summary class="tiny dim">android-info.txt</summary><pre class="micro mono" style="white-space:pre-wrap;max-height:160px;overflow:auto">'+esc(info.androidInfo)+'</pre></details>';
    }
    if((info.warnings||[]).length){
      html+='<div class="mt-s">';
      for(const w of info.warnings)html+='<p class="warnline">'+icon('warn',13)+esc(w)+'</p>';
      html+='</div>';
    }
    if((info.partitions||[]).length){
      html+='<div class="panel mt-s"><h2 class="sub">PARTITIONS IN THIS PACKAGE</h2><div class="grid grid-3">';
      for(const p2 of info.partitions){
        const sel=(S.pkg.selected||[]).includes(p2.partition||p2.name);
        html+='<label class="checkrow'+(sel?' done':'')+'"><input type="checkbox" '+(sel?'checked':'')+' onchange="ffPkgToggle(\''+esc(p2.partition||p2.name)+'\')"><span>'+esc(p2.partition||p2.name)+(p2.size?' · '+fmtSize(p2.size):'')+(p2.odinSlot?' · '+esc(p2.odinSlot):'')+'</span></label>';
      }
      html+='</div></div>';
    }
    html+='<div class="flexr mt-s">';
    if(info.kind==='ota-payload'||info.kind==='payload')html+='<button class="btn" onclick="ffExtractPayload()">Extract payload</button>';
    if(info.kind==='ota-payload'||info.kind==='fastboot-package')html+='<button class="btn-neon" onclick="ffFlashPackage()">Plan &amp; flash package</button>';
    html+='<button class="btn" onclick="ffLoadExtracted()">List extracted images</button>';
    html+='</div>';
    html+='<p class="tiny dim mt-s">A payload is extracted to <span class="mono">data/extracted/</span> and every image is hashed against the manifest before anything is flashed. Logical partitions (system/vendor/product) need fastbootd — the capacity gate refuses them in plain bootloader mode.</p>';
  }
  if((S.extracted||[]).length){
    html+='<div class="panel mt-s"><h2 class="sub">EXTRACTED IMAGES ON DISK</h2><div class="grid grid-2">';
    for(const e of S.extracted.slice(0,12)){
      html+='<div class="panel"><p class="mono" style="font-size:12px">'+esc(e.partition)+'.img <span class="badge info">'+esc(fmtSize(e.size))+'</span></p>';
      html+='<p class="micro dim mono">'+esc(e.name)+'</p>';
      html+='<div class="flexr mt-s"><button class="btn" onclick="ffFlashExtracted(\''+esc(e.path)+'\',\''+esc(e.partition)+'\')">Flash to '+esc(e.partition)+'</button></div></div>';
    }
    html+='</div></div>';
  }
  if(S.serverGates)html+='<div class="panel mt-s"><h2 class="sub">LAST SERVER GATE VERDICT</h2>'+ffGateList(S.serverGates)+'</div>';
  html+='</div>';
  return html;
}

async function ffPickPackage(input){
  const f=(input.files||[])[0];input.value='';
  if(!f)return;
  S.pkg.file=f;S.pkg.info=null;S.pkg.selected=[];
  log('INFO','package selected: '+f.name+' ('+fmtSize(f.size)+') — uploading to the backend for inspection');
  renderAll();
  await ffInspectPackage();
}

async function ffInspectPackage(){
  const f=S.pkg.file;
  if(!f){log('WARN','choose a package first');return;}
  S.pkg.busy=true;renderAll();
  try{
    const up=await ffUpload(f);
    const r=await ffFetch('/api/inspect',{method:'POST',json:{fileId:up.id}});
    S.pkg.info=r.package;S.pkg.fileId=up.id;S.pkg.sha256=up.sha256;
    S.pkg.selected=(r.package.partitions||[]).map(p=>p.partition||p.name);
    log('OKAY','package identified: '+ffPkgKindBadge(r.package.kind)+' · '+(r.package.partitions||[]).length+' image(s) · sha256 '+up.sha256.slice(0,16)+'…');
    for(const w of (r.package.warnings||[]))log('WARN',w);
    for(const n of (r.package.notes||[]))log('INFO',n);
  }catch(e){log('FAIL','inspection failed: '+e.message);}
  S.pkg.busy=false;renderAll();
}

function ffPkgToggle(p){
  const sel=S.pkg.selected||[];
  S.pkg.selected=sel.includes(p)?sel.filter(x=>x!==p):[...sel,p];
  renderAll();
}

async function ffExtractPayload(){
  if(!S.pkg.fileId){log('WARN','inspect the package first');return;}
  await ffQuick('android.payload-extract',{partitions:(S.pkg.selected||[]).length?S.pkg.selected:undefined},
    {fileId:S.pkg.fileId,title:'Extract payload'});
  await ffLoadExtracted();
}

async function ffLoadExtracted(){
  try{
    const r=await ffFetch('/api/extracted');
    S.extracted=r.images||[];
    log('OKAY',S.extracted.length+' extracted image(s) on disk');
  }catch(e){log('FAIL','extracted list: '+e.message);}
  renderAll();
}

async function ffFlashPackage(){
  if(!S.pkg.fileId){log('WARN','inspect the package first');return;}
  const info=S.pkg.info||{};
  if(!S.device||!S.device.serial){log('FAIL','connect the device in bootloader mode first');return;}
  const kind=info.kind==='fastboot-package'?'fastboot.update':'android.ota-flash';
  try{
    const job=await ffRunOperation(kind,{serial:S.device.serial,partitions:(S.pkg.selected||[]).length?S.pkg.selected:undefined},{
      fileId:S.pkg.fileId,hashAcknowledged:true,title:'Flash package: '+(S.pkg.file.name||''),
      warning:'A package flash rewrites system partitions. A wrong-device package can leave the device unbootable.',
    });
    if(job&&job.status==='done'){log('OKAY','package flashed');await ffLoadExtracted();}
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

async function ffFlashExtracted(pathName,partition){
  if(!S.device||!S.device.serial){log('FAIL','connect the device first');return;}
  try{
    const job=await ffRunOperation('fastboot.flash',{serial:S.device.serial,partition,serverFile:pathName},{
      hashAcknowledged:true,title:'Flash extracted '+partition,
    });
    if(job&&job.status==='done')log('OKAY',partition+' flashed from the extracted image');
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

/* ---------- real root pipeline (Root Lab tab) ---------- */
function realRootPanel(){
  const r=S.root||{};
  let html='<div class="panel" style="border-color:rgba(45,255,143,.35)"><h2 class="sub">'+icon('shield',14)+'REAL ROOT PIPELINE <span class="badge info">BACKEND</span></h2>';
  html+='<p class="tiny dim mb">The patching itself happens in the Magisk / KernelSU / APatch app on the phone — this panel does the two things around it: keep a stock image you can always go back to, and flash the patched one with its hash checked.</p>';
  html+='<div class="grid grid-2">';
  html+='<div class="panel"><p class="lbl mono">STEP 1 · STOCK IMAGE</p>';
  html+='<p class="tiny dim">Upload <span class="mono cyan">'+(r.partition||'boot')+'.img</span> from the factory package or the OTA payload (the payload lab extracts it for you), or let the backend dump it from a rooted device.</p>';
  html+='<div class="flexr mt-s"><label class="btn" style="cursor:pointer">Choose stock image…<input type="file" id="root-stock" style="display:none" onchange="ffRootPick(this,\'stock\')"></label>';
  html+='<span class="micro mono">'+(r.stockFile?esc(r.stockFile.name):'none')+'</span></div>';
  html+='<div class="flexr mt-s"><select class="selectbox" onchange="S.root.partition=this.value;renderAll()">';
  for(const p of ['boot','init_boot','vendor_boot'])html+='<option value="'+p+'"'+(r.partition===p?' selected':'')+'>'+p+'</option>';
  html+='</select><button class="btn" onclick="ffRootPrepare()">Store stock image</button></div>';
  if(r.stock)html+='<p class="micro neon mt-s">stock '+esc(r.stock.partition)+' · sha256 '+esc(String(r.stock.sha256).slice(0,16))+'…</p>';
  html+='</div>';
  html+='<div class="panel"><p class="lbl mono">STEP 2 · PATCHED IMAGE</p>';
  html+='<p class="tiny dim">Patch the stock image in the Magisk app (Install → Select and Patch a File), copy the result back, upload it here. The flash is refused if the file is identical to the stock image.</p>';
  html+='<div class="flexr mt-s"><label class="btn" style="cursor:pointer">Choose patched image…<input type="file" id="root-patched" style="display:none" onchange="ffRootPick(this,\'patched\')"></label>';
  html+='<span class="micro mono">'+(r.patchedFile?esc(r.patchedFile.name):'none')+'</span></div>';
  html+='<div class="flexr mt-s"><button class="btn-neon" onclick="ffRootFlash()">Plan &amp; flash patched</button>';
  html+='<button class="btn" onclick="ffUnroot()">Restore stock (unroot)</button></div>';
  html+='</div></div></div>';
  return html;
}

function ffRootPick(input,which){
  const f=(input.files||[])[0];input.value='';
  if(!f)return;
  if(which==='stock')S.root.stockFile=f;else S.root.patchedFile=f;
  log('INFO',which+' image selected: '+f.name+' ('+fmtSize(f.size)+')');
  renderAll();
}

async function ffRootPrepare(){
  if(!S.device||!S.device.serial){log('FAIL','connect the device first');return;}
  try{
    const job=await ffRunOperation('android.root-prepare',{serial:S.device.serial,partition:S.root.partition},{
      file:S.root.stockFile||null,title:'Store stock '+S.root.partition,
    });
    if(job&&job.status==='done'){S.root.stock=job.result;log('OKAY','stock reference stored · sha256 '+String(job.result.sha256).slice(0,16)+'…');}
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

async function ffRootFlash(){
  if(!S.root.patchedFile){log('WARN','choose the patched image first');return;}
  if(!S.device||!S.device.serial){log('FAIL','connect the device in bootloader mode first');return;}
  try{
    const job=await ffRunOperation('android.root-flash',{serial:S.device.serial,partition:S.root.partition},{
      file:S.root.patchedFile,hashAcknowledged:true,title:'Flash patched '+S.root.partition,
      warning:'A boot image that does not match this exact build bootloops the device. Keep the stock image.',
    });
    if(job&&job.status==='done')log('OKAY','patched image flashed'+(job.result&&job.result.rootVerified?' · root verified':' · root not verified yet'));
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

async function ffUnroot(){
  if(!S.device||!S.device.serial){log('FAIL','connect the device in bootloader mode first');return;}
  try{
    const job=await ffRunOperation('android.unroot',{serial:S.device.serial,partition:S.root.partition},{
      title:'Restore stock '+S.root.partition,warning:'Restores the stock boot image and removes root.',
    });
    if(job&&job.status==='done')log('OKAY','stock boot image restored');
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

/* ---------- Odin (Samsung tab) ---------- */
function odinRealPanel(){
  const o=S.odin||{};
  let html='<div class="panel" style="border-color:rgba(45,255,143,.35)"><h2 class="sub">'+icon('phone',14)+'REAL ODIN — HEIMDALL <span class="badge info">BACKEND</span></h2>';
  html+='<p class="tiny dim mb">Upload the Odin package (BL / AP / CP / CSC, usually <span class="mono">.tar.md5</span>). The backend verifies the MD5, unpacks the tar (LZ4 images need <span class="mono">lz4</span> installed), maps each image to a partition, reads the device PIT, and refuses anything the PIT does not have.</p>';
  html+='<div class="flexr"><label class="btn" style="cursor:pointer">Choose Odin package…<input type="file" id="odin-file" style="display:none" onchange="ffOdinPick(this)" accept=".md5,.tar,.zip"></label>';
  html+='<span class="micro mono">'+(o.file?esc(o.file.name)+' · '+fmtSize(o.file.size):'no package selected')+'</span></div>';
  html+='<div class="flexr mt-s"><label class="tiny mono"><input type="checkbox" '+(o.batteryAck?'checked':'')+' onchange="S.odin.batteryAck=this.checked;renderAll()"> I checked the battery is above 30% (not readable in Download mode)</label></div>';
  if(o.info){
    html+='<div class="panel mt-s"><h2 class="sub">PACKAGE</h2><div class="grid grid-2">';
    html+='<div class="inforow"><span class="k">type</span><span class="v ow">'+esc(ffPkgKindBadge(o.info.kind))+'</span></div>';
    html+='<div class="inforow"><span class="k">MD5</span><span class="v '+(o.info.md5&&o.info.md5.ok?'neon':'red')+'">'+esc(o.info.md5?(o.info.md5.ok?'verified':'MISMATCH'):'—')+'</span></div>';
    for(const p of (o.info.partitions||[]))html+='<div class="inforow"><span class="k">'+esc(p.name)+'</span><span class="v mono">'+esc(p.odinSlot||'unmapped')+' · '+fmtSize(p.size)+'</span></div>';
    html+='</div>';
    for(const w of (o.info.warnings||[]))html+='<p class="warnline mt-s">'+icon('warn',13)+esc(w)+'</p>';
    html+='</div>';
  }
  html+='<div class="flexr mt-s">';
  if(o.file)html+='<button class="btn" onclick="ffOdinInspect()">Inspect</button>';
  if(o.info&&o.info.kind==='odin-tar')html+='<button class="btn-neon" onclick="ffOdinFlash()">Plan &amp; flash via heimdall</button>';
  html+='</div>';
  html+='<p class="tiny dim mt-s">Download mode only: power off, then Volume Down + Home/Bixby + USB. A SW REV (binary revision) refusal comes from the bootloader — this tool does not try to bypass it.</p></div>';
  return html;
}

async function ffOdinPick(input){
  const f=(input.files||[])[0];input.value='';
  if(!f)return;
  S.odin.file=f;S.odin.info=null;
  renderAll();
  await ffOdinInspect();
}

async function ffOdinInspect(){
  const f=S.odin.file;
  if(!f){log('WARN','choose an Odin package first');return;}
  try{
    const up=await ffUpload(f);
    S.odin.fileId=up.id;
    const r=await ffFetch('/api/inspect',{method:'POST',json:{fileId:up.id}});
    S.odin.info=r.package;
    log('OKAY','Odin package: '+ffPkgKindBadge(r.package.kind)+' · MD5 '+(r.package.md5?(r.package.md5.ok?'verified':'MISMATCH'):'n/a'));
    for(const w of (r.package.warnings||[]))log('WARN',w);
  }catch(e){log('FAIL','Odin inspect failed: '+e.message);}
  renderAll();
}

async function ffOdinFlash(){
  if(!S.odin.fileId){log('WARN','inspect the package first');return;}
  if(!S.device||S.device.platform!=='samsung'){log('FAIL','connect the phone in Download mode (heimdall must detect it)');return;}
  try{
    const job=await ffRunOperation('samsung.odin-flash',{},{
      fileId:S.odin.fileId,batteryAcknowledged:!!S.odin.batteryAck,
      title:'Odin flash: '+(S.odin.file.name||''),
      warning:'Writing a bootloader (BL) that the device considers older bricks it. The bootloader refuses SW REV downgrades and this tool does not bypass that.',
    });
    if(job&&job.status==='done')log('OKAY','Odin package flashed');
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}

/* ---------- iOS SHSH ---------- */
function shshPanel(){
  const s=S.shsh||{};
  let html='<div class="panel"><h2 class="sub">SHSH2 BLOBS (optional)</h2>';
  html+='<p class="tiny dim mb">Saving blobs only helps devices with a bootrom exploit (A7–A11 era). For anything newer, Apple signs every restore and a saved blob changes nothing — no tool can downgrade it.</p>';
  html+='<div class="flexr">';
  html+='<input type="text" placeholder="product e.g. iPhone10,3" value="'+esc(s.product||'')+'" oninput="S.shsh.product=this.value" style="min-width:200px">';
  html+='<input type="text" placeholder="iOS version e.g. 16.7.8" value="'+esc(s.ios||'')+'" oninput="S.shsh.ios=this.value" style="min-width:160px">';
  html+='<input type="text" placeholder="ECID (irecovery -q)" value="'+esc(s.ecid||'')+'" oninput="S.shsh.ecid=this.value" style="min-width:200px">';
  html+='<button class="btn" onclick="ffShsh()">Save blobs</button>';
  html+='<button class="btn" onclick="ffShshFromDevice()">Fill from device</button>';
  html+='</div></div>';
  return html;
}

async function ffShshFromDevice(){
  const d=S.ios.sel||{};
  S.shsh.product=d.productType||d.codename||'';
  S.shsh.ios=(S.ios.info&&S.ios.info.ios)||'';
  S.shsh.ecid=d.ecid||'';
  if(!S.shsh.ecid)log('WARN','no ECID — put the device in recovery/DFU mode so irecovery can report it');
  renderAll();
}

async function ffShsh(){
  try{
    const job=await ffQuick('ios.shsh-save',{product:S.shsh.product,ios:S.shsh.ios,ecid:S.shsh.ecid},{title:'Save SHSH2 blobs'});
    if(job&&job.status==='done')log('OKAY','blobs saved: '+(job.result.files||[]).join(', '));
  }catch(e){log('FAIL',e.message||String(e));}
  renderAll();
}
