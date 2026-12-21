/* ================= real transports: fastboot writes + flashing ================= */
/* Every fastboot command that changes the device is executed by the backend as a
   planned, gated, receipted job. Only getvar-class commands go through the raw
   read-only passthrough. */

const FB_WRITE_RULES=[
  {re:/^flashing (unlock_critical|lock_critical)$/,build:(m)=>({kind:'fastboot.unlock',params:{args:['flashing',m[1]]}})},
  {re:/^flashing unlock$/,build:()=>({kind:'fastboot.unlock',params:{args:['flashing','unlock']}})},
  {re:/^flashing lock$/,build:()=>({kind:'fastboot.lock',params:{args:['flashing','lock']}})},
  {re:/^oem unlock$/,build:()=>({kind:'fastboot.unlock',params:{args:['oem','unlock']}})},
  {re:/^oem lock$/,build:()=>({kind:'fastboot.lock',params:{args:['oem','lock']}})},
  {re:/^erase:(.+)$/,build:(m)=>({kind:'fastboot.erase',params:{partition:m[1],args:['erase',m[1]]}})},
  {re:/^format:(?:(\w+):)?(.+)$/,build:(m)=>({kind:'fastboot.format',params:{fs:m[1]||'ext4',partition:m[2],args:['format:'+(m[1]?m[1]+':':'')+m[2]]}})},
  {re:/^set_active:([ab])$/,build:(m)=>({kind:'fastboot.set-active',params:{slot:m[1],args:['--set-active='+m[1]]}})},
  {re:/^reboot(-bootloader|-fastboot|-recovery)?$/,build:(m)=>({kind:'fastboot.reboot',params:{args:[m[0]]}})},
  {re:/^continue$/,build:()=>({kind:'fastboot.reboot',params:{args:['continue']}})},
];

function isFastbootWrite(cmd){
  return FB_WRITE_RULES.some(r=>r.re.test(cmd))||/^flash:|^boot$|^download:/.test(cmd);
}

async function fastbootWrite(cmd){
  const rule=FB_WRITE_RULES.find(r=>r.re.test(cmd));
  if(!rule)throw new Error('"'+cmd+'" is not a write command this build supports from the console');
  const spec=rule.build(cmd.match(rule.re));
  const job=await ffRunOperation(spec.kind,{serial:(S.device&&S.device.serial)||'',...spec.params},{title:'fastboot '+cmd});
  if(job&&job.cancelled)return {status:'CANCELLED',payload:'',infos:[]};
  if(job&&job.status!=='done')throw new Error(job.error||'job '+job.status);
  /* reflect the new state */
  if(spec.kind==='fastboot.set-active')S.slot=spec.params.slot;
  if(spec.kind==='fastboot.unlock'){S.unlocked=true;S.rooted=false;}
  if(spec.kind==='fastboot.lock')S.unlocked=false;
  if(spec.kind==='fastboot.erase')S.partStatus[spec.params.partition]='erased';
  if(S.device)try{const d=await ffFetch('/api/devices/'+encodeURIComponent(S.device.id));S.device=d.device;S.realInfo=d.device.getvar||S.realInfo;S.slot=d.device.slot||S.slot;if(d.device.unlocked!==undefined)S.unlocked=!!d.device.unlocked;}catch(e){}
  renderAll();
  return {status:'OKAY',payload:'',infos:[]};
}

/* ================= flashing (sim + real) ================= */
async function flashBuffer(name,rawBuf,partition,onProgress,bootOnce){
  if(S.transport==='sim')return simFlashBuffer(name,rawBuf,partition,onProgress,bootOnce);
  if(!S.srv.online)throw new Error('backend offline — real flashing needs the local server (node server/index.js)');
  if(!S.device||!S.device.serial)throw new Error('no real device connected');
  const item=(S.queue||[]).find(q=>q.name===name&&q.file);
  if(!item)throw new Error('the file for '+name+' is no longer in the queue — re-add it');
  const expected=(S.expectedHash[item.id]||'').trim();
  const kind=bootOnce?'fastboot.boot':'fastboot.flash';
  const params={serial:S.device.serial,partition:partition==='__boot__'?'boot':partition};
  log('SYS',(bootOnce?'boot-once':'flash')+' '+partition+' ← '+name+' via the backend job runner');
  const job=await ffRunOperation(kind,params,{
    file:item.file,
    expectedSha256:expected||undefined,
    hashAcknowledged:!expected&&!!S.consent.hashVerified,
    title:(bootOnce?'Boot once → ':'Flash ')+partition,
    warning:bootOnce?'Nothing is written to flash; the device boots the image once.':'A wrong or interrupted write can leave the device unbootable.',
    onProgress,
  });
  if(job&&job.cancelled)throw new Error('cancelled at confirmation');
  if(!job||job.status!=='done')throw new Error((job&&job.error)||'flash job did not complete');
  if(!bootOnce)S.partStatus[partition]='flashed '+name;
  item.status='done';item.progress=100;
  await persistHistory((bootOnce?'boot (once)':'flash')+' '+partition+' ← '+name+' ('+fmtSize(item.size)+') ['+deviceCodename()+', backend]');
  renderAll();
}

/* boot lives at the end of the last part (ff_16) so every override is loaded first */
