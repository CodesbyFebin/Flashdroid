import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Download,
  Eraser,
  FileArchive,
  FolderOpen,
  HardDrive,
  Layers,
  LifeBuoy,
  ListOrdered,
  Play,
  Power,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal as TermIcon,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useApp, PARTITION_GUESS } from '../lib/app';
import { api, fmtSize, hexSize, maskSerial } from '../lib/api';
import { BACKUP_TARGETS, BLOAT, PARTITION_LIST, PLAYBOOKS } from '../data/catalog';
import { Card, Empty, Head, LiveDot, Pill, SegBar, Terminal } from '../components/ui';

const useSerial = () => {
  const { device, push } = useApp();
  const serial = device?.serial;
  const guard = (): string | null => {
    if (!serial) {
      push('WARN', 'No device with a serial — connect one from the Dashboard.');
      return null;
    }
    return serial;
  };
  return { device, serial, guard };
};

/* ---------------- Fastboot ---------------- */
export const Fastboot: React.FC = () => {
  const { device, runOperation, push, busy } = useApp();
  const { serial, guard } = useSerial();
  const [raw, setRaw] = useState('getvar:all');
  const [out, setOut] = useState('');
  const [partition, setPartition] = useState('boot');
  const [file, setFile] = useState<File | null>(null);
  const [expected, setExpected] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const gv = device?.getvar || {};

  const runRaw = async () => {
    const s = guard();
    if (!s) return;
    try {
      const r = await api.fastboot(s, raw.split(/\s+/).filter(Boolean));
      setOut(r.out);
      push(r.ok ? 'OK' : 'WARN', `fastboot ${raw} ${r.ok ? 'ok' : 'failed'}`);
    } catch (e) {
      push('ERR', (e as Error).message);
      setOut((e as Error).message);
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head
          icon={<Zap size={13} />}
          right={
            <Pill tone={device?.transport === 'fastboot' ? 'green' : 'amber'}>
              {device?.transport === 'fastboot' ? 'LIVE' : 'NOT IN FASTBOOT'}
            </Pill>
          }
        >
          Read-only fastboot console
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Only getvar-class commands run here. Anything that writes goes through a plan, the typed word and a receipt.
        </p>
        <div className="flex gap-2">
          <input
            className="inp font-term"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="getvar:all"
          />
          <button className="btn" onClick={runRaw}>
            <Play size={11} /> Run
          </button>
        </div>
        <pre className="term-scroll mt-2 max-h-[260px] overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2.5 font-term text-[10.5px] leading-relaxed text-[#cfe9d8]">
          {out || 'no output yet'}
        </pre>
      </Card>

      <Card>
        <Head icon={<Layers size={13} />} right={<Pill tone="dim">{Object.keys(gv).length} vars</Pill>}>
          Device variables
        </Head>
        {Object.keys(gv).length === 0 ? (
          <Empty>Connect a device in bootloader mode and run getvar:all.</Empty>
        ) : (
          <div className="term-scroll max-h-[300px] overflow-auto">
            {Object.entries(gv)
              .slice(0, 60)
              .map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-3 border-b border-[rgba(45,255,143,.06)] py-0.5 font-term text-[10px]"
                >
                  <span className="text-muted">{k}</span>
                  <span className="truncate text-[#e8fff1]">{String(v)}</span>
                </div>
              ))}
          </div>
        )}
      </Card>

      <Card>
        <Head icon={<Upload size={13} />} right={<Pill tone="dim">PLANNED</Pill>}>
          Flash a partition image
        </Head>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-muted">Partition</span>
            <select className="inp" value={partition} onChange={(e) => setPartition(e.target.value)}>
              {PARTITION_LIST.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-muted">Image</span>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                if (f) setPartition(PARTITION_GUESS(f.name));
              }}
            />
            <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <FolderOpen size={11} /> {file ? file.name : 'Choose…'}
            </button>
          </label>
        </div>
        <input
          className="inp mt-2 font-term"
          placeholder="expected SHA-256 (recommended)"
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
        />
        <button
          className="btn btn-bright mt-2"
          disabled={busy || !file}
          onClick={async () => {
            const s = guard();
            if (!s || !file) return;
            await runOperation(
              'fastboot.flash',
              { serial: s, partition },
              { file, expectedSha256: expected || undefined, hashAcknowledged: !expected, title: `Flash ${partition}` },
            );
          }}
        >
          <Zap size={12} /> Plan &amp; flash {partition}
        </button>
        <p className="mt-1.5 text-[10px] text-faint">
          The server re-hashes the file, checks it against the partition size and refuses protected partitions.
        </p>
      </Card>

      <Card>
        <Head icon={<Power size={13} />}>Other bootloader actions</Head>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['Reboot to system', ['reboot'], 'fastboot.reboot'],
              ['Reboot to bootloader', ['reboot-bootloader'], 'fastboot.reboot'],
              ['Reboot to fastbootd', ['reboot-fastboot'], 'fastboot.reboot'],
              ['Reboot to recovery', ['reboot-recovery'], 'fastboot.reboot'],
              ['Unlock bootloader', ['flashing', 'unlock'], 'fastboot.unlock'],
              ['Relock bootloader', ['flashing', 'lock'], 'fastboot.lock'],
            ] as [string, string[], string][]
          ).map(([label, args, kind]) => (
            <button
              key={label}
              className="btn justify-start"
              onClick={() => {
                const s = guard();
                if (s) runOperation(kind, { serial: s, args }, { title: label });
              }}
            >
              <Power size={11} /> {label}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            className="btn btn-danger justify-start"
            onClick={() => {
              const s = guard();
              if (s)
                runOperation(
                  'fastboot.erase',
                  { serial: s, partition, args: ['erase', partition] },
                  { title: `Erase ${partition}` },
                );
            }}
          >
            <Eraser size={11} /> Erase {partition}
          </button>
          <button
            className="btn justify-start"
            onClick={() => {
              const s = guard();
              if (s)
                runOperation(
                  'fastboot.format',
                  { serial: s, partition, fs: 'ext4', args: [`format:ext4:${partition}`] },
                  { title: `Format ${partition}` },
                );
            }}
          >
            <HardDrive size={11} /> Format {partition}
          </button>
        </div>
      </Card>
    </div>
  );
};

/* ---------------- ADB ---------------- */
export const Adb: React.FC = () => {
  const { device, runOperation, push, logs } = useApp();
  const { serial, guard } = useSerial();
  const [cmd, setCmd] = useState('id');
  const [lines, setLines] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [pushFile, setPushFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const runShell = async () => {
    const s = guard();
    if (!s || !cmd.trim()) return;
    setLines((l) => [...l, `$ ${cmd}`]);
    try {
      const r = await api.shell(s, cmd);
      setLines((l) => [...l, r.out || '(no output)']);
      push(r.ok ? 'OK' : 'WARN', `adb shell ${cmd} ${r.ok ? 'ok' : 'failed'}`);
    } catch (e) {
      setLines((l) => [...l, 'error: ' + (e as Error).message]);
      push('ERR', (e as Error).message);
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head
          icon={<TermIcon size={13} />}
          right={
            <Pill tone={device?.transport === 'adb' ? 'green' : 'amber'}>
              {device?.transport === 'adb' ? 'AUTHORIZED' : 'NOT ADB'}
            </Pill>
          }
        >
          ADB shell (read-only)
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Runs on the backend with your real adb. State-changing commands (uninstall, install, push, sideload) run as
          gated jobs instead.
        </p>
        <div className="flex gap-2">
          <input
            className="inp font-term"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runShell();
            }}
          />
          <button className="btn" onClick={runShell}>
            <Play size={11} /> Run
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            'id',
            'getprop ro.product.device',
            'getprop ro.build.version.release',
            'pm list packages -3',
            'df -h',
            'dumpsys battery',
          ].map((c) => (
            <button key={c} className="chip" onClick={() => setCmd(c)}>
              {c}
            </button>
          ))}
        </div>
        <pre className="term-scroll mt-2 h-[190px] overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2.5 font-term text-[11px] leading-relaxed text-[#cfe9d8]">
          {lines.join('\n') || 'no commands yet'}
        </pre>
      </Card>

      <Card>
        <Head icon={<Archive size={13} />} right={<Pill tone="dim">{selected.length} selected</Pill>}>
          Debloat (reversible)
        </Head>
        <div className="term-scroll max-h-[210px] overflow-auto pr-1">
          {BLOAT.map((b) => (
            <label
              key={b.pkg}
              className="flex items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1 text-[11px]"
            >
              <input
                type="checkbox"
                checked={selected.includes(b.pkg)}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, b.pkg] : s.filter((x) => x !== b.pkg)))}
              />
              <span className="flex-1 truncate text-[#e8fff1]">{b.name}</span>
              <Pill tone={b.risk === 'safe' ? 'green' : 'amber'}>{b.risk}</Pill>
            </label>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <button
            className="btn btn-sm"
            disabled={!selected.length}
            onClick={() => {
              const s = guard();
              if (s)
                runOperation(
                  'adb.debloat',
                  { serial: s, packages: selected },
                  { title: `Debloat ${selected.length} package(s)` },
                );
            }}
          >
            <Trash2 size={11} /> Remove
          </button>
          <button
            className="btn btn-sm"
            disabled={!selected.length}
            onClick={() => {
              const s = guard();
              if (s)
                runOperation(
                  'adb.restore-package',
                  { serial: s, packages: selected },
                  { title: `Restore ${selected.length} package(s)` },
                );
            }}
          >
            <RefreshCw size={11} /> Restore
          </button>
        </div>
        <p className="mt-1.5 text-[10px] text-faint">
          pm uninstall --user 0 / pm install-existing — no root, no unlock, fully reversible.
        </p>
      </Card>

      <Card>
        <Head icon={<Upload size={13} />}>Push a file</Head>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => setPushFile(e.target.files?.[0] || null)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <FolderOpen size={11} /> {pushFile ? pushFile.name : 'Choose file…'}
          </button>
          <button
            className="btn btn-sm"
            disabled={!pushFile}
            onClick={() => {
              const s = guard();
              if (s && pushFile)
                runOperation(
                  'adb.push',
                  { serial: s, remote: '/sdcard/Download/' },
                  { file: pushFile, title: 'Push to /sdcard/Download/' },
                );
            }}
          >
            <Upload size={11} /> Push
          </button>
        </div>
      </Card>

      <Card>
        <Head icon={<TermIcon size={13} />} right={<LiveDot />}>
          Session log
        </Head>
        <Terminal logs={logs} height={150} lines={10} />
      </Card>
    </div>
  );
};

/* ---------------- Flash queue ---------------- */
export const Queue: React.FC = () => {
  const { queue, addFiles, removeFile, clearQueue, runOperation, device, push, busy, consent } = useApp();
  const [drag, setDrag] = useState(false);
  const [expected, setExpected] = useState<Record<string, string>>({});

  const flashAll = async () => {
    if (!device?.serial) {
      push('WARN', 'Connect a device in bootloader mode first.');
      return;
    }
    for (const item of queue) {
      if (item.status === 'done') continue;
      const job = await runOperation(
        'fastboot.flash',
        { serial: device.serial, partition: item.partition },
        {
          file: item.file,
          expectedSha256: expected[item.id] || undefined,
          hashAcknowledged: !expected[item.id],
          title: `Flash ${item.partition} ← ${item.name}`,
        },
      );
      if (!job || job.status !== 'done') {
        push('ERR', 'queue stopped at ' + item.name);
        break;
      }
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<ListOrdered size={13} />} right={<Pill tone="dim">{queue.length} queued</Pill>}>
          Flash queue
        </Head>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
          className={`mb-2 rounded-xl border-2 border-dashed p-5 text-center transition ${drag ? 'border-neon bg-[rgba(45,255,143,.08)]' : 'border-[rgba(45,255,143,.22)]'}`}
        >
          <input
            id="queue-files"
            data-testid="queue-input"
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
            }}
          />
          <p className="text-[12px] text-[#e8fff1]">Drop .img / .zip / payload files here</p>
          <p className="mt-0.5 text-[10.5px] text-muted">
            Each file is hashed in the browser, re-hashed by the server, and refused if the hash differs.
          </p>
          <label htmlFor="queue-files" className="btn btn-sm mt-2 inline-flex cursor-pointer">
            Choose files…
          </label>
        </div>
        {queue.length === 0 ? (
          <Empty>Queue is empty.</Empty>
        ) : (
          <div className="flex flex-col gap-1.5">
            {queue.map((q) => (
              <div
                key={q.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(3,10,6,.5)] px-2 py-1.5"
              >
                <FileArchive size={13} className="text-neon" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-semibold text-[#e8fff1]">{q.name}</div>
                  <div className="truncate font-term text-[9.5px] text-faint">
                    {fmtSize(q.size)} · {q.partition} · sha256 {q.sha256 ? q.sha256.slice(0, 16) + '…' : 'hashing…'}
                  </div>
                </div>
                <select
                  className="inp !w-auto !py-1 text-[10px]"
                  value={q.partition}
                  onChange={(e) => {
                    const v = e.target.value;
                    (q as unknown as { partition: string }).partition = v;
                    push('INFO', `${q.name} → ${v}`);
                  }}
                >
                  {PARTITION_LIST.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  className="inp !w-[180px] !py-1 font-term text-[10px]"
                  placeholder="expected sha256"
                  value={expected[q.id] || ''}
                  onChange={(e) => setExpected((x) => ({ ...x, [q.id]: e.target.value }))}
                />
                <Pill tone={q.status === 'done' ? 'green' : q.status === 'failed' ? 'red' : 'dim'}>{q.status}</Pill>
                <button className="btn btn-sm" onClick={() => removeFile(q.id)}>
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            data-testid="queue-flash"
            className="btn btn-bright"
            disabled={busy || !queue.length || !device}
            onClick={flashAll}
          >
            <Zap size={12} /> Plan &amp; flash queue
          </button>
          <button className="btn" onClick={clearQueue} disabled={!queue.length}>
            Clear
          </button>
          <span className="ml-auto self-center text-[10px] text-muted">
            {consent.checklist ? 'checklist done' : 'checklist incomplete'} ·{' '}
            {consent.backup ? 'backup ack' : 'no backup ack'}
          </span>
        </div>
      </Card>
      <Card>
        <Head icon={<TermIcon size={13} />} right={<LiveDot />}>
          Progress
        </Head>
        <Terminal logs={useApp().logs} height={200} lines={16} />
      </Card>
    </div>
  );
};

/* ---------------- Partitions ---------------- */
export const Partitions: React.FC = () => {
  const { device, runOperation, push, busy } = useApp();
  const { serial, guard } = useSerial();
  const [file, setFile] = useState<File | null>(null);
  const [partition, setPartition] = useState('boot');
  const fileRef = useRef<HTMLInputElement>(null);
  const gv = device?.getvar || {};

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<Layers size={13} />} right={<Pill tone="dim">{PARTITION_LIST.length} partitions</Pill>}>
          Partition table
        </Head>
        <table className="w-full border-collapse font-term text-[10.5px]">
          <thead>
            <tr className="text-left text-[8.5px] uppercase tracking-[0.12em] text-muted">
              <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2">Partition</th>
              <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2">Size</th>
              <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2">Type</th>
              <th className="border-b border-[rgba(45,255,143,.18)] py-1 pr-2">Slot</th>
              <th className="border-b border-[rgba(45,255,143,.18)] py-1">Action</th>
            </tr>
          </thead>
          <tbody>
            {PARTITION_LIST.map((p) => {
              const size = hexSize(gv[`partition-size:${p}`]);
              return (
                <tr key={p} className="hover:bg-[rgba(45,255,143,.04)]">
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-[#e8fff1]">{p}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-muted">
                    {size ? fmtSize(size) : '—'}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-muted">
                    {['userdata', 'system', 'vendor', 'product'].includes(p)
                      ? 'ext4'
                      : p === 'super'
                        ? 'sparse'
                        : 'raw'}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-2 text-muted">
                    {['boot', 'init_boot', 'vbmeta', 'dtbo', 'system'].includes(p) ? 'a/b' : '—'}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1">
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setPartition(p);
                        fileRef.current?.click();
                      }}
                    >
                      Flash…
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setFile(f);
            const s = guard();
            if (!s) return;
            await runOperation(
              'fastboot.flash',
              { serial: s, partition },
              { file: f, hashAcknowledged: true, title: `Flash ${partition}` },
            );
          }}
        />
        <p className="mt-2 text-[10px] text-faint">
          Sizes come from the device's own getvar. Logical partitions (system/vendor/product) need fastbootd — the
          capacity gate enforces it.
        </p>
      </Card>
      <Card>
        <Head icon={<AlertTriangle size={13} />} right={<Pill tone="red">PROTECTED</Pill>}>
          Never writable
        </Head>
        <p className="text-[11px] text-muted">
          persist, modem, modemst1/2, fsg, fsc, keystore, frp, sec, efs, nvram and their siblings are refused by the
          server, with no override. A single erase there destroys IMEI, calibration or the key store.
        </p>
      </Card>
    </div>
  );
};

/* ---------------- Root ---------------- */
export const Root: React.FC = () => {
  const { device, runOperation, push, busy } = useApp();
  const [partition, setPartition] = useState('boot');
  const [stock, setStock] = useState<File | null>(null);
  const [patched, setPatched] = useState<File | null>(null);
  const stockRef = useRef<HTMLInputElement>(null);
  const patchedRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head icon={<ShieldCheck size={13} />} right={<Pill tone="dim">STEP 1</Pill>}>
          Stock image (your rollback)
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Upload boot / init_boot from the factory package or the payload lab. The server stores it and records its
          hash, so unroot can always restore it.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select className="inp !w-auto" value={partition} onChange={(e) => setPartition(e.target.value)}>
            {['boot', 'init_boot', 'vendor_boot'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            ref={stockRef}
            type="file"
            className="hidden"
            onChange={(e) => setStock(e.target.files?.[0] || null)}
          />
          <button className="btn btn-sm" onClick={() => stockRef.current?.click()}>
            <FolderOpen size={11} /> {stock ? stock.name : 'Choose stock image…'}
          </button>
          <button
            className="btn btn-sm"
            disabled={busy}
            onClick={() =>
              device?.serial &&
              runOperation(
                'android.root-prepare',
                { serial: device.serial, partition },
                { file: stock, title: `Store stock ${partition}` },
              )
            }
          >
            Store
          </button>
        </div>
        <p className="mt-2 text-[10px] text-faint">
          Without an uploaded file the backend tries an on-device dump, which needs root already.
        </p>
      </Card>

      <Card>
        <Head icon={<ShieldCheck size={13} />} right={<Pill tone="dim">STEP 2</Pill>}>
          Patched image
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Patch the stock image in the Magisk / KernelSU / APatch app, copy the result back, then flash it here. A file
          identical to the stock image is refused.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={patchedRef}
            type="file"
            className="hidden"
            onChange={(e) => setPatched(e.target.files?.[0] || null)}
          />
          <button className="btn btn-sm" onClick={() => patchedRef.current?.click()}>
            <FolderOpen size={11} /> {patched ? patched.name : 'Choose patched image…'}
          </button>
          <button
            className="btn btn-bright btn-sm"
            disabled={busy || !patched}
            onClick={() =>
              device?.serial &&
              runOperation(
                'android.root-flash',
                { serial: device.serial, partition },
                { file: patched, hashAcknowledged: true, title: `Flash patched ${partition}` },
              )
            }
          >
            <Zap size={11} /> Flash patched
          </button>
          <button
            className="btn btn-sm"
            onClick={() =>
              device?.serial &&
              runOperation('android.unroot', { serial: device.serial, partition }, { title: 'Restore stock (unroot)' })
            }
          >
            <RefreshCw size={11} /> Unroot
          </button>
        </div>
        <p className="mt-2 text-[10px] text-faint">
          Root is verified after reboot with su -c id when the device re-authorises ADB.
        </p>
      </Card>

      <Card className="lg:col-span-2">
        <Head icon={<TermIcon size={13} />} right={<LiveDot />}>
          Root session
        </Head>
        <Terminal logs={useApp().logs} height={200} lines={14} />
      </Card>
    </div>
  );
};

/* ---------------- Recovery & sideload ---------------- */
export const Recovery: React.FC = () => {
  const { device, runOperation, push, busy } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head
          icon={<LifeBuoy size={13} />}
          right={
            <Pill tone={device?.transport === 'recovery' ? 'green' : 'amber'}>
              {device?.transport === 'recovery' ? 'IN RECOVERY' : 'NOT IN RECOVERY'}
            </Pill>
          }
        >
          ADB sideload
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Recovery → Apply update from ADB, then send the package. The package gate checks the OTA metadata (pre-device,
          downgrade flag) before a byte is sent.
        </p>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".zip"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <FileArchive size={11} /> {file ? file.name : 'Choose OTA zip…'}
          </button>
          <button
            className="btn btn-bright btn-sm"
            disabled={busy || !file}
            onClick={() =>
              device?.serial &&
              runOperation(
                'adb.sideload',
                { serial: device.serial },
                { file, hashAcknowledged: true, title: 'Sideload OTA' },
              )
            }
          >
            <Upload size={11} /> Sideload
          </button>
        </div>
      </Card>
      <Card>
        <Head icon={<Power size={13} />}>Reboot</Head>
        <div className="grid grid-cols-2 gap-2">
          {[
            ['Bootloader', 'bootloader'],
            ['Recovery', 'recovery'],
            ['System', ''],
            ['EDL', 'edl'],
          ].map(([label, mode]) => (
            <button
              key={label}
              className="btn justify-start"
              onClick={() =>
                device?.serial &&
                runOperation('adb.reboot', { serial: device.serial, mode }, { title: `Reboot ${label}` })
              }
            >
              <Power size={11} /> {label}
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
};

/* ---------------- Odin ---------------- */
export const Odin: React.FC = () => {
  const { device, runOperation, busy, push } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<{
    kind: string;
    md5?: { ok: boolean };
    partitions: { name: string; odinSlot?: string | null; size?: number }[];
    warnings: string[];
  } | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const inspect = async (f: File) => {
    setFile(f);
    try {
      const up = await api.upload(f);
      setFileId(up.id);
      const r = await api.inspect(up.id);
      setInfo(r.package as never);
      push(
        'OK',
        `Odin package: ${r.package.kind} · MD5 ${r.package.md5 ? (r.package.md5.ok ? 'verified' : 'MISMATCH') : 'n/a'}`,
      );
    } catch (e) {
      push('ERR', 'inspect: ' + (e as Error).message);
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head icon={<Smartphone size={13} />} right={<Pill tone="dim">HEIMDALL</Pill>}>
          Odin package
        </Head>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".md5,.tar,.zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) inspect(f);
          }}
        />
        <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
          <FolderOpen size={11} /> {file ? file.name : 'Choose tar.md5…'}
        </button>
        {info && (
          <div className="mt-2">
            <div className="flex items-center justify-between border-b border-[rgba(45,255,143,.07)] py-1 text-[11px]">
              <span className="text-muted">type</span>
              <span className="font-term">{info.kind}</span>
            </div>
            <div className="flex items-center justify-between border-b border-[rgba(45,255,143,.07)] py-1 text-[11px]">
              <span className="text-muted">MD5</span>
              <Pill tone={info.md5?.ok ? 'green' : 'red'}>
                {info.md5 ? (info.md5.ok ? 'verified' : 'MISMATCH') : 'n/a'}
              </Pill>
            </div>
            {info.partitions.map((p) => (
              <div
                key={p.name}
                className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-0.5 font-term text-[10px]"
              >
                <span className="text-muted">{p.name}</span>
                <span>
                  {p.odinSlot || 'unmapped'} · {fmtSize(p.size)}
                </span>
              </div>
            ))}
            {info.warnings.map((w) => (
              <p key={w} className="mt-1 text-[10.5px] text-amber">
                {w}
              </p>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <Head icon={<Zap size={13} />}>Flash with heimdall</Head>
        <p className="mb-2 text-[11px] text-muted">
          Download mode only. The backend verifies the MD5, unpacks the tar (LZ4 included), reads the device PIT and
          refuses partitions the PIT does not have.
        </p>
        <label className="mb-2 flex items-center gap-2 text-[11px] text-muted">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I checked the battery is
          above 30% (not readable in Download mode)
        </label>
        <button
          className="btn btn-bright"
          disabled={busy || !fileId || !ack || device?.platform !== 'samsung'}
          onClick={() =>
            fileId && runOperation('samsung.odin-flash', {}, { fileId, batteryAcknowledged: ack, title: 'Odin flash' })
          }
        >
          <Zap size={12} /> Plan &amp; flash
        </button>
        {device?.platform !== 'samsung' && (
          <p className="mt-1.5 text-[10.5px] text-amber">
            Connect the phone in Download mode (Volume Down + Bixby + USB) first.
          </p>
        )}
      </Card>
    </div>
  );
};

/* ---------------- Backup ---------------- */
export const Backup: React.FC = () => {
  const { device, runOperation, push, busy } = useApp();
  const [sel, setSel] = useState<string[]>(BACKUP_TARGETS.filter((t) => t.remote).map((t) => t.remote));
  const [files, setFiles] = useState<{ path: string; size?: number }[]>([]);
  const load = async () => {
    try {
      const r = await api.backups();
      setFiles(r.backups);
    } catch (e) {
      push('WARN', (e as Error).message);
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <Head icon={<Archive size={13} />} right={<Pill tone="dim">{sel.length} target(s)</Pill>}>
          Pull a backup set
        </Head>
        {BACKUP_TARGETS.map((t) => (
          <label
            key={t.id}
            className="flex items-start gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5 text-[11px]"
          >
            <input
              type="checkbox"
              disabled={!t.remote}
              checked={sel.includes(t.remote)}
              onChange={(e) => setSel((s) => (e.target.checked ? [...s, t.remote] : s.filter((x) => x !== t.remote)))}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[#e8fff1]">{t.label}</span>
              <span className="block font-term text-[9.5px] text-faint">{t.note}</span>
            </span>
          </label>
        ))}
        <button
          className="btn btn-bright mt-2"
          disabled={busy || !device?.serial || !sel.length}
          onClick={() =>
            device?.serial &&
            runOperation('adb.backup', { serial: device.serial, targets: sel }, { title: 'Pull backup set' })
          }
        >
          <Download size={12} /> Pull {sel.length} path(s)
        </button>
        <p className="mt-1.5 text-[10px] text-faint">
          persist and modem need root; the tool records sizes and hashes in the receipt.
        </p>
      </Card>
      <Card>
        <Head
          icon={<HardDrive size={13} />}
          right={
            <button className="btn btn-sm" onClick={load}>
              Refresh
            </button>
          }
        >
          Backups on disk
        </Head>
        {files.length === 0 ? (
          <Empty>Nothing pulled yet. Backups land in data/backups/.</Empty>
        ) : (
          <div className="term-scroll max-h-[280px] overflow-auto">
            {files.slice(0, 60).map((f) => (
              <div
                key={f.path}
                className="flex items-center justify-between gap-2 border-b border-[rgba(45,255,143,.06)] py-0.5 font-term text-[10px]"
              >
                <span className="truncate text-muted">{f.path}</span>
                <span className="text-[#e8fff1]">{f.size !== undefined ? fmtSize(f.size) : ''}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

/* ---------------- Rescue ---------------- */
export const Rescue: React.FC = () => (
  <div className="grid gap-3 lg:grid-cols-2">
    {PLAYBOOKS.map(([title, body]) => (
      <Card key={title}>
        <Head icon={<LifeBuoy size={13} />}>{title}</Head>
        <p className="text-[11.5px] leading-relaxed text-muted">{body}</p>
      </Card>
    ))}
  </div>
);
