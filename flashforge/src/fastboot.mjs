import {requireThat,safeName,safeSerial,parseVarLines} from './core.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('ascii');
const timeout=(p,ms)=>{let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('USB transfer deadline exceeded; reconnect required')),ms)})]).finally(()=>clearTimeout(timer));};
export class FastbootReadOnly {
 #device;#iface;#in;#out;#busy=false;#closed=false;#deadline;
 constructor(device,iface,epIn,epOut,deadline=7000){this.#device=device;this.#iface=iface;this.#in=epIn;this.#out=epOut;this.#deadline=deadline;}
 static async connect(usb=navigator.usb){
  requireThat(usb&&typeof usb.requestDevice==='function','WebUSB unavailable; use compatible Chromium with HTTPS/localhost');
  const d=await usb.requestDevice({filters:[{classCode:255,subclassCode:66,protocolCode:3}]});let claimed=null;
  try{await timeout(d.open(),5000);if(!d.configuration){requireThat(d.configurations?.length===1,'Select device configuration using official platform tools');await timeout(d.selectConfiguration(d.configurations[0].configurationValue),5000);}
   const candidates=[];for(const i of d.configuration.interfaces)for(const a of i.alternates)if(a.interfaceClass===255&&a.interfaceSubclass===66&&a.interfaceProtocol===3){const ei=a.endpoints.find(x=>x.direction==='in'&&x.type==='bulk'),eo=a.endpoints.find(x=>x.direction==='out'&&x.type==='bulk');if(ei&&eo)candidates.push({i,a,ei,eo});}
   requireThat(candidates.length===1,'Expected exactly one Fastboot interface with bulk endpoints');const {i,a,ei,eo}=candidates[0];
   await timeout(d.claimInterface(i.interfaceNumber),5000);claimed=i.interfaceNumber;if(i.alternate?.alternateSetting!==a.alternateSetting)await timeout(d.selectAlternateInterface(i.interfaceNumber,a.alternateSetting),5000);
   return new FastbootReadOnly(d,i.interfaceNumber,ei.endpointNumber,eo.endpointNumber);
  }catch(e){if(claimed!==null)await timeout(d.releaseInterface(claimed),1000).catch(()=>{});await timeout(d.close(),1000).catch(()=>{});throw e;}
 }
 get device(){return this.#device;}
 get closed(){return this.#closed;}
 async close(){if(this.#closed)return;this.#closed=true;await timeout(this.#device.releaseInterface(this.#iface),1000).catch(()=>{});await timeout(this.#device.close(),1000).catch(()=>{});}
 async getvar(name){
  requireThat(typeof name==='string'&&/^(?:all|product|serialno|unlocked|current-slot|slot-count|is-userspace|max-download-size|version-bootloader|version-baseband|battery-voltage|battery-soc-ok|(?:has-slot|partition-size|is-logical):[a-z0-9_]+)$/.test(name),'Only permitted read-only getvar commands can use direct USB');
  requireThat(!this.#busy&&!this.#closed,'USB session busy or disconnected');this.#busy=true;const end=Date.now()+this.#deadline;
  const time=()=>Math.max(1,end-Date.now());const cmd=enc.encode('getvar:'+name),infos=[];
  try{const wr=await timeout(this.#device.transferOut(this.#out,cmd),time());requireThat(wr.status==='ok'&&wr.bytesWritten===cmd.length,'USB command not fully transferred');
   for(let i=0;i<512;i++){requireThat(Date.now()<end,'Fastboot response exceeded deadline');const rd=await timeout(this.#device.transferIn(this.#in,1024),time());requireThat(rd.status==='ok'&&rd.data&&rd.data.byteLength>=4&&rd.data.byteLength<=1024,'Malformed USB response');const s=dec.decode(rd.data),status=s.slice(0,4),body=s.slice(4).replace(/\0+$/,'');
    if(status==='INFO'||status==='TEXT'){infos.push(body);continue;}
    if(status==='OKAY')return {value:body.trim(),infos};
    if(status==='FAIL'){const e=Error('Device rejected getvar: '+body.slice(0,256));e.remote=true;throw e;}
    throw Error('Unexpected Fastboot response '+status);
   }throw Error('Too many Fastboot responses');
  }catch(e){if(!e.remote)await this.close();throw e;}finally{this.#busy=false;}
 }
 async inspect(){
  const product=(await this.getvar('product')).value,serial=(await this.getvar('serialno')).value;requireThat(safeName(product)&&safeSerial(serial),'Device did not report a verified product and serial');
  if(this.#device.serialNumber)requireThat(this.#device.serialNumber===serial,'USB descriptor serial differs from Fastboot serial');
  const info={transport:'WebUSB Fastboot',product,serial};for(const [key,varName] of Object.entries({unlocked:'unlocked',currentSlot:'current-slot',mode:'is-userspace',bootloader:'version-bootloader',baseband:'version-baseband',maxDownload:'max-download-size',battery:'battery-voltage'})){try{const v=(await this.getvar(varName)).value;info[key]=v||'unknown';}catch(e){if(!e.remote)throw e;info[key]='unknown';}}
  info.mode=info.mode==='yes'?'fastbootd':info.mode==='no'?'bootloader':'unknown';return info;
 }
}
export {parseVarLines};
