/* Data for the Recovery+, Jailbreak, Privacy and Diagnostics suites.
   Sources are the official projects; nothing here invents a firmware, a hash or a
   verdict the operator cannot check. Where the reference artifact showed a made-up
   number (battery health from a hash), this file does not. */

export type RecoveryEntry = {
  id: string; name: string; version: string; style: string; ab: string;
  decrypt: string; mtp: boolean; sideload: boolean; backup: string; note: string;
};

export const REC_CATALOG: RecoveryEntry[] = [
  { id: 'twrp', name: 'TWRP', version: '3.7.1_12-0', style: 'Touch · classic', ab: 'A/B + A-only', decrypt: 'FBE decrypt (most)', mtp: true, sideload: true, backup: 'boot, data, EFS', note: 'The reference custom recovery. Check your device page before flashing.' },
  { id: 'orangefox', name: 'OrangeFox', version: 'R12.1', style: 'Touch · themed', ab: 'A/B + A-only', decrypt: 'FBE decrypt', mtp: true, sideload: true, backup: 'boot, data, persist', note: 'OTA survival + Magisk add-on built in.' },
  { id: 'pbrp', name: 'PitchBlack (PBRP)', version: '4.0', style: 'Touch · TWRP fork', ab: 'A/B + A-only', decrypt: 'FBE decrypt', mtp: true, sideload: true, backup: 'boot, data, vendor', note: 'Extra tools: torch, password bypass menu.' },
  { id: 'shrp', name: 'SHRP', version: '3.1', style: 'Touch · TWRP fork', ab: 'A-only mostly', decrypt: 'Partial decrypt', mtp: true, sideload: true, backup: 'boot, data', note: 'SkyHawk — add-ons + lockscreen themes.' },
  { id: 'lineage-rec', name: 'Lineage Recovery', version: '22.2', style: 'Minimal · buttons', ab: 'A/B', decrypt: 'No data decrypt', mtp: false, sideload: true, backup: 'None (sideload only)', note: 'Signed OTA + sideload, nothing else.' },
  { id: 'crdroid-rec', name: 'crDroid Recovery', version: '11.0', style: 'Minimal · AOSP', ab: 'A/B', decrypt: 'No data decrypt', mtp: false, sideload: true, backup: 'None (sideload only)', note: 'Ships with crDroid builds.' },
];

export const ITUNES_ERRORS: { code: string; cause: string; fix: string }[] = [
  { code: '9', cause: 'USB drop / NAND write failure during restore', fix: 'Original cable, rear USB port, no hub; retry DFU restore; persistent = NAND/board fault.' },
  { code: '14', cause: 'USB disconnect or corrupt IPSW / not enough space', fix: 'Re-download the IPSW, free disk space, change cable/port, disable security software.' },
  { code: '21', cause: 'Security software / hosts blocking TSS, or hardware', fix: 'Remove gs.apple.com from hosts, disable antivirus/firewall, retry DFU.' },
  { code: '4013', cause: 'USB/NAND communication failure (often baseband/NAND)', fix: 'New cable + port, DFU restore; repeats at the same % = hardware repair.' },
  { code: '4014', cause: 'USB timing / NAND read failure', fix: 'Different computer + cable, DFU mode; persistent = NAND fault.' },
  { code: '3194', cause: 'Firmware not signed / hosts redirecting TSS', fix: 'Restore only a currently-signed IPSW; clean the hosts file; check Apple signing status.' },
  { code: '2005', cause: 'USB connection / hub problem', fix: 'Direct rear port, original cable, restart the computer, retry.' },
  { code: '2009', cause: 'USB disconnect during restore', fix: 'Change cable/port, close other USB-heavy apps, retry DFU.' },
  { code: '4005', cause: 'USB timeout / security software interference', fix: 'Disable antivirus, update Finder/iTunes, new cable, DFU restore.' },
  { code: '4042', cause: 'Restore timed out waiting for the device', fix: 'Re-enter DFU, check the cable, update macOS/iTunes, retry.' },
  { code: '-1', cause: 'Baseband failure (modem not responding)', fix: 'DFU restore once; repeats = baseband/board-level repair.' },
  { code: '56', cause: 'NFC / hardware component failure', fix: 'DFU restore; persistent = hardware (often NFC/board) repair.' },
  { code: '53', cause: 'Touch ID / Secure Enclave mismatch (historic)', fix: 'Update to the latest signed iOS via DFU; hardware mismatch needs service.' },
  { code: '1002', cause: 'Restore data corrupt / NAND issue', fix: 'Fresh IPSW download, DFU restore; repeats = NAND fault.' },
];

export const DFU_MODELS: { id: string; label: string; steps: string[] }[] = [
  { id: 'faceid', label: 'Face ID iPhone (X and newer)', steps: ['Quick-press Volume Up', 'Quick-press Volume Down', 'Hold the Side button — 10 s', 'Keep holding Side, also hold Volume Down — 5 s', 'Release Side, keep holding Volume Down — 10 s'] },
  { id: 'touchid', label: 'iPhone 8 / SE (2nd, 3rd gen)', steps: ['Quick-press Volume Up', 'Quick-press Volume Down', 'Hold the Side button — 10 s', 'Keep holding Side, also hold Volume Down — 5 s', 'Release Side, keep holding Volume Down — 10 s'] },
  { id: 'iphone7', label: 'iPhone 7 / 7 Plus', steps: ['Hold Side + Volume Down — 10 s', 'Release Side, keep holding Volume Down — 10 s'] },
  { id: 'iphone6', label: 'iPhone 6s / SE (1st gen) / older', steps: ['Hold Home + Power — 10 s', 'Release Power, keep holding Home — 10 s'] },
  { id: 'ipad-faceid', label: 'iPad with Face ID', steps: ['Quick-press Volume Up', 'Quick-press Volume Down', 'Hold the Top button — 10 s', 'Keep holding Top, also hold Volume Down — 5 s', 'Release Top, keep holding Volume Down — 10 s'] },
];

export type JbTool = { name: string; chips: string[]; min: number; max: number; type: string; pm: string; computer: string; risk: string; source: string; note: string; jailbreak: boolean };

const CHECKM8 = ['A8', 'A9', 'A10', 'A11'];
const MODERN = ['A12', 'A13', 'A14', 'A15', 'A16', 'A17 Pro', 'M1/M2'];

export const JB_CHIPS = [...CHECKM8, ...MODERN];

export const JB_TOOLS: JbTool[] = [
  { name: 'palera1n', chips: CHECKM8, min: 15.0, max: 17.99, type: 'Semi-tethered · rootless/rootful', pm: 'Sileo / Zebra', computer: 'Yes — DFU on every boot', risk: 'SEP: passcode/Face ID issues on A11; tethered boots', source: 'palera1n (GitHub)', note: 'checkm8 bootrom exploit, ramdisk-based.', jailbreak: true },
  { name: 'checkra1n', chips: CHECKM8, min: 12.0, max: 14.99, type: 'Semi-tethered · rootful', pm: 'Cydia / Sileo', computer: 'Yes — DFU on every boot', risk: 'A11 passcode must be off on iOS 14', source: 'checkra.in', note: 'Original checkm8 jailbreak.', jailbreak: true },
  { name: 'Dopamine 2', chips: MODERN, min: 15.0, max: 16.61, type: 'Semi-untethered · rootless', pm: 'Sileo / Zebra', computer: 'No (TrollStore install)', risk: 'Re-jailbreak after reboot; tweak compatibility varies', source: 'Dopamine (opa334)', note: 'The best modern rootless option where eligible.', jailbreak: true },
  { name: 'XinaA15', chips: ['A12', 'A13', 'A14', 'A15'], min: 15.0, max: 15.41, type: 'Semi-untethered · rootless-ish', pm: 'Sileo', computer: 'No', risk: 'Older, less maintained than Dopamine', source: 'XinaA15', note: 'Early A12+ iOS 15 jailbreak.', jailbreak: true },
  { name: 'unc0ver', chips: [...CHECKM8, 'A12', 'A13'], min: 11.0, max: 14.8, type: 'Semi-untethered · rootful', pm: 'Cydia', computer: 'Sideload / AltStore', risk: '7-day cert unless TrollStore/ReProvision', source: 'unc0ver.dev', note: 'Classic iOS 11–14.8 jailbreak.', jailbreak: true },
  { name: 'Taurine', chips: [...CHECKM8, 'A12', 'A13', 'A14'], min: 14.0, max: 14.3, type: 'Semi-untethered · rootful', pm: 'Sileo', computer: 'Sideload / AltStore', risk: 'libhooker tweak compatibility', source: 'taurine.app', note: 'CoolStar iOS 14.0–14.3.', jailbreak: true },
  { name: 'Serotonin + Bootstrap', chips: MODERN, min: 16.2, max: 16.61, type: 'Semi-jailbreak · rootless (not a full JB)', pm: 'Sileo (Bootstrap)', computer: 'No (TrollStore)', risk: 'Not a full jailbreak — injection limits', source: 'Serotonin', note: 'Tweak injection without a kernel exploit chain.', jailbreak: true },
  { name: 'NathanLR', chips: MODERN, min: 16.5, max: 16.61, type: 'Semi-jailbreak · rootless', pm: 'Sileo (Bootstrap)', computer: 'No (TrollStore)', risk: 'Semi-JB limits like Serotonin', source: 'NathanLR', note: 'Alternative semi-jailbreak.', jailbreak: true },
  { name: 'TrollStore', chips: [...CHECKM8, ...MODERN], min: 14.0, max: 17.0, type: 'Permanent sideloading · NOT a jailbreak', pm: '— (installs IPAs)', computer: 'Once, to install', risk: 'CoreTrust bug patched after 17.0', source: 'TrollStore (opa334)', note: 'Permanently signed apps, no 7-day expiry.', jailbreak: false },
  { name: 'AltStore / SideStore / Sideloadly', chips: [...CHECKM8, ...MODERN], min: 12.0, max: 18.99, type: 'IPA sideloading · not a jailbreak', pm: '—', computer: 'AltServer / on-device refresh', risk: '7-day free cert, 3-app limit', source: 'altstore.io / sidestore.io', note: 'Works on any iOS — the fallback.', jailbreak: false },
];

export const DNS_PROVIDERS = [
  { name: 'NextDNS', host: 'dns.nextdns.io', note: 'Custom blocklists, per-device config ID supported.' },
  { name: 'AdGuard DNS', host: 'dns.adguard-dns.com', note: 'Ad + tracker blocking out of the box.' },
  { name: 'Quad9', host: 'dns.quad9.net', note: 'Malware blocking, Swiss non-profit.' },
  { name: 'Cloudflare 1.1.1.1', host: 'one.one.one.one', note: 'Fast, minimal filtering.' },
  { name: 'Mullvad DNS', host: 'dns.mullvad.net', note: 'Ad/tracker variants: adblock.dns.mullvad.net.' },
];

export const TRACKER_APPS = [
  { app: 'WhatsApp', trackers: 1, types: 'Meta analytics', perms: 'Contacts, mic, camera, location', pkg: 'com.whatsapp' },
  { app: 'Instagram', trackers: 4, types: 'Meta ads, analytics', perms: 'Camera, mic, contacts, location', pkg: 'com.instagram.android' },
  { app: 'TikTok', trackers: 7, types: 'Ads, fingerprinting, analytics', perms: 'Contacts, location, storage, mic', pkg: 'com.zhiliaoapp.musically' },
  { app: 'Chrome', trackers: 3, types: 'Google analytics/ads', perms: 'Location, mic, camera, notifications', pkg: 'com.android.chrome' },
  { app: 'Facebook', trackers: 9, types: 'Meta ads, location, analytics', perms: 'Contacts, SMS, location, mic', pkg: 'com.facebook.katana' },
  { app: 'Spotify', trackers: 6, types: 'Ads, analytics', perms: 'Storage, notifications', pkg: 'com.spotify.music' },
];

export const TELEMETRY: Record<string, { pkg: string; label: string; level: 'Safe' | 'Medium' | 'Maximal' }[]> = {
  Google: [
    { pkg: 'com.google.android.apps.wellbeing', label: 'Digital Wellbeing', level: 'Maximal' },
    { pkg: 'com.google.android.apps.subscriptions.red', label: 'Google One', level: 'Medium' },
    { pkg: 'com.google.android.feedback', label: 'Google Feedback', level: 'Safe' },
    { pkg: 'com.google.android.apps.tachyon', label: 'Google Meet', level: 'Medium' },
  ],
  'Xiaomi / HyperOS': [
    { pkg: 'com.miui.analytics', label: 'MIUI Analytics', level: 'Safe' },
    { pkg: 'com.miui.msa.global', label: 'MSA (ads)', level: 'Safe' },
    { pkg: 'com.xiaomi.joyose', label: 'Joyose telemetry', level: 'Medium' },
    { pkg: 'com.miui.daemon', label: 'MIUI Daemon', level: 'Maximal' },
  ],
  Samsung: [
    { pkg: 'com.samsung.android.mobileservice', label: 'Samsung mobile service', level: 'Medium' },
    { pkg: 'com.samsung.android.bixby.agent', label: 'Bixby', level: 'Medium' },
    { pkg: 'com.samsung.android.sm.policy', label: 'Device policy', level: 'Maximal' },
    { pkg: 'com.sec.android.diagmonagent', label: 'DiagMon telemetry', level: 'Safe' },
  ],
  'OnePlus / ColorOS': [
    { pkg: 'com.oneplus.brickmode', label: 'BrickMode', level: 'Maximal' },
    { pkg: 'com.coloros.athena', label: 'Athena telemetry', level: 'Medium' },
    { pkg: 'com.heytap.market', label: 'App Market', level: 'Safe' },
    { pkg: 'com.oppo.quicksearchbox', label: 'Quick search', level: 'Safe' },
  ],
};

export const PRIVACY_ROMS = [
  { name: 'GrapheneOS', devices: 'Pixel only', relock: 'Yes — verified boot', play: 'Sandboxed Play (optional)', updates: 'Very fast' },
  { name: 'CalyxOS', devices: 'Pixel + few others', relock: 'Yes (supported)', play: 'microG built in', updates: 'Fast' },
  { name: 'DivestOS', devices: 'Wide, older devices', relock: 'Some devices', play: 'None / microG optional', updates: 'Monthly' },
  { name: '/e/OS', devices: 'Very wide', relock: 'Rarely', play: 'microG', updates: 'Monthly' },
  { name: 'iodéOS', devices: 'Pixel, Fairphone, Samsung', relock: 'Some devices', play: 'microG optional', updates: 'Monthly' },
  { name: 'LineageOS + microG', devices: 'Widest', relock: 'Rarely', play: 'microG fork', updates: 'Weekly' },
];

export const PRIVACY_CHECKS: { id: string; label: string; pts: number; fix: string }[] = [
  { id: 'dns', label: 'Private DNS on (DoT)', pts: 10, fix: 'Set a Private DNS hostname below' },
  { id: 'adid', label: 'Advertising ID deleted', pts: 8, fix: 'Settings → Privacy → Ads → Delete advertising ID' },
  { id: 'lochist', label: 'Location History off', pts: 10, fix: 'Google account → Location History → off + auto-delete' },
  { id: 'scanning', label: 'Wi-Fi / Bluetooth scanning off', pts: 7, fix: 'Location → Location services → scanning toggles off' },
  { id: 'sensors', label: 'Mic / camera quick toggles used', pts: 7, fix: 'Add sensor toggles to Quick Settings' },
  { id: 'mac', label: 'MAC randomization on', pts: 6, fix: 'Wi-Fi network → Privacy → Use randomized MAC' },
  { id: 'debloat', label: 'Telemetry packages removed', pts: 10, fix: 'Run the Telemetry Killer below' },
  { id: 'firewall', label: 'Firewall on (NetGuard / Rethink)', pts: 10, fix: 'Install RethinkDNS or NetGuard from F-Droid' },
  { id: 'degoogle', label: 'microG / de-Googled ROM', pts: 10, fix: 'See the privacy ROM comparison' },
  { id: 'relock', label: 'Bootloader relocked / verified boot', pts: 8, fix: 'GrapheneOS/CalyxOS on Pixel can relock' },
  { id: 'vpn', label: 'VPN kill-switch on', pts: 7, fix: 'VPN settings → Block connections without VPN' },
  { id: 'tracker', label: 'Tracker blocker active', pts: 7, fix: 'TrackerControl or DNS-level blocking' },
];

export const DIAG_TESTS: { id: string; label: string; how: string; needs: string }[] = [
  { id: 'battery', label: 'Battery', how: 'reads dumpsys battery through the backend', needs: 'ADB' },
  { id: 'display', label: 'Display & dead pixels', how: 'fullscreen colour sweep you look at', needs: 'browser' },
  { id: 'touch', label: 'Touch grid', how: 'drag across the grid; coverage is measured', needs: 'browser' },
  { id: 'sensors', label: 'Motion sensors', how: 'DeviceOrientation / DeviceMotion where permitted', needs: 'browser + permission' },
  { id: 'audio', label: 'Speaker L/R', how: 'WebAudio tone left then right', needs: 'browser' },
  { id: 'mic', label: 'Microphone level', how: 'getUserMedia + RMS meter', needs: 'permission' },
  { id: 'camera', label: 'Camera preview', how: 'getUserMedia video + snapshot', needs: 'permission' },
  { id: 'vibration', label: 'Vibration', how: 'navigator.vibrate (Android Chrome)', needs: 'browser' },
  { id: 'cpu', label: 'CPU benchmark', how: 'real JS workload, ms measured here', needs: 'browser' },
  { id: 'storage', label: 'Storage', how: 'navigator.storage.estimate', needs: 'browser' },
  { id: 'network', label: 'Network', how: 'connection info + ping to the local backend', needs: 'browser' },
];
