import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Apple,
  ArrowRight,
  CircleDot,
  FolderOpen,
  HardDrive,
  HeartPulse,
  LifeBuoy,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Square,
  Timer,
  Zap,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { DFU_MODELS, ITUNES_ERRORS, REC_CATALOG } from '../data/suites';
import { Card, Empty, Head, Pill } from '../components/ui';

/* ================= Android recovery ================= */
const RecoveryPlus: React.FC = () => {
  const { device, runOperation, busy, push } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<'recovery' | 'vendor_boot'>('recovery');
  const [fs, setFs] = useState<'ext4' | 'f2fs'>('ext4');
  const [vbmeta, setVbmeta] = useState<File | null>(null);
  const recRef = useRef<HTMLInputElement>(null);
  const vbRef = useRef<HTMLInputElement>(null);
  const serial = device?.serial;

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<HeartPulse size={13} />} right={<Pill tone="dim">ANDROID</Pill>}>
          Recovery catalog
        </Head>
        <div className="term-scroll overflow-x-auto">
          <table className="w-full border-collapse font-term text-[10.5px]">
            <thead>
              <tr className="text-left text-[8.5px] uppercase tracking-[0.12em] text-muted">
                {['Recovery', 'Version', 'Style', 'A/B', 'Data decrypt', 'MTP', 'Sideload', 'Backs up'].map((h) => (
                  <th key={h} className="border-b border-[rgba(45,255,143,.18)] py-1 pr-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REC_CATALOG.map((r) => (
                <tr key={r.id} className="hover:bg-[rgba(45,255,143,.04)]">
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-[#e8fff1]">{r.name}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.version}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.style}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.ab}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.decrypt}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3">
                    {r.mtp ? <span className="text-neon">yes</span> : <span className="text-faint">no</span>}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3">
                    {r.sideload ? <span className="text-neon">yes</span> : <span className="text-faint">no</span>}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 text-muted">{r.backup}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[10px] text-faint">
          Boot vs flash: <b className="text-[#dff6e8]">boot</b> runs the image once from RAM and writes nothing — the
          safe way to try a recovery. <b className="text-[#dff6e8]">Flash</b> writes it to a partition, which on A/B
          devices is usually <span className="font-term">vendor_boot</span> or a dedicated recovery partition, and it
          can be overwritten by the next OTA.
        </p>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <Head
            icon={<LifeBuoy size={13} />}
            right={
              <Pill tone={device?.transport === 'fastboot' ? 'green' : 'amber'}>
                {device?.transport === 'fastboot' ? 'FASTBOOT' : 'NEEDS FASTBOOT'}
              </Pill>
            }
          >
            Boot or flash a recovery
          </Head>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={recRef} type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <button className="btn btn-sm" onClick={() => recRef.current?.click()}>
              <FolderOpen size={11} /> {file ? file.name : 'Choose recovery .img…'}
            </button>
            <select
              className="inp !w-auto !py-1 text-[11px]"
              value={target}
              onChange={(e) => setTarget(e.target.value as 'recovery' | 'vendor_boot')}
            >
              <option value="recovery">partition: recovery</option>
              <option value="vendor_boot">partition: vendor_boot (A/B)</option>
            </select>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className="btn btn-sm"
              disabled={!file || busy || !serial}
              onClick={() =>
                serial &&
                file &&
                runOperation('fastboot.boot', { serial }, { file, hashAcknowledged: true, title: 'Boot recovery once' })
              }
            >
              <Play size={11} /> Boot once (no write)
            </button>
            <button
              className="btn btn-bright btn-sm"
              disabled={!file || busy || !serial}
              onClick={() =>
                serial &&
                file &&
                runOperation(
                  'fastboot.flash',
                  { serial, partition: target },
                  { file, hashAcknowledged: true, title: `Flash ${target}` },
                )
              }
            >
              <Zap size={11} /> Flash {target}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-faint">
            Boot-once leaves the device untouched; a failed boot just needs a power cycle.
          </p>
        </Card>

        <Card>
          <Head icon={<HardDrive size={13} />} right={<Pill tone="red">DESTRUCTIVE</Pill>}>
            Format data / vbmeta
          </Head>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="inp !w-auto !py-1 text-[11px]"
              value={fs}
              onChange={(e) => setFs(e.target.value as 'ext4' | 'f2fs')}
            >
              <option value="ext4">ext4</option>
              <option value="f2fs">f2fs</option>
            </select>
            <button
              className="btn btn-danger btn-sm"
              disabled={busy || !serial}
              onClick={() =>
                serial &&
                runOperation(
                  'fastboot.format',
                  { serial, partition: 'userdata', fs, args: [`format:${fs}:userdata`] },
                  {
                    title: `Format userdata (${fs})`,
                    warning: 'Formatting userdata erases every app and file. There is no undo.',
                  },
                )
              }
            >
              <ShieldAlert size={11} /> Format data ({fs})
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              ref={vbRef}
              type="file"
              className="hidden"
              onChange={(e) => setVbmeta(e.target.files?.[0] || null)}
            />
            <button className="btn btn-sm" onClick={() => vbRef.current?.click()}>
              <FolderOpen size={11} /> {vbmeta ? vbmeta.name : 'Choose vbmeta.img…'}
            </button>
            <button
              className="btn btn-sm"
              disabled={!vbmeta || busy || !serial}
              onClick={() =>
                serial &&
                vbmeta &&
                runOperation(
                  'fastboot.flash',
                  { serial, partition: 'vbmeta' },
                  {
                    file: vbmeta,
                    hashAcknowledged: true,
                    title: 'Flash vbmeta',
                    warning:
                      'A vbmeta that does not match the system images leaves the device unable to boot. Keep the stock one.',
                  },
                )
              }
            >
              Flash vbmeta
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-faint">
            Disabling verity is a workaround, not a repair: flash the stock vbmeta of the exact build first.
          </p>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <Head icon={<CircleDot size={13} />} right={<Pill tone="dim">GUIDED</Pill>}>
            DSU / GSI loader
          </Head>
          <p className="text-[11px] text-muted">
            Dynamic System Updates install a GSI next to the current system, so you can try it and reboot back. This
            tool prints the exact commands — a GSI image has to be pushed by you, with the size of your own partition in
            mind.
          </p>
          <pre className="mt-2 overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10px] leading-relaxed text-[#cfe9d8]">{`adb push system.img /data/local/tmp/system.img
adb shell am start-activity \\
  -n com.android.dynsystem/com.android.dynsystem.VerificationActivity \\
  -a android.os.image.action.START_INSTALL \\
  -d file:///data/local/tmp/system.img \\
  --el KEY_SYSTEM_SIZE <bytes> --el KEY_USERDATA_SIZE <bytes>
# after the install finishes: Settings → System → Developer options → DSU loader → Restart`}</pre>
        </Card>

        <Card>
          <Head icon={<RefreshCw size={13} />}>Recovery loop / no-boot tree</Head>
          <div className="space-y-1 text-[11px] text-muted">
            <p>
              <b className="text-[#e6fff1]">Recovery → reboot → recovery?</b> The boot image or vbmeta is wrong for the
              build. Flash stock boot + vbmeta of the exact build, then boot.
            </p>
            <p>
              <b className="text-[#e6fff1]">Hangs on the logo?</b> Boot into recovery → wipe cache only (never data
              first) → reboot. If it loops, the system partition is damaged: reflash the factory package.
            </p>
            <p>
              <b className="text-[#e6fff1]">Fastboot says "not allowed in locked state"?</b> The bootloader is locked:
              unlock (wipes data) or flash only signed images.
            </p>
            <p>
              <b className="text-[#e6fff1]">A/B device boots the other slot?</b>{' '}
              <span className="font-term">fastboot --set-active=a|b</span>, then reboot. If both slots are broken, flash
              the full package.
            </p>
            <p>
              <b className="text-[#e6fff1]">"dm-verity corruption" on boot?</b> Stock vbmeta + stock system from the
              same build. Mixing builds causes this.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
};

/* ================= iOS: DFU helper + errors ================= */
const DfuHelper: React.FC = () => {
  const { runOperation, busy, push, device } = useApp();
  const [model, setModel] = useState(DFU_MODELS[0].id);
  const [step, setStep] = useState(-1);
  const [pct, setPct] = useState(0);
  const timer = useRef<number | null>(null);
  const steps = useMemo(() => DFU_MODELS.find((m) => m.id === model)!.steps, [model]);

  useEffect(
    () => () => {
      if (timer.current) window.clearInterval(timer.current);
    },
    [],
  );

  const start = () => {
    if (timer.current) window.clearInterval(timer.current);
    setStep(0);
    setPct(0);
    push('INFO', `DFU helper started: ${DFU_MODELS.find((m) => m.id === model)!.label} — follow the timer`);
    const per = 5000;
    let i = 0;
    setStep(0);
    timer.current = window.setInterval(() => {
      setPct((p) => {
        if (p >= 100) {
          i++;
          if (i >= steps.length) {
            window.clearInterval(timer.current!);
            setStep(steps.length);
            push(
              'OK',
              'DFU sequence complete — the screen must stay BLACK. If it shows the Apple logo, you are in recovery, not DFU.',
            );
            return 100;
          }
          setStep(i);
          return 0;
        }
        return p + 2;
      });
    }, 100);
  };
  const stop = () => {
    if (timer.current) window.clearInterval(timer.current);
    setStep(-1);
    setPct(0);
  };

  return (
    <Card>
      <Head icon={<Timer size={13} />} right={<Pill tone="dim">GUIDED · TIMER</Pill>}>
        DFU helper
      </Head>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="inp !w-auto !py-1 text-[11px]"
          value={model}
          onChange={(e) => {
            setModel(e.target.value);
            stop();
          }}
        >
          {DFU_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button className="btn btn-sm" onClick={start}>
          <Play size={11} /> Start
        </button>
        <button className="btn btn-sm" onClick={stop}>
          <Square size={11} /> Stop
        </button>
        <button
          className="btn btn-sm"
          disabled={busy}
          onClick={() =>
            runOperation('ios.enter-recovery', { udid: device?.udid || '' }, { title: 'Enter recovery mode' })
          }
        >
          Enter recovery
        </button>
        <button
          className="btn btn-sm"
          disabled={busy}
          onClick={() => runOperation('ios.exit-recovery', {}, { title: 'Exit recovery' })}
        >
          Exit recovery
        </button>
      </div>
      <ol className="mt-2 space-y-1">
        {steps.map((s, i) => (
          <li
            key={s}
            className={`flex items-center gap-2 rounded-md border px-2 py-1 text-[11px] ${i === step ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.08)] text-neon' : i < step ? 'border-transparent text-faint line-through' : 'border-transparent text-muted'}`}
          >
            <span className="font-term text-[9px]">{i + 1}</span>
            {s}
            {i === step && <span className="ml-auto font-term text-[9px]">{pct}%</span>}
          </li>
        ))}
      </ol>
      <div className="mt-2 h-1.5 overflow-hidden rounded bg-white/10">
        <div
          className="h-full bg-bright transition-all"
          style={{ width: `${step < 0 ? 0 : ((step + pct / 100) / steps.length) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-[10px] text-faint">
        A black screen is the success signal for DFU. This is guidance with a timer — nothing is sent to the phone.
      </p>
    </Card>
  );
};

const ErrorDecoder: React.FC = () => {
  const [q, setQ] = useState('');
  const list = ITUNES_ERRORS.filter((e) => (e.code + e.cause + e.fix).toLowerCase().includes(q.toLowerCase()));
  return (
    <Card>
      <Head icon={<Search size={13} />} right={<Pill tone="dim">{ITUNES_ERRORS.length} codes</Pill>}>
        iTunes / Finder error decoder
      </Head>
      <input
        className="inp !py-1 font-term text-[11px]"
        placeholder="4013, 9, 3194, 2005, -1, 56…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="term-scroll mt-2 max-h-[260px] overflow-auto">
        {list.length === 0 && (
          <Empty>
            No code matches “{q}”. Apple's list is longer; the pattern (USB, signing, NAND) is usually the same.
          </Empty>
        )}
        {list.map((e) => (
          <div key={e.code} className="border-b border-[rgba(45,255,143,.06)] py-1.5">
            <div className="flex items-center gap-2 font-term text-[11px]">
              <span className="text-neon">Error {e.code}</span>
              <span className="text-muted">{e.cause}</span>
            </div>
            <p className="text-[10.5px] text-faint">→ {e.fix}</p>
          </div>
        ))}
      </div>
    </Card>
  );
};

export const RecoveryPlusSection: React.FC = () => (
  <div className="flex flex-col gap-3">
    <Card>
      <Head icon={<HeartPulse size={13} />} right={<Pill tone="green">RECOVERY+</Pill>}>
        Recovery, DFU and restore errors
      </Head>
      <p className="text-[11.5px] leading-relaxed text-muted">
        Android recoveries boot or flash through the real fastboot on the backend. The iOS side is honest about what it
        is: DFU timing guidance, recovery-mode control and a real{' '}
        <span className="font-term text-neon">idevicerestore</span> restore. An iPhone restore needs an Apple-signed
        IPSW — the error decoder tells you which failure you are looking at.
      </p>
    </Card>
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <DfuHelper />
      <ErrorDecoder />
    </div>
    <RecoveryPlus />
    <Card>
      <Head icon={<Apple size={13} />} right={<Pill tone="dim">RESTORE VS UPDATE</Pill>}>
        Restore or update?
      </Head>
      <p className="text-[11px] text-muted">
        <b className="text-[#e6fff1]">Restore</b> erases the device and installs the signed IPSW — the only option when
        the boot chain is broken. <b className="text-[#e6fff1]">Update</b> keeps user data, but only when the same iOS
        build is still being signed and the device boots. idevicerestore does a restore; for an update-style install,
        use Finder/iTunes or Apple Devices on the same build.
      </p>
    </Card>
  </div>
);

export const RecoveryPlusCards = { Zap, Smartphone, ArrowRight };
