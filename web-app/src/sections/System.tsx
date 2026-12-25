import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Check,
  Copy,
  Cpu,
  Download,
  FileArchive,
  FolderOpen,
  HardDrive,
  Layers,
  Library,
  ListChecks,
  Play,
  RefreshCw,
  ScrollText,
  Settings as Cog,
  ShieldCheck,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { localGates } from '../lib/gates';
import { api, fmtSize } from '../lib/api';
import { CHECKS, DEVICE_DB, DRIVER_NOTES, ROMS, UDEV_RULE } from '../data/catalog';
import { Card, CheckRow, Empty, Head, LiveDot, Pill, Terminal } from '../components/ui';

/* ---------------- ROM Library ---------------- */
export const Roms: React.FC = () => {
  const { device, push } = useApp();
  const [cat, setCat] = useState<string>('all');
  const [q, setQ] = useState('');
  const codename = device?.codename || device?.productType || '';
  const list = ROMS.filter(
    (r) => (cat === 'all' || r.category === cat) && (r.name + r.note + r.site).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<Library size={13} />} right={<Pill tone="dim">{ROMS.length} catalogued</Pill>}>
          ROM library
        </Head>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {['all', 'Privacy', 'AOSP', 'Pixel-like', 'Customisation', 'Stock'].map((c) => (
            <button key={c} className={`chip ${cat === c ? 'chip-on' : ''}`} onClick={() => setCat(c)}>
              {c === 'all' ? 'All' : c}
            </button>
          ))}
          <input
            className="inp ml-auto max-w-[240px] !py-1 text-[11px]"
            placeholder="Search ROMs…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {list.length === 0 && <Empty>No ROM matches that filter.</Empty>}
        <div className="grid min-w-0 gap-1.5 lg:grid-cols-2">
          {list.map((r) => {
            const fits = r.codenames.includes('*') || (codename ? r.codenames.includes(codename) : false);
            return (
              <div key={r.id} className="rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(3,10,6,.5)] p-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(45,255,143,.4)] bg-[rgba(45,255,143,.07)] font-term text-[10px] text-neon">
                    {r.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-[#e8fff1]">
                      {r.name} <span className="font-term text-[10px] text-muted">{r.version}</span>
                    </div>
                    <div className="truncate font-term text-[9.5px] text-faint">
                      Android {r.android} · {r.gapps} · root: {r.root}
                    </div>
                  </div>
                  <Pill tone={r.stable ? 'green' : 'amber'}>{r.stable ? 'stable' : 'beta'}</Pill>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{r.note}</p>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      window.open(`https://${r.site}`, '_blank', 'noopener');
                      push(
                        'INFO',
                        `Opened ${r.site} — download the build for ${codename || 'your codename'} and paste its SHA-256 into the signature gate.`,
                      );
                    }}
                  >
                    <Download size={10} /> Official site
                  </button>
                  <span className="font-term text-[9.5px] text-faint">
                    {fits ? 'fits this device' : codename ? `not listed for ${codename}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-faint">
          No firmware URL or hash is invented here. The signature gate is what actually verifies a build you downloaded
          yourself.
        </p>
      </Card>
    </div>
  );
};

/* ---------------- Tools / package lab ---------------- */
export const Tools: React.FC = () => {
  const { runOperation, busy, push, device } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [pkg, setPkg] = useState<Awaited<ReturnType<typeof api.inspect>>['package'] | null>(null);
  const [images, setImages] = useState<{ name: string; path: string; size: number; partition: string }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const inspect = async (f: File) => {
    setFile(f);
    try {
      push('SYS', `uploading ${f.name} for inspection…`);
      const up = await api.upload(f);
      setFileId(up.id);
      const r = await api.inspect(up.id);
      setPkg(r.package);
      push('OK', `package identified: ${r.package.kind} · ${r.package.partitions.length} image(s)`);
      for (const w of r.package.warnings) push('WARN', w);
    } catch (e) {
      push('ERR', 'inspection failed: ' + (e as Error).message);
    }
  };

  const loadImages = async () => {
    try {
      const r = await api.extracted();
      setImages(r.images);
      push('OK', `${r.images.length} extracted image(s) on disk`);
    } catch (e) {
      push('ERR', (e as Error).message);
    }
  };
  useEffect(() => {
    loadImages();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<Layers size={13} />} right={<Pill tone="dim">PACKAGE LAB</Pill>}>
          OTA / factory / Odin package
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Drop the file the vendor gave you. The backend identifies it by its contents, parses the OTA metadata or
          payload manifest, hashes it, and only then offers the operations that fit.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            data-testid="pkg-input"
            type="file"
            className="hidden"
            accept=".zip,.bin,.img,.tar,.md5"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) inspect(f);
            }}
          />
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <FolderOpen size={11} /> {file ? file.name : 'Choose package…'}
          </button>
          {pkg && <Pill tone="green">{pkg.kind}</Pill>}
          {pkg && (
            <span className="font-term text-[10px] text-faint">
              {fmtSize(pkg.size)} · {pkg.partitions.length} image(s)
            </span>
          )}
        </div>
        {pkg && (
          <div className="mt-2 grid min-w-0 gap-3 lg:grid-cols-2">
            <div className="min-w-0 border-[rgba(45,255,143,.12)] pr-0 lg:border-r lg:pr-3">
              {pkg.ota && (
                <>
                  <div className="text-[9px] uppercase tracking-[0.12em] text-muted">OTA metadata</div>
                  {[
                    ['pre-device', pkg.ota.preDevice],
                    ['post-build', pkg.ota.postBuild],
                    ['downgrade', pkg.ota.downgrade],
                    ['type', pkg.ota.type],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div
                        key={k as string}
                        className="flex items-baseline justify-between gap-3 border-b border-[rgba(45,255,143,.06)] py-1 font-term text-[10px]"
                      >
                        <span className="shrink-0 text-muted">{k}</span>
                        <span className="truncate text-right text-[#e8fff1]">{String(v)}</span>
                      </div>
                    ))}
                </>
              )}
              {pkg.md5 && (
                <div className="mt-1 flex items-center gap-2 text-[10.5px]">
                  <span className="text-muted">MD5</span>
                  <Pill tone={pkg.md5.ok ? 'green' : 'red'}>{pkg.md5.ok ? 'verified' : 'MISMATCH'}</Pill>
                </div>
              )}
              {pkg.warnings.map((w) => (
                <p key={w} className="mt-1 text-[10.5px] text-amber">
                  {w}
                </p>
              ))}
            </div>
            <div className="term-scroll max-h-[180px] min-w-0 overflow-auto">
              {pkg.partitions.map((p) => (
                <div
                  key={p.name}
                  className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-0.5 font-term text-[10px]"
                >
                  <span className="text-[#e8fff1]">{p.partition || p.name}</span>
                  <span className="text-muted">
                    {p.size ? fmtSize(p.size) : ''} {p.odinSlot ? '· ' + p.odinSlot : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            data-testid="pkg-extract"
            className="btn btn-sm"
            disabled={!fileId || busy}
            onClick={() =>
              fileId &&
              runOperation('android.payload-extract', {}, { fileId, title: 'Extract payload' }).then(loadImages)
            }
          >
            <Archive size={11} /> Extract payload
          </button>
          <button
            data-testid="pkg-flash"
            className="btn btn-bright btn-sm"
            disabled={!fileId || busy || !device}
            onClick={() =>
              fileId &&
              runOperation(
                pkg?.kind === 'fastboot-package' ? 'fastboot.update' : 'android.ota-flash',
                { serial: device?.serial || '' },
                { fileId, hashAcknowledged: true, title: 'Flash package' },
              ).then(loadImages)
            }
          >
            <Zap size={11} /> Plan &amp; flash package
          </button>
          <button className="btn btn-sm" onClick={loadImages}>
            <RefreshCw size={11} /> Refresh images
          </button>
        </div>
      </Card>

      <Card>
        <Head icon={<HardDrive size={13} />} right={<Pill tone="dim">{images.length} on disk</Pill>}>
          Extracted images
        </Head>
        {images.length === 0 ? (
          <Empty>Nothing extracted yet. Images land in data/extracted/ with their manifest hash verified.</Empty>
        ) : (
          <div className="grid min-w-0 gap-1.5 lg:grid-cols-2">
            {images.slice(0, 12).map((e) => (
              <div
                key={e.path}
                className="flex items-center gap-2 rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(3,10,6,.5)] px-2 py-1.5"
              >
                <FileArchive size={12} className="text-neon" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] text-[#e8fff1]">{e.partition}.img</div>
                  <div className="truncate font-term text-[9.5px] text-faint">
                    {e.name} · {fmtSize(e.size)}
                  </div>
                </div>
                <button
                  data-testid="img-flash"
                  className="btn btn-sm"
                  disabled={!device || busy}
                  onClick={() =>
                    device?.serial &&
                    runOperation(
                      'fastboot.flash',
                      { serial: device.serial, partition: e.partition, serverFile: e.path },
                      { hashAcknowledged: true, title: `Flash ${e.partition}` },
                    )
                  }
                >
                  Flash
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

/* ---------------- Safety ---------------- */
export const Safety: React.FC = () => {
  const { device, consent, setConsent, queue, planGates, runOperation, push, online } = useApp();
  const gates = planGates && planGates.length ? planGates : localGates(device, consent, queue);
  const passed = gates.filter((g) => g.pass).length;
  const codename = device?.codename || device?.productType || device?.model || '';

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head
          icon={<ShieldCheck size={13} />}
          right={
            <Pill tone={passed === gates.length ? 'green' : 'red'}>
              {passed}/{gates.length} PASSED
            </Pill>
          }
        >
          Safety &amp; verification engine
        </Head>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {gates.map((g) => (
            <div
              key={g.id}
              className={`rounded-lg border p-2 ${g.pass ? 'border-[rgba(45,255,143,.35)]' : 'border-[rgba(255,84,112,.4)] bg-[rgba(255,84,112,.04)]'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted">{g.label}</span>
                <Pill tone={g.pass ? 'green' : 'red'}>{g.pass ? 'PASS' : 'BLOCK'}</Pill>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#dff6e8]">{g.detail}</p>
              {!g.pass && g.fix && <p className="mt-1 text-[10.5px] text-amber">Fix: {g.fix}</p>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-faint">
          The server re-evaluates all six gates (these four plus package integrity and capacity/mode) from data it
          collected itself, then requires a single-use plan token and the typed word. Battery and identity are read
          again at execution.
        </p>
      </Card>

      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <Card>
          <Head
            icon={<ListChecks size={13} />}
            right={<Pill tone={consent.checklist ? 'green' : 'amber'}>{consent.checklist ? 'DONE' : 'OPEN'}</Pill>}
          >
            Pre-flight checklist
          </Head>
          {CHECKS.map((c) => (
            <label
              key={c.id}
              className="flex items-start gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5 text-[11px]"
            >
              <input
                type="checkbox"
                data-testid={`check-${c.id}`}
                onChange={() => {
                  const key = `chk_${c.id}`;
                  const next = {
                    ...(window as unknown as Record<string, boolean>),
                    [key]: !(window as unknown as Record<string, boolean>)[key],
                  };
                  (window as unknown as Record<string, boolean>)[key] = next[key];
                  const all = CHECKS.every((x) => (window as unknown as Record<string, boolean>)[`chk_${x.id}`]);
                  setConsent({ checklist: all });
                }}
              />
              <span>
                <span className="block text-[#e8fff1]">{c.label}</span>
                <span className="block text-[10px] text-faint">{c.detail}</span>
              </span>
            </label>
          ))}
        </Card>

        <Card>
          <Head
            icon={<ShieldCheck size={13} />}
            right={
              <Pill tone={consent.backup && consent.wipe && consent.codenameConfirmed === codename ? 'green' : 'amber'}>
                CONSENT
              </Pill>
            }
          >
            Consent
          </Head>
          <label className="flex items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5 text-[11px]">
            <input
              type="checkbox"
              data-testid="consent-backup"
              checked={consent.backup}
              onChange={(e) => setConsent({ backup: e.target.checked })}
            />{' '}
            <span className="text-[#e8fff1]">Backup completed</span>
          </label>
          <label className="flex items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5 text-[11px]">
            <input
              type="checkbox"
              data-testid="consent-wipe"
              checked={consent.wipe}
              onChange={(e) => setConsent({ wipe: e.target.checked })}
            />{' '}
            <span className="text-[#e8fff1]">I understand this can wipe the device</span>
          </label>
          <div className="py-1.5">
            <p className="text-[11px] text-[#e8fff1]">
              Type the device identity to confirm the target{codename ? ` (${codename})` : ''}
            </p>
            <input
              data-testid="consent-codename"
              className="inp mt-1 font-term"
              placeholder={codename || 'connect a device'}
              value={consent.codenameConfirmed}
              onChange={(e) => setConsent({ codenameConfirmed: e.target.value })}
            />
            {codename && consent.codenameConfirmed !== codename && (
              <p className="mt-1 text-[10px] text-amber">does not match “{codename}” — the consent gate will block</p>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              data-testid="consent-fill"
              className="btn btn-sm"
              onClick={() => {
                setConsent({ backup: true, wipe: true, codenameConfirmed: codename });
                push('INFO', 'consent filled for ' + (codename || 'this device'));
              }}
            >
              Fill for this device
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setConsent({ backup: false, wipe: false, codenameConfirmed: '' })}
            >
              Clear
            </button>
          </div>
          <button
            className="btn btn-sm mt-2"
            onClick={() => {
              if (device) runOperation('sim.demo', {}, { title: 'Gate self-test (simulation)' });
              else push('WARN', 'Connect a device first — the self-test still needs a target.');
            }}
            disabled={!online}
          >
            <Play size={11} /> Run a gated self-test
          </button>
        </Card>
      </div>

      <Card>
        <Head icon={<ScrollText size={13} />} right={<LiveDot />}>
          Decision log
        </Head>
        <Terminal logs={useApp().logs} height={190} lines={14} />
      </Card>
    </div>
  );
};

/* ---------------- Receipts ---------------- */
export const Receipts: React.FC = () => {
  const { receipts, chain, loadReceipts, push } = useApp();
  useEffect(() => {
    loadReceipts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head
          icon={<Check size={13} />}
          right={
            <Pill tone={chain?.ok ? 'green' : chain ? 'red' : 'dim'}>
              {chain ? (chain.ok ? `CHAIN OK · ${chain.count}` : 'CHAIN BROKEN') : 'NOT CHECKED'}
            </Pill>
          }
        >
          Hash-chained receipts
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Every job ends in an append-only receipt; each one carries the previous receipt's hash. Verification
          recomputes the whole chain and names the first altered record.
        </p>
        <div className="flex flex-wrap gap-2">
          <button data-testid="verify-chain" className="btn btn-sm" onClick={loadReceipts}>
            <RefreshCw size={11} /> Verify chain
          </button>
          <a className="btn btn-sm" href="/api/receipts/export" download>
            <Download size={11} /> Export JSON
          </a>
          {chain?.head && (
            <span className="self-center font-term text-[10px] text-faint">
              head {String(chain.head).slice(0, 18)}…
            </span>
          )}
          {chain?.reason && <span className="self-center text-[10px] text-danger">{chain.reason}</span>}
        </div>
      </Card>
      <Card>
        <Head icon={<ScrollText size={13} />} right={<Pill tone="dim">{receipts.length}</Pill>}>
          Receipts
        </Head>
        {receipts.length === 0 ? (
          <Empty>No receipts yet — run an operation.</Empty>
        ) : (
          <div className="term-scroll max-h-[460px] overflow-auto">
            {receipts.map((r) => (
              <div key={r.seq} className="border-b border-[rgba(45,255,143,.08)] py-1.5 font-term text-[10.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-neon">#{r.seq}</span>
                  <span className="text-muted">{new Date(r.at).toLocaleString()}</span>
                  <Pill tone={r.status === 'done' ? 'green' : r.status === 'failed' ? 'red' : 'dim'}>{r.status}</Pill>
                  <span className="truncate text-[#e8fff1]">{r.title}</span>
                  <span className="ml-auto text-faint">{String(r.hash).slice(0, 16)}…</span>
                </div>
                <div className="text-faint">
                  prev {String(r.prevHash).slice(0, 16)}… · {r.device?.name || '—'}
                  {r.error ? ' · ' + r.error : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

/* ---------------- Devices DB ---------------- */
export const DevicesDb: React.FC = () => {
  const [q, setQ] = useState('');
  const list = DEVICE_DB.filter((d) =>
    (d.brand + d.model + d.codename + d.roms).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <Card>
      <Head icon={<Cpu size={13} />} right={<Pill tone="dim">{DEVICE_DB.length} devices</Pill>}>
        Device intelligence database
      </Head>
      <input
        className="inp mb-2 max-w-[320px] !py-1 text-[11px]"
        placeholder="Search brand, model, codename…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="term-scroll max-h-[520px] overflow-auto">
        {list.map((d) => (
          <div
            key={d.codename}
            className="mb-1.5 rounded-lg border border-[rgba(45,255,143,.14)] bg-[rgba(3,10,6,.45)] p-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] font-semibold text-[#e8fff1]">
                {d.brand} {d.model}
              </span>
              <Pill tone="dim">{d.codename}</Pill>
              <span className="ml-auto font-term text-[9.5px] text-faint">root: {d.rootPart}</span>
            </div>
            <div className="mt-1 grid gap-x-4 gap-y-0.5 text-[10px] md:grid-cols-2">
              <span className="text-muted">
                unlock: <span className="text-[#dff6e8]">{d.unlock}</span>
              </span>
              <span className="text-muted">
                wait: <span className="text-[#dff6e8]">{d.wait}</span>
              </span>
              <span className="text-muted">
                relock: <span className="text-[#dff6e8]">{d.relock}</span>
              </span>
              <span className="text-muted">
                ARB: <span className="text-[#dff6e8]">{d.arb}</span>
              </span>
              <span className="text-muted md:col-span-2">
                trap: <span className="text-amber">{d.traps}</span>
              </span>
              <span className="text-muted md:col-span-2">
                ROMs: <span className="text-[#dff6e8]">{d.roms}</span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

/* ---------------- Drivers ---------------- */
export const Drivers: React.FC = () => {
  const { push, health } = useApp();
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      {DRIVER_NOTES.map((n) => (
        <Card key={n.title}>
          <Head icon={<BookOpen size={13} />}>{n.title}</Head>
          <p className="text-[11.5px] leading-relaxed text-muted">{n.body}</p>
        </Card>
      ))}
      <Card>
        <Head
          icon={<Copy size={13} />}
          right={
            <button
              className="btn btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(UDEV_RULE);
                  setCopied(true);
                  push('OK', 'udev rule copied');
                } catch {
                  push('WARN', 'clipboard blocked');
                }
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          }
        >
          udev rule (Linux)
        </Head>
        <pre className="term-scroll overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10px] leading-relaxed text-[#cfe9d8]">
          {UDEV_RULE}
        </pre>
      </Card>
      <Card>
        <Head icon={<Cpu size={13} />}>Host toolchain</Head>
        {(health?.tools || []).map((t) => (
          <div key={t.id} className="border-b border-[rgba(45,255,143,.06)] py-1 text-[10.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-term text-[#e8fff1]">{t.id}</span>
              <span className={t.available ? 'text-neon' : 'text-danger'}>{t.available ? 'installed' : 'missing'}</span>
            </div>
            <div className="text-faint">{t.available ? t.purpose : t.install}</div>
          </div>
        ))}
      </Card>
    </div>
  );
};

/* ---------------- Settings ---------------- */
export const Settings: React.FC<{ rain: boolean; setRain: (v: boolean) => void }> = ({ rain, setRain }) => {
  const { health, online, refresh, push, trust, setTrust } = useApp();
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <Card>
        <Head
          icon={<Cog size={13} />}
          right={<Pill tone={online ? 'green' : 'red'}>{online ? 'ONLINE' : 'OFFLINE'}</Pill>}
        >
          Backend
        </Head>
        {[
          ['version', health?.version || '—'],
          ['build', health?.build || '—'],
          ['data directory', health?.dataDir || '—'],
          ['EDL', health?.edlEnabled ? 'enabled' : 'disabled (FLASHDROID_ALLOW_EDL=1 to enable)'],
          ['android toolchain', health?.ready.android ? 'ready' : 'incomplete'],
          ['iOS toolchain', health?.ready.ios ? 'ready' : 'incomplete'],
        ].map(([k, v]) => (
          <div
            key={k}
            className="flex items-center justify-between gap-3 border-b border-[rgba(45,255,143,.06)] py-1 text-[11px]"
          >
            <span className="text-muted">{k}</span>
            <span className="truncate font-term text-[#e8fff1]">{String(v)}</span>
          </div>
        ))}
        <div className="mt-2 flex gap-2">
          <button className="btn btn-sm" onClick={refresh}>
            <RefreshCw size={11} /> Refresh
          </button>
          <button
            className="btn btn-sm"
            onClick={() =>
              push(
                'INFO',
                'Run the backend with: node server/index.js — the UI is served from it at http://127.0.0.1:8756',
              )
            }
          >
            How to start
          </button>
        </div>
      </Card>
      <Card className="lg:col-span-2">
        <Head
          icon={<ShieldCheck size={13} />}
          right={
            <Pill tone={trust.manifest && trust.manifestSignature ? 'green' : 'amber'}>
              {trust.manifest && trust.manifestSignature ? 'MANIFEST SET' : 'NOT SET'}
            </Pill>
          }
        >
          Firmware trust manifest
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Every operation that writes firmware needs a vendor-signed manifest that verifies against the public key
          pinned on this machine (<code>FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE</code>). Paste the manifest JSON and its
          base64 Ed25519 signature here — they are sent with the next flash plan and kept in this browser only.
        </p>
        <label className="block text-[10px] uppercase tracking-[0.15em] text-faint">Manifest (JSON)</label>
        <textarea
          data-testid="trust-manifest"
          className="mb-2 h-20 w-full rounded border border-[rgba(45,255,143,.25)] bg-black/50 p-2 font-term text-[10px] text-[#e8fff1]"
          placeholder='{"device":"panther","sha256":"…","size":1234}'
          value={trust.manifest}
          onChange={(e) => setTrust({ manifest: e.target.value })}
        />
        <label className="block text-[10px] uppercase tracking-[0.15em] text-faint">Signature (base64)</label>
        <textarea
          data-testid="trust-signature"
          className="h-14 w-full rounded border border-[rgba(45,255,143,.25)] bg-black/50 p-2 font-term text-[10px] text-[#e8fff1]"
          placeholder="base64 Ed25519 signature over the manifest bytes"
          value={trust.manifestSignature}
          onChange={(e) => setTrust({ manifestSignature: e.target.value })}
        />
      </Card>
      <Card>
        <Head icon={<Zap size={13} />}>Interface</Head>
        <label className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-2 text-[11px]">
          <span className="text-muted">Matrix rain background</span>
          <input type="checkbox" checked={rain} onChange={(e) => setRain(e.target.checked)} />
        </label>
        <div className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-2 text-[11px]">
          <span className="text-muted">Theme</span>
          <span className="font-term text-neon">Matrix edition</span>
        </div>
        <div className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-2 text-[11px]">
          <span className="text-muted">Version</span>
          <span className="font-term text-[#e8fff1]">{health?.version || '—'}-stable</span>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-faint">
          Device I/O runs on the local backend. Records, hashes and the receipt chain live in data/ on this machine — no
          accounts, no cloud.
        </p>
      </Card>
      <Card className="lg:col-span-2">
        <Head icon={<Download size={13} />} right={<Pill tone="green">v{health?.version || '4.1.0'}</Pill>}>
          Desktop builds
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          The launcher ZIPs start this backend on your machine and open it in a Chrome/Edge app window — they need
          Node.js 18+ installed. The native installers (built by the release workflow) bundle their own runtime and need
          nothing.
        </p>
        <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Windows', 'launcher .zip · needs Node 18+'],
            ['macOS', 'launcher .zip · needs Node 18+'],
            ['Linux', 'launcher .zip · needs Node 18+'],
            ['All OS + source', 'app + Electron project + source'],
          ].map(([os, note]) => (
            <a
              key={os}
              href="https://github.com/CodesbyFebin/Flashdroid/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg border border-[rgba(45,255,143,.2)] px-2 py-1.5 hover:border-neon"
            >
              <Download size={12} className="text-neon" />
              <span className="min-w-0">
                <span className="block text-[11px] text-[#e6fff1]">{os}</span>
                <span className="block truncate font-term text-[9px] text-faint">{note}</span>
              </span>
            </a>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] text-faint">
          Downloads live on the GitHub release page, with <span className="font-term">SHA256SUMS.txt</span>. Links
          posted elsewhere (chat attachments, file-sharing CDNs) expire and cannot be verified — use the release page.
        </p>
      </Card>

      <Card className="lg:col-span-2">
        <Head icon={<Trash2 size={13} />} right={<Pill tone="dim">LOCAL</Pill>}>
          Missing tools
        </Head>
        {(health?.missingTools || []).length === 0 ? (
          <Empty>All host tools are installed.</Empty>
        ) : (
          (health?.missingTools || []).map((m) => (
            <div key={m.id} className="border-b border-[rgba(45,255,143,.06)] py-1 font-term text-[10px]">
              <span className="text-cyan">{m.id}</span> <span className="text-muted">— {m.purpose}</span>
              <div className="text-faint">{m.install}</div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
};

/* ---------------- Logs ---------------- */
export const Logs: React.FC = () => {
  const { logs, clearLogs } = useApp();
  return (
    <Card>
      <Head
        icon={<ScrollText size={13} />}
        right={
          <span className="flex items-center gap-2">
            <LiveDot />
            <button className="btn btn-sm" onClick={clearLogs}>
              Clear
            </button>
          </span>
        }
      >
        Full transcript
      </Head>
      <Terminal logs={logs} height={520} />
      <p className="mt-2 text-[10px] text-faint">
        {logs.length} line(s) · serials are masked in receipts, not in this transcript.
      </p>
    </Card>
  );
};

/* ---------------- Flash queue re-export for nav ---------------- */
export const FlashQueueIcon = ListChecks;
export const UploadIcon = Upload;
