/* ================= MATRIX EDITION — theme, shell and dashboard ================= */
/* Visual layer only: same backend, same gates, same operations. The reference is
   a dark "matrix" desktop app: window frame, top bar with badges and tabs, icon
   sidebar, three-column dashboard (device / library+partitions / controls+progress
   + terminal) and a status bar. */

const MX_CSS = `
:root{
  --bg:#000; --panel:#06120b; --panel2:#081a10; --line:rgba(0,255,120,.16);
  --ink:#dfeee5; --dim:#7f9a8a; --neon:#22e06a; --cyan:#4fd1a5;
  --amber:#ffc857; --red:#ff4d5e; --violet:#b78cff;
  --mx-green:#22e06a; --mx-green-bright:#3dff88; --mx-line:rgba(0,255,120,.18);
  --mx-line-strong:rgba(0,255,120,.42); --mx-panel:#05100a; --mx-panel2:#07160e;
  --mx-dim:#7d9a8b; --mx-ink:#e2f2e8;
  --mx-mono:ui-monospace,'JetBrains Mono','Cascadia Mono',Menlo,Consolas,monospace;
}
html,body{background:#000}
body{overflow:hidden}
#rain{position:fixed;inset:0;width:100vw;height:100vh;z-index:0;opacity:.55;pointer-events:none}
.win{position:relative;z-index:1;display:flex;flex-direction:column;height:100dvh;
  background:linear-gradient(180deg,rgba(4,12,7,.96),rgba(2,8,4,.97));
  border:1px solid var(--mx-line-strong);border-radius:14px;margin:10px;
  box-shadow:0 0 0 1px rgba(0,0,0,.6),0 24px 80px rgba(0,255,120,.06),inset 0 1px 0 rgba(255,255,255,.03);
  overflow:hidden}
/* ---------- top bar ---------- */
.winbar{display:flex;align-items:center;gap:14px;padding:10px 14px;border-bottom:1px solid var(--mx-line);background:rgba(3,10,6,.85);flex-shrink:0}
.brandblock{display:flex;align-items:center;gap:9px;flex-shrink:0}
.mx-logo{width:26px;height:26px;color:var(--mx-green);filter:drop-shadow(0 0 6px rgba(34,224,106,.55))}
.wm{font-size:15px;font-weight:800;letter-spacing:.10em;color:#fff;line-height:1.05}
.wmsub{font-size:7.5px;letter-spacing:.20em;color:var(--mx-dim);text-transform:uppercase;margin-top:2px}
.pill{font-family:var(--mx-mono);font-size:8.5px;letter-spacing:.10em;padding:3px 7px;border-radius:4px;text-transform:uppercase;white-space:nowrap}
.pill.new{background:var(--mx-green);color:#03170a;font-weight:700}
.pill.ed{border:1px solid var(--mx-line-strong);color:var(--mx-green);background:rgba(34,224,106,.08)}
.toptabs{display:flex;gap:2px;margin-left:6px;flex:1;overflow:hidden}
.toptab{background:none;border:none;color:var(--mx-dim);font-size:11.5px;padding:7px 11px;border-radius:6px;white-space:nowrap;position:relative}
.toptab:hover{color:var(--mx-ink)}
.toptab.act{color:#fff}
.toptab.act:after{content:'';position:absolute;left:11px;right:11px;bottom:2px;height:2px;background:var(--mx-green);border-radius:2px;box-shadow:0 0 8px var(--mx-green)}
.topsearch{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.03);border:1px solid var(--mx-line);border-radius:7px;padding:5px 9px;color:var(--mx-dim);flex-shrink:0}
.topsearch input{background:none;border:none;color:var(--mx-ink);font-size:11px;width:190px;padding:0}
.topsearch kbd{font-family:var(--mx-mono);font-size:9px;border:1px solid var(--mx-line);border-radius:3px;padding:1px 4px;color:var(--mx-dim)}
.winbtns{display:flex;gap:6px;color:var(--mx-dim);flex-shrink:0}
.winbtns span{width:12px;height:12px;border-radius:50%;border:1px solid var(--mx-line);display:inline-block}
.winbtns span.c{background:rgba(255,77,94,.55);border-color:rgba(255,77,94,.7)}
/* ---------- body ---------- */
.winbody{display:flex;flex:1;min-height:0}
.sidenav{width:172px;flex-shrink:0;border-right:1px solid var(--mx-line);background:rgba(2,9,5,.6);display:flex;flex-direction:column;padding:10px 8px;gap:2px;overflow-y:auto}
.navbtn{display:flex;align-items:center;gap:9px;width:100%;text-align:left;background:none;border:none;color:var(--mx-dim);font-size:11.5px;padding:8px 9px;border-radius:6px;border-left:2px solid transparent}
.navbtn:hover{color:var(--mx-ink);background:rgba(34,224,106,.05)}
.navbtn.act{color:var(--mx-green);background:rgba(34,224,106,.10);border-left-color:var(--mx-green)}
.navbtn svg{flex-shrink:0}
.navfoot{margin-top:auto;padding-top:10px;border-top:1px solid var(--mx-line);display:flex;flex-direction:column;gap:7px}
.navuser{display:flex;align-items:center;gap:7px}
.navuser .av{width:22px;height:22px;border-radius:50%;background:rgba(34,224,106,.14);border:1px solid var(--mx-line-strong);display:flex;align-items:center;justify-content:center;color:var(--mx-green);font-size:10px}
.navuser b{font-size:10.5px;color:var(--mx-ink);font-weight:600;display:block}
.navuser span{font-size:8.5px;color:var(--mx-dim);letter-spacing:.06em}
.navsys{font-family:var(--mx-mono);font-size:8.5px;color:var(--mx-green);letter-spacing:.10em;display:flex;align-items:center;gap:5px}
.navver{font-family:var(--mx-mono);font-size:8.5px;color:var(--mx-dim)}
main.workspace{flex:1;min-width:0;overflow-y:auto;padding:12px;background:transparent}
main[data-section="dashboard"] h1.page{display:none}
/* ---------- cards ---------- */
.panel{background:linear-gradient(180deg,rgba(6,18,11,.92),rgba(4,13,8,.92));border:1px solid var(--mx-line);border-radius:10px;padding:12px}
.panel h2.sub{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--mx-dim);display:flex;align-items:center;gap:6px;margin:0 0 10px;font-weight:600}
.panel h2.sub svg{color:var(--mx-green)}
h1.page{font-size:17px;letter-spacing:.02em;margin:2px 0 12px;color:#fff}
h1.page i{display:none}
/* dashboard grid */
.mx-grid{display:grid;grid-template-columns:minmax(280px,.92fr) minmax(320px,1.02fr) minmax(340px,1.16fr);gap:11px;align-items:start}
.mx-col{display:flex;flex-direction:column;gap:11px;min-width:0}
.cardhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px}
.cardhead .t{display:flex;align-items:center;gap:6px;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--mx-dim);font-weight:600}
.cardhead .t svg{color:var(--mx-green)}
.badge{font-family:var(--mx-mono);font-size:8.5px;letter-spacing:.08em;padding:2px 6px;border-radius:4px;border:1px solid var(--mx-line);color:var(--mx-dim);text-transform:uppercase}
.badge.ok{color:var(--mx-green);border-color:var(--mx-line-strong);background:rgba(34,224,106,.10)}
.badge.warn{color:var(--amber);border-color:rgba(255,200,87,.35)}
.badge.bad{color:var(--red);border-color:rgba(255,77,94,.4)}
.badge.info{color:var(--cyan);border-color:rgba(79,209,165,.3)}
/* device card */
.devicewrap{display:flex;gap:12px;align-items:flex-start}
.phone{width:96px;height:180px;border-radius:14px;border:1px solid var(--mx-line-strong);background:radial-gradient(circle at 50% 30%,rgba(34,224,106,.16),rgba(2,10,5,.9) 70%);position:relative;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden}
.phone:before{content:'';position:absolute;top:6px;left:50%;transform:translateX(-50%);width:26px;height:3px;border-radius:2px;background:rgba(34,224,106,.35)}
.phone .glyph{color:var(--mx-green);opacity:.95;filter:drop-shadow(0 0 10px rgba(34,224,106,.6))}
.phone .glabel{position:absolute;bottom:12px;font-family:var(--mx-mono);font-size:7px;letter-spacing:.18em;color:var(--mx-green);opacity:.8}
.devname{font-size:17px;font-weight:700;color:#fff;line-height:1.15}
.devcodename{font-size:11px;color:var(--mx-dim);margin-top:2px}
.devconn{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--mx-green);margin-top:7px}
.kvlist{display:flex;flex-direction:column;gap:0;margin-top:11px}
.kvrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid rgba(0,255,120,.07);font-size:11px}
.kvrow:last-child{border-bottom:none}
.kvrow .k{color:var(--mx-dim)}
.kvrow .v{font-family:var(--mx-mono);color:var(--mx-ink);font-size:10.5px;text-align:right}
.kvrow .v.ok{color:var(--mx-green)}
.batt{display:inline-flex;align-items:center;gap:6px}
.battbar{width:56px;height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden}
.battbar>div{height:100%;background:var(--mx-green)}
/* buttons */
.btn,.btn-neon,.btn-red{font-family:var(--mx-mono);font-size:10.5px;letter-spacing:.04em;padding:7px 10px;border-radius:7px;border:1px solid var(--mx-line-strong);background:rgba(34,224,106,.05);color:var(--mx-ink);display:inline-flex;align-items:center;gap:6px;justify-content:center}
.btn:hover:not(:disabled){border-color:var(--mx-green);color:var(--mx-green);background:rgba(34,224,106,.10)}
.btn-neon{background:var(--mx-green);border-color:var(--mx-green);color:#03170a;font-weight:800}
.btn-neon:hover:not(:disabled){background:var(--mx-green-bright);color:#03170a}
.btn-red{border-color:rgba(255,77,94,.4);color:#ff8b96;background:rgba(255,77,94,.06)}
.btn-sm{font-size:9.5px;padding:4px 8px}
.btnrow,.flexr{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
/* safety checks */
.checkrow{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:7px;border:1px solid transparent;font-size:11px;color:var(--mx-ink)}
.checkrow:hover{background:rgba(34,224,106,.04)}
.checkrow input{display:none}
.checkrow .ci{width:17px;height:17px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:1px solid var(--mx-line-strong);color:var(--mx-green);flex-shrink:0}
.checkrow.done .ci{background:rgba(34,224,106,.16)}
.checkrow .cl{flex:1;min-width:0;padding-right:8px;overflow:hidden}
.checkrow .cl b{display:block;font-weight:600;font-size:11px}
.checkrow .cl span{display:block;font-size:9.5px;color:var(--mx-dim);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.checkrow .cs{font-family:var(--mx-mono);font-size:9px;letter-spacing:.06em;flex-shrink:0}
.checkrow .cs.ok{color:var(--mx-green)}
.checkrow .cs.bad{color:var(--red)}
.mx-foot{display:flex;align-items:center;gap:6px;margin-top:9px;padding:7px 9px;border-radius:7px;border:1px solid var(--mx-line-strong);background:rgba(34,224,106,.10);font-size:10.5px;color:var(--mx-green);font-family:var(--mx-mono)}
/* rom list */
.pills{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px}
.pilltab{background:none;border:1px solid var(--mx-line);border-radius:5px;color:var(--mx-dim);font-size:10px;padding:4px 9px;font-family:var(--mx-mono)}
.pilltab.act{background:var(--mx-green);border-color:var(--mx-green);color:#03170a;font-weight:700}
.romrow{display:flex;align-items:center;gap:9px;padding:7px 8px;border:1px solid var(--mx-line);border-radius:8px;margin-bottom:6px;background:rgba(3,10,6,.5)}
.romrow:hover{border-color:var(--mx-line-strong)}
.romico{width:24px;height:24px;border-radius:50%;border:1px solid var(--mx-line-strong);display:flex;align-items:center;justify-content:center;color:var(--mx-green);font-family:var(--mx-mono);font-size:10px;flex-shrink:0;background:rgba(34,224,106,.07)}
.rommeta{flex:1;min-width:0}
.rommeta b{display:block;font-size:11.5px;color:var(--mx-ink);font-weight:600}
.rommeta span{display:block;font-size:9.5px;color:var(--mx-dim);font-family:var(--mx-mono);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.romsize{font-family:var(--mx-mono);font-size:10px;color:var(--mx-dim);white-space:nowrap}
/* partition table */
table.mxtab{width:100%;border-collapse:collapse;font-size:10.5px}
table.mxtab th{text-align:left;font-size:8.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--mx-dim);font-weight:600;padding:5px 6px;border-bottom:1px solid var(--mx-line)}
table.mxtab td{padding:5px 6px;border-bottom:1px solid rgba(0,255,120,.06);font-family:var(--mx-mono);font-size:10px;color:var(--mx-ink)}
table.mxtab tr:hover td{background:rgba(34,224,106,.04)}
table.mxtab .st{color:var(--mx-green)}
table.mxtab .st.skip{color:var(--mx-dim)}
/* controls */
.ctrlgrid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.ctrlgrid .btn{width:100%;justify-content:flex-start}
.switch{width:34px;height:18px;border-radius:9px;background:rgba(34,224,106,.25);border:1px solid var(--mx-line-strong);position:relative;flex-shrink:0}
.switch:after{content:'';position:absolute;top:2px;right:2px;width:12px;height:12px;border-radius:50%;background:var(--mx-green);box-shadow:0 0 8px var(--mx-green)}
.switch.off{background:rgba(255,255,255,.08)}
.switch.off:after{right:auto;left:2px;background:var(--mx-dim);box-shadow:none}
/* progress */
.pgtitle{font-size:12px;color:var(--mx-ink);font-weight:600}
.pgtarget{font-size:9.5px;color:var(--mx-dim);font-family:var(--mx-mono);margin-top:2px}
.pgnum{font-size:30px;font-weight:800;color:var(--mx-green);font-family:var(--mx-mono);line-height:1;text-shadow:0 0 18px rgba(34,224,106,.35)}
.segbar{height:14px;border-radius:4px;background:rgba(255,255,255,.06);border:1px solid var(--mx-line);overflow:hidden;position:relative;margin:9px 0 7px}
.segbar>div{height:100%;background:linear-gradient(90deg,rgba(34,224,106,.65),var(--mx-green));transition:width .3s}
.segbar:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 7px,rgba(0,0,0,.55) 7px 9px);pointer-events:none}
.pgstats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}
.pgstat{border:1px solid var(--mx-line);border-radius:6px;padding:5px 6px}
.pgstat .l{font-size:8px;letter-spacing:.10em;text-transform:uppercase;color:var(--mx-dim);display:flex;align-items:center;gap:3px}
.pgstat .v{font-family:var(--mx-mono);font-size:10.5px;color:var(--mx-ink);margin-top:2px}
.mx-steps{display:flex;align-items:center;gap:3px;margin-top:9px}
.mx-step{display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;min-width:0}
.mx-step .d{width:14px;height:14px;border-radius:50%;border:1px solid var(--mx-line);display:flex;align-items:center;justify-content:center;color:var(--mx-dim);font-size:8px}
.mx-step.done .d{background:rgba(34,224,106,.2);border-color:var(--mx-green);color:var(--mx-green)}
.mx-step.act .d{border-color:var(--mx-green);color:var(--mx-green);box-shadow:0 0 0 3px rgba(34,224,106,.15)}
.mx-step .l{font-size:7.5px;color:var(--mx-dim);text-align:center;line-height:1.15}
.mx-step.done .l,.mx-step.act .l{color:var(--mx-green)}
/* terminal */
.term{font-family:var(--mx-mono);font-size:10px;line-height:1.5;background:rgba(1,6,3,.75);border:1px solid var(--mx-line);border-radius:8px;padding:7px;max-height:148px;overflow:auto}
.term p{margin:0;white-space:pre-wrap;word-break:break-word}
.term .t{color:#4d6b58}
.term .lvl{font-weight:700}
.term .lvl-OKAY{color:var(--mx-green)}
.term .lvl-INFO{color:#9fb8a9}
.term .lvl-CMD{color:#cfe9d8}
.term .lvl-WARN{color:var(--amber)}
.term .lvl-FAIL{color:var(--red)}
.term .lvl-SYS{color:var(--cyan)}
.live{display:inline-flex;align-items:center;gap:4px;font-family:var(--mx-mono);font-size:8.5px;color:var(--mx-green);letter-spacing:.1em}
.live i{width:5px;height:5px;border-radius:50%;background:var(--mx-green);box-shadow:0 0 6px var(--mx-green);animation:blink 1.4s infinite}
/* status bar */
.statusbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 14px;border-top:1px solid var(--mx-line);background:rgba(2,9,5,.9);font-family:var(--mx-mono);font-size:9px;color:var(--mx-dim);flex-shrink:0}
.statusbar .grp{display:flex;align-items:center;gap:7px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.statusbar .grp b{color:var(--mx-green);font-weight:600}
/* console drawer */
.consolebar{border-top:1px solid var(--mx-line);background:rgba(2,9,5,.94);flex-shrink:0}
#console-toggle{display:flex;align-items:center;gap:8px;width:100%;background:none;border:none;color:var(--mx-dim);font-family:var(--mx-mono);font-size:9px;letter-spacing:.14em;padding:6px 14px;text-align:left}
#console-toggle .last{color:var(--mx-dim);letter-spacing:0;text-transform:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.conlog{max-height:190px;overflow:auto;padding:6px 14px 10px;font-family:var(--mx-mono);font-size:10px;line-height:1.55}
.conlog p{margin:0;white-space:pre-wrap;word-break:break-word}
.conlog .t{color:#4d6b58}
/* keep the simulation marker, quietly */
.stripe{display:none}
.stripe.sim,.stripe.real{display:block;font-family:var(--mx-mono);font-size:8.5px;letter-spacing:.16em;text-align:center;padding:3px;border-bottom:1px solid var(--mx-line);background:rgba(255,200,87,.06);color:var(--amber)}
.stripe.real{background:rgba(34,224,106,.06);color:var(--mx-green)}
.simwatermark{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:0}
.simwatermark span{font-size:12vw;font-weight:800;letter-spacing:.2em;color:rgba(34,224,106,.03)}
.warnline{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--amber);margin:0;padding:2px 0}
.micro{font-size:9.5px}
.tiny{font-size:10.5px}
.dim{color:var(--mx-dim)}
.mt-s{margin-top:8px}.mt{margin-top:10px}.mb{margin-bottom:8px}
.grid{display:grid;gap:9px}.grid-2{grid-template-columns:1fr 1fr}.grid-3{grid-template-columns:repeat(3,1fr)}
.inforow{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(0,255,120,.07);padding:4px 0;font-size:10.5px}
.inforow .k{color:var(--mx-dim)}
.inforow .v{font-family:var(--mx-mono);font-size:10px;color:var(--mx-ink);text-align:right;word-break:break-word}
.statcard .lbl{font-size:8.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--mx-dim);margin:0}
.statcard .val{font-size:16px;margin:3px 0;color:#fff}
.statcard .sub{font-size:9.5px;color:var(--mx-dim);margin:0}
.searchbox{display:flex;align-items:center;gap:6px;border:1px solid var(--mx-line);border-radius:6px;padding:4px 8px;color:var(--mx-dim)}
.searchbox input{background:none;border:none;color:var(--mx-ink);font-size:10.5px;width:100%}
.veil{background:rgba(0,0,0,.72);backdrop-filter:blur(3px)}
#modals-slot .veil{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px}

/* ---------- gate panel (other tabs) compact ---------- */
#gates-panel{padding:11px;margin-bottom:11px}
#gates-panel h2.sub{margin:0;font-size:9.5px;letter-spacing:.16em}
#gates-panel .grid-4{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.gate{min-height:0;border:1px solid var(--mx-line);border-radius:8px;padding:9px;background:rgba(3,10,6,.5)}
.gate.pass{border-color:var(--mx-line-strong)}
.gate.fail{border-color:rgba(255,77,94,.45);background:rgba(255,77,94,.04)}
.gate h3{display:flex;align-items:center;gap:5px;font-size:9px;letter-spacing:.10em;text-transform:uppercase;color:var(--mx-dim);margin:0 0 5px;font-weight:600}
.gate h3 .st{margin-left:auto}
.gate p{font-size:10px;line-height:1.45;margin:0;color:var(--mx-ink)}
.gate .fix{color:var(--amber);margin-top:4px;font-size:9.5px}
.gateconsent{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:9px}
.gateconsent .checkrow{border:1px solid var(--mx-line);border-radius:6px;padding:4px 8px;font-size:10px;gap:6px}
.gateconsent .checkrow .ci{width:13px;height:13px}
.flexr-tight{display:flex;flex-wrap:wrap;gap:6px}
.selectbox{background:var(--mx-panel2);border:1px solid var(--mx-line);color:var(--mx-ink);border-radius:6px;padding:4px 7px;font-size:10px;font-family:var(--mx-mono)}
.micro.cyan{color:var(--cyan)}

@media(max-width:1180px){.mx-grid{grid-template-columns:1fr 1fr}.mx-col:last-child{grid-column:1/-1}}
@media(max-width:900px){.toptabs,.topsearch{display:none}.mx-grid{grid-template-columns:1fr}.sidenav{width:56px;padding:8px 4px}.navbtn span,.navfoot .navuser div,.navsys,.navver{display:none}.navbtn{justify-content:center}}
@media(max-width:520px){
  .win{margin:4px;border-radius:10px}
  .statusbar .grp.mid,.statusbar .grp:last-child{display:none}
  .navfoot{display:none}
  .winbtns{display:none}
  .pill.new{font-size:7.5px;padding:2px 5px}
  .wmsub{display:none}
  .winbar{padding:8px 10px;gap:8px}
  .mx-grid{gap:9px}
  main.workspace{padding:8px}
}
@media(prefers-reduced-motion:reduce){#rain{display:none}.live i{animation:none}}
`;

function injectMatrixTheme(){
  if(document.getElementById('matrix-theme'))return;
  const st=document.createElement('style');
  st.id='matrix-theme';
  st.textContent=MX_CSS;
  document.head.appendChild(st);
}

/* ---------------- matrix rain ---------------- */
const RAIN={raf:0,running:false,cols:[],font:14};
S.consoleOpen=false; /* the dashboard carries its own terminal card */
function startRain(){
  const cv=document.getElementById('rain');
  if(!cv||RAIN.running)return;
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const ctx=cv.getContext('2d');
  const glyphs='アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンｱｲｳｴｵ0123456789ABCDEF';
  const fit=()=>{cv.width=window.innerWidth;cv.height=window.innerHeight;const n=Math.floor(cv.width/RAIN.font);RAIN.cols=Array.from({length:n},()=>Math.random()*-40);};
  fit();
  window.addEventListener('resize',fit);
  let last=0;
  const frame=(ts)=>{
    RAIN.raf=requestAnimationFrame(frame);
    if(ts-last<55)return;              /* ~18 fps: enough for the effect, light on CPU */
    last=ts;
    ctx.fillStyle='rgba(0,0,0,.09)';
    ctx.fillRect(0,0,cv.width,cv.height);
    ctx.font=RAIN.font+'px monospace';
    for(let i=0;i<RAIN.cols.length;i++){
      const ch=glyphs[Math.floor(Math.random()*glyphs.length)];
      const y=RAIN.cols[i]*RAIN.font;
      ctx.fillStyle=Math.random()>.985?'rgba(180,255,205,.85)':'rgba(34,224,106,.42)';
      ctx.fillText(ch,i*RAIN.font,y);
      if(y>cv.height&&Math.random()>.975)RAIN.cols[i]=0;
      RAIN.cols[i]++;
    }
  };
  RAIN.running=true;
  RAIN.raf=requestAnimationFrame(frame);
}

/* ---------------- logo glyph ---------------- */
function mxLogo(size){
  return '<svg class="mx-logo" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+
    '<path d="M12 2.3 20.4 7v10L12 21.7 3.6 17V7z"/>'+
    '<path d="M13.4 6.6 8.7 13.2h2.9l-.9 4.4 4.7-6.6h-2.9z" fill="currentColor" stroke="none"/></svg>';
}

/* ---------------- shell ---------------- */
const MX_TABS=[
  ['dashboard','Dashboard'],['flash','ROM Library'],['bootloader','Fastboot'],
  ['shell','ADB'],['drivers','Tools'],['release','Settings'],
];

function renderTopbarInner(){
  const badge=modeBadge();
  const badgeCls=S.transport==='sim'?'warn':S.transport==='none'?'bad':'ok';
  let html='';
  html+='<div class="brandblock">'+mxLogo(26)+'<div><div class="wm">FLASHDROID</div><div class="wmsub">Android modern UI flashing tool</div></div>';
  html+='<span class="pill new">New version V'+esc(S.srv.version||VERSION.replace(/[^0-9.].*$/,'')||'4.1.0')+'</span>';
  html+='<span class="pill ed">Matrix edition</span></div>';
  html+='<nav class="toptabs" aria-label="Quick sections">';
  for(const [id,label] of MX_TABS)html+='<button class="toptab'+(S.section===id?' act':'')+'" data-nav="'+id+'">'+esc(label)+'</button>';
  html+='</nav>';
  html+='<label class="topsearch" title="Search sections and commands (Ctrl+K)">'+icon('search',12)+'<input type="search" id="mx-search" placeholder="Search ROMs, devices, logs..." aria-label="Search"><kbd>Ctrl K</kbd></label>';
  html+='<span class="badge '+badgeCls+'" title="Connection mode">'+esc(badge)+'</span>';
  html+='<div class="winbtns" aria-hidden="true"><span class="c"></span><span></span><span></span></div>';
  return html;
}

function renderNav(){
  const nav=$id('sidenav');
  if(!nav)return;
  let html='';
  for(const n of NAV)html+='<button class="navbtn'+(S.section===n.id?' act':'')+'" data-nav="'+n.id+'">'+icon(n.icon,14)+'<span>'+esc(n.label)+'</span></button>';
  html+='<div class="navfoot">';
  html+='<div class="navuser"><span class="av">'+icon('shield',12)+'</span><div><b>Local operator</b><span>'+(S.srv.online?'Pro session':'offline')+'</span></div></div>';
  html+='<div class="navsys"><span class="dot '+(S.srv.online?'on':'off')+'" style="width:6px;height:6px"></span>'+(S.srv.online?'SYSTEM ONLINE':'BACKEND OFFLINE')+'</div>';
  html+='<div class="navver">v'+(S.srv.version||'4.1.0')+'-stable</div>';
  html+='<button class="btn btn-sm" id="nav-help" style="justify-content:center">Shortcuts (?)</button>';
  html+='</div>';
  nav.innerHTML=html;
  nav.querySelectorAll('[data-nav]').forEach(b=>{b.onclick=()=>goSection(b.dataset.nav);});
  const h=$id('nav-help');if(h)h.onclick=()=>{S.helpOpen=true;renderAll();};
}

function renderStatusBar(){
  const el=$id('mx-status');
  if(!el)return;
  const dev=S.device;
  const name=deviceCodename()||'no device';
  const transport=S.transport==='none'?'disconnected':S.transport==='sim'?(S.simMode||'sim'):S.transport;
  const serial=dev&&dev.serial?maskSerial(dev.serial):(S.transport==='sim'?maskSerial((SIM_DEVICES[S.codename]||{}).serial||''):'—');
  const job=S.job;
  const speed=job&&job.status==='running'?((job.progress||0)>0?(job.phase||'working'):'starting'):'idle';
  const clock=new Date().toLocaleTimeString('en-GB',{hour12:false});
  el.innerHTML=
    '<div class="grp"><span class="dot '+(S.transport==='none'?'off':'on')+'" style="width:6px;height:6px"></span>'+
      (S.transport==='none'?'<b>Ready</b> · no device':'<b>Ready</b> · '+esc(name)+' · '+esc(transport)+' · USB · ADB: '+esc(serial))+'</div>'+
    '<div class="grp mid">Matrix rain engine: '+(RAIN.running?'<b>ACTIVE</b>':'paused')+' · katakana.exe · 18 fps · gates '+(S.serverGates?(S.serverGates.filter(g=>g.pass).length+'/'+S.serverGates.length):'idle')+'</div>'+
    '<div class="grp">'+esc(speed)+' · '+esc(clock)+' · v'+esc(S.srv.version||'4.1.0')+'</div>';
}

function firstPaint(){
  injectMatrixTheme();
  const app=$id('app');
  app.className='';
  let html='<canvas id="rain" aria-hidden="true"></canvas>';
  html+='<div class="win">';
  html+='<header class="winbar"><div class="brandblock" id="topbar-inner" style="flex:1;gap:12px"></div></header>';
  html+='<div class="stripe sim" id="mode-stripe"></div>';
  html+='<p class="warnline" id="backend-line" style="padding:2px 14px">'+icon('warn',11)+' <span id="backend-line-text">connecting to the local backend…</span></p>';
  html+='<div id="gate-msg-slot" style="padding:0 14px"></div>';
  html+='<div class="winbody">';
  html+='<nav class="sidenav" id="sidenav" aria-label="Sections"></nav>';
  html+='<main class="workspace" id="workspace-main" data-section="'+esc(S.section)+'"></main>';
  html+='</div>';
  html+='<div class="consolebar"><button id="console-toggle" aria-label="Toggle console">'+icon('term',11)+'<span>LIVE TERMINAL</span><span class="live" style="margin-left:6px"><i></i>LIVE</span><span class="last" id="con-last"></span><span class="arrow" id="con-arrow">'+icon('chevu',12)+'</span></button><div id="conlog-open-wrap"></div></div>';
  html+='<footer class="statusbar" id="mx-status"></footer>';
  html+='<div class="simwatermark" aria-hidden="true"><span>SIMULATION</span></div>';
  html+='</div>';
  html+='<div id="modals-slot"></div>';
  app.innerHTML=html;
  renderTopbar();renderStripe();renderNav();
  const main=$id('workspace-main');
  main.innerHTML=renderGates()+renderSection(S.section);
  bindEvents();
  const ct=$id('console-toggle');
  if(ct)ct.onclick=()=>{S.consoleOpen=!S.consoleOpen;renderAll();};
  renderConsole();
  startRain();
  bindMatrixSearch();
  renderStatusBar();
}

function bindMatrixSearch(){
  const inp=$id('mx-search');
  if(!inp)return;
  inp.oninput=()=>{S.mxQuery=inp.value;};
  inp.onkeydown=(e)=>{
    if(e.key!=='Enter')return;
    const q=(inp.value||'').toLowerCase().trim();
    if(!q)return;
    const hit=NAV.find(n=>n.label.toLowerCase().includes(q))||NAV.find(n=>n.id.includes(q));
    if(hit){goSection(hit.id);log('INFO','jumped to '+hit.label);inp.blur();}
    else log('WARN','no section matches "'+inp.value+'"');
  };
}

/* dashboard hides the global gate panel: the safety card lives in the left column */
const _renderGatesBase=renderGates;
renderGates=function(){
  if(S.section==='dashboard')return '';
  return _renderGatesBase();
};

/* re-patch renderAll for the new shell */
renderAll=function(){
  const app=$id('app');if(!app)return;
  renderTopbar();renderStripe();renderNav();
  const gm=$id('gate-msg-slot');
  if(gm)gm.innerHTML=S.gateMsg?'<p class="warnline">'+icon('warn',11)+esc(S.gateMsg)+'</p>':'';
  const bl=$id('backend-line');
  if(bl){
    const txt=S.srv.online
      ?('local backend online · v'+esc(S.srv.version)+' · build '+esc(S.srv.build||'')+' — device I/O runs on this machine, nothing is uploaded.')
      :('local backend OFFLINE — real flashing disabled. Start it with <span class="mono cyan">node server/index.js</span>; simulation still works.');
    bl.innerHTML=icon(S.srv.online?'check':'warn',11)+' <span id="backend-line-text">'+txt+'</span>';
    bl.style.color=S.srv.online?'var(--mx-dim)':'var(--amber)';
  }
  const wrap=$id('conlog-open-wrap');
  if(wrap){
    if(S.consoleOpen){
      wrap.innerHTML='<div id="conlog" class="conlog"></div>';
      const cb=$id('conlog');if(cb){cb.innerHTML=S.logs.slice(-160).map(logLine).join('');cb.scrollTop=cb.scrollHeight;}
    }else wrap.innerHTML='';
    const ar=$id('con-arrow');if(ar)ar.innerHTML=S.consoleOpen?icon('chevd',12):icon('chevu',12);
  }
  const main=$id('workspace-main');
  if(main){
    main.dataset.section=S.section;
    main.innerHTML=renderGates()+renderSection(S.section);
  }
  bindEvents();
  const ms=$id('modals-slot');
  if(ms)ms.innerHTML=renderModals();
  bindEvents();
  renderConsole();renderShell();renderStatusBar();
};

/* console: full drawer + the dashboard terminal card */
const _renderConsoleBase=renderConsole;
renderConsole=function(){
  _renderConsoleBase();
  const dt=$id('dash-term');
  if(dt){
    dt.innerHTML=S.logs.slice(-12).map(l=>'<p><span class="t">['+esc(l.t)+']</span> <span class="lvl '+lvlColor(l.level)+'">['+esc(l.level==='OKAY'?'OK':l.level)+']</span> '+esc(l.msg)+'</p>').join('');
    dt.scrollTop=dt.scrollHeight;
  }
  const cb=$id('conlog');
  if(cb){cb.scrollTop=cb.scrollHeight;}
};

/* ---------------- dashboard ---------------- */
function mxDeviceInfo(){
  const sim=SIM_DEVICES[S.codename]||{};
  const real=S.realInfo||{};
  const dev=S.device||{};
  const fp=(dev.fingerprint||real['ro.build.fingerprint']||sim.fp||'');
  const fpParts=fp?fp.split('/'):[];
  const build=fpParts[3]||(dev.securityPatch?('patch '+dev.securityPatch):'—');
  const android=dev.android||real['ro.build.version.release']||sim.android||'—';
  const serial=dev.serial||real.serialno||sim.serial||'';
  return {
    model:dev.model||S.manualModel||(S.transport==='sim'?(sim.label||S.codename):'')||'No device',
    codename:deviceCodename()||'—',
    android, build:build||'—',
    serial:serial?maskSerial(serial):'—',
    bootloader:S.unlocked?'Unlocked':'Locked',
    root:S.rooted?('Rooted ('+(S.rootMethod||'patched boot')+')'):'Not rooted',
    slot:(S.slot||'a').toUpperCase(),
    battery:Number.isFinite(S.battery)?S.battery:null,
    connection:S.transport==='sim'?('Simulation · '+(S.simMode||'fastboot')):S.transport==='none'?'Not connected':(S.transport.toUpperCase()+' · '+(dev.state||'ready')),
    connected:S.transport!=='none',
  };
}

function mxSafetyCard(){
  const gates=computeGates();
  const passed=gates.filter(g=>g.pass).length;
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('shield',12)+'SAFETY CHECKS</span><span class="badge '+(passed===gates.length?'ok':'bad')+'">'+passed+'/'+gates.length+' PASSED</span></div>';
  for(const g of gates){
    html+='<div class="checkrow'+(g.pass?' done':'')+'">';
    html+='<span class="ci">'+icon(g.pass?'check':'x',10)+'</span>';
    html+='<span class="cl"><b>'+esc(g.label.replace(/^\d+\s*·\s*/,''))+'</b><span title="'+esc(String(g.detail))+'">'+esc(String(g.detail).slice(0,72))+'</span></span>';
    html+='<span class="cs '+(g.pass?'ok':'bad')+'">'+(g.pass?'OK':'BLOCK')+'</span></div>';
  }
  if(S.serverGates&&S.serverGates.length){
    for(const g of S.serverGates){
      html+='<div class="checkrow'+(g.pass?' done':'')+'"><span class="ci">'+icon(g.pass?'check':'x',10)+'</span>';
      html+='<span class="cl"><b>'+esc(String(g.label).replace(/^\d+\s*·\s*/,''))+'</b><span title="'+esc(String(g.detail))+'">'+esc(String(g.detail).slice(0,72))+'</span></span>';
      html+='<span class="cs '+(g.pass?'ok':'bad')+'">'+(g.pass?'OK':'BLOCK')+'</span></div>';
    }
  }
  const allOk=passed===gates.length;
  html+='<div class="mx-foot">'+icon(allOk?'check':'warn',11)+(allOk?'All checks passed — ready to flash':(gates.length-passed)+' check(s) blocking — see the gates panel')+'</div>';
  html+='</div>';
  return html;
}

function mxDeviceCard(){
  const d=mxDeviceInfo();
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('phone',12)+'DEVICE STATUS</span>';
  html+='<span class="badge '+(d.connected?'ok':'bad')+'">'+(d.connected?'CONNECTED':'OFFLINE')+'</span></div>';
  html+='<div class="devicewrap"><div class="phone"><span class="glyph">'+mxLogo(38)+'</span><span class="glabel">FLASHDROID</span></div>';
  html+='<div style="min-width:0"><div class="devname">'+esc(d.model)+'</div><div class="devcodename">'+esc(d.codename)+'</div>';
  html+='<div class="devconn">'+icon(d.connected?'usb':'warn',11)+(d.connected?'USB Connected':'No USB device')+'</div></div></div>';
  html+='<div class="kvlist">';
  const rows=[
    ['Android Version',d.android],['Build Number',d.build],['Serial Number',d.serial],
    ['Bootloader',d.bootloader],['Root Status',d.root],['Slot',d.slot+' (Active)'],
  ];
  for(const [k,v] of rows)html+='<div class="kvrow"><span class="k">'+esc(k)+'</span><span class="v '+(/Unlocked|Rooted/.test(String(v))?'ok':'')+'">'+esc(String(v))+'</span></div>';
  html+='<div class="kvrow"><span class="k">Battery</span><span class="v">'+(d.battery!==null?('<span class="batt">'+d.battery+'%<span class="battbar"><div style="width:'+d.battery+'%"></div></span></span>'):'—')+'</span></div>';
  html+='<div class="kvrow"><span class="k">Connection</span><span class="v">'+esc(d.connection)+'</span></div>';
  html+='</div>';
  html+='<div class="btnrow mt-s"><button class="btn" onclick="ffScanAll()">'+icon('radio',11)+'Refresh</button>';
  html+='<button class="btn" onclick="disconnectReal()">'+icon('power',11)+'Disconnect</button></div>';
  html+='</div>';
  return html;
}

function mxRomLibrary(){
  const codename=deviceCodename();
  const matched=(ROM_MATCH[codename]||[]).map(n=>n.toLowerCase());
  const list=OSES.slice(0,6);
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('layers',12)+'ROM LIBRARY</span>';
  html+='<span class="badge">'+(OSES.length)+' catalogued</span></div>';
  html+='<div class="pills">';
  const filters=[['all','All'],['15','Android 15'],['14','Android 14'],['stable','Stable'],['updates','Updates']];
  const active=S.mxRomFilter||'all';
  for(const [id,label] of filters)html+='<button class="pilltab'+(active===id?' act':'')+'" onclick="S.mxRomFilter=\''+id+'\';renderAll()">'+esc(label)+'</button>';
  html+='</div>';
  for(const o of list){
    if(active==='15'&&o.android!=='15')continue;
    if(active==='14'&&o.android!=='14')continue;
    const fit=matched.some(m=>o.name.toLowerCase().includes(m.split(' ')[0]));
    html+='<div class="romrow"><span class="romico">'+esc(o.name.slice(0,1))+'</span>';
    html+='<div class="rommeta"><b>'+esc(o.name)+'</b><span>'+esc(o.android==='—'?'stock':('Android '+o.android))+' · '+esc(o.site)+(fit?' · fits this device':'')+'</span></div>';
    html+='<button class="btn btn-sm" onclick="S.selectedOs=\''+esc(o.name)+'\';goSection(\'flash\');log(\'INFO\',\'ROM library: '+esc(o.name)+' selected — get the build for '+esc(codename||'your device')+' from '+esc(o.site)+'\')">'+icon('dl',10)+'Get</button></div>';
  }
  html+='<p class="micro dim" style="margin:7px 0 0">Hashes and firmware are never invented here: pick a build from the official source, then paste its SHA-256 in the Signatures gate.</p>';
  html+='</div>';
  return html;
}

function mxPartitionCard(){
  const parts=['boot','init_boot','vendor_boot','system','vendor','dtbo','vbmeta','super'];
  const gv=(S.realInfo||{});
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('cpu',12)+'PARTITION LIST</span><span class="badge">'+parts.length+' partitions</span></div>';
  html+='<table class="mxtab"><thead><tr><th style="width:18px"></th><th>Partition</th><th>Size</th><th>Type</th><th>Status</th></tr></thead><tbody>';
  for(const p of parts){
    const raw=gv['partition-size:'+p];
    const size=raw?fmtSize(parseInt(raw,16)):'—';
    const type=(p==='userdata'||p==='system'||p==='vendor')?'ext4':(p==='super'?'sparse':'raw');
    const st=S.partStatus[p]?(S.partStatus[p].startsWith('flashed')?'Flashed':S.partStatus[p]):'Ready';
    html+='<tr><td><input type="checkbox" '+(S.mxPartSel&&S.mxPartSel.includes(p)?'checked':'')+' onchange="mxPartToggle(\''+p+'\')"></td>';
    html+='<td>'+esc(p)+'</td><td>'+esc(size)+'</td><td>'+esc(type)+'</td><td class="st'+(st==='Ready'?'':' ')+'">'+esc(st)+'</td></tr>';
  }
  html+='</tbody></table>';
  html+='<div class="btnrow mt-s"><button class="btn btn-sm" onclick="mxSelectAllParts()">Select all</button>';
  html+='<button class="btn-neon btn-sm" onclick="goSection(\'flash\')">Flash selected</button></div>';
  html+='</div>';
  return html;
}

function mxPartToggle(p){
  S.mxPartSel=S.mxPartSel||[];
  S.mxPartSel=S.mxPartSel.includes(p)?S.mxPartSel.filter(x=>x!==p):[...S.mxPartSel,p];
  renderAll();
}
function mxSelectAllParts(){
  const parts=['boot','init_boot','vendor_boot','system','vendor','dtbo','vbmeta','super'];
  S.mxPartSel=(S.mxPartSel||[]).length===parts.length?[]:parts;
  renderAll();
}

function mxControlsCard(){
  const busy=S.busy||(S.job&&S.job.status==='running');
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('unlock',12)+'BOOTLOADER &amp; ROOT CONTROLS</span>';
  html+='<span style="display:flex;align-items:center;gap:6px;font-family:var(--mx-mono);font-size:8.5px;color:var(--mx-dim)">'+(busy?'FLASHING…':'IDLE')+'<span class="switch'+(busy?'':' off')+'"></span></span></div>';
  html+='<div class="ctrlgrid">';
  html+='<button class="btn" onclick="mxAsk(\'unlock\')">'+icon('unlock',11)+'Unlock Bootloader</button>';
  html+='<button class="btn" onclick="mxAsk(\'lock\')">'+icon('lock',11)+'Relock Bootloader</button>';
  html+='<button class="btn" onclick="runFastboot(\'reboot-bootloader\')">'+icon('zap',11)+'Reboot to Fastboot</button>';
  html+='<button class="btn" onclick="runFastboot(\'reboot-recovery\')">'+icon('life',11)+'Reboot to Recovery</button>';
  html+='<button class="btn" onclick="goSection(\'root\')">'+icon('shield',11)+'Install Magisk <span class="badge" style="margin-left:auto">GUIDE</span></button>';
  html+='<button class="btn" onclick="goSection(\'root\')">'+icon('shield',11)+'Install KernelSU <span class="badge" style="margin-left:auto">GUIDE</span></button>';
  html+='</div>';
  html+='<button class="btn-neon" style="width:100%;margin-top:8px" onclick="goSection(\'flash\')">'+icon('zap',13)+'Flash Boot Image</button>';
  html+='<div class="ctrlgrid" style="margin-top:8px">';
  html+='<button class="btn" onclick="mxEdl()">'+icon('cpu',11)+'EDL Mode</button>';
  html+='<button class="btn" onclick="mxAdbReboot()">'+icon('power',11)+'ADB Reboot</button>';
  html+='</div></div>';
  return html;
}

function mxAsk(which){
  const sim=S.transport==='sim';
  if(sim){runFastboot(which==='unlock'?'flashing unlock':'flashing lock');return;}
  runFastboot(which==='unlock'?'flashing unlock':'flashing lock');
}
function mxEdl(){
  if(S.transport==='adb'&&S.device&&S.device.serial){ffQuick('adb.reboot',{serial:S.device.serial,mode:'edl'},{title:'Reboot to EDL'});}
  else{log('WARN','EDL needs an authorized ADB session (USB debugging). Nothing was sent.');goSection('rescue');}
}
function mxAdbReboot(){
  if(S.transport==='adb'&&S.device&&S.device.serial){ffQuick('adb.reboot',{serial:S.device.serial},{title:'ADB reboot'});}
  else{log('WARN','ADB reboot needs a device with USB debugging authorized.');}
}

function mxProgressCard(){
  const job=S.job;
  const active=job&&(job.status==='running'||job.status==='queued');
  const pct=job?Math.round(job.progress||0):0;
  const title=job?(active?('Flashing: '+String(job.title||'').replace(/^Flash\s*/i,'')):job.title||'Last job'):'No active job';
  const target=job&&job.device?((job.device.name||'')+' · '+(job.params&&job.params.partition?'partition '+job.params.partition:'')):(deviceCodename()||'—');
  const started=job&&job.startedAt?new Date(job.startedAt).getTime():0;
  const elapsed=started?Math.max(0,Math.round(((job.endedAt?new Date(job.endedAt).getTime():Date.now())-started)/1000)):0;
  const mmss=(s)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('zap',12)+'FLASH PROGRESS</span>';
  html+='<span class="badge '+(active?'ok':'')+'">'+(active?'FLASHING…':(job?String(job.status).toUpperCase():'IDLE'))+'</span></div>';
  html+='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">';
  html+='<div style="min-width:0"><div class="pgtitle">'+esc(title)+'</div><div class="pgtarget">Target: '+esc(target)+'</div></div>';
  html+='<div class="pgnum">'+pct+'%</div></div>';
  html+='<div class="segbar"><div style="width:'+pct+'%"></div></div>';
  html+='<div class="pgstats">';
  html+='<div class="pgstat"><div class="l">'+icon('zap',8)+'Speed</div><div class="v">'+(active?(job.phase||'working'):'—')+'</div></div>';
  html+='<div class="pgstat"><div class="l">'+icon('dl',8)+'Transferred</div><div class="v">'+pct+'%</div></div>';
  html+='<div class="pgstat"><div class="l">'+icon('radio',8)+'ETA</div><div class="v">'+(active?'—':'—')+'</div></div>';
  html+='<div class="pgstat"><div class="l">'+icon('scroll',8)+'Elapsed</div><div class="v">'+mmss(elapsed)+'</div></div>';
  html+='</div>';
  const steps=[['Detect device',5],['Verify package',45],['Gate check',55],['Flash',92],['Verify write',98],['Reboot',100]];
  html+='<div class="mx-steps">';
  for(const [label,at] of steps){
    const done=job&&pct>=at&&job.status==='done';
    const act=job&&pct<at&&pct>=at-45;
    html+='<div class="mx-step'+(done?' done':act?' act':'')+'"><span class="d">'+(done?icon('check',8):'')+'</span><span class="l">'+esc(label)+'</span></div>';
  }
  html+='</div>';
  html+='<div class="pgtarget" style="margin-top:8px">'+(job?('Target: '+esc(target)+' · '+esc(job.kind||'')):'Nothing running — start from the package lab or the flash queue.')+'</div>';
  html+='</div>';
  return html;
}

function mxTerminalCard(){
  let html='<div class="panel"><div class="cardhead"><span class="t">'+icon('term',12)+'LIVE TERMINAL CONSOLE</span>';
  html+='<span class="live"><i></i>LIVE</span></div>';
  html+='<div class="term" id="dash-term">'+S.logs.slice(-12).map(l=>'<p><span class="t">['+esc(l.t)+']</span> <span class="lvl '+lvlColor(l.level)+'">['+esc(l.level==='OKAY'?'OK':l.level)+']</span> '+esc(l.msg)+'</p>').join('')+'</div>';
  html+='<div class="btnrow mt-s"><button class="btn btn-sm" onclick="S.consoleOpen=true;renderAll()">'+icon('term',10)+'Open full log</button>';
  html+='<button class="btn btn-sm" onclick="ffLoadReceipts()">'+icon('check',10)+'Verify receipts</button></div></div>';
  return html;
}

/* compact backend strip: the reference keeps system state in one line, not a wall */
function serverPanel(){
  const d=S.devices||{};
  const all=allRealDevices();
  let html='<div class="panel mt-s"><div class="cardhead"><span class="t">'+icon('cpu',12)+'LOCAL BACKEND</span>';
  html+='<span style="display:flex;align-items:center;gap:7px"><span class="badge '+(S.srv.online?'ok':'bad')+'">'+(S.srv.online?'ONLINE v'+esc(S.srv.version):'OFFLINE')+'</span>';
  html+='<button class="btn btn-sm" onclick="ffScanAll()">Rescan</button></span></div>';
  if(!S.srv.online){
    html+='<p class="warnline">'+icon('warn',11)+' backend offline — run <span class="mono cyan">node server/index.js</span> and reload. Simulation still works.</p>';
  }else{
    html+='<div class="btnrow" style="gap:6px">';
    if(!all.length)html+='<span class="micro dim">No device on USB — plug in a phone (bootloader or USB debugging) or an iPhone, then Rescan.</span>';
    for(const dev of all){
      const sel=S.device&&S.device.id===dev.id;
      html+='<button class="btn btn-sm'+(sel?'-neon':'')+'" onclick="ffConnect(\''+esc(dev.id)+'\')" title="'+esc(dev.id)+'">'+
        icon(dev.platform==='ios'?'phone':dev.transport==='fastboot'?'zap':'usb',10)+
        esc(dev.codename||dev.productType||dev.model||dev.serial||dev.port||'device')+
        ' <span class="badge '+(sel?'ok':dev.state==='unauthorized'?'bad':'')+'" style="margin-left:4px">'+esc(dev.state==='unauthorized'?'UNAUTH':(dev.transport||'?'))+'</span></button>';
    }
    html+='</div>';
    const missing=(S.srv.missingTools||[]);
    if(missing.length){
      html+='<details class="mt-s"><summary class="micro dim" style="cursor:pointer">'+missing.length+' host tool(s) missing — install commands</summary><div class="tinylist micro mono dim" style="line-height:1.7;margin-top:5px">';
      for(const m of missing)html+='<p style="margin:2px 0"><b class="cyan">'+esc(m.id)+'</b> — '+esc(m.install)+'</p>';
      html+='</div></details>';
    }
  }
  html+='</div>';
  return html;
}

function secDashboard(){
  let html='<div class="mx-grid">';
  html+='<div class="mx-col">'+mxDeviceCard()+mxSafetyCard()+'</div>';
  html+='<div class="mx-col">'+mxRomLibrary()+mxPartitionCard()+'</div>';
  html+='<div class="mx-col">'+mxControlsCard()+mxProgressCard()+mxTerminalCard()+'</div>';
  html+='</div>';
  html+=serverPanel();
  return html;
}

/* ================= boot ================= */
(async function init(){
  attachKeys();
  firstPaint();
  renderAll();
  await ffHealth();
  if(S.srv.online){
    log('OKAY','backend online · v'+S.srv.version+' · build '+S.srv.build);
    const ready=S.srv.ready||{};
    log(ready.android?'OKAY':'WARN','Android toolchain (adb+fastboot): '+(ready.android?'ready':'incomplete — see Drivers & Guide'));
    log(ready.ios?'OKAY':'WARN','iOS toolchain (libimobiledevice+idevicerestore): '+(ready.ios?'ready':'incomplete — the iOS tab lists install commands'));
    await ffDevices(true);
    const n=allRealDevices().length;
    log('SYS',n+' real device(s) on USB'+(n?'':' — simulation is fully usable'));
    attachUsbListener();
  }else{
    log('FAIL','backend offline: real flashing disabled. Start it with: node server/index.js');
  }
  await loadRecords();
  renderAll();
})();
