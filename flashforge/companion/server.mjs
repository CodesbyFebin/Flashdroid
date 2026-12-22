import http from 'node:http';
import {createHash,randomBytes,timingSafeEqual,createPublicKey,verify} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,stat,open,chmod} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Platform} from './platform.mjs';
import {requireThat,validateManifest,parseSparse,validatePartitionFormat,MAX_IMAGE} from '../src/core.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const MAX_STAGE=8*1024**3;
export function verifySignedManifest(raw,signature,publicKey){
 requireThat(typeof raw==='string'&&Buffer.byteLength(raw)<=65536&&typeof signature==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(signature)&&signature.length<=128,'Malformed signed manifest');
 const sig=Buffer.from(signature,'base64');requireThat(sig.length===64&&publicKey&&publicKey.asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(raw,'utf8'),publicKey,sig),'Manifest signature invalid or untrusted');
 return validateManifest(JSON.parse(raw));
}
export function tokenMatches(expected,provided){if(typeof provided!=='string')return false;const a=Buffer.from(expected),b=Buffer.from(provided);return a.length===b.length&&timingSafeEqual(a,b);}
async function jsonBody(req,cap=128*1024){let n=0;const chunks=[];for await(const b of req){n+=b.length;requireThat(n<=cap,'Request exceeds limit');chunks.push(b);}const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));requireThat(data&&typeof data==='object'&&!Array.isArray(data),'Invalid JSON request');return data;}
function reply(res,code,data){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
const publicFiles={'/':'index.html','/index.html':'index.html','/manifest.webmanifest':'manifest.webmanifest','/icon.svg':'icon.svg','/sw.js':'sw.js'};
export async function createCompanion({port=0,platform=new Platform({}),publicDir=path.resolve(here,'../public'),trustedKey=null,allowWrites=false,stageRoot=null,token=randomBytes(32).toString('hex')}={}){
 requireThat(!allowWrites||trustedKey?.asymmetricKeyType==='ed25519','--allow-writes requires an explicitly trusted Ed25519 key');
 const tmp=await mkdtemp(path.join(stageRoot||os.tmpdir(),'flashforge-stage-'));await chmod(tmp,0o700).catch(()=>{});const staged=new Map(),finished=new Set(),reviews=new Map();let busy=false,origin='';
 const cleanup=async()=>{for(const [id,r] of reviews)if(Date.now()>r.expires)reviews.delete(id);for(const [id,f] of staged){if(Date.now()>f.expires){staged.delete(id);await rm(f.path,{force:true}).catch(()=>{});}}};
 async function consumeStage(id){const f=staged.get(id);requireThat(f&&f.expires>Date.now(),'Staged file missing or expired');return f;}
 const sweep=setInterval(()=>{if(!busy)cleanup().catch(()=>{});},60000);sweep.unref();
 const srv=http.createServer(async(req,res)=>{
  try{
   const host=req.headers.host;requireThat(host===origin.slice(7),'Unexpected Host header');
   const url=new URL(req.url,origin);requireThat(url.origin===origin,'Invalid request target');
   if(req.method==='GET'&&publicFiles[url.pathname]){
    const name=publicFiles[url.pathname],bytes=await readFile(path.join(publicDir,name));const content=name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.js')?'application/javascript':name.endsWith('svg')?'image/svg+xml':'application/manifest+json';
    res.writeHead(200,{'Content-Type':content,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Cross-Origin-Opener-Policy':'same-origin','Permissions-Policy':'usb=(self), camera=(), microphone=(), geolocation=()'});res.end(bytes);return;
   }
   if(!url.pathname.startsWith('/api/')){reply(res,404,{error:'Not found'});return;}
   if(req.method!=='POST'){reply(res,405,{error:'POST required'});return;}
   if(req.headers.origin!==origin||!tokenMatches(token,req.headers['x-flashforge-token'])||req.headers['sec-fetch-site']==='cross-site'){reply(res,403,{error:'Local origin and session token required'});return;}
   if(busy){reply(res,409,{error:'A local operation is already active'});return;}busy=true;
   try{
    await cleanup();const op=url.pathname.slice(5);
    if(op==='stage'){
      requireThat(allowWrites,'Signed write mode is disabled on this companion');requireThat(staged.size<2,'Maximum two staged files; delete old stages');
      const length=Number(req.headers['content-length']);requireThat(Number.isSafeInteger(length)&&length>0&&length<=MAX_STAGE,'Known bounded Content-Length required (max 8 GiB)');
      const id=randomBytes(16).toString('hex'),file=path.join(tmp,id+'.bin'),hash=createHash('sha256');let n=0;
      try{const capped=new Transform({transform(chunk,_,cb){n+=chunk.length;if(n>length||n>MAX_STAGE)return cb(Error('Upload exceeds declared size'));hash.update(chunk);cb(null,chunk);}});await pipeline(req,capped,createWriteStream(file,{flags:'wx',mode:0o600}));requireThat(n===length,'Upload incomplete');const f={path:file,size:n,sha256:hash.digest('hex'),expires:Date.now()+30*60*1000};staged.set(id,f);reply(res,200,{id,size:n,sha256:f.sha256,expires:f.expires});}catch(e){await rm(file,{force:true}).catch(()=>{});throw e;}return;
    }
    requireThat((req.headers['content-type']||'').startsWith('application/json'),'JSON Content-Type required');const b=await jsonBody(req);let data;
    if(op==='status'){data={version:'2.0.0-rc.1',tools:await platform.versions(),writeMode:allowWrites,backupEnabled:!!platform.backupDir,trustFingerprint:trustedKey?createHash('sha256').update(trustedKey.export({format:'der',type:'spki'})).digest('hex'):null};}
    else if(op==='devices')data=await platform.devices();
    else if(op==='detect-samsung')data=await platform.detectSamsung();
    else if(op==='inspect'){requireThat(['adb','fastboot'].includes(b.transport),'Unsupported transport');data=b.transport==='adb'?await platform.inspectADB(b.serial):await platform.inspectFastboot(b.serial);}
    else if(op==='packages')data=await platform.packages(b.serial);
    else if(op==='package-state')data=await platform.packageState(b.serial,b.package,b.enable,b.confirmation);
    else if(op==='backup')data=await platform.backup(b.serial,b.folder,b.confirmation);
    else if(op==='restore-backup')data=await platform.restoreBackup(b.serial,b.id,b.confirmation);
    else if(op==='discard'){const f=staged.get(b.id);if(f){staged.delete(b.id);await rm(f.path,{force:true});}data={discarded:!!f};}
    else if(op==='preflight'){
     requireThat(allowWrites,'Signed write mode disabled');const m=verifySignedManifest(b.manifest,b.signature,trustedKey),f=await consumeStage(b.id);requireThat(f.sha256===m.sha256&&f.size===m.size,'Staged artifact does not match signed digest/size');
     const manifestHash=createHash('sha256').update(b.manifest).digest('hex');requireThat(!finished.has(manifestHash),'This signed manifest has already been attempted');const live=m.action==='fastboot-flash'?await platform.checkFlash(m):await platform.checkSideload(m);
     for(const [key,r] of reviews)if(r.stage===b.id)reviews.delete(key);
     const id=randomBytes(16).toString('hex'),expires=Date.now()+120000;reviews.set(id,{stage:b.id,manifestHash,expires});data={id,expires,live,note:'Signature, staged digest and live policy matched. File format and device policy will be checked again before any write.'};
    }
    else if(op==='execute'){
     requireThat(allowWrites,'Signed write mode disabled');const m=verifySignedManifest(b.manifest,b.signature,trustedKey),f=await consumeStage(b.id);requireThat(f.sha256===m.sha256&&f.size===m.size,'Staged artifact does not match signed digest/size');
     const once=createHash('sha256').update(b.manifest).digest('hex');requireThat(!finished.has(once),'This signed manifest was already attempted; obtain a fresh review');const review=reviews.get(b.review);requireThat(review&&review.expires>Date.now()&&review.stage===b.id&&review.manifestHash===once,'Fresh matching preflight review required');
     // Treat all write attempts as single-use; even transfer failure may have partially modified the device.
     const fd=await open(f.path,'r');let prefix;try{prefix=Buffer.alloc(4096);const r=await fd.read(prefix,0,4096,0);prefix=prefix.subarray(0,r.bytesRead);}finally{await fd.close();}
     if(m.action==='fastboot-flash'){requireThat(prefix.length>=4&&!prefix.subarray(0,4).equals(Buffer.from('CrAU'))&&prefix.readUInt32LE(0)!==0x04034b50,'OTA packages cannot be flashed as raw partitions');
       if(prefix.readUInt32LE(0)===0xed26ff3a){requireThat(f.size<=MAX_IMAGE,'Large sparse images require an independently verified native workflow');const sparse=parseSparse(new Uint8Array(await readFile(f.path)));requireThat(sparse.bytes.length===m.expandedSize,'Signed expanded size differs from validated sparse output');validatePartitionFormat(m.partition,sparse.bytes);}else {requireThat(m.expandedSize===f.size,'Raw image size differs from signed expanded size');validatePartitionFormat(m.partition,prefix);} }
     else requireThat(prefix.length>=4&&prefix.readUInt32LE(0)===0x04034b50,'Sideload requires a ZIP package');
     // Rehash immediately prior to execution to rule out staged-file mutation.
     const actual=await import('node:fs').then(async fs=>{const h=createHash('sha256');for await(const chunk of fs.createReadStream(f.path))h.update(chunk);return h.digest('hex');});requireThat(actual===m.sha256&&(await stat(f.path)).size===m.size,'Staged file changed');
     reviews.delete(b.review);finished.add(once);try{data=m.action==='fastboot-flash'?await platform.flash(m,f.path,b.confirmation):await platform.sideload(m,f.path,b.confirmation);}finally{staged.delete(b.id);await rm(f.path,{force:true}).catch(()=>{});}
    }else {reply(res,404,{error:'Unknown allowlisted action'});return;}
    reply(res,200,{data});
   }finally{busy=false;}
  }catch(e){if(!res.headersSent)reply(res,400,{error:String(e.message||e).slice(0,2000)});else res.destroy();}
 });
 srv.requestTimeout=65*60*1000;srv.headersTimeout=15000;srv.maxHeadersCount=50;
 await new Promise((resolve,reject)=>{srv.once('error',reject);srv.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+srv.address().port;
 return {origin,token,server:srv,close:async()=>{clearInterval(sweep);await new Promise(resolve=>{srv.close(resolve);srv.closeAllConnections();});await rm(tmp,{recursive:true,force:true});}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),opts={};for(let i=0;i<args.length;i++){if(args[i]==='--allow-writes'){opts.allowWrites=true;continue;}requireThat(['--port','--adb','--fastboot','--heimdall','--backup-dir','--trusted-key'].includes(args[i])&&args[i+1],'Unknown or incomplete option');opts[args[i].slice(2)]=args[++i];}
 const trustedKey=opts['trusted-key']?createPublicKey(await readFile(path.resolve(opts['trusted-key']))):null;const platform=new Platform({adb:opts.adb||'adb',fastboot:opts.fastboot||'fastboot',heimdall:opts.heimdall||'heimdall',backupDir:opts['backup-dir']?path.resolve(opts['backup-dir']):null});
 const c=await createCompanion({port:opts.port?Number(opts.port):0,platform,trustedKey,allowWrites:!!opts.allowWrites});console.log('FlashForge local companion — open this URL on this computer only:\n'+c.origin+'/#session='+c.token+'\nNo remote API. Keep the session URL private. Write mode: '+(opts.allowWrites?'SIGNATURE-GATED, experimental':'DISABLED'));
 for(const s of ['SIGINT','SIGTERM'])process.on(s,async()=>{await c.close();process.exit(0);});
}
