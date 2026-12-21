/* ================= utils & parsers ================= */
const $id=(id)=>document.getElementById(id);
const esc=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function el(tag,attrs,kids){const n=document.createElement(tag);if(attrs)for(const k in attrs){if(k==='class')n.className=attrs[k];else if(k==='html')n.innerHTML=attrs[k];else if(k.startsWith('on'))n.addEventListener(k.slice(2),attrs[k]);else n.setAttribute(k,attrs[k]);}if(kids)for(const c of kids){n.append(c);}return n;}
const fmtSize=(n)=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1e3?(n/1e3).toFixed(1)+' KB':n+' B';
const now=()=>new Date().toLocaleTimeString('en-GB');
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const sum=(a)=>a.reduce((x,y)=>x+(+y||0),0);
function detectPartition(name){
  const n=name.toLowerCase();
  const order=['vbmeta_system','init_boot','vendor_boot','system_ext','vbmeta','recovery','dtbo','super','system','vendor','product','odm','modem','persist','metadata','userdata','cache','boot','abl','xbl','tz','hyp','keymaster','devcfg','qupfw','imagefv','uefisecapp'];
  for(const p of order){if(n.includes(p))return p;}
  return 'boot';
}
function copyText(text){
  const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
  document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch(e){}ta.remove();
}
async function sha256Hex(data){
  let buf=data;
  if(typeof data==='string')buf=new TextEncoder().encode(data);
  else if(data instanceof Uint8Array&&!(data instanceof ArrayBuffer)){/* keep */}
  const dig=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(dig)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const canonical=(o)=>{const keys=Object.keys(o).sort();const out={};for(const k of keys)out[k]=o[k];return JSON.stringify(out);};
const maskSerial=(s)=>s.length<=4?'••••':'••••'+s.slice(-2);
const redact=(msg)=>String(msg).replace(/(serialno[:\s]+)([A-Za-z0-9]+)/gi,'$1••••').replace(/\bSIM[A-Z0-9]{6,}\b/g,'SIM••••');
function downloadText(name,text,type){
  const blob=new Blob([text],{type:type||'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
/* ---- sparse image expansion ---- */
function expandSparse(buf,log){
  const v=new DataView(buf);
  if(buf.byteLength<28||v.getUint32(0,true)!==0xed26ff3a)return buf;
  const fileHdr=v.getUint16(8,true),chunkHdr=v.getUint16(10,true);
  const blkSz=v.getUint32(12,true),totalBlks=v.getUint32(16,true),totalChunks=v.getUint32(20,true);
  const expanded=blkSz*totalBlks;
  log('INFO','sparse image detected: '+totalChunks+' chunks, block '+blkSz+' B → expanding to '+fmtSize(expanded)+' raw');
  if(expanded>1.5e9)throw new Error('Expanded size '+fmtSize(expanded)+' exceeds safe in-browser memory (1.5 GB). Unsparse on desktop (simg2img) and flash in parts, or use fastbootd for super.');
  if(expanded>512e6)log('WARN','Large expansion ('+fmtSize(expanded)+') — keep this tab focused; memory use will spike.');
  const out=new Uint8Array(expanded);
  let pos=fileHdr,outPos=0;
  for(let i=0;i<totalChunks;i++){
    const type=v.getUint16(pos,true),chunkSz=v.getUint32(pos+4,true),totalSz=v.getUint32(pos+8,true);
    const dataPos=pos+chunkHdr,bytes=chunkSz*blkSz;
    if(type===0xcac1){out.set(new Uint8Array(buf,dataPos,bytes),outPos);outPos+=bytes;}
    else if(type===0xcac2){const fill=v.getUint32(dataPos,true);const fv=new DataView(out.buffer);for(let o=0;o<bytes;o+=4)fv.setUint32(outPos+o,fill,true);outPos+=bytes;}
    else if(type===0xcac3){outPos+=bytes;}
    else if(type===0xcac4){/* CRC chunk: no output */}
    else throw new Error('Unknown sparse chunk type 0x'+type.toString(16));
    pos+=totalSz;
  }
  log('OKAY','sparse expanded: '+fmtSize(buf.byteLength)+' → '+fmtSize(expanded));
  return out.buffer;
}
/* ---- ZIP parsing ---- */
function parseZipEntries(buf){
  const v=new DataView(buf);const len=buf.byteLength;let eocd=-1;
  for(let i=len-22;i>=Math.max(0,len-66000);i--){if(v.getUint32(i,true)===0x06054b50){eocd=i;break;}}
  if(eocd<0)return [];
  const count=v.getUint16(eocd+10,true);let pos=v.getUint32(eocd+16,true);const names=[];
  for(let n=0;n<count&&pos+46<=len;n++){
    if(v.getUint32(pos,true)!==0x02014b50)break;
    const nameLen=v.getUint16(pos+28,true),extraLen=v.getUint16(pos+30,true),commentLen=v.getUint16(pos+32,true);
    names.push(new TextDecoder().decode(new Uint8Array(buf,pos+46,nameLen)));
    pos+=46+nameLen+extraLen+commentLen;
  }
  return names;
}
async function extractZipEntry(buf,want,limit){
  limit=limit||2000000;
  const v=new DataView(buf);const len=buf.byteLength;let eocd=-1;
  for(let i=len-22;i>=Math.max(0,len-66000);i--){if(v.getUint32(i,true)===0x06054b50){eocd=i;break;}}
  if(eocd<0)return null;
  const count=v.getUint16(eocd+10,true);let pos=v.getUint32(eocd+16,true);
  for(let n=0;n<count&&pos+46<=len;n++){
    if(v.getUint32(pos,true)!==0x02014b50)break;
    const method=v.getUint16(pos+10,true),csize=v.getUint32(pos+20,true),usize=v.getUint32(pos+24,true);
    const nl=v.getUint16(pos+28,true),el=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),lho=v.getUint32(pos+42,true);
    const name=new TextDecoder().decode(new Uint8Array(buf,pos+46,nl));
    if(name===want||name.endsWith('/'+want)){
      if(usize>limit&&method!==0)return null;
      const lnl=v.getUint16(lho+26,true),lel=v.getUint16(lho+28,true),start=lho+30+lnl+lel;
      const comp=new Uint8Array(buf,start,Math.min(csize,len-start));
      if(method===0)return comp.slice(0,Math.min(usize,limit));
      try{
        const ds=new DecompressionStream('deflate-raw');
        const out=await new Response(new Blob([comp]).stream().pipeThrough(ds)).arrayBuffer();
        return new Uint8Array(out).slice(0,limit);
      }catch(e){return null;}
    }
    pos+=46+nl+el+cl;
  }
  return null;
}
function sparseInfo(buf,maxDl){
  const v=new DataView(buf);
  if(buf.byteLength<28||v.getUint32(0,true)!==0xed26ff3a)return [];
  const fileHdr=v.getUint16(8,true),chunkHdr=v.getUint16(10,true),blk=v.getUint32(12,true),totalBlks=v.getUint32(16,true),chunks=v.getUint32(20,true),crc=v.getUint32(24,true);
  const expanded=blk*totalBlks;const map=[];let pos=fileHdr,raw=0,fill=0,dont=0,crcChunks=0;
  for(let i=0;i<Math.min(chunks,10000)&&pos+chunkHdr<=buf.byteLength;i++){
    const type=v.getUint16(pos,true),sz=v.getUint32(pos+4,true),total=v.getUint32(pos+8,true);
    if(type===0xcac1)raw++;else if(type===0xcac2)fill++;else if(type===0xcac3)dont++;else if(type===0xcac4)crcChunks++;
    if(map.length<12)map.push('#'+i+' '+(type===0xcac1?'RAW':type===0xcac2?'FILL':type===0xcac3?'DONT_CARE':type===0xcac4?'CRC32':'0x'+type.toString(16))+' '+sz+' blk');
    if(total<=0)break;pos+=total;
  }
  const parts=maxDl>0?Math.ceil(expanded/maxDl):1;
  return ['sparse: block '+blk+' B · '+chunks+' chunks ('+raw+' raw, '+fill+' fill, '+dont+' dont-care, '+crcChunks+' CRC) · header CRC '+(crc?'0x'+crc.toString(16):'absent'),
    'expanded '+fmtSize(expanded)+' vs max-download-size '+(maxDl?fmtSize(maxDl):'unknown')+' → '+(parts>1?'SPLIT/RESPARSE PLAN: '+parts+' parts ≤ max-download, or flash in fastbootd':'fits single download'),
    'chunk map: '+map.join(' · ')+(chunks>12?' …':'')];
}
function payloadInfo(bytes){
  if(bytes.length<24||new TextDecoder().decode(bytes.slice(0,4))!=='CrAU')return ['payload.bin: CrAU magic NOT found — not a valid A/B payload header'];
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const version=Number(v.getBigUint64(4,false)),manifest=Number(v.getBigUint64(12,false)),sig=v.getUint32(20,false);
  return ['payload.bin CrAU header: version '+version+' · manifest '+fmtSize(manifest)+' · metadata signature '+sig+' B',
    'partition names live in the protobuf manifest — inventory below is from ZIP entries; extract with payload-dumper for the authoritative list'];
}
function tarInfo(buf,name){
  const out=[];const dec=new TextDecoder();let pos=0;const limit=Math.min(buf.byteLength,64e6);
  while(pos+512<=limit){
    const hdr=new Uint8Array(buf,pos,512);
    if(hdr.every(b=>b===0))break;
    const fname=dec.decode(hdr.slice(0,100)).replace(/\0.*$/,'');
    const sizeStr=dec.decode(hdr.slice(124,136)).replace(/\0.*$/,'').trim();
    const size=parseInt(sizeStr,8)||0;
    if(fname)out.push(fname+' ('+fmtSize(size)+')');
    if(out.length>=40)break;
    pos+=512+Math.ceil(size/512)*512;
  }
  if(name.toLowerCase().endsWith('.md5')&&buf.byteLength>32){
    const tail=dec.decode(new Uint8Array(buf,Math.max(0,buf.byteLength-256)));
    const m=tail.match(/[a-f0-9]{32}/i);
    out.push(m?'tar.md5 footer MD5 present: '+m[0].toLowerCase()+' — verify against Odin log / publisher':'tar.md5 footer MD5 NOT found in last 256 B — treat as unverified');
  }
  return out.length?out:['tar: no members parsed (lz4-compressed members need decompression first)'];
}
const odinBinary=(name)=>{const m=name.toUpperCase().match(/[A-Z0-9]{4,}U(\d)/)||name.toUpperCase().match(/_B(\d)_/);return m?Number(m[1]):null;};

/* ================= records adapter (localStorage) ================= */
/* v3 called a backend "actions" endpoint; this single-file build persists to
   localStorage instead — same record shapes, fully local. */
const STORE_KEY='flashdroid_records_v1';
function storeLoad(){
  try{return JSON.parse(localStorage.getItem(STORE_KEY)||'[]');}catch(e){return [];}
}
function storeSave(recs){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(recs));return true;}catch(e){return false;}
}
async function api(action,args){
  await sleep(30);
  const recs=storeLoad();
  if(action==='records.list'){
    const limit=(args&&args.limit)||100;
    return {records:recs.slice(-limit).reverse()};
  }
  if(action==='records.create'){
    const rec={id:'rec-'+Date.now()+'-'+Math.floor(Math.random()*1e6),at:new Date().toISOString(),...args.value};
    recs.push(rec);
    if(!storeSave(recs))throw new Error('storage full/unavailable');
    return rec;
  }
  if(action==='records.replace'){
    const idx=recs.findIndex(r=>r.id===args.id);
    if(idx<0)throw new Error('record not found');
    recs[idx]={...recs[idx],...args.value};
    if(!storeSave(recs))throw new Error('storage full/unavailable');
    return recs[idx];
  }
  throw new Error('unknown action '+action);
}
