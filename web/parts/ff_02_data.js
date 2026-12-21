/* ================= data constants ================= */
const VERSION='4.1.0 FINAL MAX';
const VENDORS=[0x18d1,0x04e8,0x2717,0x2a70,0x05c6,0x22b8,0x0fce,0x1004,0x0bb4,0x12d1,0x22d9,0x0b05];
const SIM_DEVICES={
  shiba:{label:'Pixel 8 · shiba',android:'15',fp:'google/shiba/shiba:15/AP4A.241205.013/12621605:user/release-keys',serial:'SIM3A281FDH00X1'},
  husky:{label:'Pixel 8 Pro · husky',android:'15',fp:'google/husky/husky:15/AP4A.241205.013/12621605:user/release-keys',serial:'SIM3A281FDH00X2'},
  alioth:{label:'POCO F3 · alioth',android:'14',fp:'Xiaomi/alioth_global/alioth:14/UKQ1.231003.002/V816.0.5.0:user/release-keys',serial:'SIMALIOTH0007'},
  marble:{label:'POCO F5 · marble',android:'14',fp:'Xiaomi/marble_global/marble:14/UKQ1.231003.002/V816.0.9.0:user/release-keys',serial:'SIMMARBLE0012'},
  panther:{label:'Pixel 7 · panther',android:'14',fp:'google/panther/panther:14/AP2A.240905.003/12231197:user/release-keys',serial:'SIM2C041FDH00Y9'},
};
const KNOWN_CODENAMES=['shiba','husky','alioth','marble','panther','cheetah','raven','oriole','lynx','akita','tokay','caiman','komodo','comet','felix','vermeer','peridot','garnet','sapphire','sweet','vayu','surya','curtana','joyeuse','raphael','davinci','phoenix','beryllium','enchilada','fajita','guacamole','hotdog','instantnoodle','lemonadep','martini','salami','waffle','dodge','aston'];
const PARTITIONS=['boot','init_boot','vendor_boot','recovery','dtbo','vbmeta','vbmeta_system','super','system','vendor','product','odm','system_ext','userdata','cache','metadata','modem','persist'];
const PROTECTED=['persist','modem'];
const AB_PARTS=['boot','init_boot','vendor_boot','dtbo','vbmeta','vbmeta_system','system','vendor','product','odm','system_ext'];
const CHECKS=[
  {id:'battery',label:'Battery above 50% (or plugged in)'},
  {id:'backup',label:'Full backup done — unlock/erase wipes userdata'},
  {id:'codename',label:'ROM/images match my exact device codename'},
  {id:'cable',label:'Known-good USB data cable, direct port (no hub)'},
  {id:'drivers',label:'Drivers ready (WinUSB on Windows / udev on Linux)'},
];
const OSES=[
  {name:'LineageOS',site:'lineageos.org',android:'15',bloat:1,gapps:'None (optional MindTheGapps)',root:'Magisk / KernelSU / APatch',update:'OTA + sideload',tags:['privacy','performance','gapps-free'],note:'Widest device support. Recovery sideload is the standard install path.'},
  {name:'GrapheneOS',site:'grapheneos.org',android:'15',bloat:0,gapps:'None (sandboxed Play optional)',root:'Not supported by design',update:'OTA (verified boot)',tags:['privacy','gapps-free'],note:'Pixel only. Hardened, relocks bootloader with its own verified-boot keys.'},
  {name:'CalyxOS',site:'calyxos.org',android:'15',bloat:1,gapps:'microG optional',root:'Not officially supported',update:'OTA',tags:['privacy','gapps-free'],note:'Pixel + select Motorola/Fairphone. Verified boot with relock support.'},
  {name:'/e/OS',site:'e.foundation',android:'14',bloat:1,gapps:'microG built in',root:'Magisk',update:'OTA',tags:['privacy','gapps-free'],note:'De-Googled LineageOS fork with its own cloud services (optional).'},
  {name:'iodéOS',site:'iode.tech',android:'15',bloat:1,gapps:'microG built in',root:'Magisk',update:'OTA',tags:['privacy','gapps-free'],note:'Built-in tracker/ad blocker with per-app network controls.'},
  {name:'crDroid',site:'crdroid.net',android:'15',bloat:2,gapps:'Optional (NikGapps)',root:'Magisk / KernelSU / APatch',update:'OTA + sideload',tags:['customization','performance'],note:'LineageOS base with heavy customization, still lean.'},
  {name:'Evolution X',site:'evolution-x.org',android:'15',bloat:2,gapps:'Included (Pixel-style)',root:'Magisk / KernelSU',update:'OTA + sideload',tags:['customization'],note:'Pixel look and features on non-Pixel hardware.'},
  {name:'PixelOS',site:'pixelos.net',android:'15',bloat:2,gapps:'Included',root:'Magisk / KernelSU / APatch',update:'OTA + sideload',tags:['customization','performance'],note:'Clean Pixel experience, minimal extra apps.'},
  {name:'ArrowOS',site:'arrowos.net',android:'14',bloat:1,gapps:'Vanilla or GApps builds',root:'Magisk / KernelSU',update:'OTA',tags:['performance','gapps-free'],note:'AOSP close to stock, tuned for smoothness and battery.'},
  {name:'SuperiorOS',site:'superioros.org',android:'14',bloat:2,gapps:'Optional',root:'Magisk / KernelSU',update:'Sideload',tags:['customization','performance'],note:'Feature-rich with many UI tweaks.'},
  {name:'BlissROMs',site:'blissroms.org',android:'14',bloat:2,gapps:'Optional',root:'Magisk',update:'OTA + sideload',tags:['customization'],note:'Long-running AOSP project, tablet-friendly too.'},
  {name:'Stock Debloated',site:'(your OEM firmware)',android:'—',bloat:3,gapps:'Stock, minus bloat',root:'Magisk / KernelSU / APatch',update:'OEM OTA (may break with root)',tags:['performance'],note:'Keep stock ROM, strip bloat via the Debloat module in ADB Shell — no flashing needed.'},
];
const BLOAT=[
  {pkg:'com.facebook.katana',name:'Facebook',risk:'safe'},
  {pkg:'com.facebook.appmanager',name:'Facebook App Manager',risk:'safe'},
  {pkg:'com.facebook.services',name:'Facebook Services',risk:'safe'},
  {pkg:'com.facebook.system',name:'Facebook System',risk:'caution'},
  {pkg:'com.instagram.android',name:'Instagram preload',risk:'safe'},
  {pkg:'com.netflix.mediaclient',name:'Netflix preload',risk:'safe'},
  {pkg:'com.spotify.music',name:'Spotify preload',risk:'safe'},
  {pkg:'com.google.android.youtube',name:'YouTube',risk:'safe'},
  {pkg:'com.google.android.apps.youtube.music',name:'YouTube Music',risk:'safe'},
  {pkg:'com.google.android.apps.tachyon',name:'Google Meet (Duo)',risk:'safe'},
  {pkg:'com.google.android.apps.subscriptions.red',name:'Google One',risk:'safe'},
  {pkg:'com.miui.analytics',name:'Xiaomi Analytics (MSA)',risk:'caution'},
  {pkg:'com.miui.msa.global',name:'Xiaomi MSA ads',risk:'safe'},
  {pkg:'com.xiaomi.glgm',name:'Xiaomi Game Center',risk:'safe'},
  {pkg:'com.samsung.android.bixby.agent',name:'Bixby',risk:'caution'},
  {pkg:'com.samsung.android.app.spage',name:'Samsung Free',risk:'safe'},
  {pkg:'com.samsung.android.game.gamehome',name:'Samsung Gaming Hub',risk:'safe'},
  {pkg:'com.microsoft.skydrive',name:'OneDrive preload',risk:'safe'},
  {pkg:'com.linkedin.android',name:'LinkedIn preload',risk:'safe'},
  {pkg:'com.amazon.mShop.android.shopping',name:'Amazon Shopping preload',risk:'safe'},
];
const SHELL_PRESETS=['getprop ro.product.device','getprop ro.build.version.release','getprop ro.build.fingerprint','id','su -c id','pm list packages -3','df -h','dumpsys battery','reboot bootloader','reboot recovery','reboot sideload'];
const CATALOG=[
  {name:'GrapheneOS',families:'Google Pixel 6–9 series',domain:'grapheneos.org',relock:'Yes — own verified-boot keys',root:'Not supported by design',gapps:'None; sandboxed Play optional',verification:'Official installer + signed OTA; verify SHA-256/signature on official site'},
  {name:'CalyxOS',families:'Pixel, select Motorola/Fairphone',domain:'calyxos.org',relock:'Yes on supported devices',root:'Not officially supported',gapps:'microG optional',verification:'Signed builds; verify hash from official download page'},
  {name:'LineageOS',families:'Wide — check exact codename wiki page',domain:'lineageos.org',relock:'Generally no (few exceptions)',root:'Magisk / KernelSU / APatch',gapps:'None; MindTheGapps optional',verification:'SHA-256 published beside each build on official site'},
  {name:'/e/OS',families:'Many Samsung/Pixel/Xiaomi models',domain:'e.foundation',relock:'Some devices',root:'Magisk',gapps:'microG built in',verification:'Verify checksum from official /e/OS download page'},
  {name:'iodéOS',families:'Pixel, Fairphone, select Samsung/Xiaomi',domain:'iode.tech',relock:'Some devices',root:'Magisk',gapps:'microG built in',verification:'Verify checksum from official iodé download page'},
  {name:'Stock Pixel factory image',families:'Google Pixel (exact codename)',domain:'developers.google.com',relock:'Yes — stock vbmeta',root:'Magisk / KernelSU / APatch',gapps:'Full Google',verification:'SHA-256 published by Google beside factory image'},
  {name:'Stock Samsung firmware',families:'Samsung Galaxy (exact model + CSC region)',domain:'samsung.com / authorized firmware source',relock:'Stock only; Knox stays tripped',root:'Magisk (patched AP)',gapps:'Full Google + Samsung',verification:'Verify model/CSC/bootloader rev; no hash invented here — check source'},
  {name:'Xiaomi fastboot ROM',families:'Xiaomi/POCO/Redmi (exact codename + region)',domain:'mi.com',relock:'Only same-region stock via MiFlash “clean all and lock”',root:'Magisk / KernelSU',gapps:'Region dependent',verification:'Verify MD5/SHA from official Xiaomi page; region mismatch + lock = brick'},
];
const BACKUP_ITEMS=['persist partition','modem / EFS (IMEI & calibration)','boot / init_boot (stock)','vbmeta (stock)','debloat snapshot (package list)','internal storage / photos','authenticator seeds & banking re-enrollment plan'];
const POSTFLASH=['Device boots to system successfully','Verified boot state matches expectation (locked/unlocked, orange/yellow warning understood)','Active slot confirmed (getvar:current-slot)','Root manager app detects root (or correctly absent)','Play Integrity / banking apps checked — unlocked bootloader may fail','OTA survival plan noted (re-patch boot after OTA if rooted)'];
const ROADMAP=[
  ['P0','Critical safety defects, reproducible builds, REAL/SIM separation','LIVE in 2.5 MAX — gates, plan compiler, banner, watermark, hash-chain receipts'],
  ['P1','Complete Fastboot transport, verified image processing, authorized ADB','LIVE in 2.7 — host adb/fastboot (no WebUSB), sparse expansion, hash-gated flash, capacity gate, read-only shell + gated jobs'],
  ['P2','Real sideload, OTA processing, debloat, backups & restore','LIVE in 2.7 — payload.bin extraction (REPLACE/ZERO/XZ/BZ), OTA metadata gate, adb sideload, debloat, backups'],
  ['P3','Verified ROM catalog, device intelligence, root workflows','LIVE in 2.5 MAX — device DB, compatibility matcher, root studio'],
  ['P4','Samsung support, authorized advanced rescue','LIVE in 2.7 — Odin tar.md5 verify + unpack (incl. .lz4), PIT-checked heimdall write; EDL opt-in (FLASHDROID_ALLOW_EDL=1); no fake BROM flashing'],
  ['P5','Standalone HTML5/PWA, CI/CD, GitHub releases, Hostinger deployment','Release bundle + audit probes LIVE locally; hosted CI/PWA install PLANNED — not claimed as shipped'],
];
const DEVICE_DB=[
  {brand:'Google Pixel',model:'Pixel 8',codename:'shiba',unlock:'fastboot flashing unlock',wait:'none',rootPart:'init_boot',relock:'Yes — stock / GrapheneOS / CalyxOS keys',arb:'Never downgrade bootloader',traps:'Carrier variants: OEM unlocking greyed out permanently',roms:'GrapheneOS, CalyxOS, LineageOS, /e/OS, iodéOS'},
  {brand:'Google Pixel',model:'Pixel 8 Pro',codename:'husky',unlock:'fastboot flashing unlock',wait:'none',rootPart:'init_boot',relock:'Yes — stock / GrapheneOS / CalyxOS keys',arb:'Never downgrade bootloader',traps:'Carrier variants locked permanently',roms:'GrapheneOS, CalyxOS, LineageOS'},
  {brand:'Google Pixel',model:'Pixel 7',codename:'panther',unlock:'fastboot flashing unlock',wait:'none',rootPart:'init_boot',relock:'Yes — stock / GrapheneOS keys',arb:'Anti-rollback fuse on some builds',traps:'init_boot, not boot, for root',roms:'GrapheneOS, CalyxOS, LineageOS, /e/OS'},
  {brand:'Samsung Galaxy',model:'Galaxy S23',codename:'dm1q',unlock:'OEM toggle + Download Mode long-press Vol Up',wait:'7-day KG/RMM lock possible',rootPart:'boot (patched AP via Odin)',relock:'Stock only; Knox 0x1 permanent',arb:'Binary rev downgrade blocked by device',traps:'No fastboot; Knox trip kills Wallet/Secure Folder',roms:'Stock debloated; LineageOS on select variants'},
  {brand:'Samsung Galaxy',model:'Galaxy A54',codename:'a54x',unlock:'OEM toggle + Download Mode',wait:'KG lock possible',rootPart:'boot (patched AP)',relock:'Stock only; Knox permanent',arb:'Binary rev enforced',traps:'Exynos vs Snapdragon firmware not interchangeable',roms:'Stock debloated, /e/OS (select)'},
  {brand:'Xiaomi / POCO',model:'POCO F3',codename:'alioth',unlock:'Mi Unlock tool (official)',wait:'72–360 h enforced',rootPart:'boot',relock:'Same-region stock only via MiFlash lock',arb:'ARB index in some MIUI builds',traps:'Wrong-region ROM + lock = brick; persist is sacred',roms:'LineageOS, crDroid, Evolution X, PixelOS'},
  {brand:'Xiaomi / POCO',model:'POCO F5',codename:'marble',unlock:'Mi Unlock tool (official)',wait:'72–360 h enforced',rootPart:'init_boot',relock:'Same-region stock only',arb:'Check ARB before downgrade',traps:'HyperOS unlock rules stricter; region mismatch brick',roms:'LineageOS, crDroid, Evolution X'},
  {brand:'Xiaomi / Redmi',model:'Redmi Note 13',codename:'sapphire',unlock:'Mi Unlock tool (official)',wait:'72–360 h',rootPart:'init_boot',relock:'Same-region stock only',arb:'ARB varies by build',traps:'Global/China/India ROMs differ',roms:'LineageOS (check wiki), stock debloated'},
  {brand:'OnePlus',model:'OnePlus 11',codename:'salami',unlock:'fastboot flashing unlock (some carriers: token)',wait:'Token wait on carrier models',rootPart:'init_boot',relock:'Stock only, risky',arb:'OxygenOS downgrade packages only',traps:'MSM tool is service-only now',roms:'LineageOS, crDroid'},
  {brand:'OnePlus',model:'OnePlus 12',codename:'waffle',unlock:'fastboot flashing unlock',wait:'none (global)',rootPart:'init_boot',relock:'Stock only',arb:'Never flash older abl/xbl',traps:'China ColorOS vs global OxygenOS conversion traps',roms:'LineageOS (check wiki)'},
  {brand:'Motorola',model:'Moto G84',codename:'bangkk',unlock:'Motorola unlock code website',wait:'Code by email; warranty void on request',rootPart:'init_boot',relock:'Stock only',arb:'Bootloader downgrade blocked',traps:'Requesting code itself voids warranty',roms:'LineageOS (check wiki)'},
  {brand:'Fairphone',model:'Fairphone 5',codename:'FP5',unlock:'Fairphone unlock code + fastboot',wait:'Code from Fairphone site',rootPart:'boot',relock:'Yes on supported OSes',arb:'Check security patch level before relock',traps:'Relock with older SPL can brick (ARB)',roms:'CalyxOS, iodéOS, /e/OS, LineageOS'},
  {brand:'Nothing',model:'Phone (2)',codename:'Pong',unlock:'fastboot flashing unlock',wait:'none',rootPart:'init_boot',relock:'Stock only',arb:'Never downgrade abl',traps:'Glyph firmware in vendor_boot chain',roms:'LineageOS (check wiki), stock debloated'},
  {brand:'Realme / Oppo',model:'Realme GT Neo 5',codename:'rmx3706',unlock:'Deep Testing app approval',wait:'Approval varies; many never approved',rootPart:'init_boot',relock:'Stock only',arb:'Region firmware enforced',traps:'Deep Testing may be unavailable for your region',roms:'Stock debloated mostly'},
  {brand:'Sony',model:'Xperia 1 V',codename:'pdx234',unlock:'Sony unlock code website',wait:'Code immediate; DRM keys lost',rootPart:'init_boot',relock:'No true relock to stock state',arb:'TA partition backup impossible on new models',traps:'Camera/DRM degradation after unlock',roms:'LineageOS (check wiki)'},
  {brand:'Asus',model:'Zenfone 10',codename:'AI2302',unlock:'Asus unlock tool (availability varies)',wait:'Tool may be withdrawn',rootPart:'init_boot',relock:'Stock only',arb:'Raw firmware downgrade risks',traps:'Unlock tool discontinued for some models',roms:'LineageOS (check wiki)'},
  {brand:'Asus',model:'ROG Phone 8',codename:'AI2401',unlock:'Asus unlock tool (availability varies)',wait:'—',rootPart:'init_boot',relock:'Stock only',arb:'Never mix CN/global raw',traps:'CN vs global firmware conversion bricks',roms:'Stock debloated'},
];
const ROM_MATCH={
  shiba:['GrapheneOS','CalyxOS','LineageOS','/e/OS','iodéOS','Stock Pixel factory image'],
  husky:['GrapheneOS','CalyxOS','LineageOS','/e/OS','iodéOS','Stock Pixel factory image'],
  panther:['GrapheneOS','CalyxOS','LineageOS','/e/OS','iodéOS','Stock Pixel factory image'],
  alioth:['LineageOS','Xiaomi fastboot ROM'],marble:['LineageOS','Xiaomi fastboot ROM'],
  sapphire:['LineageOS','Xiaomi fastboot ROM'],dm1q:['Stock Samsung firmware'],a54x:['Stock Samsung firmware','/e/OS'],
  FP5:['CalyxOS','iodéOS','/e/OS','LineageOS'],
};
const PLAYBOOKS=[
  ['Bootloop after flash','Reflash stock boot/init_boot + vbmeta from exact build → wipe cache → only then factory reset.'],
  ['Stuck in fastboot','getvar:all, verify slot + unlocked, set_active to known-good slot, reboot; reflash boot if slot switch fails.'],
  ['Corrupt vbmeta','Flash stock vbmeta (exact build) without disable flags; if custom ROM, use its vbmeta; never mix builds.'],
  ['Wrong slot active','Bootloader → set_active:<other> → reboot. If both slots bad, full factory package.'],
  ['Failed OTA','Sideload same-or-newer OTA in recovery; downgrade OTA will be rejected — format data only as last resort.'],
  ['dm-verity corruption','Stock vbmeta + stock system/super from exact build; disable-verity is a workaround, not a repair.'],
];
const UDEV=['18d1','04e8','2717','2a70','05c6','22b8','0fce','1004','0bb4','12d1','22d9','0b05']
  .map(v=>'SUBSYSTEM=="usb", ATTR{idVendor}=="'+v+'", MODE="0666", GROUP="plugdev"').join('\n');
const NAV=[
  {id:'dashboard',label:'Dashboard',icon:'dash'},
  {id:'bootloader',label:'Bootloader',icon:'lock'},
  {id:'flash',label:'Flash OS',icon:'zap'},
  {id:'partitions',label:'Partitions',icon:'layers'},
  {id:'root',label:'Root Lab',icon:'shield'},
  {id:'shell',label:'ADB Shell',icon:'term'},
  {id:'recovery',label:'Recovery & Sideload',icon:'life'},
  {id:'odin',label:'Odin (Samsung)',icon:'phone'},
  {id:'ios',label:'iOS Restore & Repair',icon:'life'},
  {id:'rescue',label:'Rescue',icon:'life'},
  {id:'backup',label:'Backup & Restore',icon:'dl'},
  {id:'receipts',label:'Receipts & Verify',icon:'check'},
  {id:'devices',label:'Device Database',icon:'phone'},
  {id:'drivers',label:'Drivers & Guide',icon:'book'},
  {id:'release',label:'Release 4.1',icon:'radio'},
  {id:'logs',label:'Logs & History',icon:'scroll'},
];
const TITLES={dashboard:'Dashboard',bootloader:'Bootloader',flash:'Flash OS',partitions:'Partitions',root:'Root Lab',shell:'ADB Shell',recovery:'Recovery & Sideload',drivers:'Drivers & Guide',logs:'Logs & History',odin:'Odin — Samsung (Guided)',rescue:'Rescue Decision Tree',backup:'Backup & Restore',receipts:'Post-Flash Verification & Receipts',release:'Release & Reproducibility',devices:'Device Intelligence Database',ios:'iOS — Restore, Recovery & Repair'};
