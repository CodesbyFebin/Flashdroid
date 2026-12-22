import {openAsBlob,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {open,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectZip,extractZip,inspectPayload,extractPayload,requireThat,MAX_IMAGE,digest,hex} from '../src/core.mjs';
export async function decodeCompressed(type,bytes,expected){
 requireThat([1,8].includes(type)&&Number.isSafeInteger(expected)&&expected>0&&expected<=MAX_IMAGE,'Unsupported decoder or output size');
 const bin=type===1?'bzip2':'xz';const args=type===1?['-dc']:['--memlimit-decompress=128MiB','-dc'];
 return new Promise((resolve,reject)=>{const p=spawn(bin,args,{shell:false,stdio:['pipe','pipe','pipe'],windowsHide:true});let total=0,err='',done=false;const out=[];const timer=setTimeout(()=>fail(Error('Decoder deadline exceeded')),60000);
  function fail(e){if(done)return;done=true;clearTimeout(timer);p.kill();reject(e);}
  p.on('error',fail);p.stdin.on('error',e=>fail(e));p.stdout.on('data',b=>{total+=b.length;if(total>expected){fail(Error('Decoder output exceeds declared extent'));return;}out.push(b);});p.stderr.on('data',b=>{err=(err+b.toString()).slice(-1000);});
  p.on('close',code=>{if(done)return;done=true;clearTimeout(timer);if(code!==0||total!==expected)reject(Error(bin+' failed or length mismatch: '+err));else resolve(new Uint8Array(Buffer.concat(out)));});p.stdin.end(bytes);
 });
}
// Native path: stream a verified partition to a new sparse output file. 128 MiB per operation, 8 GiB final output.
export async function extractToFile(blob,meta,partition,output){
 const p=meta.parts.find(x=>x.name===partition);requireThat(p&&p.full&&meta.minor===0&&p.size<=8*1024**3,'Only full supported payload partitions, up to 8 GiB, can be extracted');
 const extents=[];for(const op of p.ops){for(const x of op.extents)extents.push([x.startBlock,x.startBlock+x.blocks]);}
 extents.sort((a,b)=>a[0]-b[0]);let end=0;for(const [a,b] of extents){requireThat(a===end,'Overlapping or incomplete destination extent');end=b;}
 requireThat(end*meta.block===p.size,'Payload partition coverage mismatch');
 let fd;try{fd=await open(output,'wx',0o600);}catch(e){throw Error('Cannot create new output without overwriting: '+e.message);}
 try{
  await fd.truncate(p.size);
  for(const op of p.ops){const expected=op.extents.reduce((n,x)=>n+x.blocks*meta.block,0);
   if(op.type===6){requireThat(op.length===0,'ZERO operation must have no data');continue;}
   requireThat(expected<=MAX_IMAGE&&op.length>0&&op.length<=MAX_IMAGE&&op.hash instanceof Uint8Array&&op.hash.length===32,'Operation exceeds bounded decoder limit or lacks digest');
   const data=new Uint8Array(await blob.slice(meta.start+op.offset,meta.start+op.offset+op.length).arrayBuffer());requireThat(data.length===op.length&&await digest(data)===hex(op.hash),'Payload operation digest mismatch');
   const decoded=op.type===0?data:await decodeCompressed(op.type,data,expected);requireThat(decoded.length===expected,'Operation output length mismatch');let pos=0;
   for(const x of op.extents){const n=x.blocks*meta.block;let done=0;while(done<n){const {bytesWritten}=await fd.write(decoded,pos+done,n-done,x.startBlock*meta.block+done);requireThat(bytesWritten>0,'Short output write');done+=bytesWritten;}pos+=n;}
  }
  await fd.sync();await fd.close();fd=null;const h=createHash('sha256');for await(const b of createReadStream(output))h.update(b);const sha256=h.digest('hex');requireThat(sha256===p.hash,'Final payload partition hash mismatch');return {partition,bytes:p.size,sha256,output};
 }catch(e){if(fd)await fd.close().catch(()=>{});await rm(output,{force:true}).catch(()=>{});throw e;}
}
export async function extractLocal(input,partition,output){let blob=await openAsBlob(input);if(input.toLowerCase().endsWith('.zip')){const entries=await inspectZip(blob),entry=entries.find(e=>e.name==='payload.bin');requireThat(entry,'No payload.bin ZIP member');blob=entry.method===0&&entry.uncompressed>MAX_IMAGE?blob.slice(entry.data,entry.data+entry.compressed):await extractZip(blob,entry);}
 const meta=await inspectPayload(blob);if(!partition)return meta.parts.map(p=>({name:p.name,size:p.size,sha256:p.hash,full:p.full}));
 requireThat(output,'Explicit output path required');return extractToFile(blob,meta,partition,output);}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const [input,partition,output]=process.argv.slice(2);requireThat(input,'Usage: node companion/payload.mjs <payload.bin|OTA.zip> [partition output.img]');console.log(JSON.stringify(await extractLocal(input,partition,output),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
