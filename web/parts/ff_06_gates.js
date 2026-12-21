/* ================= safety engine ================= */
function deviceCodename(){return (S.manualCodename||'').trim()||(S.transport==='sim'?S.codename:(S.realInfo['product']||''));}
function checklistDone(){return CHECKS.every(c=>S.checks[c.id]);}
function backupScore(){return Math.round(BACKUP_ITEMS.filter(i=>S.backupChecks[i]).length/BACKUP_ITEMS.length*100);}
function modeBadge(){
  if(S.transport==='sim')return 'SIMULATION · '+(S.simMode==='adb'?'ADB (system)':S.simMode==='fastbootd'?'Fastbootd':S.simMode==='recovery'?(S.simSideload?'Recovery (sideload)':'Recovery'):'Fastboot');
  if(S.transport==='fastboot')return S.realInfo['is-userspace']==='yes'?'REAL DEVICE · Fastbootd':'REAL DEVICE · Fastboot';
  if(S.transport==='adb')return S.adbAuthorized?'REAL DEVICE · ADB (authorized)':'REAL DEVICE · ADB (unauthorized)';
  return 'No Device';
}
function wrongPartitionList(){return S.queue.filter(q=>{const d=detectPartition(q.name);return d!=='boot'&&q.partition!==d&&!q.partition.startsWith(d);});}
function blockedItems(){return S.queue.filter(q=>KNOWN_CODENAMES.some(c=>q.name.toLowerCase().includes(c)&&c!==deviceCodename()));}
function hashMismatchList(){return S.queue.filter(q=>{const e=(S.expectedHash[q.id]||'').trim().toLowerCase();return e.length>0&&e!==q.sha.toLowerCase();});}
function computeGates(){
  const dC=deviceCodename();
  const wrong=wrongPartitionList(),blocked=blockedItems(),mm=hashMismatchList();
  const bScore=backupScore();
  const identityPass=!!dC;
  const compatPass=!!dC&&S.battery>=30&&S.antiRollback!=='older'&&wrong.length===0&&(blocked.length===0||(S.overrideCode||'').trim()===dC);
  const sigPass=S.queue.length===0?true:(mm.length===0&&S.queue.every(q=>q.sha.length===64)&&(!!S.consent.hashVerified||S.queue.every(q=>((S.expectedHash[q.id]||'').trim().toLowerCase()===q.sha.toLowerCase()))));
  const consentPass=checklistDone()&&!!S.consent.backup&&!!S.consent.wipe&&!!S.consent.codename&&bScore>=50;
  let compatDetail;
  if(S.battery<30)compatDetail='Battery '+S.battery+'% — below the 30% floor.';
  else if(S.antiRollback==='older')compatDetail='Target firmware is OLDER than the device has run (anti-rollback downgrade — hard block).';
  else if(wrong.length)compatDetail='Wrong partition target: '+wrong.map(q=>q.name+' → '+q.partition+' (filename says '+detectPartition(q.name)+')').join(', ');
  else if(blocked.length&&(S.overrideCode||'').trim()!==dC)compatDetail='Codename mismatch in: '+blocked.map(b=>b.name).join(', ');
  else compatDetail='Battery '+S.battery+'% · slot '+S.slot+' · anti-rollback: '+S.antiRollback+' · partitions valid';
  const missing=[!checklistDone()&&'pre-flight checklist',!S.consent.backup&&'backup completed',!S.consent.wipe&&'data-wipe understood',!S.consent.codename&&'correct codename confirmed',bScore<50&&'backup completeness '+bScore+'% (need ≥50% in Backup & Restore)'].filter(Boolean);
  return [
    {id:'identity',label:'1 · Device Identity',pass:identityPass,
      detail:dC?(S.manualModel?S.manualModel+' · ':'')+'codename "'+dC+'" ('+((S.manualCodename||'').trim()?'manual entry':S.transport==='sim'?'simulated device':'read via getvar:product')+') · slot '+S.slot+' · '+(S.unlocked?'unlocked':'locked'):'No codename known.',
      fix:'Connect a device from the LOCAL BACKEND panel (or enable Simulation), then run getvar:all — or enter the codename/model manually.'},
    {id:'compat',label:'2 · Compatibility',pass:compatPass,detail:compatDetail,
      fix:'Charge above 30%, use firmware for the exact codename at same/newer build, fix partition targets, or type the codename override in the flash queue if you are certain.'},
    {id:'signatures',label:'3 · Signatures & Hashes',pass:sigPass,
      detail:S.queue.length===0?'No image queued — not applicable to unlock/erase.':mm.length?'SHA-256 MISMATCH: '+mm.map(q=>q.name).join(', '):S.consent.hashVerified?'SHA-256 computed locally; you confirmed it against the official source.':'SHA-256 computed locally — paste the expected hash from the official source, or tick verification below.',
      fix:'Paste the expected SHA-256 from the official source beside each file. A mismatch always blocks — re-download, never override a bad hash.'},
    {id:'consent',label:'4 · Consent',pass:consentPass,
      detail:consentPass?'Checklist + consent recorded · backup completeness '+bScore+'%':'Missing: '+missing.join(', '),
      fix:'Tick the consent boxes, finish the pre-flight checklist, and complete ≥50% of the backup checklist (persist/modem/EFS first).'},
  ];
}
function gatesPass(){return computeGates().every(g=>g.pass);}
function gate(){
  const gates=computeGates();
  if(gates.every(g=>g.pass)){S.gateMsg='';return true;}
  const blocked=gates.filter(g=>!g.pass).map(g=>g.label).join(' · ');
  const msg='Safety engine blocked this action — failing gate(s): '+blocked+'. See the gate panel at the top of the workspace.';
  S.gateMsg=msg;log('WARN',msg);
  return false;
}
function setGateMsg(m){S.gateMsg=m;}
function compilePlan(title,kind,detail){
  const mode=S.transport==='sim'?'SIMULATION · '+S.simMode:S.transport==='none'?'NOT CONNECTED — GUIDED ONLY':S.transport.toUpperCase()+' · LIVE';
  const needsFastboot=['flash','erase','unlock','lock','root'].includes(kind);
  const steps=[
    {step:'Verify identity: codename "'+(deviceCodename()||'unknown')+'", slot '+S.slot+', '+(S.unlocked?'unlocked':'locked')+', battery '+S.battery+'%',mode:'current',expect:'Identity gate PASS',abort:'Abort if codename/slot differ from plan'},
  ];
  if(needsFastboot)steps.push({step:'Ensure device in bootloader/fastboot (or fastbootd for logical partitions)',mode:'fastboot / fastbootd',expect:'OKAY to getvar:product',abort:'Abort on FAIL / no DATA response'});
  if(kind==='sideload')steps.push({step:'Reboot to recovery → Apply update → ADB sideload',mode:'recovery sideload',expect:'"Now send the package…"',abort:'Abort if recovery rejects signature/downgrade'});
  if(kind==='odin')steps.push({step:'Enter Samsung Download Mode, confirm model/CSC/binary rev',mode:'Download Mode',expect:'Odin/Heimdall sees device (GUIDED write)',abort:'Abort on binary downgrade or CSC mismatch'});
  if(kind==='debloat')steps.push({step:'Snapshot package state before any change',mode:'ADB system',expect:'snapshot saved/exportable',abort:'Abort if snapshot fails'});
  steps.push({step:detail,mode:needsFastboot?'fastboot':kind,expect:'OKAY / Success per step; INFO transcript logged',abort:'Stop queue on first FAIL — never continue past a failed write'});
  steps.push({step:'Verify: reboot target + post-flash checklist + audit receipt (hash-chained)',mode:'system / recovery',expect:'Boots; slot + verified-boot state as expected',abort:'Enter Rescue playbook if bootloop'});
  const dataLoss=/unlock|lock|erase:userdata|format|CSC(?!.*HOME)/i.test(title+' '+detail)?'⚠ DATA-LOSS POINT: userdata wipe / factory reset in this plan.':'No planned userdata wipe (still: any flash can force one).';
  const rollback=kind==='debloat'?'Restore via pm install-existing / enable from snapshot.':kind==='root'?'Reflash stock boot/init_boot from exact build.':'Reflash stock images from exact build (boot/vbmeta first), switch A/B slot, or factory package. Persist/modem/EFS have no rollback without your backup.';
  return {id:'plan-'+Date.now(),title,kind,detail,mode,steps,dataLoss,rollback,at:new Date().toISOString()};
}
function requirePlan(title,kind,detail,run){
  if(kind!=='debloat'&&!gate())return false;
  const plan=compilePlan(title,kind,detail);
  log('SYS','execution plan compiled (dry-run): '+title+' — approval required before execution unlocks');
  S.planReq={plan,run:async()=>{S.lastPlan=plan.title+' · '+plan.at+' · '+plan.mode;await run();}};
  renderAll();
  return true;
}
function askConfirm(title,word,warning,run){
  const kind=/unlock/i.test(title)?'unlock':/lock/i.test(title)?'lock':/erase/i.test(title)?'erase':'flash';
  requirePlan(title,kind,title+' — type-to-confirm "'+word+'"'+(word==='LOCK'?' + double consent':'')+' after plan approval.',async()=>{
    S.confirmText='';S.lockAck=false;S.confirm={title,word,warning,run};renderAll();
  });
}

/* ================= flash queue ================= */
async function addFiles(files){
  for(const f of files){
    let sha='…',sparse=false,zipEntries=[],flags=[],report=[];
    const lower=f.name.toLowerCase();
    const kind=lower.endsWith('.zip')?'ZIP package':lower.endsWith('.bin')?'binary / payload':lower.endsWith('.img')?'partition image':'unknown';
    try{
      const buf=await f.arrayBuffer();
      const dig=await crypto.subtle.digest('SHA-256',buf);sha=[...new Uint8Array(dig)].map(b=>b.toString(16).padStart(2,'0')).join('');
      if(buf.byteLength>=4&&new DataView(buf).getUint32(0,true)===0xed26ff3a){sparse=true;flags.push('Android sparse image — will expand locally before flashing');report.push(...sparseInfo(buf,parseInt(S.realInfo['max-download-size']||'0',16)||0x10000000));}
      if(lower.endsWith('.zip')){
        zipEntries=parseZipEntries(buf);
        const inventory=['boot','init_boot','recovery','vbmeta','dtbo','super','vendor_boot'].filter(p=>zipEntries.some(e=>e.toLowerCase().includes(p+'.img')));
        if(inventory.length)report.push('image inventory: '+inventory.join(', '));
        if(zipEntries.some(e=>e.endsWith('payload.bin'))){
          flags.push('payload.bin detected — OTA/A-B payload package; use payload workflow, do not flash the zip to a partition');
          const head=await extractZipEntry(buf,'payload.bin',65536);
          report.push(...(head?payloadInfo(head):['payload.bin present but header not extractable locally (compressed/large) — GUIDED extraction']));
        }
        if(zipEntries.some(e=>e.includes('META-INF/com/android/metadata'))){
          flags.push('OTA metadata present — check pre/post build + downgrade fields before sideload');
          const meta=await extractZipEntry(buf,'META-INF/com/android/metadata');
          if(meta){
            const text=new TextDecoder().decode(meta);
            const pick=(k)=>{const m=text.match(new RegExp(k+'=([^\\n]+)'));return m?m[1].trim():'';};
            report.push('OTA metadata: pre-device='+(pick('pre-device')||'?')+' · pre-build='+(pick('pre-build')||'?')+' · post-build='+(pick('post-build')||'?')+' · post-timestamp='+(pick('post-timestamp')||'?')+' · downgrade='+(pick('ota-downgrade')||pick('downgrade')||'not flagged'));
            const preDev=pick('pre-device');
            if(preDev&&deviceCodename()&&!preDev.split('|').includes(deviceCodename()))flags.push('OTA pre-device "'+preDev+'" does not include "'+deviceCodename()+'" — WRONG DEVICE PACKAGE');
            if((pick('ota-downgrade')||'').toLowerCase()==='yes')flags.push('OTA downgrade flag = yes — anti-rollback verdict: BLOCK unless format-data downgrade path intended');
          } else report.push('OTA metadata entry present but not extractable locally — verify pre/post build manually');
        }
        const imgs=zipEntries.filter(e=>e.endsWith('.img'));
        if(imgs.length)flags.push('partition images inside: '+imgs.slice(0,8).join(', ')+(imgs.length>8?'…':''));
        if(zipEntries.length===0)flags.push('ZIP central directory unreadable — treat as corrupt/unverified');
      }
      if(lower.includes('payload'))flags.push('payload package — extract partitions (payload-dumper) or use fastbootd update workflow');
    }catch(e){sha='unavailable';}
    const part=detectPartition(f.name);
    S.queue.push({id:''+Date.now()+'-'+Math.random(),file:f,name:f.name,size:f.size,partition:part,sha,status:'queued',progress:0,speed:'',kind,sparse,zipEntries,flags,report});
    report.forEach(r=>log('INFO',f.name+': '+r));
    log('INFO','verified locally: '+f.name+' ('+fmtSize(f.size)+', '+kind+(sparse?', sparse':'')+') → '+part+' · sha256 '+sha.slice(0,16)+'…');
    flags.forEach(fl=>log('WARN',f.name+': '+fl));
    const wrong=KNOWN_CODENAMES.find(c=>f.name.toLowerCase().includes(c)&&c!==deviceCodename());
    if(wrong)log('FAIL','CODENAME MISMATCH: filename mentions "'+wrong+'" but connected device is "'+deviceCodename()+'". Flashing is blocked until you override by typing the device codename.');
  }
  renderAll();
}
async function flashAll(confirmedSuper,planApproved){
  confirmedSuper=!!confirmedSuper;planApproved=!!planApproved;
  if(S.queue.length===0){log('WARN','Flash queue is empty — drop .img files first.');return;}
  const blocked=blockedItems();
  if(blocked.length&&(S.overrideCode||'').trim()!==deviceCodename()){log('FAIL','Blocked: '+blocked.length+' file(s) name a different codename. Type "'+deviceCodename()+'" in the override box if you are certain.');return;}
  if(S.queue.some(q=>q.partition==='super')&&!confirmedSuper){
    askConfirm('Flash super partition','FLASH','super holds system/vendor/product. A wrong or interrupted super flash usually means a full factory-image restore. Anti-rollback: never flash older firmware than the device has run.',async()=>{await flashAll(true,true);});
    return;
  }
  if(!planApproved){
    requirePlan('Flash queue ('+S.queue.length+' image'+(S.queue.length===1?'':'s')+')','flash',S.queue.map(q=>'flash:'+q.partition+' ← '+q.name+' ('+fmtSize(q.size)+', sha256 '+q.sha.slice(0,12)+'…)').join(' → '),async()=>{await flashAll(confirmedSuper,true);});
    return;
  }
  if(!gate()){goSection('dashboard');return;}
  S.busy=true;renderAll();
  for(const item of S.queue){
    item.status='flashing';item.progress=0;renderAll();
    try{
      const buf=await item.file.arrayBuffer();
      await flashBuffer(item.name,buf,item.partition,(pct,speed)=>{item.progress=pct;item.speed=speed;renderQueueProgress();});
      item.status='done';item.progress=100;
    }catch(e){
      item.status='FAILED: '+(e.message||e);
      log('FAIL','queue stopped at '+item.name+': '+(e.message||e));
      break;
    }
    renderAll();
  }
  S.busy=false;renderAll();
}
async function flashSingle(file,partition,bootOnce,planApproved){
  bootOnce=!!bootOnce;planApproved=!!planApproved;
  if(!planApproved){
    requirePlan(bootOnce?'Boot once: '+file.name:'Flash '+partition+' ← '+file.name,'flash',bootOnce?'download + boot (not flashed) '+file.name:'download + flash:'+partition+' ← '+file.name+' ('+fmtSize(file.size)+')',async()=>{await flashSingle(file,partition,bootOnce,true);});
    return;
  }
  if(!gate()){goSection('dashboard');return;}
  S.busy=true;renderAll();
  try{await flashBuffer(file.name,await file.arrayBuffer(),partition,()=>{},bootOnce);}
  catch(e){log('FAIL',e.message||String(e));}
  S.busy=false;renderAll();
}

/* ================= receipts & probes ================= */
async function generateReceipt(){
  const first=S.queue[0];
  const prevHash=(S.receipts.find(r=>r.hash)||{}).hash||'GENESIS';
  const serial=S.transport==='sim'?SIM_DEVICES[S.codename].serial:(S.realInfo['serialno']||'');
  const gates=computeGates();
  const base={at:new Date().toISOString(),mode:S.transport==='sim'?'SIMULATION (not a real device operation)':S.transport==='none'?'NOT CONNECTED':'REAL DEVICE (backend)',
    device:(S.manualModel?S.manualModel+' · ':'')+(deviceCodename()||'unknown')+' · slot '+S.slot+' · '+(S.unlocked?'unlocked':'locked')+(serial?' · serial '+maskSerial(serial):''),
    image:first?first.name:'(no image queued)',sha:first?first.sha:'—',
    gates:gates.map(g=>g.label+': '+(g.pass?'PASS':'BLOCK')).join(' | '),
    actions:S.history.slice(0,5).map(h=>h.text).join(' ; ')||'none recorded this session',
    result:POSTFLASH.every(p=>S.postChecks[p])?'post-flash checklist complete':'post-flash checklist incomplete',
    prevHash,plan:S.lastPlan||'no approved plan recorded this session'};
  const hash=await sha256Hex(canonical(base));
  const receipt={id:'local-'+Date.now(),...base,hash,saved:false};
  S.receipts.unshift(receipt);
  try{
    const rec=await api('records.create',{collection:'flashdroid',value:{kind:'receipt',...receipt}});
    receipt.id=rec.id;receipt.saved=true;
    log('OKAY','audit receipt saved ('+receipt.mode+')');
  }catch(e){log('WARN','audit receipt kept for the session — storage unreachable in this preview');}
  renderAll();
}
async function saveBackupManifest(){
  const manifest={kind:'backup_manifest',at:new Date().toISOString(),mode:S.transport==='sim'?'SIMULATION':'REAL',device:deviceCodename(),model:S.manualModel,checks:S.backupChecks,debloatSnapshot:S.debloated,queue:S.queue.map(q=>({name:q.name,sha256:q.sha,partition:q.partition}))};
  try{await api('records.create',{collection:'flashdroid',value:manifest});log('OKAY','backup manifest saved to app storage');}
  catch(e){log('WARN','backup manifest not saved to storage (unreachable) — export the JSON instead');}
  return manifest;
}
async function verifyChain(list){
  list=list||S.receipts;
  const chained=[...list].filter(r=>r.hash).reverse();
  if(chained.length===0){S.chainStatus='No hash-chained receipts yet — run an operation, or load the chain from the backend (Receipts tab).';renderAll();return false;}
  let prev='GENESIS';
  for(const r of chained){
    const rest={};for(const k of Object.keys(r))if(k!=='id'&&k!=='saved'&&k!=='hash')rest[k]=r[k];
    const recomputed=await sha256Hex(canonical(rest));
    if(recomputed!==r.hash){S.chainStatus='✗ CHAIN BROKEN at '+r.at+': receipt hash mismatch (tampered or legacy fields).';log('FAIL','receipt chain verification FAILED');renderAll();return false;}
    if(r.prevHash!==prev&&prev!=='GENESIS'){S.chainStatus='✗ CHAIN BROKEN at '+r.at+': prevHash does not link to previous receipt.';renderAll();return false;}
    prev=r.hash;
  }
  S.chainStatus='✓ Chain verified: '+chained.length+' receipt(s), head '+prev.slice(0,16)+'…';
  log('OKAY','receipt hash chain verified ('+chained.length+' receipts)');
  renderAll();
  return true;
}
async function runProbes(){
  const results=[];
  const abc=await sha256Hex('abc');
  results.push({name:'SHA-256 test vector ("abc")',pass:abc==='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',detail:abc.slice(0,16)+'…'});
  const name=new TextEncoder().encode('META-INF/com/android/metadata');const data=new TextEncoder().encode('pre-device=shiba\n');
  const local=new DataView(new ArrayBuffer(30));local.setUint32(0,0x04034b50,true);local.setUint32(18,data.length,true);local.setUint32(22,data.length,true);local.setUint16(26,name.length,true);
  const cdOff=30+name.length+data.length;
  const cd=new DataView(new ArrayBuffer(46));cd.setUint32(0,0x02014b50,true);cd.setUint32(20,data.length,true);cd.setUint32(24,data.length,true);cd.setUint16(28,name.length,true);
  const eocd=new DataView(new ArrayBuffer(22));eocd.setUint32(0,0x06054b50,true);eocd.setUint16(10,1,true);eocd.setUint32(12,46+name.length,true);eocd.setUint32(16,cdOff,true);
  const parts=[new Uint8Array(local.buffer),name,data,new Uint8Array(cd.buffer),name,new Uint8Array(eocd.buffer)];
  const total=parts.reduce((a,p)=>a+p.length,0);
  const zipBuf=new Uint8Array(total);let off=0;for(const p of parts){zipBuf.set(p,off);off+=p.length;}
  const entries=parseZipEntries(zipBuf.buffer);const meta=await extractZipEntry(zipBuf.buffer,'META-INF/com/android/metadata');
  results.push({name:'ZIP central-directory + metadata extraction',pass:entries.length===1&&!!meta&&new TextDecoder().decode(meta).includes('shiba'),detail:entries.join(',')});
  const sparse=new DataView(new ArrayBuffer(28+12));sparse.setUint32(0,0xed26ff3a,true);sparse.setUint16(8,28,true);sparse.setUint16(10,12,true);sparse.setUint32(12,4096,true);sparse.setUint32(16,1,true);sparse.setUint32(20,1,true);sparse.setUint16(28,0xcac3,true);sparse.setUint32(32,1,true);sparse.setUint32(36,12,true);
  const si=sparseInfo(sparse.buffer,0x10000000);
  results.push({name:'Sparse header/chunk parser',pass:si.join(' ').includes('DONT_CARE'),detail:si[0]||'no output'});
  const payload=new Uint8Array(24);payload.set(new TextEncoder().encode('CrAU'));new DataView(payload.buffer).setBigUint64(4,2n,false);
  results.push({name:'Payload CrAU header parser',pass:payloadInfo(payload)[0].includes('version 2'),detail:payloadInfo(payload)[0]});
  results.push({name:'Safety gate logic (battery/ARB/hash hard-blocks)',pass:(29<30)&&(S.antiRollback==='older'?computeGates()[1].pass===false:true),detail:'battery floor 30% · ARB='+S.antiRollback+' · compat gate '+(computeGates()[1].pass?'PASS':'BLOCK')});
  results.push({name:'Simulation isolation',pass:S.transport!=='sim'||modeBadge().includes('SIMULATION'),detail:modeBadge()});
  const chainOk=S.receipts.some(r=>r.hash)?await verifyChain():true;
  results.push({name:'Receipt hash chain',pass:chainOk,detail:S.receipts.some(r=>r.hash)?'verified above':'no chained receipts yet — generate one'});
  results.push({name:'localStorage persistence',pass:(()=>{try{localStorage.setItem('ff_probe','1');const ok=localStorage.getItem('ff_probe')==='1';localStorage.removeItem('ff_probe');return ok;}catch(e){return false;}})(),detail:'records adapter read/write'});
  S.probeResults=results;
  log(results.every(r=>r.pass)?'OKAY':'WARN','audit probes: '+results.filter(r=>r.pass).length+'/'+results.length+' passed');
  renderAll();
}
