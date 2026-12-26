import React, { useState } from 'react';
import { Ban, Play, RefreshCw, Trash2, Package, Eraser } from 'lucide-react';
import { useApp } from '../lib/app';
import { Card, Empty, Head, Pill } from '../components/ui';

type AppEntry = { package: string; apk: string };

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'third-party', label: 'Third-party' },
  { id: 'system', label: 'System' },
] as const;

/* App Manager — real adb: pm list packages / pm disable-user / pm clear /
   am force-stop / pm uninstall --user 0. Every action is a gated operation; the
   package name is validated on the server before it reaches the device shell. */
export const AppManager: React.FC = () => {
  const { device, runOperation, busy, push } = useApp();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [apps, setApps] = useState<AppEntry[] | null>(null);
  const [query, setQuery] = useState('');

  const serial = device?.serial;
  const adbReady = !!device && device.transport !== 'fastboot' && device.transport !== 'download';

  const list = async () => {
    if (!adbReady) {
      push('WARN', 'Connect a device with USB debugging authorised first.');
      return;
    }
    const job = await runOperation('adb.apps', { serial, filter }, { title: `List apps (${filter})` });
    const packages = (job?.result as { packages?: AppEntry[] } | undefined)?.packages;
    if (packages) setApps(packages);
  };

  const act = async (pkg: string, action: string) => {
    await runOperation('adb.app-control', { serial, package: pkg, action }, { title: `${action} ${pkg}` });
  };

  const shown = (apps || []).filter((a) => !query || a.package.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head
          icon={<Package size={13} />}
          right={<Pill tone={apps ? 'green' : 'dim'}>{apps ? `${apps.length} PACKAGES` : 'NOT LISTED'}</Pill>}
        >
          App Manager
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Reads the package list from the connected device with <code>pm list packages -f</code>. Actions are real adb
          calls — disable and uninstall use <code>--user 0</code>, so they are reversible with Enable and the system
          package is not deleted from the partition.
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className={`btn btn-sm ${filter === f.id ? 'btn-bright' : ''}`}
              data-testid={`apps-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
          <button className="btn btn-sm" data-testid="apps-list" onClick={list} disabled={busy || !adbReady}>
            <RefreshCw size={11} /> List apps
          </button>
          <input
            className="inp !w-[200px] !py-1 font-term text-[10px]"
            placeholder="filter packages…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!adbReady && (
          <p className="text-[10px] text-amber">No ADB device connected — the list needs an authorised device.</p>
        )}
        {apps && shown.length === 0 && <Empty>No package matches.</Empty>}
        {shown.length > 0 && (
          <div className="term-scroll max-h-[420px] overflow-auto" data-testid="apps-table">
            {shown.map((a) => (
              <div
                key={a.package}
                data-testid="app-row"
                className="flex flex-wrap items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-[#e8fff1]">{a.package}</div>
                  <div className="truncate font-term text-[9px] text-faint">{a.apk}</div>
                </div>
                <button
                  className="btn btn-sm"
                  data-testid="app-disable"
                  disabled={busy}
                  onClick={() => act(a.package, 'disable')}
                  title="pm disable-user --user 0"
                >
                  <Ban size={10} /> Disable
                </button>
                <button
                  className="btn btn-sm"
                  data-testid="app-enable"
                  disabled={busy}
                  onClick={() => act(a.package, 'enable')}
                  title="pm enable"
                >
                  <Play size={10} /> Enable
                </button>
                <button
                  className="btn btn-sm"
                  data-testid="app-force-stop"
                  disabled={busy}
                  onClick={() => act(a.package, 'force-stop')}
                  title="am force-stop"
                >
                  <Eraser size={10} /> Stop
                </button>
                <button
                  className="btn btn-sm"
                  data-testid="app-clear"
                  disabled={busy}
                  onClick={() => act(a.package, 'clear')}
                  title="pm clear"
                >
                  <Trash2 size={10} /> Clear data
                </button>
                <button
                  className="btn btn-sm"
                  data-testid="app-uninstall"
                  disabled={busy}
                  onClick={() => act(a.package, 'uninstall')}
                  title="pm uninstall --user 0"
                >
                  <Trash2 size={10} /> Uninstall
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <Head icon={<Package size={13} />}>Install an APK</Head>
        <p className="mb-2 text-[11px] text-muted">
          Pick an <code>.apk</code> — it is uploaded, hashed on the server, and installed with{' '}
          <code>adb install -r</code>
          through the same consent gate as every other operation.
        </p>
        <input
          type="file"
          accept=".apk"
          data-testid="apk-input"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            await runOperation('adb.install', { serial, reinstall: true }, { file, title: `Install ${file.name}` });
          }}
        />
      </Card>
    </div>
  );
};
