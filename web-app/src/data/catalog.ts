/* Static reference data shipped with the app: ROM catalog, device intelligence,
   rescue playbooks, driver notes. No firmware URLs or hashes are invented here —
   the ROM library points at the official project site and the signature gate is
   what actually verifies a build. */

export type Rom = {
  id: string; name: string; version: string; android: string; site: string;
  gapps: string; root: string; update: string; category: 'Privacy' | 'AOSP' | 'Pixel-like' | 'Customisation' | 'Stock';
  codenames: string[]; note: string; stable: boolean; updateAvailable?: boolean;
};

export const ROMS: Rom[] = [
  { id: 'grapheneos', name: 'GrapheneOS', version: '2025.06', android: '15', site: 'grapheneos.org', gapps: 'None (sandboxed Play optional)', root: 'Not supported by design', update: 'OTA (verified boot)', category: 'Privacy', codenames: ['shiba', 'husky', 'panther', 'cheetah', 'raven', 'oriole'], note: 'Pixel only. Hardened, relocks the bootloader with its own verified-boot keys.', stable: true },
  { id: 'calyxos', name: 'CalyxOS', version: '6.3', android: '15', site: 'calyxos.org', gapps: 'microG optional', root: 'Not officially supported', update: 'OTA', category: 'Privacy', codenames: ['shiba', 'husky', 'panther', 'FP5'], note: 'Pixel + select Motorola/Fairphone. Verified boot with relock support.', stable: true },
  { id: 'lineage', name: 'LineageOS', version: '22.2', android: '15', site: 'lineageos.org', gapps: 'None (MindTheGapps optional)', root: 'Magisk / KernelSU / APatch', update: 'OTA + sideload', category: 'AOSP', codenames: ['shiba', 'husky', 'panther', 'alioth', 'marble', 'sapphire', 'waffle', 'pdx234'], note: 'Widest device support. Recovery sideload is the standard install path.', stable: true, updateAvailable: true },
  { id: 'eos', name: '/e/OS', version: '2.9', android: '14', site: 'e.foundation', gapps: 'microG built in', root: 'Magisk', update: 'OTA', category: 'Privacy', codenames: ['shiba', 'husky', 'panther', 'FP5', 'a54x'], note: 'De-Googled LineageOS fork with its own cloud services (optional).', stable: true },
  { id: 'iode', name: 'iodéOS', version: '6.1', android: '15', site: 'iode.tech', gapps: 'microG built in', root: 'Magisk', update: 'OTA', category: 'Privacy', codenames: ['shiba', 'husky', 'panther', 'FP5'], note: 'Built-in tracker/ad blocker with per-app network controls.', stable: true },
  { id: 'crdroid', name: 'crDroid', version: '11.0', android: '15', site: 'crdroid.net', gapps: 'Optional (NikGapps)', root: 'Magisk / KernelSU / APatch', update: 'OTA + sideload', category: 'Customisation', codenames: ['panther', 'alioth', 'marble', 'waffle', 'salami'], note: 'LineageOS base with heavy customisation, still lean.', stable: true, updateAvailable: true },
  { id: 'evolutionx', name: 'Evolution X', version: '10.3', android: '15', site: 'evolution-x.org', gapps: 'Included (Pixel-style)', root: 'Magisk / KernelSU', update: 'OTA + sideload', category: 'Pixel-like', codenames: ['panther', 'alioth', 'marble', 'waffle'], note: 'Pixel look and features on non-Pixel hardware.', stable: false },
  { id: 'pixelos', name: 'PixelOS', version: '15.1', android: '15', site: 'pixelos.net', gapps: 'Included', root: 'Magisk / KernelSU / APatch', update: 'OTA + sideload', category: 'Pixel-like', codenames: ['panther', 'alioth', 'marble'], note: 'Clean Pixel experience, minimal extra apps.', stable: true },
  { id: 'arrowos', name: 'ArrowOS', version: '14.0', android: '14', site: 'arrowos.net', gapps: 'Vanilla or GApps builds', root: 'Magisk / KernelSU', update: 'OTA', category: 'AOSP', codenames: ['alioth', 'marble', 'sapphire'], note: 'AOSP close to stock, tuned for smoothness and battery.', stable: true },
  { id: 'superior', name: 'SuperiorOS', version: '13.2', android: '14', site: 'superioros.org', gapps: 'Optional', root: 'Magisk / KernelSU', update: 'Sideload', category: 'Customisation', codenames: ['alioth', 'sapphire'], note: 'Feature-rich with many UI tweaks.', stable: true },
  { id: 'bliss', name: 'BlissROMs', version: '17.3', android: '14', site: 'blissroms.org', gapps: 'Optional', root: 'Magisk', update: 'OTA + sideload', category: 'Customisation', codenames: ['alioth', 'marble'], note: 'Long-running AOSP project, tablet-friendly too.', stable: false },
  { id: 'stock', name: 'Stock Debloated', version: 'factory', android: '—', site: '(your OEM firmware)', gapps: 'Stock, minus bloat', root: 'Magisk / KernelSU / APatch', update: 'OEM OTA (may break with root)', category: 'Stock', codenames: ['*'], note: 'Keep the stock ROM and strip bloat from ADB → Debloat. No flashing needed.', stable: true },
];

export type DeviceRecord = {
  brand: string; model: string; codename: string; unlock: string; wait: string;
  rootPart: string; relock: string; arb: string; traps: string; roms: string;
};

export const DEVICE_DB: DeviceRecord[] = [
  { brand: 'Google Pixel', model: 'Pixel 8', codename: 'shiba', unlock: 'fastboot flashing unlock', wait: 'none', rootPart: 'init_boot', relock: 'Yes — stock / GrapheneOS / CalyxOS keys', arb: 'Never downgrade bootloader', traps: 'Carrier variants: OEM unlocking greyed out permanently', roms: 'GrapheneOS, CalyxOS, LineageOS, /e/OS, iodéOS' },
  { brand: 'Google Pixel', model: 'Pixel 8 Pro', codename: 'husky', unlock: 'fastboot flashing unlock', wait: 'none', rootPart: 'init_boot', relock: 'Yes — stock / GrapheneOS / CalyxOS keys', arb: 'Never downgrade bootloader', traps: 'Carrier variants locked permanently', roms: 'GrapheneOS, CalyxOS, LineageOS' },
  { brand: 'Google Pixel', model: 'Pixel 7', codename: 'panther', unlock: 'fastboot flashing unlock', wait: 'none', rootPart: 'init_boot', relock: 'Yes — stock / GrapheneOS keys', arb: 'Anti-rollback fuse on some builds', traps: 'init_boot, not boot, for root', roms: 'GrapheneOS, CalyxOS, LineageOS, /e/OS' },
  { brand: 'Samsung Galaxy', model: 'Galaxy S23', codename: 'dm1q', unlock: 'OEM toggle + Download Mode long-press Vol Up', wait: '7-day KG/RMM lock possible', rootPart: 'boot (patched AP via Odin)', relock: 'Stock only; Knox 0x1 permanent', arb: 'Binary rev downgrade blocked by device', traps: 'No fastboot; Knox trip kills Wallet/Secure Folder', roms: 'Stock debloated; LineageOS on select variants' },
  { brand: 'Samsung Galaxy', model: 'Galaxy A54', codename: 'a54x', unlock: 'OEM toggle + Download Mode', wait: 'KG lock possible', rootPart: 'boot (patched AP)', relock: 'Stock only; Knox permanent', arb: 'Binary rev enforced', traps: 'Exynos vs Snapdragon firmware not interchangeable', roms: 'Stock debloated, /e/OS (select)' },
  { brand: 'Xiaomi / POCO', model: 'POCO F3', codename: 'alioth', unlock: 'Mi Unlock tool (official)', wait: '72–360 h enforced', rootPart: 'boot', relock: 'Same-region stock only via MiFlash lock', arb: 'ARB index in some MIUI builds', traps: 'Wrong-region ROM + lock = brick; persist is sacred', roms: 'LineageOS, crDroid, Evolution X, PixelOS' },
  { brand: 'Xiaomi / POCO', model: 'POCO F5', codename: 'marble', unlock: 'Mi Unlock tool (official)', wait: '72–360 h enforced', rootPart: 'init_boot', relock: 'Same-region stock only', arb: 'Check ARB before downgrade', traps: 'HyperOS unlock rules stricter; region mismatch brick', roms: 'LineageOS, crDroid, Evolution X' },
  { brand: 'Xiaomi / Redmi', model: 'Redmi Note 13', codename: 'sapphire', unlock: 'Mi Unlock tool (official)', wait: '72–360 h', rootPart: 'init_boot', relock: 'Same-region stock only', arb: 'ARB varies by build', traps: 'Global/China/India ROMs differ', roms: 'LineageOS (check wiki), stock debloated' },
  { brand: 'OnePlus', model: 'OnePlus 11', codename: 'salami', unlock: 'fastboot flashing unlock (some carriers: token)', wait: 'Token wait on carrier models', rootPart: 'init_boot', relock: 'Stock only, risky', arb: 'OxygenOS downgrade packages only', traps: 'MSM tool is service-only now', roms: 'LineageOS, crDroid' },
  { brand: 'OnePlus', model: 'OnePlus 12', codename: 'waffle', unlock: 'fastboot flashing unlock', wait: 'none (global)', rootPart: 'init_boot', relock: 'Stock only', arb: 'Never flash older abl/xbl', traps: 'China ColorOS vs global OxygenOS conversion traps', roms: 'LineageOS (check wiki)' },
  { brand: 'Motorola', model: 'Moto G84', codename: 'bangkk', unlock: 'Motorola unlock code website', wait: 'Code by email; warranty void on request', rootPart: 'init_boot', relock: 'Stock only', arb: 'Bootloader downgrade blocked', traps: 'Requesting the code itself voids warranty', roms: 'LineageOS (check wiki)' },
  { brand: 'Fairphone', model: 'Fairphone 5', codename: 'FP5', unlock: 'Fairphone unlock code + fastboot', wait: 'Code from Fairphone site', rootPart: 'boot', relock: 'Yes on supported OSes', arb: 'Check security patch level before relock', traps: 'Relock with older SPL can brick (ARB)', roms: 'CalyxOS, iodéOS, /e/OS, LineageOS' },
  { brand: 'Nothing', model: 'Phone (2)', codename: 'Pong', unlock: 'fastboot flashing unlock', wait: 'none', rootPart: 'init_boot', relock: 'Stock only', arb: 'Never downgrade abl', traps: 'Glyph firmware in vendor_boot chain', roms: 'LineageOS (check wiki), stock debloated' },
  { brand: 'Realme / Oppo', model: 'Realme GT Neo 5', codename: 'rmx3706', unlock: 'Deep Testing app approval', wait: 'Approval varies; many never approved', rootPart: 'init_boot', relock: 'Stock only', arb: 'Region firmware enforced', traps: 'Deep Testing may be unavailable for your region', roms: 'Stock debloated mostly' },
  { brand: 'Sony', model: 'Xperia 1 V', codename: 'pdx234', unlock: 'Sony unlock code website', wait: 'Code immediate; DRM keys lost', rootPart: 'init_boot', relock: 'No true relock to stock state', arb: 'TA partition backup impossible on new models', traps: 'Camera/DRM degradation after unlock', roms: 'LineageOS (check wiki)' },
  { brand: 'Asus', model: 'Zenfone 10', codename: 'AI2302', unlock: 'Asus unlock tool (availability varies)', wait: 'Tool may be withdrawn', rootPart: 'init_boot', relock: 'Stock only', arb: 'Raw firmware downgrade risks', traps: 'Unlock tool discontinued for some models', roms: 'LineageOS (check wiki)' },
  { brand: 'Asus', model: 'ROG Phone 8', codename: 'AI2401', unlock: 'Asus unlock tool (availability varies)', wait: '—', rootPart: 'init_boot', relock: 'Stock only', arb: 'Never mix CN/global raw', traps: 'CN vs global firmware conversion bricks', roms: 'Stock debloated' },
];

export const PLAYBOOKS: [string, string][] = [
  ['Bootloop after flash', 'Reflash stock boot/init_boot + vbmeta from the exact build → wipe cache → only then factory reset.'],
  ['Stuck in fastboot', 'getvar:all, verify slot + unlocked, set_active to the known-good slot, reboot; reflash boot if the slot switch fails.'],
  ['Corrupt vbmeta', 'Flash stock vbmeta (exact build) without disable flags; on a custom ROM use its vbmeta; never mix builds.'],
  ['Wrong slot active', 'Bootloader → set-active:<other> → reboot. If both slots are bad, flash the full factory package.'],
  ['Failed OTA', 'Sideload the same-or-newer OTA in recovery; a downgrade OTA is rejected — format data only as a last resort.'],
  ['dm-verity corruption', 'Stock vbmeta + stock system/super from the exact build; disable-verity is a workaround, not a repair.'],
  ['iPhone stuck on Apple logo', 'Recovery mode → restore with idevicerestore. An update-style restore keeps data only for the same iOS build.'],
  ['iPhone error 4013 / 9', 'Cable, port and USB stack, then a DFU restore. Error 9 means the USB connection dropped mid-restore.'],
];

export const CHECKS: { id: string; label: string; detail: string }[] = [
  { id: 'battery', label: 'Battery above 50% (or plugged in)', detail: 'a dead phone mid-flash is how devices get bricked' },
  { id: 'backup', label: 'Full backup done', detail: 'unlock and erase wipe userdata' },
  { id: 'codename', label: 'Images match the exact device codename', detail: 'the compatibility gate blocks obvious mismatches' },
  { id: 'cable', label: 'Known-good USB data cable, direct port', detail: 'no hub, no charge-only cable' },
  { id: 'drivers', label: 'Drivers ready (WinUSB / udev)', detail: 'see Drivers for the exact rules' },
];

export const BACKUP_TARGETS: { id: string; label: string; remote: string; note: string }[] = [
  { id: 'persist', label: 'persist', remote: '/dev/block/by-name/persist', note: 'needs root; holds sensor calibration' },
  { id: 'modem', label: 'modem / EFS', remote: '/dev/block/by-name/modem', note: 'IMEI and radio calibration — back up first' },
  { id: 'boot', label: 'boot / init_boot (stock)', remote: '/dev/block/by-name/boot', note: 'your rollback image for root' },
  { id: 'sdcard', label: 'Internal storage', remote: '/sdcard/DCIM', note: 'photos and documents' },
  { id: 'debloat', label: 'Debloat snapshot', remote: '', note: 'exported as JSON from ADB → Debloat' },
];

export const PARTITION_LIST = ['boot', 'init_boot', 'vendor_boot', 'recovery', 'dtbo', 'vbmeta', 'vbmeta_system', 'super', 'system', 'vendor', 'product', 'userdata'];

export const DRIVER_NOTES: { title: string; body: string }[] = [
  { title: 'Linux (udev)', body: 'Install android-tools-adb android-tools-fastboot, then add a udev rule for the vendor IDs below and reload: sudo udevadm control --reload-rules && sudo udevadm trigger. Add yourself to plugdev.' },
  { title: 'Windows', body: 'Install the Google USB driver, then bind WinUSB to "Android Bootloader Interface" with Zadig if fastboot is not detected. WinUSB is required for fastboot; ADB uses the ADB driver.' },
  { title: 'macOS', body: 'brew install --cask android-platform-tools. If a device is not seen, adb kill-server && adb start-server. No udev rules needed.' },
  { title: 'iOS (libimobiledevice)', body: 'Linux: libimobiledevice-utils libirecovery-utils idevicerestore. macOS: brew install libimobiledevice idevicerestore libirecovery. Windows: run the backend in WSL2 with usbipd USB passthrough.' },
];

export const UDEV_RULE = ['18d1', '04e8', '2717', '2a70', '05c6', '22b8', '0fce', '1004', '0bb4', '12d1', '22d9', '0b05']
  .map((v) => `SUBSYSTEM=="usb", ATTR{idVendor}=="${v}", MODE="0666", GROUP="plugdev"`).join('\n');

export const BLOAT: { pkg: string; name: string; risk: 'safe' | 'caution' }[] = [
  { pkg: 'com.google.android.apps.tachyon', name: 'Google Meet', risk: 'safe' },
  { pkg: 'com.google.android.videos', name: 'Google TV', risk: 'safe' },
  { pkg: 'com.google.android.apps.magazines', name: 'Google News', risk: 'safe' },
  { pkg: 'com.facebook.katana', name: 'Facebook', risk: 'safe' },
  { pkg: 'com.facebook.appmanager', name: 'Facebook App Manager', risk: 'safe' },
  { pkg: 'com.microsoft.office.outlook', name: 'Outlook', risk: 'safe' },
  { pkg: 'com.amazon.appmanager', name: 'Amazon App Manager', risk: 'safe' },
  { pkg: 'com.samsung.android.bixby.agent', name: 'Bixby Voice', risk: 'caution' },
  { pkg: 'com.miui.player', name: 'Mi Music', risk: 'caution' },
  { pkg: 'com.oneplus.brickmode', name: 'OnePlus Zen Mode', risk: 'caution' },
];
