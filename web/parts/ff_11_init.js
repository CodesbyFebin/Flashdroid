/* ================= event binding & init ================= */
let partTargetPending='boot';
function bindEvents(){
  const root=document;
  /* data-fbcmd buttons */
  root.querySelectorAll('[data-fbcmd]').forEach(b=>{
    b.onclick=()=>runFastboot(b.dataset.fbcmd);
  });
  root.querySelectorAll('[data-goto]').forEach(b=>{b.onclick=()=>goSection(b.dataset.goto);});
  /* dashboard */
  const saveProf=root.querySelector('#save-profile');if(saveProf)saveProf.onclick=saveProfile;
  root.querySelectorAll('[data-profile]').forEach(b=>{b.onclick=()=>{
    const p=S.profiles.find(x=>x.id===b.dataset.profile);if(!p)return;
    if(SIM_DEVICES[p.codename]){S.codename=p.codename;S.transport='sim';}
    S.unlocked=p.unlocked;S.slot=p.slot==='b'?'b':'a';log('SYS','profile loaded: '+p.name);renderAll();
  };});
  const mm=root.querySelector('#manual-model');if(mm)mm.oninput=(e)=>{S.manualModel=e.target.value;renderAll();};
  const mc=root.querySelector('#manual-code');if(mc)mc.oninput=(e)=>{S.manualCodename=e.target.value;renderAll();};
  const cm=root.querySelector('#clear-manual');if(cm)cm.onclick=()=>{S.manualCodename='';S.manualModel='';renderAll();};
  const br=root.querySelector('#battery-range');if(br)br.oninput=(e)=>{S.battery=Number(e.target.value);renderAll();};
  root.querySelectorAll('[data-check]').forEach(cb=>{cb.onchange=()=>toggleCheck(cb.dataset.check);});
  const rawform=root.querySelector('#raw-form');
  if(rawform)rawform.onsubmit=(e)=>{
    e.preventDefault();
    const c=(S.rawCmd||'').trim();if(!c)return;
    if(/unlock|lock|erase:|flash:/.test(c)){log('WARN','raw "'+c+'" blocked here — destructive commands require gates + approved plan + type-to-confirm in their dedicated tab.');return;}
    runFastboot(c);S.rawCmd='';
    const inp=root.querySelector('#rawcmd');if(inp)inp.value='';
  };
  const rawcmd=root.querySelector('#rawcmd');if(rawcmd)rawcmd.oninput=(e)=>{S.rawCmd=e.target.value;};
  /* bootloader */
  root.querySelectorAll('[data-ask]').forEach(b=>{
    const asks={
      unlock:['Unlock bootloader','UNLOCK','THIS WIPES ALL DATA. The device factory-resets, Widevine may drop to L3, and some banking apps will refuse to run. Confirm on the phone with volume + power when prompted.',()=>runFastboot('flashing unlock')],
      lock:['Lock bootloader','LOCK','THIS WIPES ALL DATA. Locking on a modified system can HARD-BRICK the device — only lock on 100% stock firmware with stock vbmeta.',()=>runFastboot('flashing lock')],
      unlockc:['Unlock critical partitions','UNLOCK','Unlocks abl/xbl/tz etc. Only needed for full factory-image restores on some devices. THIS WIPES ALL DATA on many models.',()=>runFastboot('flashing unlock_critical')],
      lockc:['Lock critical partitions','LOCK','Re-locks critical partitions. Only on fully stock firmware — otherwise brick risk.',()=>runFastboot('flashing lock_critical')],
      oemunlock:['Legacy OEM unlock','UNLOCK','Legacy command for older devices (pre-2016 Pixels, some OnePlus/Motorola). THIS WIPES ALL DATA.',()=>runFastboot('oem unlock')],
    };
    b.onclick=()=>{const a=asks[b.dataset.ask];askConfirm(a[0],a[1],a[2],a[3]);};
  });
  root.querySelectorAll('[data-brand]').forEach(b=>{b.onclick=()=>{S.brandTab=b.dataset.brand;renderAll();};});
  /* flash section */
  const osSearch=root.querySelector('#os-search');if(osSearch)osSearch.oninput=(e)=>{S.osSearch=e.target.value;renderAll();const n=root.querySelector('#os-search');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}};
  root.querySelectorAll('[data-osfilter]').forEach(b=>{b.onclick=()=>{S.osFilter=b.dataset.osfilter;renderAll();};});
  root.querySelectorAll('[data-os]').forEach(b=>{b.onclick=()=>{S.selectedOs=b.dataset.os;log('INFO',b.dataset.os+': get the '+deviceCodename()+' build from its official site (official site only — no random mirrors), then drop its images into the flash queue.');renderAll();};});
  const presets={
    rom:{title:'ROM fastboot package',steps:['1. Unlock bootloader (wipes data)','2. Reboot to bootloader','3. Flash boot / init_boot / vendor_boot / dtbo / vbmeta from the ROM package','4. Reboot to fastbootd (reboot-fastboot)','5. Flash super (or system/vendor/product) in fastbootd','6. Erase userdata (first install only)','7. Reboot system — first boot takes 3–8 min']},
    recovery:{title:'Recovery + ROM sideload',steps:['1. Flash recovery.img (or boot it once)','2. Reboot to recovery','3. Factory reset / format data (first install)','4. Apply update → ADB sideload','5. adb sideload rom.zip (see Recovery section)','6. Optionally sideload GApps, then Magisk','7. Reboot system']},
    stock:{title:'Return to stock',steps:['1. Download the exact factory image for your codename + build','2. Flash bootloader/radio first, reboot bootloader','3. Flash boot/init_boot/vendor_boot/dtbo/vbmeta (stock, unpatched)','4. Flash super in fastbootd or system/vendor per factory script','5. Erase userdata','6. Boot once, verify everything works','7. Only then consider flashing lock']},
  };
  root.querySelectorAll('[data-preset]').forEach(b=>{b.onclick=()=>{S.preset=presets[b.dataset.preset];renderAll();};});
  const queueAdd=root.querySelector('#queue-add');if(queueAdd)queueAdd.onclick=()=>{const f=root.querySelector('#queue-file');if(f)f.click();};
  const queueFile=root.querySelector('#queue-file');
  if(queueFile)queueFile.onchange=(e)=>{addFiles(Array.from(e.target.files||[]));e.target.value='';};
  const queueFlash=root.querySelector('#queue-flash');if(queueFlash)queueFlash.onclick=()=>flashAll();
  const queueClear=root.querySelector('#queue-clear');if(queueClear)queueClear.onclick=()=>{S.queue=[];log('SYS','flash queue cleared');renderAll();};
  const dv=root.querySelector('#disable-verity');
  if(dv)dv.onchange=(e)=>{S.disableVerity=e.target.checked;if(e.target.checked)log('WARN','Disable verity/verification: only takes effect when you flash a vbmeta image built with those flags (fastboot --disable-verity --disable-verification flash vbmeta vbmeta.img). Required for some GSI/custom kernels; weakens verified boot.');};
  const oc=root.querySelector('#override-code');if(oc)oc.oninput=(e)=>{S.overrideCode=e.target.value;renderAll();};
  root.querySelectorAll('[data-qpart]').forEach(sel=>{sel.onchange=(e)=>{const q=S.queue.find(x=>x.id===sel.dataset.qpart);if(q)q.partition=e.target.value;renderAll();};});
  root.querySelectorAll('[data-qmove]').forEach(b=>{b.onclick=()=>{
    const [dir,qid]=b.dataset.qmove.split(':');
    const idx=S.queue.findIndex(q=>q.id===qid);if(idx<0)return;
    if(dir==='del')S.queue.splice(idx,1);
    else if(dir==='up'&&idx>0){const t=S.queue[idx-1];S.queue[idx-1]=S.queue[idx];S.queue[idx]=t;}
    else if(dir==='down'&&idx<S.queue.length-1){const t=S.queue[idx+1];S.queue[idx+1]=S.queue[idx];S.queue[idx]=t;}
    renderAll();
  };});
  root.querySelectorAll('[data-exphash]').forEach(inp=>{inp.oninput=(e)=>{S.expectedHash[inp.dataset.exphash]=e.target.value;renderAll();};});
  const fqPanel=root.querySelector('#flashqueue-panel');
  if(fqPanel){
    fqPanel.addEventListener('dragover',(e)=>{e.preventDefault();fqPanel.classList.add('srch-hl');});
    fqPanel.addEventListener('dragleave',()=>fqPanel.classList.remove('srch-hl'));
    fqPanel.addEventListener('drop',(e)=>{e.preventDefault();fqPanel.classList.remove('srch-hl');addFiles(Array.from(e.dataTransfer.files));});
  }
  /* partitions */
  const partFile=root.querySelector('#part-file');
  if(partFile)partFile.onchange=(e)=>{const f=(e.target.files||[])[0];e.target.value='';if(f)flashSingle(f,partTargetPending);};
  root.querySelectorAll('[data-partflash]').forEach(b=>{b.onclick=()=>{partTargetPending=b.dataset.partflash;const f=root.querySelector('#part-file');if(f)f.click();};});
  root.querySelectorAll('[data-parterase]').forEach(b=>{
    b.onclick=()=>{
      const p=b.dataset.parterase;
      askConfirm('Erase '+p,'ERASE',p==='userdata'?'THIS WIPES ALL DATA — apps, accounts, internal storage.':'Erasing '+p+' can make the device unbootable until reflashed.',async()=>{await runFastboot('erase:'+p);});
    };
  });
  /* root */
  const rqPart=root.querySelector('#rootquiz-part');if(rqPart)rqPart.onchange=(e)=>{S.rootQuiz.partition=e.target.value;renderAll();};
  const rqGki=root.querySelector('#rootquiz-gki');if(rqGki)rqGki.onchange=(e)=>{S.rootQuiz.gki=e.target.value;renderAll();};
  const rqRelock=root.querySelector('#rootquiz-relock');if(rqRelock)rqRelock.onchange=(e)=>{S.rootQuiz.relock=e.target.value;renderAll();};
  const rootFile=root.querySelector('#root-file');
  if(rootFile)rootFile.onchange=(e)=>{const f=(e.target.files||[])[0];if(f){S.rootFile=f;if(detectPartition(f.name)==='boot'){S.rootTarget='boot';}else{S.rootTarget='init_boot';}log('INFO','patched image staged: '+f.name+' ('+fmtSize(f.size)+')');renderAll();}};
  const rootTarget=root.querySelector('#root-target');if(rootTarget)rootTarget.onchange=(e)=>{S.rootTarget=e.target.value;renderAll();};
  const rootFlash=root.querySelector('#root-flash');if(rootFlash)rootFlash.onclick=()=>{if(S.rootFile)flashSingle(S.rootFile,S.rootTarget);};
  const rootBoot=root.querySelector('#root-bootonce');if(rootBoot)rootBoot.onclick=()=>{if(S.rootFile)flashSingle(S.rootFile,S.rootTarget,true);};
  const rootVerify=root.querySelector('#root-verify');
  if(rootVerify)rootVerify.onclick=async()=>{
    if(S.transport==='sim'&&S.simMode!=='adb'){S.simMode='adb';log('SYS','sim → system for root check');await sleep(250);}
    goSection('shell');await shellExec('su -c id');
  };
  const rootSlot=root.querySelector('#root-slot');if(rootSlot)rootSlot.onchange=(e)=>{S.rootSlotTarget=e.target.value;renderAll();};
  const rootHash=root.querySelector('#root-hashcheck');
  if(rootHash)rootHash.onclick=async()=>{
    if(!S.rootFile)return;
    const h=await sha256Hex(await S.rootFile.arrayBuffer());S.rootFileHash=h;
    log('INFO','patch verification: '+S.rootFile.name+' sha256 '+h.slice(0,16)+'… → '+S.rootTarget+' ('+S.rootSlotTarget+')'+(S.stockHash?(h===S.stockHash.trim().toLowerCase()?' — IDENTICAL to stock hash: patch did nothing!':' — differs from stock: patch present'):' — paste stock hash to compare'));
    renderAll();
  };
  const stockHash=root.querySelector('#stock-hash');if(stockHash)stockHash.oninput=(e)=>{S.stockHash=e.target.value;renderAll();};
  const rzPanel=root.querySelector('#root-dropzone-panel');
  if(rzPanel){
    rzPanel.addEventListener('dragover',(e)=>{e.preventDefault();rzPanel.classList.add('srch-hl');});
    rzPanel.addEventListener('dragleave',()=>rzPanel.classList.remove('srch-hl'));
    rzPanel.addEventListener('drop',(e)=>{e.preventDefault();rzPanel.classList.remove('srch-hl');const f=(e.dataTransfer.files||[])[0];if(f){S.rootFile=f;if(detectPartition(f.name)==='boot')S.rootTarget='boot';else S.rootTarget='init_boot';log('INFO','patched image staged: '+f.name);renderAll();}});
  }
  const moduleList=root.querySelector('#module-list');if(moduleList)moduleList.oninput=(e)=>{S.moduleList=e.target.value;};
  const moduleSave=root.querySelector('#module-save');
  if(moduleSave)moduleSave.onclick=async()=>{
    try{await api('records.create',{collection:'flashdroid',value:{kind:'module_backup',modules:S.moduleList,device:deviceCodename(),at:new Date().toISOString()}});log('OKAY','module backup list saved');}
    catch(e){log('WARN','module list not saved — storage unreachable; export instead');}
  };
  const moduleExport=root.querySelector('#module-export');if(moduleExport)moduleExport.onclick=()=>downloadText('flashdroid-modules.txt',S.moduleList||'(empty)','text/plain');
  const rootRescue=root.querySelector('#root-rescue');
  if(rootRescue)rootRescue.onclick=()=>requirePlan('Root bootloop rescue','root','1) Safe mode: hold Vol Down during boot (disables Magisk modules) 2) or adb wait-for-device shell magisk --remove-modules 3) reflash stock boot/init_boot 4) reboot, re-patch clean',async()=>{log('SYS','bootloop rescue plan approved — follow steps; stock boot reflash goes through Flash queue gates');goSection('flash');});
  /* shell */
  const shellForm=root.querySelector('#shell-form');
  if(shellForm)shellForm.onsubmit=(e)=>{e.preventDefault();const inp=root.querySelector('#shell-input');shellExec(inp.value);inp.value='';};
  const shellInput=root.querySelector('#shell-input');if(shellInput)shellInput.oninput=()=>{};
  root.querySelectorAll('[data-shell]').forEach(b=>{b.onclick=()=>shellExec(b.dataset.shell);});
  const adbRebootSys=root.querySelector('#adb-reboot-sys');
  if(adbRebootSys)adbRebootSys.onclick=()=>{if(S.transport==='sim'){S.simMode='adb';log('OKAY','sim rebooted to system');}else log('INFO','Desktop equivalent: adb reboot');renderAll();};
  const apkFile=root.querySelector('#apk-file');
  if(apkFile)apkFile.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    if(S.transport==='sim'){if(S.simMode!=='adb')S.simMode='adb';shellOut('$ adb install -r '+f.name);shellOut('Performing Streamed Install');shellOut('Success');log('OKAY','installed '+f.name+' (sim)');await persistHistory('adb install '+f.name+' ['+deviceCodename()+', sim]');}
    else log('WARN','Real APK install needs an authorized ADB session. Desktop: adb install -r "'+f.name+'"');
    renderAll();
  };
  const pushFile=root.querySelector('#push-file');
  if(pushFile)pushFile.onchange=(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    if(S.transport==='sim'){shellOut('$ adb push '+f.name+' /sdcard/Download/');shellOut(f.name+': 1 file pushed, '+fmtSize(f.size)+' (sim)');log('OKAY','pushed '+f.name+' → /sdcard/Download/ (sim)');}
    else log('WARN','Desktop equivalent: adb push "'+f.name+'" /sdcard/Download/');
    renderAll();
  };
  const genKey=root.querySelector('#adb-genkey');
  if(genKey)genKey.onclick=()=>{
    log('INFO','ADB authorization: the backend uses your existing ~/.android/adbkey. If the phone shows "Allow USB debugging?", tap Allow (tick "Always allow"). No prompt? Revoke USB debugging authorizations on the phone, then reconnect.');
    log('INFO','Unauthorized devices appear as state=unauthorized in the device list — the shell stays locked until the phone accepts; nothing is faked.');
    renderAll();
  };
  const appops=root.querySelector('#adb-appops');if(appops)appops.onclick=()=>log('INFO','appops guidance: adb shell appops set <pkg> RUN_IN_BACKGROUND ignore · permissions: adb shell pm revoke <pkg> <permission> (GUIDED on real, reversible via pm grant)');
  const logcat=root.querySelector('#adb-logcat');if(logcat)logcat.onclick=()=>log('INFO','logcat capture (desktop): adb logcat -d > logcat.txt · live: adb logcat *:E — GUIDED; browser capture would need an authorized ADB shell stream');
  const pushpull=root.querySelector('#adb-pushpull');if(pushpull)pushpull.onclick=()=>log('INFO','file pull plan: adb pull /sdcard/Download/<file> . · push via picker above (sim) / adb push <file> /sdcard/Download/ (desktop)');
  const bloatSearch=root.querySelector('#bloat-search');if(bloatSearch)bloatSearch.oninput=(e)=>{S.bloatSearch=e.target.value;renderAll();const n=root.querySelector('#bloat-search');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}};
  root.querySelectorAll('[data-bloat]').forEach(cb=>{cb.onchange=(e)=>{if(e.target.checked)S.bloatSel.push(cb.dataset.bloat);else S.bloatSel=S.bloatSel.filter(p=>p!==cb.dataset.bloat);renderAll();};});
  const bloatRun=root.querySelector('#bloat-run');if(bloatRun)bloatRun.onclick=()=>runDebloat(false);
  const bloatRestore=root.querySelector('#bloat-restore');if(bloatRestore)bloatRestore.onclick=()=>runDebloat(true);
  const bloatSafe=root.querySelector('#bloat-safe');if(bloatSafe)bloatSafe.onclick=()=>{S.bloatSel=BLOAT.filter(b=>b.risk==='safe'&&!S.debloated.includes(b.pkg)).map(b=>b.pkg);renderAll();};
  const bloatMed=root.querySelector('#bloat-med');if(bloatMed)bloatMed.onclick=()=>{S.bloatSel=BLOAT.filter(b=>!S.debloated.includes(b.pkg)).slice(0,14).map(b=>b.pkg);renderAll();};
  const bloatMax=root.querySelector('#bloat-max');
  if(bloatMax)bloatMax.onclick=()=>{S.bloatSel=BLOAT.filter(b=>!S.debloated.includes(b.pkg)).map(b=>b.pkg);log('WARN','Maximal debloat includes caution packages (OEM skin services) — review each before running. Restore commands are generated in the export.');renderAll();};
  const bloatExport=root.querySelector('#bloat-export');
  if(bloatExport)bloatExport.onclick=()=>downloadText('flashdroid-debloat-snapshot.json',JSON.stringify({at:new Date().toISOString(),device:deviceCodename(),mode:S.transport==='sim'?'SIMULATION':'REAL',removed:S.debloated,selected:S.bloatSel,restore:S.debloated.map(p=>'adb shell pm install-existing '+p)},null,2));
  const bloatImport=root.querySelector('#bloat-import');
  if(bloatImport)bloatImport.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    try{const j=JSON.parse(await f.text());if(Array.isArray(j.removed))S.bloatSel=j.removed;log('OKAY','debloat snapshot imported — removed packages selected for one-click restore plan');}
    catch(err){log('FAIL','snapshot import failed: invalid JSON');}
    renderAll();
  };
  const bloatScript=root.querySelector('#bloat-script');
  if(bloatScript)bloatScript.onclick=()=>{
    const script=['#!/bin/sh','# Flashdroid 2.5 MAX debloat script — reversible, user 0 only',...S.bloatSel.map(p=>'adb shell pm uninstall --user 0 '+p),'','# Restore / undo:',...S.bloatSel.map(p=>'adb shell pm install-existing '+p)].join('\n');
    downloadText('flashdroid-debloat.sh',script,'text/plain');log('OKAY','debloat script exported ('+S.bloatSel.length+' packages + restore commands)');
  };
  /* recovery */
  const recSideload=root.querySelector('#rec-sideload');
  if(recSideload)recSideload.onclick=async()=>{if(S.transport==='sim'){S.simMode='adb';await sleep(200);}shellExec('reboot sideload');};
  const sideloadFile=root.querySelector('#sideload-file');
  if(sideloadFile)sideloadFile.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    S.sideloadName=f.name;
    const entries=parseZipEntries(await f.arrayBuffer());
    const isOta=entries.some(x=>x.includes('META-INF/com/android/metadata'));
    const hasPayload=entries.some(x=>x.endsWith('payload.bin'));
    log(isOta?'OKAY':'WARN','sideload validation: '+f.name+' ('+fmtSize(f.size)+') · '+entries.length+' ZIP entries · OTA metadata '+(isOta?'present':'NOT FOUND — may not be a sideloadable OTA')+(hasPayload?' · payload.bin inside':''));
    log('WARN','Signature + downgrade check: recovery verifies the OTA signature against its keys; a downgrade OTA will be rejected or require format data. Confirm build date is newer than installed, and codename in metadata matches this device.');
    await addFiles([f]);
  };
  const sideloadCopy=root.querySelector('#sideload-copy');
  if(sideloadCopy)sideloadCopy.onclick=()=>{copyText('adb sideload '+(S.sideloadName||'rom.zip'));S.copied='sideload';log('OKAY','copied: adb sideload '+(S.sideloadName||'rom.zip'));};
  const sideloadPlan=root.querySelector('#sideload-plan');
  if(sideloadPlan)sideloadPlan.onclick=()=>requirePlan('Sideload '+(S.sideloadName||'rom.zip'),'sideload','Validate package (metadata/payload report in Flash queue) → recovery sideload state → stream adb sideload '+(S.sideloadName||'rom.zip')+' with % progress → signature/downgrade verdict by recovery → post-sideload verification checklist',async()=>{
    log('SYS',S.transport==='sim'?'SIMULATION sideload rehearsal: package would stream to virtual recovery — no real device touched.':'GUIDED sideload: run the copied desktop command; Flashdroid did not stream to a real device.');
    await persistHistory('sideload plan '+(S.sideloadName||'rom.zip')+' ['+(S.transport==='sim'?'sim':'guided')+']');
  });
  /* odin */
  root.querySelectorAll('[data-odinslot]').forEach(inp=>{
    inp.onchange=async(e)=>{
      const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
      const slotName=inp.dataset.odinslot;
      S.odinSlots[slotName]=f.name;
      const bin=odinBinary(f.name);const cur=S.odinCurrentBinary?Number(S.odinCurrentBinary):null;
      const members=tarInfo(await f.slice(0,Math.min(f.size,64e6)).arrayBuffer(),f.name);
      S.odinReport=[slotName+': '+f.name+' · binary rev '+(bin!==null?bin:'not found in filename')+(cur!==null&&bin!==null?(bin<cur?' — ⚠ DOWNGRADE vs current binary '+cur+': device will reject / BLOCK':' — ≥ current binary '+cur):''),...members.map(m=>'  '+m),...S.odinReport].slice(0,60);
      log(f.name.toUpperCase().startsWith(slotName)?'OKAY':'FAIL','Odin '+slotName+' slot: '+f.name+(f.name.toUpperCase().startsWith(slotName)?' — prefix matches slot':' — PREFIX DOES NOT MATCH '+slotName+' SLOT')+' · binary '+(bin!==null?bin:'?')+' · '+members.length+' tar member(s) listed');
      renderAll();
    };
  });
  const odinBinaryInp=root.querySelector('#odin-binary');if(odinBinaryInp)odinBinaryInp.oninput=(e)=>{S.odinCurrentBinary=e.target.value.replace(/\D/g,'');renderAll();};
  const odinPlanBtn=root.querySelector('#odin-plan');
  if(odinPlanBtn)odinPlanBtn.onclick=()=>{
    if(S.odinSlots.CSC&&S.odinSlots.HOME_CSC){log('FAIL','Odin blocked: CSC and HOME_CSC both loaded — choose exactly one.');return;}
    const bins=Object.values(S.odinSlots).map(odinBinary).filter(b=>b!==null);
    if(S.odinCurrentBinary&&bins.some(b=>b<Number(S.odinCurrentBinary))){log('FAIL','Odin BLOCKED: binary downgrade detected — device anti-rollback will reject it.');return;}
    requirePlan('Odin slot set','odin','Slots: '+Object.entries(S.odinSlots).map(([k,v])=>k+'='+v).join(' · ')+' — GUIDED Thor/Odin write on desktop',async()=>{
      log('SYS',S.transport==='sim'?'SIMULATION: Odin slot set validated. No Samsung device was flashed.':'GUIDED: slot set validated and gates pass — press Start in Odin/Heimdall on the desktop. Flashdroid did not write to the device.');
      await persistHistory('Odin slot validation ('+Object.keys(S.odinSlots).join('+')+') ['+(S.transport==='sim'?'sim':'guided, not flashed here')+']');
    });
  };
  /* rescue */
  root.querySelectorAll('[data-rescue]').forEach(b=>{b.onclick=()=>{S.rescueState=b.dataset.rescue;log('INFO','rescue triage: state = '+b.textContent);renderAll();};});
  const rescueFile=root.querySelector('#rescue-file');
  if(rescueFile)rescueFile.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    const h=await sha256Hex(await f.arrayBuffer());let extra='';
    if(/scatter/i.test(f.name)){const t=await f.text();const parts=[...t.matchAll(/partition_name:\s*(\S+)/g)].map(m=>m[1]);extra=' · scatter partitions ('+parts.length+'): '+parts.slice(0,12).join(', ');}
    S.rescueFileReport=[f.name+' · '+fmtSize(f.size)+' · sha256 '+h+extra,'Validation is report-only: authorized OEM programmer/scatter for exact model required; Flashdroid does not execute EDL/BROM writes.'];
    log('INFO','rescue file validated (report only): '+f.name);renderAll();
  };
  root.querySelectorAll('[data-playbook]').forEach(b=>{
    b.onclick=()=>{
      const body=PLAYBOOKS.find(p=>p[0]===b.dataset.playbook)[1];
      requirePlan('Playbook: '+b.dataset.playbook,'rescue',body,async()=>{log('SYS','playbook approved: '+b.dataset.playbook+' — execute via gated tabs');});
    };
  });
  /* backup */
  root.querySelectorAll('[data-backup]').forEach(cb=>{cb.onchange=(e)=>{S.backupChecks[cb.dataset.backup]=e.target.checked;renderAll();};});
  const backupSave=root.querySelector('#backup-save');
  if(backupSave)backupSave.onclick=async()=>{await saveBackupManifest();renderAll();};
  const backupExport=root.querySelector('#backup-export');
  if(backupExport)backupExport.onclick=async()=>{const m=await saveBackupManifest();downloadText('flashdroid-backup-manifest.json',JSON.stringify(m,null,2));};
  const backupImport=root.querySelector('#backup-import');
  if(backupImport)backupImport.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    try{const parsed=JSON.parse(await f.text());if(parsed.checks)S.backupChecks=parsed.checks;if(parsed.device)S.manualCodename=String(parsed.device);log('OKAY','backup manifest imported ('+f.name+') — checklist restored');}
    catch(err){log('FAIL','manifest import failed: not valid Flashdroid JSON');}
    renderAll();
  };
  const backupAudit=root.querySelector('#backup-audit');
  if(backupAudit)backupAudit.onclick=()=>downloadText('flashdroid-audit-export.json',JSON.stringify({exportedAt:new Date().toISOString(),mode:S.transport,device:deviceCodename(),receipts:S.receipts,history:S.history},null,2));
  /* receipts */
  root.querySelectorAll('[data-post]').forEach(cb=>{cb.onchange=(e)=>{S.postChecks[cb.dataset.post]=e.target.checked;renderAll();};});
  const receiptGen=root.querySelector('#receipt-gen');if(receiptGen)receiptGen.onclick=generateReceipt;
  const receiptJson=root.querySelector('#receipt-export-json');if(receiptJson)receiptJson.onclick=()=>downloadText('flashdroid-receipts.json',JSON.stringify(S.receipts,null,2));
  const receiptTxt=root.querySelector('#receipt-export-txt');
  if(receiptTxt)receiptTxt.onclick=()=>downloadText('flashdroid-receipts.txt',S.receipts.map(r=>'['+r.at+'] '+r.mode+'\ndevice: '+r.device+'\nimage: '+r.image+' sha256:'+r.sha+'\ngates: '+r.gates+'\nplan: '+(r.plan||'—')+'\nactions: '+r.actions+'\nresult: '+r.result+'\nprevHash: '+(r.prevHash||'GENESIS')+'\nhash: '+(r.hash||'legacy')).join('\n\n'),'text/plain');
  const receiptVerify=root.querySelector('#receipt-verify');if(receiptVerify)receiptVerify.onclick=()=>verifyChain();
  const receiptImport=root.querySelector('#receipt-import');
  if(receiptImport)receiptImport.onchange=async(e)=>{
    const f=(e.target.files||[])[0];e.target.value='';if(!f)return;
    try{
      const j=JSON.parse(await f.text());
      const list=(Array.isArray(j)?j:j.receipts||[]);
      S.receipts=[...list.map(r=>({...r,saved:false})),...S.receipts];
      log('OKAY','imported '+list.length+' receipt(s) — run Verify hash chain');
    }catch(err){log('FAIL','receipt import failed: invalid JSON');}
    renderAll();
  };
  /* devices */
  const deviceSearch=root.querySelector('#device-search');if(deviceSearch)deviceSearch.oninput=(e)=>{S.deviceSearch=e.target.value;renderAll();const n=root.querySelector('#device-search');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}};
  root.querySelectorAll('[data-dev]').forEach(b=>{
    b.onclick=()=>{
      S.manualCodename=b.dataset.dev;S.manualModel=b.dataset.model;
      S.rootTarget=b.dataset.rootpart.startsWith('init')?'init_boot':'boot';
      log('SYS','device intelligence applied: '+b.dataset.model+' ('+b.dataset.dev+') — manual identity, verify officially');
      renderAll();
    };
  });
  /* drivers */
  root.querySelectorAll('[data-driver]').forEach(cb=>{cb.onchange=(e)=>{S.driverChecks[cb.dataset.driver]=e.target.checked;renderAll();};});
  const udevCopy=root.querySelector('#udev-copy');if(udevCopy)udevCopy.onclick=()=>{copyText(UDEV);log('OKAY','udev rules copied to clipboard');};
  /* release */
  const probesRun=root.querySelector('#probes-run');if(probesRun)probesRun.onclick=runProbes;
  const probesExport=root.querySelector('#probes-export');
  if(probesExport)probesExport.onclick=()=>downloadText('flashdroid-audit-probes.json',JSON.stringify({at:new Date().toISOString(),probes:S.probeResults},null,2));
  /* logs */
  const logCopy=root.querySelector('#log-copy');if(logCopy)logCopy.onclick=()=>{copyText(S.logs.map(l=>'['+l.t+'] '+l.level+' '+l.msg).join('\n'));log('OKAY','log copied to clipboard');};
  const logDownload=root.querySelector('#log-download');
  if(logDownload)logDownload.onclick=()=>downloadText('flashdroid-log.txt',S.logs.map(l=>'['+l.t+'] '+l.level+' '+l.msg).join('\n'),'text/plain');
  const logSnapshot=root.querySelector('#log-snapshot');
  if(logSnapshot)logSnapshot.onclick=async()=>{
    const text=S.logs.slice(-80).map(l=>'['+l.t+'] '+l.level+' '+l.msg).join('\n').slice(0,11000);
    try{await api('records.create',{collection:'flashdroid',value:{kind:'log_snapshot',text,at:new Date().toLocaleString()}});log('OKAY','log snapshot saved to app storage');}
    catch(e){log('FAIL','log snapshot not saved — storage unreachable in this preview');}
  };
  const logClear=root.querySelector('#log-clear');if(logClear)logClear.onclick=()=>{S.logs=[{t:now(),level:'SYS',msg:'log cleared'}];renderAll();};
  /* gates panel dynamic bits */
  bindGates(root);
  /* modals */
  const planRejectX=root.querySelector('#plan-reject-x');if(planRejectX)planRejectX.onclick=rejectPlan;
  const planReject=root.querySelector('#plan-reject');if(planReject)planReject.onclick=rejectPlan;
  const planApprove=root.querySelector('#plan-approve');
  if(planApprove)planApprove.onclick=async()=>{
    const req=S.planReq;S.planReq=null;log('OKAY','plan approved: '+req.plan.title);
    try{await req.run();}catch(e){log('FAIL',e.message||String(e));}
    renderAll();
  };
  const confirmCancelX=root.querySelector('#confirm-cancel-x');if(confirmCancelX)confirmCancelX.onclick=()=>{S.confirm=null;renderAll();};
  const confirmCancel=root.querySelector('#confirm-cancel');if(confirmCancel)confirmCancel.onclick=()=>{S.confirm=null;renderAll();};
  const confirmText=root.querySelector('#confirm-text');
  if(confirmText)confirmText.oninput=(e)=>{S.confirmText=e.target.value;const go=root.querySelector('#confirm-go');if(go){const c=S.confirm;go.disabled=S.confirmText.trim()!==c.word||S.busy||(c.word==='LOCK'&&!S.lockAck);}};
  const confirmLockack=root.querySelector('#confirm-lockack');
  if(confirmLockack)confirmLockack.onchange=(e)=>{S.lockAck=e.target.checked;const go=root.querySelector('#confirm-go');if(go){const c=S.confirm;go.disabled=S.confirmText.trim()!==c.word||S.busy||(c.word==='LOCK'&&!S.lockAck);}};
  const confirmGo=root.querySelector('#confirm-go');
  if(confirmGo)confirmGo.onclick=async()=>{
    const run=S.confirm.run;S.confirm=null;S.busy=true;
    try{await run();}catch(e){log('FAIL',e.message||String(e));}
    S.busy=false;renderAll();
  };
  const helpClose=root.querySelector('#help-close');if(helpClose)helpClose.onclick=()=>{S.helpOpen=false;renderAll();};
  const helpVeil=root.querySelector('#help-veil');if(helpVeil)helpVeil.onclick=(e)=>{if(e.target===helpVeil){S.helpOpen=false;renderAll();}};
  const planVeil=root.querySelector('#plan-veil');if(planVeil)planVeil.onclick=(e)=>{if(e.target===planVeil)rejectPlan();};
  const confirmVeil=root.querySelector('#confirm-veil');if(confirmVeil)confirmVeil.onclick=(e)=>{if(e.target===confirmVeil){S.confirm=null;renderAll();}};
}
function rejectPlan(){if(S.planReq){log('WARN','plan rejected: '+S.planReq.plan.title+' — nothing executed');S.planReq=null;renderAll();}}

/* ================= keyboard ================= */
function attachKeys(){
  window.addEventListener('keydown',(e)=>{
    const tag=(e.target&&e.target.tagName)||'';
    if(e.key==='?'&&tag!=='INPUT'&&tag!=='TEXTAREA'&&tag!=='SELECT'){S.helpOpen=!S.helpOpen;renderAll();}
    if(e.altKey&&(e.key==='c'||e.key==='C')){S.consoleOpen=!S.consoleOpen;renderAll();}
    if(e.altKey&&['1','2','3','4','5','6','7','8','9'].includes(e.key)){
      const secs=['dashboard','bootloader','flash','partitions','root','shell','recovery','devices','logs'];
      goSection(secs[Number(e.key)-1]);
    }
    if(e.key==='Escape'){if(S.confirm){S.confirm=null;}else if(S.planReq){rejectPlan();}else{S.helpOpen=false;}renderAll();}
  });
}

/* ================= boot ================= */
function firstPaint(){
  const app=$id('app');
  app.className='gridbg';
  let html='';
  html+='<header class="topbar"><div class="toprow" id="topbar-inner"></div>';
  html+='<p class="warnline" id="backend-line">'+icon('warn',13)+' <span id="backend-line-text">connecting to the local backend…</span></p>';
  html+='<div id="gate-msg-slot"></div></header>';
  html+='<div id="mode-stripe" class="stripe sim"></div>';
  html+='<div id="simwatermark" class="simwatermark"><span>SIMULATION</span></div>';
  html+='<div class="columns">';
  html+='<nav class="sidenav" id="sidenav" aria-label="Sections"></nav>';
  html+='<main class="workspace" id="workspace-main"></main>';
  html+='</div>';
  html+='<div class="consolebar"><button id="console-toggle" aria-label="Toggle console">'+icon('term',13)+'<span style="letter-spacing:.14em">CONSOLE</span><span class="last" id="con-last"></span><span class="arrow" id="con-arrow"></span></button><div id="conlog-open-wrap"></div></div>';
  html+='<div id="modals-slot"></div>';
  app.innerHTML=html;
  renderTopbar();renderStripe();renderNav();
  const main=$id('workspace-main');
  main.innerHTML=renderGates()+renderSection(S.section);
  bindEvents();
  const ct=$id('console-toggle');
  ct.onclick=()=>{S.consoleOpen=!S.consoleOpen;renderAll();};
  renderConsole();
}
/* patch renderAll to handle console bar + gate message + modals */
const _renderAllBase=renderAll;
renderAll=function(){
  const app=$id('app');if(!app)return;
  renderTopbar();renderStripe();
  const gm=$id('gate-msg-slot');
  if(gm)gm.innerHTML=S.gateMsg?'<p class="warnline">'+icon('warn',13)+esc(S.gateMsg)+'</p>':'';
  const wrap=$id('conlog-open-wrap');
  if(wrap){
    if(S.consoleOpen){
      wrap.innerHTML='<div id="conlog" class="conlog conlog-open"></div>';
      const cb=$id('conlog');if(cb){cb.innerHTML=S.logs.slice(-120).map(logLine).join('');cb.scrollTop=cb.scrollHeight;}
    }else{wrap.innerHTML='';}
    const ar=$id('con-arrow');if(ar)ar.innerHTML=S.consoleOpen?icon('chevd',15):icon('chevu',15);
  }
  renderNav();
  const bl=$id('backend-line');
  if(bl){
    const txt=S.srv.online
      ?('local backend online · v'+esc(S.srv.version)+' · build '+esc(S.srv.build||'')+' — device I/O runs on this machine, nothing is uploaded.')
      :('local backend OFFLINE — real flashing disabled. Start it with <span class="mono cyan">node server/index.js</span>; simulation still works.');
    bl.className=S.srv.online?'tiny dim':'warnline';
    bl.innerHTML=icon(S.srv.online?'check':'warn',13)+' <span id="backend-line-text">'+txt+'</span>';
  }
  const main=$id('workspace-main');
  if(main){
    main.innerHTML=renderGates()+renderSection(S.section);
    main.scrollTop=0;
  }
  bindEvents();
  const ms=$id('modals-slot');
  if(ms)ms.innerHTML=renderModals();
  bindEvents();
  renderConsole();renderShell();
};
/* init lives in ff_14_flash.js so every later part is loaded first */
