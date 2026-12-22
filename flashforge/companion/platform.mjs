import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createBackupInventory,verifyBackupInventory} from './backup.mjs';
import path from 'node:path';
import {requireThat,safeSerial,safeName,safePackage,validateManifest,verifyFastbootPolicy} from '../src/core.mjs';
const exec=promisify(execFile);
export class Platform {
 constructor({adb='adb',fastboot='fastboot',heimdall='heimdall',runner=exec,backupDir}){this.adb=adb;this.fastboot=fastboot;this.heimdall=heimdall;this.runner=runner;this.backupDir=backupDir;this.history=new Map();this.disabled=new Set();this.backups=new Map();}
 async run(tool,args,timeout=15000){
  requireThat(['adb','fastboot','heimdall'].includes(tool)&&args.every(a=>typeof a==='string'&&a.length<=4096&&!a.includes('\0')),'Invalid platform invocation');
  try{const result=await this.runner(tool==='adb'?this.adb:tool==='fastboot'?this.fastboot:this.heimdall,args,{shell:false,timeout,maxBuffer:8*1024*1024,windowsHide:true,env:{...process.env,ADB_SERVER_SOCKET:'tcp:127.0.0.1:5037'}});return {stdout:String(result.stdout??''),stderr:String(result.stderr??'')};}catch(e){throw new Error(tool+' failed: '+String(e.stderr||e.message).slice(0,1000));}
 }
 async versions(){const result={};for(const tool of ['adb','fastboot','heimdall'])try{const r=await this.run(tool,tool==='fastboot'?['--version']:['version']);result[tool]=(r.stdout+'\n'+r.stderr).trim().slice(0,500);}catch(e){result[tool]=null;}return result;}
 async detectSamsung(){try{const r=await this.run('heimdall',['detect'],10000),out=(r.stdout+'\n'+r.stderr).trim();requireThat(/^Device detected\.?$/im.test(out),'Heimdall did not positively confirm a device');return {detected:true,identityVerified:false,note:'Heimdall reported a Download Mode device. No serial/firmware identity verified; no Odin writes supported.'};}catch(e){return {detected:null,identityVerified:false,note:'Detection unavailable or not confirmed: '+e.message};}}
 async devices(){
  const found=[];try{const {stdout}=await this.run('adb',['devices','-l']);for(const l of stdout.split(/\r?\n/)){const m=l.match(/^([a-zA-Z0-9][a-zA-Z0-9._:-]{0,127})\s+(device|unauthorized|offline|recovery|sideload|bootloader|no permissions)(?:\s|$)/);if(m)found.push({serial:m[1],transport:'adb',state:m[2]});}}catch{}
  try{const {stdout,stderr}=await this.run('fastboot',['devices','-l']);for(const l of (stdout+'\n'+stderr).split(/\r?\n/)){const m=l.match(/^([a-zA-Z0-9][a-zA-Z0-9._:-]{0,127})\s+fastboot(?:\s|$)/);if(m&&!found.some(x=>x.serial===m[1]&&x.transport==='fastboot'))found.push({serial:m[1],transport:'fastboot',state:'fastboot'});}}catch{}
  return found;
 }
 async requireDevice(serial,transport,states){requireThat(safeSerial(serial),'Invalid device serial');const all=await this.devices();const matches=all.filter(x=>x.serial===serial&&x.transport===transport);requireThat(matches.length===1&&states.includes(matches[0].state),'Expected authorized device in required mode; reconnect and inspect');return matches[0];}
 async adbRun(serial,args,timeout){requireThat(safeSerial(serial),'Invalid serial');return this.run('adb',['-s',serial,...args],timeout);}
 async adbValue(serial,args){const {stdout}=await this.adbRun(serial,['shell',...args]);return stdout.trim();}
 async inspectADB(serial){
  await this.requireDevice(serial,'adb',['device']);const product=await this.adbValue(serial,['getprop','ro.product.device']),fingerprint=await this.adbValue(serial,['getprop','ro.build.fingerprint']);requireThat(safeName(product)&&fingerprint.includes('/')&&fingerprint.length<=512,'Invalid or unknown real device identity');
  const d={transport:'adb',serial,product,fingerprint,android:await this.adbValue(serial,['getprop','ro.build.version.release']),slot:(await this.adbValue(serial,['getprop','ro.boot.slot_suffix'])).replace(/^_/,''),bootState:await this.adbValue(serial,['getprop','ro.boot.verifiedbootstate']),locked:await this.adbValue(serial,['getprop','ro.boot.flash.locked']),battery:(await this.adbValue(serial,['dumpsys','battery'])).match(/\blevel:\s*(\d+)/)?.[1]??'unknown',inspectedAt:Date.now()};
  this.history.set(serial,d);return d;
 }
 async fbVar(serial,name){const r=await this.run('fastboot',['-s',serial,'getvar',name]);const lines=(r.stderr+'\n'+r.stdout).split(/\r?\n/);const prefix=name+':';const l=lines.map(x=>x.replace(/^\(bootloader\)\s*/,'').trim()).find(x=>x.startsWith(prefix));requireThat(l,'Fastboot did not report '+name);return l.slice(prefix.length).trim();}
 async inspectFastboot(serial,target=null){
  await this.requireDevice(serial,'fastboot',['fastboot']);const product=await this.fbVar(serial,'product'),reported=await this.fbVar(serial,'serialno');requireThat(safeName(product)&&reported===serial,'Invalid or mismatched Fastboot device identity');const d={transport:'fastboot',serial,product};
  for(const [k,v] of Object.entries({unlocked:'unlocked',currentSlot:'current-slot',mode:'is-userspace',bootloader:'version-bootloader',baseband:'version-baseband',maxDownload:'max-download-size',batteryOK:'battery-soc-ok'})){try{d[k]=await this.fbVar(serial,v)||'unknown';}catch{d[k]='unknown';}}
  d.mode=d.mode==='yes'?'fastbootd':d.mode==='no'?'bootloader':'unknown';if(target){const base=target.replace(/_[ab]$/,'');d.hasSlot=await this.fbVar(serial,'has-slot:'+base);d.partitionSize=await this.fbVar(serial,'partition-size:'+target);d.isLogical=await this.fbVar(serial,'is-logical:'+base);if(d.currentSlot==='unknown'&&d.hasSlot==='no'){try{if(await this.fbVar(serial,'slot-count')==='0')d.currentSlot='none';}catch{}}}
  return d;
 }
 async packages(serial){
  await this.requireDevice(serial,'adb',['device']);
  const parse=s=>new Set(s.split(/\r?\n/).map(l=>l.trim().replace(/^package:/,'')).filter(safePackage));
  const all=parse(await this.adbValue(serial,['pm','list','packages','-3','--user','0']));const disabled=parse(await this.adbValue(serial,['pm','list','packages','-d','--user','0']));
  return [...all].sort().map(name=>({name,disabled:disabled.has(name),restoreEligible:this.disabled.has(serial+'\0'+name)}));
 }
 async packageState(serial,pkg,enable,confirmation){
  requireThat(safePackage(pkg)&&typeof enable==='boolean','Invalid package');const prior=this.history.get(serial);requireThat(prior&&Date.now()-prior.inspectedAt<15*60*1000,'Inspect an authorized device within 15 minutes');const live=await this.inspectADB(serial);requireThat(live.product===prior.product&&live.fingerprint===prior.fingerprint,'Device identity changed');requireThat(confirmation===(enable?'RESTORE ':'DISABLE ')+serial+' '+pkg,'Typed device/package consent required');const list=await this.packages(serial),p=list.find(x=>x.name===pkg);requireThat(p,'Only discovered third-party user-0 packages are eligible');const key=serial+'\0'+pkg;
  if(enable)requireThat(p.disabled&&this.disabled.has(key),'Restore is limited to a package disabled by this companion session');else requireThat(!p.disabled,'Package already disabled');
  await this.adbRun(serial,['shell','pm',enable?'enable':'disable-user','--user','0',pkg]);const after=(await this.packages(serial)).find(x=>x.name===pkg);requireThat(after&&after.disabled===!enable,'Package status could not be verified; inspect manually');
  if(enable)this.disabled.delete(key);else this.disabled.add(key);return {name:pkg,disabled:!enable,verified:true};
 }
 async backup(serial,folder,confirmation){
  requireThat(this.backupDir&&['DCIM','Pictures','Download','Documents','Movies','Music'].includes(folder),'Backup destination not enabled or folder unsupported');
  requireThat(confirmation==='BACKUP '+serial+' '+folder,'Typed device and folder consent required');const prior=this.history.get(serial);requireThat(prior&&Date.now()-prior.inspectedAt<15*60*1000,'Inspect an authorized device within 15 minutes');const live=await this.inspectADB(serial);requireThat(live.product===prior.product&&live.fingerprint===prior.fingerprint,'Device identity changed');await mkdir(this.backupDir,{recursive:true,mode:0o700});const target=await mkdtemp(path.join(this.backupDir,'flashforge-')),dataDir=path.join(target,'data');await mkdir(dataDir,{mode:0o700});await this.adbRun(serial,['pull','/sdcard/'+folder,dataDir],30*60*1000);
  const manifestPath=path.join(target,'backup-manifest.json'),summary=await createBackupInventory(dataDir,manifestPath),id=randomBytes(16).toString('hex');
  this.backups.set(id,{serial,product:live.product,folder,dataDir,manifestPath});return {id,folder,localPath:target,files:summary.files,bytes:summary.bytes,localIntegrityManifest:manifestPath,verified:false,note:'ADB pull completed and local contents hashed; source-device completeness not verified.'};
 }
 async restoreBackup(serial,id,confirmation){
  const stored=this.backups.get(id);requireThat(stored&&stored.serial===serial,'Backup is not available for this exact device and companion session');requireThat(confirmation==='RESTORE BACKUP '+serial,'Typed restore consent required');const prior=this.history.get(serial);requireThat(prior&&Date.now()-prior.inspectedAt<15*60*1000,'Inspect authorized target within 15 minutes');const live=await this.inspectADB(serial);requireThat(live.product===stored.product&&live.product===prior.product&&live.fingerprint===prior.fingerprint,'Target device identity changed');
  const summary=await verifyBackupInventory(stored.dataDir,stored.manifestPath);requireThat(summary.files>0,'Backup has no files');const remote='/sdcard/Download/FlashForge-restore-'+randomBytes(8).toString('hex');await this.adbRun(serial,['shell','mkdir',remote]);await this.adbRun(serial,['push',stored.dataDir,remote+'/'],30*60*1000);return {status:'transfer-completed',localIntegrityVerified:true,postTransferVerified:false,destination:remote,files:summary.files,note:'Copied to new directory, not original paths. Review restored files on phone.'};
 }
 async checkFlash(m){validateManifest(m);const actual=await this.inspectFastboot(m.serial,m.partition);verifyFastbootPolicy(m,actual);requireThat(actual.batteryOK==='yes','Device must explicitly report battery-soc-ok=yes; unknown or unsafe battery blocks write');return actual;}
 async flash(m,file,confirmation){
  validateManifest(m);requireThat(m.action==='fastboot-flash'&&confirmation==='WRITE '+m.serial+' '+m.partition,'Typed device/partition write consent required');
  await this.checkFlash(m);
  const r=await this.run('fastboot',['-s',m.serial,'flash',m.partition,file],30*60*1000);
  requireThat(/Writing[^\r\n]*OKAY/i.test(r.stdout+'\n'+r.stderr)&&!/FAILED|error:/i.test(r.stdout+'\n'+r.stderr),'Fastboot did not provide clear success acknowledgement');return {status:'acknowledged',postBootVerified:false,output:(r.stdout+'\n'+r.stderr).slice(-4000)};
 }
 async checkSideload(m){validateManifest(m);requireThat(m.action==='adb-sideload','Wrong operation');const last=this.history.get(m.serial);
  requireThat(last&&Date.now()-last.inspectedAt<15*60*1000&&last.product===m.product&&last.fingerprint===m.fingerprint&&/^\d+$/.test(last.battery)&&Number(last.battery)>=50,'Inspect the matching charged authorized booted device within 15 minutes, then manually enter recovery sideload');await this.requireDevice(m.serial,'adb',['sideload']);
return {transport:'adb-sideload',product:last.product,serial:m.serial,previousFingerprint:last.fingerprint,previousBattery:last.battery,note:'Recent booted inspection; recovery signature verification still required'};}
 async sideload(m,file,confirmation){
  validateManifest(m);requireThat(m.action==='adb-sideload'&&confirmation==='SIDELOAD '+m.serial,'Typed device consent required');await this.checkSideload(m);
  const r=await this.adbRun(m.serial,['sideload',file],60*60*1000);return {status:'transfer-completed',postBootVerified:false,output:(r.stdout+'\n'+r.stderr).slice(-4000),note:'Recovery must independently confirm signature/install success; verify the subsequent boot.'};
 }
}
