<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FLASHDROID — Android Modern UI Flashing Tool</title>
<meta name="description" content="FLASHDROID — Android modern UI flashing tool. Local backend drives adb/fastboot/idevicerestore; every destructive action passes six gates, a typed confirmation and a hash-chained receipt.">
<style>
/* ============ FLASHDROID — Matrix edition (2.8) ============ */
:root{
  --bg:#050807; --panel:#0a0f0d; --panel2:#0e1512; --line:#1d2b24;
  --ink:#d7e8dd; --dim:#7d9688; --neon:#2dff8f; --cyan:#38e1ff;
  --amber:#ffb02e; --red:#ff4d5e; --violet:#b78cff;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Space Grotesk',system-ui,-apple-system,Segoe UI,sans-serif}
body{min-height:100dvh}
.mono{font-family:ui-monospace,'JetBrains Mono','Cascadia Mono',Menlo,Consolas,monospace}
::-webkit-scrollbar{width:8px;height:8px}
::-webkit-scrollbar-thumb{background:#22362c;border-radius:4px}
::-webkit-scrollbar-track{background:transparent}
a{color:var(--cyan)}
.gridbg{background-image:linear-gradient(rgba(45,255,143,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(45,255,143,.045) 1px,transparent 1px);background-size:28px 28px}
@keyframes blink{0%,100%{opacity:1}50%{opacity:.15}}
.blink{animation:blink 1.1s steps(1) infinite}
@keyframes pulsedot{0%,100%{box-shadow:0 0 0 0 rgba(45,255,143,.5)}50%{box-shadow:0 0 0 6px rgba(45,255,143,0)}}
.pulse-dot{animation:pulsedot 1.8s infinite}
input[type=checkbox]{accent-color:var(--neon);cursor:pointer}
select,input[type=text],input[type=search],textarea{outline:none;background:var(--panel2);border:1px solid var(--line);border-radius:6px;color:var(--ink);font-size:12px;padding:7px 10px}
select:focus,input[type=text]:focus,input[type=search]:focus,textarea:focus{border-color:var(--neon)}
input[type=range]{accent-color:var(--neon);width:110px}
button{font-family:inherit;cursor:pointer}
button:disabled{opacity:.4;cursor:not-allowed}

/* layout */
#app{display:flex;flex-direction:column;height:100dvh;overflow:hidden}
header.topbar{position:sticky;z-index:30;border-bottom:1px solid var(--line);background:rgba(5,8,7,.94);backdrop-filter:blur(6px);padding:10px 12px}
.toprow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.brand{display:flex;align-items:center;gap:8px;margin-right:6px}
.dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
.dot.on{background:var(--neon)}.dot.off{background:var(--red)}
.dot.pulse{animation:pulsedot 1.8s infinite}
.brand-name{font-family:ui-monospace,monospace;font-weight:800;letter-spacing:.14em;font-size:13px;white-space:nowrap}
.brand-name b{color:var(--neon)}.brand-name i{color:var(--cyan);font-style:normal}
.tagline{font-family:ui-monospace,monospace;font-size:10px;color:var(--dim)}
.tagline{display:none}
@media(min-width:1200px){.tagline{display:inline}}
.modebadge{font-family:ui-monospace,monospace;font-size:11px;font-weight:700;padding:3px 8px;border-radius:5px;border:1px solid;white-space:nowrap}
.devinfo{font-family:ui-monospace,monospace;font-size:11px;color:var(--dim);white-space:nowrap}
.spacer{margin-left:auto}
.btnrow{display:flex;flex-wrap:wrap;gap:6px}
.btn{font-family:ui-monospace,monospace;font-size:12px;padding:7px 12px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);transition:border-color .15s,color .15s,background .15s;white-space:nowrap}
.btn:hover:not(:disabled){border-color:var(--neon);color:var(--neon)}
.btn-neon{font-family:ui-monospace,monospace;font-size:12px;padding:7px 12px;border-radius:6px;border:1px solid var(--neon);background:rgba(45,255,143,.12);color:var(--neon);font-weight:700;transition:background .15s;white-space:nowrap}
.btn-neon:hover:not(:disabled){background:rgba(45,255,143,.22)}
.btn-red{font-family:ui-monospace,monospace;font-size:12px;padding:7px 12px;border-radius:1px;border:1px solid var(--red);background:rgba(255,77,94,.1);color:var(--red);font-weight:700;transition:background .15s;white-space:nowrap}
.btn-red:hover:not(:disabled){background:rgba(255,77,94,.2)}
.btn-sm{padding:4px 8px;font-size:11px}
.ic{vertical-align:-2px}
.ic-13{width:13px;height:13px}.ic-15{width:15px;height:15px}.ic-18{width:18px;height:18px}
.warnline{font-family:ui-monospace,monospace;font-size:11px;color:var(--amber);margin-top:8px;display:flex;gap:6px;align-items:flex-start}
.warnline svg{flex-shrink:0;margin-top:1px}
.stripe{flex-shrink:0;border-bottom:1px solid;padding:6px 12px;text-align:center;font-family:ui-monospace,monospace;font-size:11px;font-weight:800;letter-spacing:.22em}
.stripe.sim{border-color:var(--amber);background:repeating-linear-gradient(45deg,rgba(255,176,46,.22) 0 14px,rgba(0,0,0,.35) 14px 28px)}
.stripe.sim span{color:var(--amber);background:rgba(0,0,0,.7);padding:2px 12px;border-radius:4px}
.stripe.none{border-color:var(--red);background:rgba(255,77,94,.12)}
.stripe.none span{color:var(--red)}
.stripe.real{border-color:var(--neon);background:rgba(45,255,143,.1)}
.stripe.real span{color:var(--neon)}
.simwatermark{position:fixed;inset:0;z-index:20;pointer-events:none;display:flex;align-items:center;justify-content:center;overflow:hidden}
.simwatermark span{font-family:ui-monospace,monospace;font-weight:800;letter-spacing:.12em;font-size:min(8vw,110px);color:rgba(255,176,46,.055);transform:rotate(-24deg);user-select:none;text-align:center;max-width:100%}
.columns{flex:1;min-height:0;display:flex;flex-direction:column}
@media(min-width:768px){.columns{flex-direction:row}}
nav.sidenav{border-bottom:1px solid var(--line);background:var(--panel);display:flex;gap:4px;padding:8px;overflow-x:auto}
@media(min-width:768px){nav.sidenav{flex-direction:column;width:208px;flex-shrink:0;border-bottom:none;border-right:1px solid var(--line);overflow-y:auto}
  nav.sidenav .navbtn{white-space:nowrap}}
.navbtn{font-family:ui-monospace,monospace;font-size:12px;text-align:left;color:var(--dim);padding:9px 12px;border-radius:6px;border:1px solid transparent;background:none;display:flex;align-items:center;gap:8px;flex-shrink:0;transition:color .15s,background .15s}
.navbtn:hover{color:var(--ink)}
.navbtn.act{background:rgba(45,255,143,.12);color:var(--neon);border-color:rgba(45,255,143,.4)}
.navbtn svg{flex-shrink:0}
.navfoot{margin-top:auto;padding-top:12px;border-top:1px solid var(--line);display:none}
@media(min-width:768px){.navfoot{display:block}}
.navfoot p{font-family:ui-monospace,monospace;font-size:10px;line-height:1.5;color:var(--dim);margin:4px 4px;padding:0}
main.workspace{flex:1;min-width:0;overflow-y:auto;padding:14px}
@media(min-min-width:640px){}
@media(min-width:640px){main.workspace{padding:20px}}
h1.page{font-size:clamp(20px,4vw,30px);font-weight:700;letter-spacing:-.01em;margin:0 0 16px}
h1.page i{color:var(--neon);font-style:normal}
h2.sub{font-family:ui-monospace,monospace;font-size:12px;font-weight:700;letter-spacing:.14em;color:var(--dim);margin:0 0 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
h2.sub .badge{font-size:10px}
.panel{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:16px;margin-bottom:16px}
.panel-tight{padding:10px}
.ow{overflow-wrap:anywhere;word-break:break-word}
.mt{margin-top:12px}.mt-s{margin-top:8px}.mb{margin-bottom:12px}
.dim{color:var(--dim)}
.neon{color:var(--neon)}.cyan{color:var(--cyan)}.amber{color:var(--amber)}.red{color:var(--red)}
.small{font-size:12px}
.tiny{font-size:11px;line-height:1.55}
.micro{font-family:ui-monospace,monospace;font-size:10px;line-height:1.6}
.grid{display:grid;gap:10px}
.grid-2{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.grid-3{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.grid-4{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
@media(max-width:420px){.grid-3,.grid-4{grid-template-columns:1fr}}
.flexr{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.flexr-tight{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.gate{border:1px solid;border-radius:8px;padding:10px}
.gate.pass{border-color:rgba(45,255,143,.45);background:rgba(45,255,143,.05)}
.gate.fail{border-color:rgba(255,77,94,.55);background:rgba(255,77,94,.06)}
.gate h3{margin:0 0 6px;font-family:ui-monospace,monospace;font-size:11px;font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.gate .st{margin-left:auto}
.gate p{margin:4px 0;font-size:11px;line-height:1.5}
.gate .fix{color:var(--amber)}
.statcard .lbl{font-family:ui-monospace,monospace;font-size:10px;letter-spacing:.14em;color:var(--dim)}
.statcard .val{font-family:ui-monospace,monospace;font-weight:700;font-size:15px;margin-top:4px;display:flex;align-items:center;gap:6px}
.statcard .sub{font-size:12px;color:var(--dim);margin-top:4px}
.battbar{height:6px;border-radius:3px;background:var(--line);margin-top:8px}
.battbar>div{height:100%;border-radius:3px;background:var(--neon)}
.inforow{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid rgba(29,43,36,.6);padding:6px 0}
.inforow .k{font-family:ui-monospace,monospace;font-size:11px;color:var(--dim)}
.inforow .v{font-family:ui-monospace,monospace;font-size:11px;text-align:right;overflow-wrap:anywhere}
.kv{display:flex;justify-content:space-between;gap:10px;font-family:ui-monospace,monospace;font-size:11px;margin:3px 0}
.kv .k{color:var(--dim)}
.kv .v{text-align:right;overflow-wrap:anywhere}
table.tbl{width:100%;border-collapse:collapse;font-size:12px}
.tblwrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.tbl th{font-family:ui-monospace,monospace;font-size:10px;letter-spacing:.12em;color:var(--dim);text-align:left;border-bottom:1px solid var(--line);padding:8px 8px 8px 0}
.tbl td{border-bottom:1px solid rgba(29,43,36,.6);padding:8px 8px 8px 0;vertical-align:top}
.tbl .mono-td{font-family:ui-monospace,monospace;font-size:11px}
.tbl code{font-family:ui-monospace,monospace;color:var(--cyan);overflow-wrap:anywhere}
.progress{height:8px;border-radius:4px;background:var(--line);overflow:hidden}
.progress>div{height:100%;border-radius:4px;background:var(--neon);transition:width .25s}
.progress.lg{height:10px}
.consolebox{border:1px solid var(--line);border-radius:10px;background:#000;padding:14px}
.console-scroll{font-family:ui-monospace,monospace;font-size:11px;max-height:320px;overflow-y:auto;line-height:1.6}
.console-scroll p{margin:1px 0;overflow-wrap:anywhere}
.conlog{font-family:ui-monospace,monospace;font-size:11px;max-height:40vh;overflow-y:auto;padding:0 12px 12px;line-height:1.6}
.conlog p{margin:1px 0;overflow-wrap:anywhere}
.conlog .t{color:var(--dim)}
.lvl-INFO{color:#9fb8a9}.lvl-OKAY{color:var(--neon);font-weight:700}.lvl-FAIL{color:var(--red);font-weight:700}
.lvl-CMD{color:var(--cyan)}.lvl-WARN{color:var(--amber);font-weight:700}.lvl-SYS{color:var(--violet);font-weight:700}
.shellout{font-family:ui-monospace,monospace;font-size:12px;max-height:320px;overflow-y:auto;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6}
.shellout .cmd{color:var(--cyan)}
.shellout .root{color:var(--neon);font-weight:700}
.shellout .err{color:var(--red)}
.shellout .out{color:rgba(215,232,221,.85)}
.qitem{border:1px solid var(--line);border-radius:8px;padding:12px;margin-bottom:10px}
.qhead{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.qhead .nm{font-family:ui-monospace,monospace;font-size:12px;font-weight:700;overflow-wrap:anywhere}
.flag{font-family:ui-monospace,monospace;font-size:10px;color:var(--amber);margin:2px 0 0;overflow-wrap:anywhere}
.report{font-family:ui-monospace,monospace;font-size:10px;color:var(--cyan);margin:2px 0 0;overflow-wrap:anywhere}
.hashrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;font-size:11px}
.hashrow input{flex:1;min-width:180px;font-family:ui-monospace,monospace;font-size:11px;background:#000}
.oscard{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:14px;display:flex;flex-direction:column;gap:6px}
.oscard.sel{border-color:rgba(45,255,143,.6)}
.oscard h3{margin:0;font-size:16px;font-weight:700;display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}
.oscard .site{font-family:ui-monospace,monospace;font-size:10px;color:var(--cyan)}
.oscard .note{font-size:12px;color:var(--dim)}
.tagrow{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.tagchip{font-family:ui-monospace,monospace;font-size:10px;padding:2px 8px;border:1px solid var(--line);border-radius:4px;color:var(--dim)}
.tagchip.on{border-color:var(--neon);color:var(--neon)}
.devcard{border:1px solid var(--line);border-radius:10px;background:panel;background:var(--panel);padding:14px}
.devcard h3{margin:4px 0 8px;font-size:16px;font-weight:700}
.devcard .codename{font-family:ui-monospace,monospace;font-size:12px;color:var(--cyan)}
.devcard dl{margin:8px 0 0;font-size:12px}
.devcard dt{font-family:ui-monospace,monospace;font-size:10px;letter-spacing:.1em;color:var(--dim);margin-top:8px}
.devcard dd{margin:2px 0 0}
.bloatrow{display:flex;align-items:flex-start;gap:8px;border:1px solid var(--line);border-radius:6px;padding:8px 10px;cursor:pointer}
.bloatrow.gone{border-color:rgba(45,255,143,.4);opacity:.7}
.bloatrow .nm{font-size:13px;display:block}
.bloatrow .pkg{font-family:ui-monospace,monospace;font-size:10px;color:var(--dim);display:block;overflow-wrap:anywhere}
.bloatrow .risk{font-family:ui-monospace,monospace;font-size:10px}
pre.code{font-family:ui-monospace,monospace;font-size:11px;background:#000;border:1px solid var(--line);border-radius:8px;padding:12px;overflow-x:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
ol.steps{margin:8px 0 0;padding-left:20px;font-size:13px;line-height:1.8}
ol.steps li{margin:3px 0}
ul.dash{margin:8px 0 0;padding-left:20px;font-size:13px;line-height:1.7}
ul.dash li{margin:4px 0}
.checkrow{display:flex;align-items:flex-start;gap:10px;font-size:13px;cursor:pointer;padding:3px 0}
.checkrow input{margin-top:3px}
.checkrow.done span{color:var(--dim);text-decoration:line-through}
.modal-veil{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.85);overflow-y:auto;padding:max(16px,env(safe-area-inset-top)) 12px 24px}
.modal{max-width:672px;margin:0 auto;border-radius:12px;border:1px solid var(--cyan);background:var(--panel);padding:20px}
.modal.red{border-color:var(--red)}
.modal.gray{border-color:var(--line);max-width:480px}
.modal h2{margin:0;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.modal .x{margin-left:auto}
.modal .body{margin-top:10px}
.metaline{font-family:ui-monospace,monospace;font-size:11px;color:var(--dim);margin-top:6px;overflow-wrap:anywhere}
.planstep{border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:8px;font-size:13px}
.planstep .meta{font-family:ui-monospace,monospace;font-size:10px;color:var(--dim);margin-top:4px}
.planstep .abort{font-family:ui-monospace,monlocale;font-family:ui-monospace,monospace;font-size:10px;color:var(--amber);margin-top:2px}
.dropzone{border:1px dashed var(--line);border-radius:8px;padding:24px;text-align:center;font-family:ui-monospace,monospace;font-size:12px;color:var(--dim)}
.dropzone.on{border-color:var(--neon);background:rgba(45,255,143,.05)}
.fieldlabel{font-size:12px}
.selectbox{font-family:ui-monospace,monospace;background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:8px 10px;font-size:12px}
.code-inline{font-family:ui-monospace,monospace;background:#000;border:1px solid var(--line);border-radius:6px;padding:8px 12px;font-size:12px;color:var(--ink);overflow-wrap:anywhere}
.receipt{border:1px solid var(--line);border-radius:8px;padding:12px;font-family:ui-monospace,monospace;font-size:11px}
.receipt p{margin:2px 0;overflow-wrap:anywhere}
.history li{display:flex;flex-wrap:wrap;gap:8px;border-bottom:1px solid rgba(29,43,36,.6);padding:6px 0;font-family:ui-monospace,monospace;font-size:12px;align-items:baseline}
.history .when{color:var(--dim);flex-shrink:0}
.history .txt{overflow-wrap:anywhere;flex:1;min-width:120px}
.history .saved{flex-shrink:0}
.history .saved.ok{color:var(--neon)}.history .saved.no{color:var(--amber)}
.rlist{display:flex;flex-direction:column;gap:12px;margin:0;padding:0;list-style:none}
.rlist li{border:1px solid var(--line);border-radius:8px;padding:12px}
.rlist .rh{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;font-family:ui-monospace,monospace;font-size:11px}
.rlist .rh .who{font-weight:800}
.playbook{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:8px;padding:12px;background:none;color:inherit;transition:border-color .15s}
.playbook:hover{border-color:var(--neon)}
.playbook .t{font-weight:700;font-size:13px;display:block}
.playbook .b{font-size:12px;color:var(--dim)}
tr.slottr td{vertical-align:middle}
.protected-tag{font-family:ui-monospace,monospace;font-size:10px;color:var(--red);margin-left:6px}
.inputgrow{flex:1;min-width:160px}
.navfoot .btn{width:100%;margin-top:8px}
.codematch{font-family:ui-monospace,monospace;font-size:11px;padding:3px 8px;border:1px solid var(--line);border-radius:4px}
.codematch.ok{border-color:var(--neon);color:var(--neon)}
.codematch.no{border-color:var(--line);color:var(--dim);opacity:.6}
.brandtabs button{margin-right:4px}
.searchbox{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:8px;padding:8px 12px;background:var(--panel);flex:1;min-width:200px}
.searchbox input{border:none;background:transparent;flex:1;font-size:13px;padding:0}
.slink{color:var(--cyan);font-family:ui-monospace,monospace;font-size:11px}
.srch-hl{border-color:rgba(45,255,143,.6)!important}
kbd{font-family:ui-monospace,monospace;background:var(--panel2);border:1px solid var(--line);border-radius:4px;padding:1px 6px;font-size:10px}
.helpul{list-style:none;margin:12px 0 0;padding:0;font-family:ui-monospace,monospace;font-size:12px;display:flex;flex-direction:column;gap:10px}
.gateconsent{display:flex;flex-wrap:wrap;gap-x:18px;gap-y:8px;margin-top:12px;font-size:12px;cursor:pointer}
.gateconsent label{display:flex;gap:8px;align-items:center;cursor:pointer}
.consolebar{border-top:1px solid var(--line);background:#000;flex-shrink:0}
.consolebar>button{width:100%;display:flex;align-items:center;gap:8px;padding:8px 12px;background:none;border:none;color:var(--dim);font-family:ui-monospace,monospace;font-size:11px;letter-spacing:.14em}
.consolebar>button:hover{color:var(--neon)}
.consolebar .last{flex:1;min-width:0;text-align:left;letter-spacing:normal;text-transform:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.consolebar .arrow{margin-left:auto}
.conlog-open{max-height:150px;overflow-y:auto}
.triagebtns{display:flex;flex-wrap:wrap;gap:8px}
.triagebtns .btn,.triagebtns .btn-neon{flex-shrink:0}
.kbd-row{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--dim)}
.badge{font-family:ui-monospace,monospace;font-size:10px;font-weight:700;padding:2px 7px;border:1px solid;border-radius:4px;white-space:nowrap}
.badge.ok{border-color:var(--neon);color:var(--neon)}
.badge.warn{border-color:var(--amber);color:var(--amber)}
.badge.bad{border-color:var(--red);color:var(--red)}
.badge.info{border-color:var(--cyan);color:var(--cyan)}
.badge.dim{border-color:var(--line);color:var(--dim)}
.fpkg{font-family:ui-monospace,monospace;font-size:10px;color:var(--dim);overflow-wrap:anywhere}
.slotline{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px}
.odinslot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px}
.odinslot .slotname{font-family:ui-monospace,monospace;font-weight:800;width:92px}
.slotfit input{width:70px}
.ff-1{flex:1;min-width:0}
@media(max-width:375px){
  .btn,.btn-neon,.btn-red{padding:6px 9px;font-size:11px}
  main.workspace{padding:10px}
  .panel{padding:12px}
}
</style>
</head>
<body>
<div id="app"></div>
<script>
"use strict";
/* Flashdroid 2.6 — by CodesbyFebin
   Single-file HTML5 build. All processing (hashes, ZIP/sparse/payload parsing,
   USB transfers) happens locally in the browser; nothing is uploaded. */
