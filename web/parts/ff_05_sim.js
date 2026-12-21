/* ================= simulation engine ================= */
async function simFastboot(cmd){
  log('CMD','fastboot '+cmd+'  [sim]');
  await sleep(280+Math.random()*350);
  const d=SIM_DEVICES[S.codename];
  const infos=[];
  const info=(s)=>{infos.push(s);log('INFO',s);};
  if(S.simMode==='adb'||S.simMode==='recovery'){log('FAIL','not in fastboot mode — reboot to bootloader first');throw new Error('device not in fastboot mode');}
  if(cmd==='getvar:all'){
    const vars={product:S.codename,unlocked:S.unlocked?'yes':'no','current-slot':S.slot,'is-userspace':S.simMode==='fastbootd'?'yes':'no','max-download-size':'0x10000000',serialno:d.serial,'version-bootloader':'slider-1.2-1148',variant:'UFS','battery-voltage':'4200mV',secure:S.unlocked?'no':'yes','slot-count':'2','has-slot:boot':'yes','has-slot:super':'no','partition-size:boot':'0x6000000','partition-size:init_boot':'0x800000','partition-size:super':'0x1a0000000'};
    for(const k in vars)info(k+': '+vars[k]);
    log('OKAY','getvar:all finished');return {payload:'',infos};
  }
  if(cmd.startsWith('getvar:')){
    const k=cmd.slice(7);
    const map={product:S.codename,unlocked:S.unlocked?'yes':'no','current-slot':S.slot,'is-userspace':S.simMode==='fastbootd'?'yes':'no','max-download-size':'0x10000000',serialno:d.serial};
    const val=map[k]!==undefined?map[k]:'';
    if(val)info(k+': '+val);
    log('OKAY',val||'(no value)');
    return {payload:val,infos};
  }
  if(cmd==='flashing unlock'||cmd==='oem unlock'){
    if(S.unlocked){log('FAIL','device already unlocked');throw new Error('already unlocked');}
    info('Erasing userdata…');await sleep(700);S.unlocked=true;S.rooted=false;
    log('OKAY','unlocked — userdata wiped (simulated)');return {payload:'',infos};
  }
  if(cmd==='flashing lock'){info('Locking… verified boot re-enabled');S.unlocked=false;log('OKAY','locked');return {payload:'',infos};}
  if(cmd==='flashing unlock_critical'){info('Critical partitions unlockable');log('OKAY','unlock_critical done');return {payload:'',infos};}
  if(cmd==='flashing lock_critical'){log('OKAY','lock_critical done');return {payload:'',infos};}
  if(cmd.startsWith('set_active:')){const s=cmd.endsWith('b')?'b':'a';S.slot=s;log('OKAY','active slot set to '+s);renderAll();return {payload:'',infos};}
  if(cmd.startsWith('erase:')){
    const p=cmd.slice(6);
    if(!S.unlocked){log('FAIL','FAILED (remote: device is locked)');throw new Error('device is locked');}
    info("Erasing '"+p+"'…");await sleep(500);
    S.partStatus[p]='erased';
    if(p==='userdata')S.rooted=false;
    log('OKAY','erase '+p+' finished');renderAll();return {payload:'',infos};
  }
  if(cmd==='continue'){S.simMode='adb';log('OKAY','continue: resuming normal boot to system (sim)');renderAll();return {payload:'',infos};}
  if(cmd==='flashing get_unlock_ability'){const val=S.unlocked?'0':'1';info('get_unlock_ability: '+val);log('OKAY',val);return {payload:val,infos};}
  if(cmd==='reboot'){S.simMode='adb';log('OKAY','rebooting to system — now in ADB mode (sim)');renderAll();return {payload:'',infos};}
  if(cmd==='reboot-bootloader'){S.simMode='fastboot';log('OKAY','rebooting to bootloader (sim)');renderAll();return {payload:'',infos};}
  if(cmd==='reboot-fastboot'){S.simMode='fastbootd';log('OKAY','rebooting to fastbootd / userspace fastboot (sim)');renderAll();return {payload:'',infos};}
  if(cmd==='reboot-recovery'){S.simMode='recovery';S.simSideload=false;log('OKAY','rebooting to recovery (sim)');renderAll();return {payload:'',infos};}
  log('FAIL','FAILED (remote: unknown command '+cmd+')');throw new Error('unknown command '+cmd);
}
async function runFastboot(cmd){
  try{
    let res;
    if(S.transport==='sim')res=await simFastboot(cmd);
    else if(S.transport==='fastboot'){
      if(typeof isFastbootWrite==='function'&&isFastbootWrite(cmd)){const r=await fastbootWrite(cmd);res={payload:(r&&r.payload)||'',infos:(r&&r.infos)||[]};}
      else {const r=await fbSend(cmd);res={payload:r.payload,infos:r.infos};}
    }
    else {log('FAIL','No fastboot transport. Connect a real device in bootloader mode, or enable Simulation.');return null;}
    if(cmd==='getvar:all'){
      const parsed={};
      res.infos.forEach(line=>{const m=line.match(/^([\w.\-]+(?::[\w.\-]+)?)\s*:\s*(.*)$/);if(m)parsed[m[1].trim()]=m[2].trim();});
      S.realInfo=parsed;
    }
    if(cmd.startsWith('getvar:')&&cmd!=='getvar:all'){
      S.realInfo[cmd.slice(7)]=res.payload;
    }
    renderAll();
    return res;
  }catch(e){log('FAIL',e.message||String(e));renderAll();return null;}
}

/* ================= flash buffer (sim + real) ================= */
async function simFlashBuffer(name,rawBuf,partition,onProgress,bootOnce){
  const buf=expandSparse(rawBuf,log);
  const size=buf.byteLength;
  if(S.transport==='sim'){
    if(S.simMode==='adb'||S.simMode==='recovery')throw new Error('Simulated device is not in fastboot mode — reboot to bootloader first.');
    if(!S.unlocked&&partition!=='__boot__'){log('FAIL',"FAILED (remote: 'flash:"+partition+"' not allowed in locked state)");throw new Error('device is locked — unlock bootloader first');}
    log('CMD','fastboot download:'+size.toString(16).padStart(8,'0')+'  [sim]');
    await sleep(200);log('INFO','DATA '+size.toString(16).padStart(8,'0'));
    const t0=Date.now();
    for(let pct=0;pct<=100;pct+=5){
      const done=size*pct/100,secs=(Date.now()-t0)/1000||0.1;
      onProgress(pct,(done/secs/1e6).toFixed(1)+' MB/s · ETA '+Math.max(0,(size-done)/(done/secs||1)).toFixed(0)+'s');
      await sleep(Math.min(160,40+size/4e6));
    }
    log('OKAY','download finished. total time: '+((Date.now()-t0)/1000).toFixed(2)+'s');
    if(bootOnce){log('CMD','fastboot boot  [sim]');await sleep(500);log('OKAY','booting image once (not flashed) — if it was a patched boot, root is live until next reboot');}
    else{
      log('CMD','fastboot flash:'+partition+'  [sim]');
      await sleep(450);
      log('INFO',"Sending '"+partition+"' ("+fmtSize(size)+')…');
      log('OKAY','flash:'+partition+' finished');
      S.partStatus[partition]='flashed '+name;
    }
    const patched=/magisk|patched|kernelsu|apatch|root/i.test(name);
    if((partition==='boot'||partition==='init_boot')&&patched){S.rooted=true;S.rootMethod=/kernelsu/i.test(name)?'KernelSU':/apatch/i.test(name)?'APatch':'Magisk';log('OKAY','patched boot detected — root will be active after reboot (sim state updated)');}
    if((partition==='boot'||partition==='init_boot')&&!patched&&S.rooted&&!bootOnce){S.rooted=false;log('WARN','stock boot flashed — root removed (sim state updated)');}
    if(partition==='vbmeta'&&S.disableVerity)log('WARN','vbmeta flashed — verity/verification flags only change if the image itself was built/flashed with --disable-verity --disable-verification. Verify flags in your vbmeta image.');
    await persistHistory((bootOnce?'boot (once)':'flash')+' '+partition+' ← '+name+' ('+fmtSize(size)+') ['+deviceCodename()+', sim]');
    renderAll();
    return;
  }
  throw new Error('Simulated transport only — real flashing goes through the backend job runner.');
}

/* ================= ADB shell (sim + real) ================= */
function shellOut(s){S.shellLines.push(s);if(S.shellLines.length>220)S.shellLines.shift();renderShell();}
async function shellExec(raw){
  const cmd=(raw||'').trim();if(!cmd)return;
  shellOut('$ '+cmd);
  if(S.transport==='adb'){
    if(!S.adbAuthorized){shellOut('error: device unauthorized. Accept the RSA prompt on the phone; this tab cannot fake output. Tap Allow, then reconnect ADB.');log('FAIL','ADB shell: real device unauthorized — not faking output.');return;}
    log('CMD','adb shell '+cmd);
    const out=await adbShellOnce(cmd,9000);
    if(out===null){shellOut('error: ADB stream failed — see console log.');return;}
    shellOut(out.trim()||'(no output)');
    log('OKAY','adb shell ok ('+out.length+' chars)');
    return;
  }
  if(S.transport==='fastboot'){shellOut('error: device is in fastboot mode, not ADB. Reboot to system first.');return;}
  if(S.transport==='none'){shellOut('error: no device. Enable Simulation or connect USB.');return;}
  if(S.simMode!=='adb'){shellOut('error: simulated device is in '+S.simMode+' mode. Use "Reboot to system" (top bar) for ADB.');return;}
  await sleep(220);
  const d=SIM_DEVICES[S.codename];
  if(cmd==='getprop ro.product.device')shellOut(S.codename);
  else if(cmd==='getprop ro.build.version.release')shellOut(d.android);
  else if(cmd==='getprop ro.build.fingerprint')shellOut(d.fp);
  else if(cmd.startsWith('getprop'))shellOut('');
  else if(cmd==='id')shellOut('uid=2000(shell) gid=2000(shell) groups=2000(shell),1004(input),1007(log),1011(adb) context=u:r:shell:s0');
  else if(cmd==='su -c id'||cmd==='su')shellOut(S.rooted?'uid=0(root) gid=0(root) groups=0(root) context=u:r:magisk:s0':'/system/bin/sh: su: inaccessible or not found');
  else if(cmd.startsWith('pm list packages')){
    shellOut('package:com.google.android.apps.photos');shellOut('package:org.mozilla.firefox');shellOut('package:com.topjohnwu.magisk');
    BLOAT.filter(b=>!S.debloated.includes(b.pkg)).slice(0,6).forEach(b=>shellOut('package:'+b.pkg));
  }
  else if(cmd.startsWith('pm uninstall')){
    const pkg=cmd.split(' ').pop()||'';
    if(S.debloated.includes(pkg))shellOut('Failure [not installed for user 0]');
    else{S.debloated.push(pkg);shellOut('Success');renderShellSection();}
  }
  else if(cmd.startsWith('pm install-existing')){
    const pkg=cmd.split(' ').pop()||'';
    S.debloated=S.debloated.filter(p=>p!==pkg);shellOut('Package '+pkg+' installed for user: 0');renderShellSection();
  }
  else if(cmd==='df -h'){shellOut('Filesystem      Size  Used Avail Use% Mounted on');shellOut('/dev/block/dm-5 110G   38G   72G  35% /data');shellOut('/dev/block/dm-2 2.9G  2.7G  180M  94% /system');}
  else if(cmd==='dumpsys battery'){shellOut('AC powered: false');shellOut('USB powered: true');shellOut('level: '+S.battery);shellOut('temperature: 291');shellOut('voltage: 4200');}
  else if(cmd==='reboot bootloader'){shellOut('rebooting to bootloader…');S.simMode='fastboot';log('SYS','sim device → fastboot mode');renderAll();}
  else if(cmd==='reboot recovery'){shellOut('rebooting to recovery…');S.simMode='recovery';renderAll();}
  else if(cmd==='reboot sideload'){shellOut('rebooting to recovery sideload…');S.simMode='recovery';S.simSideload=true;goSection('recovery');}
  else if(cmd==='reboot'){shellOut('rebooting…');}
  else if(cmd.startsWith('adb install'))shellOut('Use the Install APK picker in this section (sim) — on desktop: adb install -r file.apk');
  else shellOut('/system/bin/sh: '+cmd.split(' ')[0]+': inaccessible or not found (sim shell implements the preset commands + pm uninstall/install-existing)');
}
async function runDebloat(restore,planApproved){
  if(S.bloatSel.length===0){log('WARN','Select at least one package to '+(restore?'restore':'debloat')+'.');return;}
  if(S.transport==='adb'&&S.device){
    /* Real device: the backend runs pm uninstall/install-existing as a gated job. */
    const pkgs=[...S.bloatSel];
    ffQuick(restore?'adb.restore-package':'adb.debloat',{serial:S.device.serial,packages:pkgs},
      {title:(restore?'Restore ':'Debloat ')+pkgs.length+' package(s)'})
      .then(j=>{
        if(j&&j.status==='done'){
          if(restore)S.debloated=S.debloated.filter(p=>!pkgs.includes(p));
          else S.debloated=[...new Set([...S.debloated,...pkgs])];
          persistHistory((restore?'restore':'debloat')+' '+pkgs.length+' package(s) ['+deviceCodename()+', real]');
        }
        renderAll();
      });
    return;
  }
  if(!planApproved){
    const plan=compilePlan((restore?'Restore':'Debloat')+' '+S.bloatSel.length+' package(s)','debloat',S.bloatSel.map(p=>restore?'pm install-existing '+p:'pm uninstall --user 0 '+p).join(' → '));
    S.planReq={plan,run:async()=>{S.lastPlan=plan.title+' · '+plan.at;await runDebloat(restore,true);}};
    renderAll();return;
  }
  const snapshot={at:new Date().toISOString(),device:deviceCodename(),mode:S.transport==='sim'?'SIMULATION':'REAL',removedBefore:[...S.debloated],selected:[...S.bloatSel]};
  try{await api('records.create',{collection:'flashdroid',value:{kind:'debloat_snapshot',...snapshot}});log('OKAY','debloat snapshot saved before change');}
  catch(e){log('WARN','debloat snapshot kept in session (storage unreachable) — export snapshot JSON from Debloat Studio');}
  if(S.transport==='sim'&&S.simMode!=='adb'){S.simMode='adb';log('SYS','sim device → system/ADB mode for debloat');await sleep(300);}
  S.busy=true;renderAll();
  for(const pkg of S.bloatSel){
    await shellExec(restore?'pm install-existing '+pkg:'pm uninstall --user 0 '+pkg);
    log(restore?'OKAY':'INFO',(restore?'restored':'removed for user 0')+': '+pkg);
  }
  await persistHistory((restore?'restore':'debloat')+' '+S.bloatSel.length+' package(s) ['+deviceCodename()+']');
  S.busy=false;renderAll();
}
