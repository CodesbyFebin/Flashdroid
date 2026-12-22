import React from 'react';
import {
  BatteryCharging,
  ChevronRight,
  Cpu,
  Download,
  HardDrive,
  Layers,
  LockOpen,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unlock,
  Usb,
  Zap,
  Power,
  LifeBuoy,
  Lock,
  Apple,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { localGates } from '../lib/gates';
import { fmtSize, hexSize, maskSerial } from '../lib/api';
import { ROMS, PARTITION_LIST } from '../data/catalog';
import { Card, CheckRow, Empty, Head, LiveDot, Logo, Pill, SegBar, Terminal } from '../components/ui';

const sourceLabel = (src: string | null): string => {
  if (!src) return 'the operating system';
  if (src.startsWith('fixture')) return 'the test fixture';
  if (src === 'system_profiler') return 'macOS system_profiler';
  if (src === 'lsusb') return 'lsusb';
  if (src === 'sysfs') return 'the Linux USB device tree';
  if (src === 'pnp') return 'Windows device manager';
  return src;
};

export const Dashboard: React.FC<{ go: (s: string) => void }> = ({ go }) => {
  const {
    device,
    devices,
    usb,
    usbSource,
    live,
    connect,
    disconnect,
    refresh,
    consent,
    queue,
    planGates,
    job,
    logs,
    online,
    health,
    runOperation,
    push,
  } = useApp();
  const gates = planGates && planGates.length ? planGates : localGates(device, consent, queue);
  const passed = gates.filter((g) => g.pass).length;

  const gv = device?.getvar || {};
  const android = device?.android || gv['ro.build.version.release'] || '—';
  const build = (device as unknown as { build?: string })?.build || gv['ro.build.id'] || '—';
  const rooted = (device as unknown as { rooted?: boolean })?.rooted;
  const serial = device?.serial || device?.udid || gv['serialno'] || '';
  const battery = Number(device?.battery);
  const batteryKnown = Number.isFinite(battery) && battery > 0;
  const codename = device?.codename || device?.productType || '';
  const model = device?.model || device?.productType || device?.codename || 'No device';
  const all = [...devices.android, ...devices.ios, ...devices.samsung, ...devices.qualcomm];
  const active = job && (job.status === 'running' || job.status === 'queued');
  const pct = job ? Math.round(job.progress || 0) : 0;
  const started = job?.startedAt ? new Date(job.startedAt).getTime() : 0;
  const elapsed = started
    ? Math.max(0, Math.round(((job?.endedAt ? new Date(job.endedAt).getTime() : Date.now()) - started) / 1000))
    : 0;
  const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const steps = [
    ['Detect device', 5],
    ['Verify package', 45],
    ['Gate check', 55],
    ['Flash', 92],
    ['Verify write', 98],
    ['Reboot', 100],
  ] as const;

  const reboot = async (mode: string) => {
    if (!device?.serial) {
      push('WARN', 'No device with a serial — connect one first.');
      return;
    }
    if (device.platform === 'android' && device.transport === 'adb') {
      await runOperation('adb.reboot', { serial: device.serial, mode }, { title: `Reboot (${mode || 'system'})` });
    } else if (device.serial) {
      await runOperation(
        'fastboot.reboot',
        { serial: device.serial, args: [mode ? `reboot-${mode}` : 'reboot'] },
        { title: 'Reboot' },
      );
    }
  };

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,.94fr)_minmax(0,1.04fr)_minmax(0,1.16fr)]">
      {/* ---------- column 1 ---------- */}
      <div className="flex min-w-0 flex-col gap-3">
        <Card>
          <Head
            icon={<Phone size={13} />}
            right={<Pill tone={device ? 'green' : 'red'}>{device ? 'CONNECTED' : 'OFFLINE'}</Pill>}
          >
            Device status
          </Head>
          <div className="flex items-start gap-3">
            <div className="relative flex h-[176px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[rgba(45,255,143,.4)] bg-[radial-gradient(circle_at_50%_30%,rgba(45,255,143,.18),rgba(2,10,5,.92)_70%)]">
              <span className="absolute left-1/2 top-1.5 h-[3px] w-7 -translate-x-1/2 rounded bg-[rgba(45,255,143,.35)]" />
              <Logo size={38} className="text-neon drop-shadow-[0_0_12px_rgba(45,255,143,.7)]" />
              <span className="absolute bottom-2 font-term text-[7px] tracking-[0.2em] text-neon opacity-80">
                FLASHDROID
              </span>
            </div>
            <div className="min-w-0">
              <div className="truncate text-[17px] font-bold leading-tight text-white">{model}</div>
              <div className="text-[11.5px] text-muted">{codename || '—'}</div>
              <div className={`mt-1.5 flex items-center gap-1.5 text-[10.5px] ${device ? 'text-neon' : 'text-danger'}`}>
                <Usb size={11} /> {device ? 'USB connected' : 'No USB device'}
              </div>
            </div>
          </div>
          <div className="mt-3">
            {[
              ['Android version', android],
              ['Build number', build],
              ['Serial number', serial ? maskSerial(serial) : '—'],
              ['Bootloader', device?.unlocked === undefined ? '—' : device.unlocked ? 'Unlocked' : 'Locked'],
              ['Root status', rooted === undefined ? '—' : rooted ? 'Rooted (su present)' : 'Not rooted'],
              ['Slot', device?.slot ? `${device.slot.toUpperCase()} (active)` : '—'],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between gap-3 border-b border-[rgba(45,255,143,.07)] py-1 last:border-0"
              >
                <span className="text-[11px] text-muted">{k}</span>
                <span
                  className={`text-right font-term text-[11px] ${/Unlocked|Rooted/.test(String(v)) ? 'text-neon' : 'text-[#e8fff1]'}`}
                >
                  {String(v)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 border-b border-[rgba(45,255,143,.07)] py-1">
              <span className="text-[11px] text-muted">Battery</span>
              <span className="flex items-center gap-2 font-term text-[11px] text-[#e8fff1]">
                {batteryKnown ? (
                  <>
                    {battery}%
                    <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                      <span className="block h-full bg-bright" style={{ width: `${battery}%` }} />
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-1">
              <span className="text-[11px] text-muted">Connection</span>
              <span className="font-term text-[11px] text-[#e8fff1]">
                {device ? `${device.transport.toUpperCase()} · ${device.state || 'ready'}` : 'not connected'}
              </span>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => refresh()}>
              <RefreshCw size={11} /> Refresh
            </button>
            <button className="btn btn-sm" onClick={() => disconnect()} disabled={!device}>
              <Power size={11} /> Disconnect
            </button>
          </div>
        </Card>


        <Card>
          <Head
            icon={<Usb size={13} />}
            right={
              <span className="flex items-center gap-1.5">
                <Pill tone={usb.length ? 'green' : 'dim'}>{usb.length} ON BUS</Pill>
                <Pill tone={live ? 'green' : 'amber'}>{live ? 'LIVE' : 'POLLING'}</Pill>
              </span>
            }
          >
            USB inventory
          </Head>
          <p className="mb-1.5 text-[10px] text-faint">
            What {sourceLabel(usbSource)} reports on the USB bus — including a phone that has not authorised ADB yet.
            This is observation only: it never authorises a device and never starts a job.
          </p>
          <div className="term-scroll max-h-[190px] overflow-auto" data-testid="usb-inventory">
            {usb.length === 0 && (
              <div className="py-2 text-[10.5px] text-faint">
                Nothing on the bus. Plug a cable in and this updates within a couple of seconds.
              </div>
            )}
            {usb.map((u) => {
              const authorised =
                devices.android.some((d) => d.serial && u.serial && d.serial === u.serial) ||
                devices.ios.some((d) => d.udid && u.serial && d.udid === u.serial);
              const needsAuth = u.phoneLikely && !authorised;
              return (
                <div
                  key={u.id}
                  className="flex items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1"
                  data-testid="usb-row"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] text-[#e6fff1]">{u.name}</span>
                      <Pill tone={u.kind === 'hub' ? 'dim' : u.kind === 'other' ? 'dim' : 'green'}>{u.kind}</Pill>
                      {needsAuth && <Pill tone="amber">NOT AUTHORISED</Pill>}
                    </span>
                    <span className="block truncate font-term text-[9px] text-faint">
                      {u.vendorId}:{u.productId}
                      {u.vendor ? ` · ${u.vendor}` : ''}
                      {u.serial ? ` · ${maskSerial(u.serial)}` : ''}
                      {u.bus ? ` · bus ${u.bus}` : ''}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          {usb.some((u) => u.phoneLikely && !devices.android.some((d) => d.serial && d.serial === u.serial)) && (
            <p className="mt-1.5 text-[10px] text-amber">
              A phone is on the bus but no transport can reach it. For ADB, accept the “Allow USB debugging” prompt on
              the device — that authorisation is the phone's decision, not this app's.
            </p>
          )}
        </Card>
        <Card>
          <Head
            icon={<ShieldCheck size={13} />}
            right={
              <Pill tone={passed === gates.length ? 'green' : 'red'}>
                {passed}/{gates.length} PASSED
              </Pill>
            }
          >
            Safety checks
          </Head>
          {gates.map((g) => (
            <CheckRow
              key={g.id}
              on={g.pass}
              title={g.label.replace(/^\d+\s*·\s*/, '')}
              detail={g.detail}
              right={<Pill tone={g.pass ? 'green' : 'red'}>{g.pass ? 'OK' : 'BLOCK'}</Pill>}
            />
          ))}
          <div
            className={`mt-2 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 font-term text-[10.5px] ${passed === gates.length ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.10)] text-neon' : 'border-[rgba(255,176,46,.45)] bg-[rgba(255,176,46,.08)] text-amber'}`}
          >
            <ShieldCheck size={12} />
            {passed === gates.length
              ? 'All checks passed — ready to flash'
              : `${gates.length - passed} check(s) blocking — open Safety`}
            <button className="ml-auto text-[10px] underline decoration-dotted" onClick={() => go('safety')}>
              review
            </button>
          </div>
        </Card>
      </div>

      {/* ---------- column 2 ---------- */}
      <div className="flex min-w-0 flex-col gap-3">
        <Card>
          <Head icon={<Layers size={13} />} right={<Pill tone="dim">{ROMS.length} catalogued</Pill>}>
            ROM library
          </Head>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {['Privacy', 'AOSP', 'Pixel-like', 'Customisation', 'Stock'].map((c) => (
              <button key={c} className="chip" onClick={() => go('roms')}>
                {c}
              </button>
            ))}
          </div>
          {ROMS.slice(0, 6).map((r) => {
            const fits = r.codenames.includes('*') || (codename ? r.codenames.includes(codename) : false);
            return (
              <div
                key={r.id}
                className="mb-1.5 flex items-center gap-2 rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(3,10,6,.5)] px-2 py-1.5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[rgba(45,255,143,.4)] bg-[rgba(45,255,143,.07)] font-term text-[10px] text-neon">
                  {r.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-semibold text-[#e8fff1]">
                    {r.name} <span className="font-term text-[10px] text-muted">{r.version}</span>
                  </div>
                  <div className="truncate font-term text-[9.5px] text-faint">
                    Android {r.android} · {r.site}
                    {fits ? ' · fits this device' : ''}
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => go('roms')}>
                  <Download size={10} /> Get
                </button>
              </div>
            );
          })}
          <p className="mt-1 text-[10px] leading-relaxed text-faint">
            No firmware or hash is invented here: pick the build from the official site, then paste its SHA-256 into the
            signature gate.
          </p>
        </Card>

        <Card>
          <Head icon={<Cpu size={13} />} right={<Pill tone="dim">{PARTITION_LIST.length} partitions</Pill>}>
            Partition list
          </Head>
          <table className="w-full border-collapse font-term text-[10.5px]">
            <thead>
              <tr className="text-left text-[8.5px] uppercase tracking-[0.12em] text-muted">
                <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2 font-semibold">Partition</th>
                <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2 font-semibold">Size</th>
                <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2 font-semibold">Type</th>
                <th className="border-b border-[rgba(45,255,143,.18)] py-1 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {PARTITION_LIST.slice(0, 8).map((p) => {
                const raw = gv[`partition-size:${p}`];
                const size = hexSize(raw);
                const type = ['userdata', 'system', 'vendor', 'product'].includes(p)
                  ? 'ext4'
                  : p === 'super'
                    ? 'sparse'
                    : 'raw';
                return (
                  <tr key={p} className="hover:bg-[rgba(45,255,143,.04)]">
                    <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-[#e8fff1]">{p}</td>
                    <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-muted">
                      {size ? fmtSize(size) : '—'}
                    </td>
                    <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-muted">{type}</td>
                    <td className="border-b border-[rgba(45,255,143,.06)] py-1 text-neon">Ready</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-2 flex gap-2">
            <button className="btn btn-sm" onClick={() => go('partitions')}>
              All partitions
            </button>
            <button className="btn btn-bright btn-sm" onClick={() => go('queue')}>
              Flash selected
            </button>
          </div>
        </Card>
      </div>

      {/* ---------- column 3 ---------- */}
      <div className="flex min-w-0 flex-col gap-3">
        <Card>
          <Head
            icon={<Unlock size={13} />}
            right={
              <span className="flex items-center gap-2 font-term text-[9px] text-muted">
                {active ? 'FLASHING…' : 'IDLE'}
                <span
                  className={`relative h-[18px] w-[34px] rounded-full border ${active ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.25)]' : 'border-[rgba(45,255,143,.18)] bg-white/5'}`}
                >
                  <span
                    className={`absolute top-[2px] h-3 w-3 rounded-full ${active ? 'right-[2px] bg-bright shadow-[0_0_8px_rgba(0,255,65,.8)]' : 'left-[2px] bg-faint'}`}
                  />
                </span>
              </span>
            }
          >
            Bootloader &amp; root controls
          </Head>
          <div className="grid grid-cols-2 gap-2">
            <button
              className="btn justify-start"
              onClick={() =>
                runOperation(
                  'fastboot.unlock',
                  { serial: device?.serial || '', args: ['flashing', 'unlock'] },
                  {
                    title: 'Unlock bootloader',
                    warning: 'This wipes userdata. The bootloader asks for confirmation on the phone.',
                  },
                )
              }
            >
              <LockOpen size={11} /> Unlock Bootloader
            </button>
            <button
              className="btn justify-start"
              onClick={() =>
                runOperation(
                  'fastboot.lock',
                  { serial: device?.serial || '', args: ['flashing', 'lock'] },
                  { title: 'Relock bootloader', warning: 'Never lock on a modified system — it can refuse to boot.' },
                )
              }
            >
              <Lock size={11} /> Relock Bootloader
            </button>
            <button className="btn justify-start" onClick={() => reboot('bootloader')}>
              <Zap size={11} /> Reboot to Fastboot
            </button>
            <button className="btn justify-start" onClick={() => reboot('recovery')}>
              <LifeBuoy size={11} /> Reboot to Recovery
            </button>
            <button className="btn justify-start" onClick={() => go('root')}>
              <ShieldCheck size={11} /> Install Magisk <Pill tone="dim">GUIDE</Pill>
            </button>
            <button className="btn justify-start" onClick={() => go('root')}>
              <ShieldCheck size={11} /> Install KernelSU <Pill tone="dim">GUIDE</Pill>
            </button>
          </div>
          <button className="btn btn-bright mt-2 w-full" onClick={() => go('queue')}>
            <Zap size={13} /> Flash Boot Image
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              className="btn justify-start"
              onClick={() =>
                runOperation(
                  'adb.reboot',
                  { serial: device?.serial || '', mode: 'edl' },
                  { title: 'Reboot to EDL', warning: 'EDL is a service mode; only use it with the right loader.' },
                )
              }
            >
              <Cpu size={11} /> EDL Mode
            </button>
            <button className="btn justify-start" onClick={() => reboot('')}>
              <Power size={11} /> ADB Reboot
            </button>
          </div>
        </Card>

        <Card>
          <Head
            icon={<Zap size={13} />}
            right={
              <Pill tone={active ? 'green' : 'dim'}>
                {active ? 'FLASHING…' : job ? String(job.status).toUpperCase() : 'IDLE'}
              </Pill>
            }
          >
            Flash progress
          </Head>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold text-[#e8fff1]">
                {job ? job.title : 'No active job'}
              </div>
              <div className="font-term text-[9.5px] text-faint">Target: {job?.device?.name || codename || '—'}</div>
            </div>
            <div className="font-term text-[30px] font-extrabold leading-none text-bright drop-shadow-[0_0_16px_rgba(0,255,65,.35)]">
              {pct}%
            </div>
          </div>
          <SegBar pct={pct} className="my-2" cells={34} h={13} />
          <div className="grid grid-cols-4 gap-1.5">
            {[
              ['Speed', active ? job?.phase || 'working' : '—'],
              ['Transferred', `${pct}%`],
              ['ETA', '—'],
              ['Elapsed', mmss(elapsed)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-md border border-[rgba(45,255,143,.18)] px-1.5 py-1">
                <div className="text-[8px] uppercase tracking-[0.1em] text-muted">{l}</div>
                <div className="truncate font-term text-[10px] text-[#e8fff1]">{v}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-1">
            {steps.map(([label, at]) => {
              const done = !!job && pct >= at && job.status === 'done';
              const act = !!job && pct < at && pct >= at - 45;
              return (
                <div key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span
                    className={`flex h-[14px] w-[14px] items-center justify-center rounded-full border text-[8px] ${done ? 'border-neon bg-[rgba(45,255,143,.2)] text-neon' : act ? 'border-neon text-neon shadow-[0_0_0_3px_rgba(45,255,143,.15)]' : 'border-[rgba(45,255,143,.18)] text-faint'}`}
                  >
                    {done ? '✓' : ''}
                  </span>
                  <span
                    className={`text-center text-[7.5px] leading-tight ${done || act ? 'text-neon' : 'text-faint'}`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <Head icon={<Smartphone size={13} />} right={<LiveDot />}>
            Live terminal console
          </Head>
          <Terminal logs={logs} height={150} lines={14} />
          <div className="mt-2 flex gap-2">
            <button className="btn btn-sm" onClick={() => go('logs')}>
              Open full log
            </button>
            <button className="btn btn-sm" onClick={() => go('receipts')}>
              Verify receipts
            </button>
          </div>
        </Card>

        <Card>
          <Head
            icon={<Apple size={13} />}
            right={
              <Pill tone={health?.ready.ios ? 'green' : 'amber'}>{health?.ready.ios ? 'READY' : 'TOOLCHAIN'}</Pill>
            }
          >
            iOS &amp; backend
          </Head>
          <div className="flex flex-wrap gap-1.5">
            {all.length === 0 && (
              <Empty>
                {online
                  ? 'No device on USB. Plug in a phone (bootloader or USB debugging) or an iPhone, then refresh.'
                  : 'Backend offline — run node server/index.js'}
              </Empty>
            )}
            {all.map((d) => (
              <button
                key={d.id}
                data-testid="device-chip"
                className={`chip ${device?.id === d.id ? 'chip-on' : ''}`}
                onClick={() => connect(d.id)}
              >
                {d.codename || d.productType || d.model || d.serial || d.port || 'device'} ·{' '}
                {d.state === 'unauthorized' ? 'UNAUTH' : d.transport}
              </button>
            ))}
          </div>
          <button className="btn btn-sm mt-2" onClick={() => go('ios')}>
            <Apple size={11} /> iOS restore <ChevronRight size={11} />
          </button>
          <button className="btn btn-sm mt-2 ml-2" onClick={() => go('tools')}>
            <HardDrive size={11} /> Package lab
          </button>
          <div className="mt-2 flex items-center gap-2 text-[10px] text-muted">
            <BatteryCharging size={11} /> backend {health ? `v${health.version}` : 'offline'} ·{' '}
            {health?.missingTools.length || 0} tool(s) missing
          </div>
        </Card>
      </div>
    </div>
  );
};
