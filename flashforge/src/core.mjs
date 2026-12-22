/* FlashForge 2.0 — dependency-free, offline-first safety and image inspection primitives. */
export const VERSION='2.0.0-rc.1';
export const MAX_IMAGE=128*1024*1024;
export const MAX_MANIFEST=16*1024*1024;
export const textDecoder=new TextDecoder('utf-8',{fatal:true});
export const encoder=new TextEncoder();
export function requireThat(test,message){if(!test)throw new Error(message);}
export function hex(bytes){return Array.from(new Uint8Array(bytes.buffer??bytes,bytes.byteOffset??0,bytes.byteLength),x=>x.toString(16).padStart(2,'0')).join('');}
export async function digest(bytes){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));}
export const safeName=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(s);
export const safeSerial=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(s);
export const safePackage=s=>typeof s==='string'&&/^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+$/.test(s)&&s.length<=180;
export const WRITE_PART=/^(?:boot|init_boot|vendor_boot|recovery|dtbo|system|vendor|product|system_ext|odm)(?:_[ab])?$/;
export function checkTarget(target){requireThat(typeof target==='string'&&WRITE_PART.test(target),'Partition not allowlisted; protected, boot-chain, radio and super writes are blocked');return target;}
export function parseNumber(s){requireThat(typeof s==='string'&&/^(?:0x[0-9a-f]+|[0-9]+)$/i.test(s),'Unknown or malformed device size');const n=Number(s);requireThat(Number.isSafeInteger(n)&&n>0,'Invalid device size');return n;}
export function parseVarLines(lines){const out=Object.create(null);for(const raw of lines){const line=raw.replace(/^\(bootloader\)\s*/,'').trim();const m=line.match(/^([^\s]+?):\s+(.*)$/);if(m&&m[1]&&m[2])out[m[1]]=m[2].trim();}return out;}
export function classifyFile(name){const s=String(name).toLowerCase();if(s==='payload.bin'||s.endsWith('.payload.bin'))return 'payload';if(s.endsWith('.zip'))return 'zip';if(s.endsWith('.img'))return 'image';return 'unknown';}
export const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes,previous=0){let c=(previous^0xffffffff)>>>0;for(const b of bytes)c=(CRC_TABLE[(c^b)&255]^(c>>>8))>>>0;return (c^0xffffffff)>>>0;}
export function parseSparse(input,limit=MAX_IMAGE){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length<4||v.getUint32(0,true)!==0xed26ff3a)return {sparse:false,bytes:b};
 requireThat(b.length>=28,'Truncated sparse header');
 const major=v.getUint16(4,true), fh=v.getUint16(8,true), ch=v.getUint16(10,true), block=v.getUint32(12,true), blocks=v.getUint32(16,true), count=v.getUint32(20,true), checksum=v.getUint32(24,true);
 requireThat(major===1&&fh>=28&&fh<=b.length&&ch>=12&&ch<=4096,'Unsupported sparse format');
 requireThat(block>=4&&block%4===0&&blocks>0&&count>0&&count<=1e6,'Invalid sparse geometry');
 const size=block*blocks;requireThat(Number.isSafeInteger(size)&&size<=limit,'Sparse expansion exceeds configured budget');
 let p=fh,o=0,crc=0;const out=new Uint8Array(size);
 for(let i=0;i<count;i++){
   requireThat(p+ch<=b.length,'Truncated sparse chunk');const t=v.getUint16(p,true), n=v.getUint32(p+4,true), total=v.getUint32(p+8,true), len=n*block;
   requireThat(total>=ch&&p+total<=b.length&&Number.isSafeInteger(len)&&o+len<=size,'Sparse chunk exceeds bounds');
   const d=p+ch,payload=total-ch;
   if(t===0xcac1){requireThat(n>0&&payload===len,'Wrong RAW length');out.set(b.subarray(d,d+len),o);}
   else if(t===0xcac2){requireThat(n>0&&payload===4,'Wrong FILL length');const fill=b.subarray(d,d+4);for(let j=o;j<o+len;j+=4)out.set(fill,j);}
   else if(t===0xcac3){requireThat(n>0&&payload===0,'Wrong DONT_CARE length');}
   else if(t===0xcac4){requireThat(n===0&&payload===4,'Wrong CRC chunk length');requireThat(v.getUint32(d,true)===crc,'Sparse CRC mismatch');}
   else throw new Error('Unknown sparse chunk');
   if(len)crc=crc32(out.subarray(o,o+len),crc);o+=len;p+=total;
 }
 requireThat(p===b.length&&o===size,'Sparse output/chunk count mismatch');if(checksum)requireThat(checksum===crc,'Sparse image checksum mismatch');
 return {sparse:true,bytes:out,blockSize:block,blocks,chunkCount:count,crc32:crc};
}
async function range(blob,start,len){requireThat(Number.isSafeInteger(start)&&Number.isSafeInteger(len)&&start>=0&&len>=0&&start+len<=blob.size,'File range out of bounds');return new Uint8Array(await blob.slice(start,start+len).arrayBuffer());}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
export async function inspectZip(blob){
 requireThat(blob.size>=22,'Invalid ZIP');const n=Math.min(blob.size,65557),tail=await range(blob,blob.size-n,n),v=view(tail);let e=-1;
 for(let i=n-22;i>=0;i--){if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===n){e=i;break;}}
 requireThat(e>=0,'ZIP EOCD missing');requireThat(v.getUint16(e+4,true)===0&&v.getUint16(e+6,true)===0&&v.getUint16(e+8,true)===v.getUint16(e+10,true),'Multi-disk ZIP unsupported');
 const count=v.getUint16(e+10,true),size=v.getUint32(e+12,true),off=v.getUint32(e+16,true);
 requireThat(count!==65535&&size!==0xffffffff&&off!==0xffffffff&&count<=20000&&size<=MAX_MANIFEST&&off+size<=blob.size-n+e,'ZIP64, oversized or invalid directory');
 const dir=await range(blob,off,size),dv=view(dir);let p=0;const entries=[],seen=new Set();
 for(let i=0;i<count;i++){
  requireThat(p+46<=dir.length&&dv.getUint32(p,true)===0x02014b50,'Invalid central directory');
  const flags=dv.getUint16(p+8,true),method=dv.getUint16(p+10,true),crc=dv.getUint32(p+16,true),compressed=dv.getUint32(p+20,true),uncompressed=dv.getUint32(p+24,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),disk=dv.getUint16(p+34,true),local=dv.getUint32(p+42,true);
  requireThat(p+46+nl+xl+cl<=dir.length&&disk===0&&!(flags&1)&&[0,8].includes(method)&&compressed!==0xffffffff&&uncompressed!==0xffffffff&&local!==0xffffffff,'Unsupported ZIP entry');
  const name=textDecoder.decode(dir.subarray(p+46,p+46+nl));requireThat(name.length>0&&name.length<=1024&&!name.startsWith('/')&&!name.includes('\\')&&!name.includes('\0')&&!name.split('/').includes('..')&&!/^[A-Za-z]:/.test(name)&&!seen.has(name),'Unsafe or duplicate ZIP entry');seen.add(name);
  const h=await range(blob,local,30),hv=view(h);requireThat(hv.getUint32(0,true)===0x04034b50&&hv.getUint16(6,true)===flags&&hv.getUint16(8,true)===method,'Local ZIP header mismatch');
  const ln=hv.getUint16(26,true),lx=hv.getUint16(28,true),localName=textDecoder.decode(await range(blob,local+30,ln));requireThat(localName===name,'ZIP local filename mismatch');
  const data=local+30+ln+lx;requireThat(data+compressed<=off,'ZIP entry overlaps directory');
  if(!(flags&8))requireThat(hv.getUint32(14,true)===crc&&hv.getUint32(18,true)===compressed&&hv.getUint32(22,true)===uncompressed,'ZIP local size or CRC mismatch');
  if(method===0)requireThat(compressed===uncompressed,'Stored ZIP size mismatch');
  entries.push({name,method,crc,compressed,uncompressed,local,data});p+=46+nl+xl+cl;
 }
 requireThat(p===dir.length,'Unexpected central directory bytes');const sorted=[...entries].sort((a,b)=>a.local-b.local);for(let i=1;i<sorted.length;i++)requireThat(sorted[i-1].data+sorted[i-1].compressed<=sorted[i].local,'Overlapping ZIP entries');
 return entries;
}
export async function extractZip(blob,entry,limit=MAX_IMAGE){
 requireThat(entry.uncompressed<=limit&&entry.compressed<=limit,'ZIP extraction exceeds browser budget');
 const source=blob.slice(entry.data,entry.data+entry.compressed);
 const stream=entry.method===0?source.stream():source.stream().pipeThrough(new DecompressionStream('deflate-raw'));
 const reader=stream.getReader();let crc=0,total=0;const chunks=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;requireThat(total<=entry.uncompressed&&total<=limit,'ZIP expansion overflow');crc=crc32(value,crc);chunks.push(value);}}catch(e){await reader.cancel().catch(()=>{});throw e;}
 requireThat(total===entry.uncompressed&&crc===entry.crc,'ZIP output size or CRC mismatch');return new Blob(chunks);
}
export function protobuf(bytes){
 const a=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);let p=0;const fields=new Map();
 function varint(){let n=0n;for(let i=0;i<10;i++){requireThat(p<a.length,'Truncated protobuf varint');const b=a[p++];n|=BigInt(b&127)<<BigInt(7*i);if(!(b&128)){requireThat(n<=BigInt(Number.MAX_SAFE_INTEGER),'Unsafe protobuf integer');return Number(n);}}throw Error('Invalid protobuf varint');}
 while(p<a.length){const k=varint(),f=Math.floor(k/8),w=k%8;requireThat(f>0,'Invalid protobuf field');let value;if(w===0)value=varint();else if(w===2){const n=varint();requireThat(p+n<=a.length,'Truncated protobuf field');value=a.subarray(p,p+n);p+=n;}else if(w===1||w===5){const n=w===1?8:4;requireThat(p+n<=a.length,'Truncated fixed protobuf field');value=a.subarray(p,p+n);p+=n;}else throw Error('Unsupported protobuf wire type');
  if(!fields.has(f))fields.set(f,[]);fields.get(f).push(value);
  requireThat(fields.get(f).length<=100000,'Protobuf field count limit');
 }return fields;
}
const first=(f,k,d)=>f.get(k)?.[0]??d;
const reqBytes=(x,m)=>{requireThat(x instanceof Uint8Array,m);return x;};
const reqInt=(x,m)=>{requireThat(Number.isSafeInteger(x)&&x>=0,m);return x;};
export async function inspectPayload(blob){
 const h=await range(blob,0,24),v=view(h);requireThat(textDecoder.decode(h.subarray(0,4))==='CrAU'&&v.getBigUint64(4,false)===2n,'Only Android payload v2 is supported');
 const length=v.getBigUint64(12,false),sig=v.getUint32(20,false);requireThat(length>0n&&length<=BigInt(MAX_MANIFEST)&&sig<=MAX_MANIFEST,'Invalid payload metadata size');
 const start=24+Number(length)+sig;requireThat(start<=blob.size,'Truncated payload metadata');const f=protobuf(await range(blob,24,Number(length))),block=reqInt(first(f,3,4096),'Invalid block size');
 requireThat(block>=512&&block<=1048576&&(block&(block-1))===0,'Invalid payload block size');const parts=[],seen=new Set();
 for(const raw of f.get(13)??[]){
  const pf=protobuf(reqBytes(raw,'Invalid partition field')),name=textDecoder.decode(reqBytes(first(pf,1),'Missing partition name'));requireThat(safeName(name)&&!seen.has(name),'Invalid or duplicate partition name');seen.add(name);
  const pi=protobuf(reqBytes(first(pf,7),'Missing new_partition_info'));const size=reqInt(first(pi,1),'Missing partition size'),hash=reqBytes(first(pi,2),'Missing partition hash');requireThat(size>0&&size%block===0&&hash.length===32,'Invalid partition size/hash');
  const ops=[];for(const rawOp of pf.get(8)??[]){const op=protobuf(reqBytes(rawOp,'Invalid operation'));const type=reqInt(first(op,1),'Missing operation type'),offset=reqInt(first(op,2,0),'Invalid data offset'),length=reqInt(first(op,3,0),'Invalid data length'),hash=first(op,8,null);requireThat(start+offset+length<=blob.size&&Number.isSafeInteger(start+offset+length),'Payload operation out of bounds');
    const extents=(op.get(6)??[]).map(ex=>{const ef=protobuf(reqBytes(ex,'Invalid extent')),startBlock=reqInt(first(ef,1),'Missing start block'),blocks=reqInt(first(ef,2),'Missing extent blocks');requireThat(blocks>0&&Number.isSafeInteger(startBlock+blocks)&&(startBlock+blocks)*block<=size,'Extent outside partition');return {startBlock,blocks};});
    requireThat(extents.length>0,'Empty destination extent');ops.push({type,offset,length,hash,extents});
  }requireThat(ops.length>0,'Missing partition operations');
  parts.push({name,size,hash:hex(hash),ops,full:!pf.has(6)&&ops.every(o=>[0,1,6,8].includes(o.type)),extractable:!pf.has(6)&&ops.every(o=>[0,6].includes(o.type))});
 }
 requireThat(parts.length>0&&parts.length<=256,'No supported payload partitions');return {start,block,minor: first(f,12,0),parts};
}
export async function extractPayload(blob,meta,name,limit=MAX_IMAGE,decompress=null){
 const p=meta.parts.find(x=>x.name===name);requireThat(p&&(p.extractable||(decompress&&p.full))&&meta.minor===0,'Only full REPLACE/ZERO payload partitions can be extracted; compressed operations require a supported decoder, delta operations are inspection-only');
 requireThat(p.size<=limit,'Partition exceeds browser extraction budget');const out=new Uint8Array(p.size),extents=[];
 for(const op of p.ops){let n=0;for(const e of op.extents){extents.push([e.startBlock,e.startBlock+e.blocks]);n+=e.blocks*meta.block;}
  if([0,1,8].includes(op.type)){requireThat(op.length>0&&op.length<=limit&&op.hash instanceof Uint8Array&&op.hash.length===32,'Invalid REPLACE operation');const compressed=await range(blob,meta.start+op.offset,op.length);requireThat(await digest(compressed)===hex(op.hash),'Payload operation digest mismatch');const b=op.type===0?compressed:await decompress(op.type,compressed,n);requireThat(b instanceof Uint8Array&&b.length===n,'REPLACE output size mismatch');let pos=0;for(const e of op.extents){const len=e.blocks*meta.block;out.set(b.subarray(pos,pos+len),e.startBlock*meta.block);pos+=len;}}
  else requireThat(op.length===0,'ZERO operation must have no data');
 }
 extents.sort((a,b)=>a[0]-b[0]);let end=0;for(const e of extents){requireThat(e[0]===end,'Overlapping or incomplete extents');end=e[1];}
 requireThat(end*meta.block===p.size&&await digest(out)===p.hash,'Final payload partition hash mismatch');return new Blob([out]);
}
export function validateManifest(m,now=Date.now()){
 requireThat(m&&m.schema==='flashforge.operation.v1','Unknown manifest schema');
 requireThat(['fastboot-flash','adb-sideload'].includes(m.action),'Unsupported signed operation');
 requireThat(safeSerial(m.serial)&&safeName(m.product),'Invalid signed device identity');
 requireThat(typeof m.sha256==='string'&&/^[a-f0-9]{64}$/.test(m.sha256)&&Number.isSafeInteger(m.size)&&m.size>0&&m.size<=8*1024**3,'Invalid signed artifact identity');
 requireThat(typeof m.source==='string'&&/^https:\/\/[^\s]+$/.test(m.source)&&m.source.length<=2048,'Missing official HTTPS source');
 requireThat(typeof m.recoveryReference==='string'&&/^https:\/\/[^\s]+$/.test(m.recoveryReference)&&m.recoveryReference.length<=2048&&typeof m.rollbackAssessment==='string'&&m.rollbackAssessment.trim().length>=20&&m.rollbackAssessment.length<=2000,'Missing recovery and rollback review evidence');
 requireThat(typeof m.backupAssessment==='string'&&m.backupAssessment.trim().length>=20&&m.backupAssessment.length<=2000,'Missing independently reviewed backup assessment');
 const exp=Date.parse(m.expires);requireThat(Number.isFinite(exp)&&exp>now&&exp-now<=31*86400000,'Signed operation expired or exceeds 31-day validity');
 if(m.action==='fastboot-flash'){checkTarget(m.partition);requireThat(Number.isSafeInteger(m.expandedSize)&&m.expandedSize>0&&m.expandedSize<=8*1024**3,'Missing or invalid signed expanded size');requireThat(['bootloader','fastbootd'].includes(m.mode)&&['a','b','none'].includes(m.currentSlot)&&typeof m.bootloader==='string'&&m.bootloader.length>0&&m.bootloader.length<=128&&typeof m.baseband==='string'&&m.baseband.length>0&&m.baseband.length<=128,'Incomplete signed Fastboot device/mode constraints');}
 else requireThat(typeof m.fingerprint==='string'&&m.fingerprint.length>=8&&m.fingerprint.length<=512&&m.fingerprint.includes('/'),'Missing signed Android build fingerprint');
 return m;
}
export function verifyFastbootPolicy(m,actual){
 validateManifest(m);requireThat(m.action==='fastboot-flash'&&actual.serial===m.serial&&actual.product===m.product&&actual.mode===m.mode&&actual.currentSlot===m.currentSlot&&actual.bootloader===m.bootloader&&actual.baseband===m.baseband,'Device identity, slot, mode, or firmware differs from reviewed manifest');
 requireThat(actual.unlocked==='yes','Bootloader must explicitly report unlocked');
 const base=m.partition.replace(/_[ab]$/,'');checkTarget(base);requireThat(['yes','no'].includes(actual.hasSlot),'Unknown partition slot capability');
 requireThat(actual.hasSlot==='yes'?m.partition.endsWith('_'+m.currentSlot):!/_([ab])$/.test(m.partition),'Exact active slot target mismatch');
 requireThat(['yes','no'].includes(actual.isLogical)&&(actual.isLogical!=='yes'||actual.mode==='fastbootd'),'Unknown or incompatible logical partition mode');requireThat(m.expandedSize<=parseNumber(actual.partitionSize),'Expanded artifact exceeds partition size');requireThat(m.size<=parseNumber(actual.maxDownload),'Artifact exceeds device download limit');
 return true;
}
export function validatePartitionFormat(target,bytes){
 const base=checkTarget(target).replace(/_[ab]$/,'');const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);const v=new DataView(b.buffer,b.byteOffset,b.byteLength),ascii=new TextDecoder().decode(b.subarray(0,8));
 if(['boot','init_boot','recovery'].includes(base)) requireThat(b.length>=8&&ascii==='ANDROID!','Expected Android boot image header');
 else if(base==='vendor_boot')requireThat(b.length>=8&&ascii==='VNDRBOOT','Expected vendor boot image header');
 else if(base==='dtbo')requireThat(b.length>=4&&v.getUint32(0,false)===0xd7b7ab1e,'Expected DTBO table header');
 else requireThat((b.length>=1082&&v.getUint16(1080,true)===0xef53)||(b.length>=1028&&v.getUint32(1024,true)===0xe0f5e1e2),'Expected ext4 or EROFS filesystem header');
 return true;
}
export function evidenceRecord(operation,device,result,detail){return {schema:'flashforge.receipt.v1',operation,device:device?{product:device.product??'unknown',serialSuffix:String(device.serial??'').slice(-4),transport:device.transport??'unknown'}:null,result,detail:String(detail??'').slice(0,2048),at:new Date().toISOString()};}
