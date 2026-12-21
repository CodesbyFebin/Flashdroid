import React, { useRef, useState } from 'react';
import { Apple, FolderOpen, LifeBuoy, Power, RefreshCw, ShieldCheck, Upload, Usb, Zap } from 'lucide-react';
import { useApp } from '../lib/app';
import { api, fmtSize } from '../lib/api';
import { Card, Empty, Head, LiveDot, Pill, Terminal } from '../components/ui';

export const Ios: React.FC = () => {
  const { devices, device, connect, runOperation, busy, push, health, logs } = useApp();
  const iosDevices = devices.ios;
  const selected = device?.platform === 'ios' ? device : null;
  const [ipsw, setIpsw] = useState<File | null>(null);
  const [latest, setLatest] = useState(true);
  const [sha, setSha] = useState('');
  const [shsh, setShsh] = useState({ product: '', ios: '', ecid: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const tools = (health?.tools || []).filter((t) => t.group === 'ios');

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head
          icon={<Apple size={13} />}
          right={
            <Pill tone={health?.ready.ios ? 'green' : 'amber'}>
              {health?.ready.ios ? 'TOOLCHAIN READY' : 'TOOLCHAIN INCOMPLETE'}
            </Pill>
          }
        >
          iOS restore — what this actually does
        </Head>
        <p className="text-[11.5px] leading-relaxed text-muted">
          This drives <span className="font-term text-neon">idevicerestore</span> and{' '}
          <span className="font-term text-neon">libimobiledevice</span> on the machine running the backend. A restore is
          a real firmware install: it wipes the device, installs an <b className="text-[#e8fff1]">Apple-signed</b> IPSW,
          and Apple's TSS server decides whether that build is still allowed. No tool — including this one — can install
          an unsigned build, downgrade past the signing window, or remove Activation Lock.
        </p>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <Head icon={<Usb size={13} />} right={<Pill tone="dim">{iosDevices.length} found</Pill>}>
            Devices on USB
          </Head>
          {iosDevices.length === 0 ? (
            <Empty>
              No iOS device. Plug the iPhone in, unlock it and tap Trust. For a restore, put it in recovery mode: hold
              Side + Volume Down.
            </Empty>
          ) : (
            iosDevices.map((d) => (
              <div
                key={d.id}
                className="mb-1.5 rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(3,10,6,.5)] px-2 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-term text-[11px] text-[#e8fff1]">
                    {d.productType || d.model || 'iOS device'}
                  </span>
                  <Pill tone={d.transport === 'normal' ? 'green' : 'amber'}>{d.transport}</Pill>
                  <span className="ml-auto font-term text-[9.5px] text-faint">
                    {d.ios ? `iOS ${d.ios}` : ''} {d.battery ? `· ${d.battery}%` : ''}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <button className="btn btn-sm" onClick={() => connect(d.id)}>
                    {selected?.id === d.id ? 'Selected' : 'Select'}
                  </button>
                  {d.transport === 'normal' && (
                    <>
                      <button
                        className="btn btn-sm"
                        onClick={() => runOperation('ios.pair', { udid: d.udid }, { title: 'Pair iOS device' })}
                      >
                        Pair / trust
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() =>
                          runOperation('ios.enter-recovery', { udid: d.udid }, { title: 'Enter recovery mode' })
                        }
                      >
                        Recovery mode
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() =>
                          runOperation('ios.diagnostics', { udid: d.udid, action: 'restart' }, { title: 'Restart iOS' })
                        }
                      >
                        Restart
                      </button>
                    </>
                  )}
                  {(d.transport === 'recovery' || d.transport === 'dfu') && (
                    <button
                      className="btn btn-sm"
                      onClick={() => runOperation('ios.exit-recovery', {}, { title: 'Exit recovery' })}
                    >
                      Exit {d.transport}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </Card>

        <Card>
          <Head icon={<Zap size={13} />} right={<Pill tone="dim">SIGNED ONLY</Pill>}>
            Restore firmware
          </Head>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".ipsw"
              onChange={(e) => {
                setIpsw(e.target.files?.[0] || null);
                setLatest(false);
              }}
            />
            <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <FolderOpen size={11} /> {ipsw ? ipsw.name : 'Choose IPSW…'}
            </button>
            <label className="flex items-center gap-1.5 text-[11px] text-muted">
              <input type="checkbox" checked={latest} onChange={(e) => setLatest(e.target.checked)} /> latest signed
              build
            </label>
          </div>
          <input
            className="inp mt-2 font-term"
            placeholder="expected SHA-256 (optional, recommended)"
            value={sha}
            onChange={(e) => setSha(e.target.value)}
          />
          <button
            className="btn btn-bright mt-2"
            disabled={busy || !selected}
            onClick={() =>
              selected &&
              runOperation(
                'ios.restore',
                { udid: selected.udid || '', latest: latest || !ipsw },
                {
                  file: latest ? null : ipsw,
                  expectedSha256: sha || undefined,
                  hashAcknowledged: !sha,
                  title: 'Restore iOS firmware',
                  warning: 'A restore erases the device. Apple must still be signing the build.',
                },
              )
            }
          >
            <Zap size={12} /> Plan &amp; restore
          </button>
          <p className="mt-1.5 text-[10px] text-faint">
            Activation Lock and iCloud lock are Apple account matters — a restore does not remove them.
          </p>
        </Card>

        <Card>
          <Head icon={<ShieldCheck size={13} />} right={<Pill tone="dim">OPTIONAL</Pill>}>
            SHSH2 blobs
          </Head>
          <p className="mb-2 text-[11px] text-muted">
            Only useful for devices with a bootrom exploit (A7–A11 era). Newer chips are signed by Apple on every
            restore.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <input
              className="inp font-term text-[11px]"
              placeholder="product"
              value={shsh.product}
              onChange={(e) => setShsh({ ...shsh, product: e.target.value })}
            />
            <input
              className="inp font-term text-[11px]"
              placeholder="iOS version"
              value={shsh.ios}
              onChange={(e) => setShsh({ ...shsh, ios: e.target.value })}
            />
            <input
              className="inp font-term text-[11px]"
              placeholder="ECID"
              value={shsh.ecid}
              onChange={(e) => setShsh({ ...shsh, ecid: e.target.value })}
            />
          </div>
          <div className="mt-2 flex gap-2">
            <button
              className="btn btn-sm"
              onClick={() => {
                const d = selected;
                if (!d) {
                  push('WARN', 'Select the device first.');
                  return;
                }
                setShsh({ product: d.productType || '', ios: d.ios || '', ecid: d.ecid || '' });
              }}
            >
              <RefreshCw size={11} /> Fill from device
            </button>
            <button
              className="btn btn-sm"
              disabled={busy}
              onClick={() => runOperation('ios.shsh-save', shsh, { title: 'Save SHSH2 blobs' })}
            >
              Save blobs
            </button>
          </div>
        </Card>

        <Card>
          <Head icon={<LifeBuoy size={13} />}>Toolchain</Head>
          {tools.length === 0 ? (
            <Empty>Backend offline.</Empty>
          ) : (
            tools.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 border-b border-[rgba(45,255,143,.06)] py-1 text-[11px]"
              >
                <span className="font-term text-muted">{t.id}</span>
                <span className={t.available ? 'text-neon' : 'text-danger'}>
                  {t.available ? 'installed' : 'MISSING'}
                </span>
              </div>
            ))
          )}
          <p className="mt-2 text-[10px] leading-relaxed text-faint">
            Linux: libimobiledevice-utils libirecovery-utils idevicerestore · macOS: brew install libimobiledevice
            idevicerestore libirecovery · Windows: WSL2 + usbipd.
          </p>
        </Card>
      </div>

      <Card>
        <Head icon={<Apple size={13} />} right={<LiveDot />}>
          Restore log
        </Head>
        <Terminal logs={logs} height={170} lines={12} />
      </Card>
    </div>
  );
};

/* helpers used by the package lab */
export async function inspectPackage(
  file: File,
): Promise<{ id: string; pkg: Awaited<ReturnType<typeof api.inspect>>['package'] }> {
  const up = await api.upload(file);
  const r = await api.inspect(up.id);
  return { id: up.id, pkg: r.package };
}

export const IosToolsBadge: React.FC<{ count: number; ready: boolean }> = ({ count, ready }) => (
  <Pill tone={ready ? 'green' : 'amber'}>{ready ? 'READY' : `${count} tools`}</Pill>
);

export const IosFooterNote: React.FC = () => (
  <p className="text-[10px] text-faint">
    iOS devices report over USB via libimobiledevice; a restore needs the device in recovery or DFU mode.
  </p>
);
