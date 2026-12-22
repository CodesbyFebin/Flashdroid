import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Apple,
  Archive,
  Cable,
  Calculator,
  EyeOff,
  HeartPulse,
  KeyRound,
  Layers,
  LayoutDashboard,
  Library,
  LifeBuoy,
  ListOrdered,
  Receipt,
  ScrollText,
  Search,
  Settings as Cog,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Terminal,
  Unlock,
  Wrench,
  Zap,
} from 'lucide-react';
import { AppProvider, useApp } from './lib/app';
import { ConfirmWord, Logo, Rain, Toasts } from './components/ui';
import { Dashboard } from './sections/Dashboard';
import { Fastboot, Adb, Queue, Partitions, Root, Recovery, Odin, Backup, Rescue } from './sections/Android';
import { Ios } from './sections/Ios';
import { RecoveryPlusSection } from './sections/RecoveryPlus';
import { JailbreakSection } from './sections/Jailbreak';
import { PrivacySection } from './sections/Privacy';
import { DiagnosticsSection } from './sections/Diagnostics';
import { ToolboxSection } from './sections/Toolbox';
import { Roms, Tools, Safety, Receipts, DevicesDb, Drivers, Settings, Logs } from './sections/System';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'roms', label: 'ROM Library', icon: Library },
  { id: 'fastboot', label: 'Fastboot', icon: Zap },
  { id: 'adb', label: 'ADB', icon: Terminal },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'toolbox', label: 'Toolbox', icon: Calculator },
  { id: 'safety', label: 'Safety', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Cog },
  { id: 'queue', label: 'Flash Queue', icon: ListOrdered },
  { id: 'partitions', label: 'Partitions', icon: Layers },
  { id: 'root', label: 'Root Lab', icon: KeyRound },
  { id: 'recovery', label: 'Recovery', icon: LifeBuoy },
  { id: 'recoveryplus', label: 'Recovery+', icon: HeartPulse },
  { id: 'jailbreak', label: 'Jailbreak', icon: Unlock },
  { id: 'privacy', label: 'Privacy', icon: EyeOff },
  { id: 'diagnostics', label: 'Diagnostics', icon: Stethoscope },
  { id: 'odin', label: 'Odin', icon: Smartphone },
  { id: 'rescue', label: 'Rescue', icon: ShieldAlert },
  { id: 'backup', label: 'Backup', icon: Archive },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
  { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'drivers', label: 'Drivers', icon: Cable },
  { id: 'ios', label: 'iOS', icon: Apple },
  { id: 'logs', label: 'Logs', icon: ScrollText },
];
const TOP = ['dashboard', 'roms', 'fastboot', 'adb', 'diagnostics', 'privacy', 'tools', 'settings'];

const Shell: React.FC = () => {
  const { health, online, device, job, planGates, confirm, toasts, refresh } = useApp();
  const [section, setSection] = useState('dashboard');
  const [rain, setRain] = useState(true);
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  const go = (id: string) => {
    setSection(id);
    mainRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') searchRef.current?.blur();
      if (e.altKey && /^[1-9]$/.test(e.key)) {
        const item = NAV[Number(e.key) - 1];
        if (item) go(item.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const transport = device ? device.transport : 'disconnected';
  const serial = device?.serial || device?.udid || '';
  const gates = planGates || [];
  const passed = gates.filter((g) => g.pass).length;
  const clock = new Date().toLocaleTimeString('en-GB', { hour12: false });

  const body = useMemo(() => {
    switch (section) {
      case 'dashboard':
        return <Dashboard go={go} />;
      case 'roms':
        return <Roms />;
      case 'fastboot':
        return <Fastboot />;
      case 'adb':
        return <Adb />;
      case 'tools':
        return <Tools />;
      case 'toolbox':
        return <ToolboxSection />;
      case 'safety':
        return <Safety />;
      case 'settings':
        return <Settings rain={rain} setRain={setRain} />;
      case 'queue':
        return <Queue />;
      case 'partitions':
        return <Partitions />;
      case 'root':
        return <Root />;
      case 'recovery':
        return <Recovery />;
      case 'recoveryplus':
        return <RecoveryPlusSection />;
      case 'jailbreak':
        return <JailbreakSection />;
      case 'privacy':
        return <PrivacySection />;
      case 'diagnostics':
        return <DiagnosticsSection />;
      case 'odin':
        return <Odin />;
      case 'rescue':
        return <Rescue />;
      case 'backup':
        return <Backup />;
      case 'receipts':
        return <Receipts />;
      case 'devices':
        return <DevicesDb />;
      case 'drivers':
        return <Drivers />;
      case 'ios':
        return <Ios />;
      case 'logs':
        return <Logs />;
      default:
        return <Dashboard go={go} />;
    }
  }, [section, rain]);

  return (
    <div className="shell">
      {rain && <Rain intensity={0.5} paused={false} />}
      <div className="win relative z-10">
        {health && health.experimentalWrites === false && (
          <div
            data-testid="writes-disabled"
            className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-[rgba(255,176,46,.45)] bg-[rgba(255,176,46,.08)] px-3 py-1.5 text-center font-term text-[10px] text-amber"
          >
            <b>READ-ONLY SESSION</b>
            <span className="text-[rgba(255,224,178,.85)]">
              flashing, root, Odin, iOS restore and debloat are disabled on this host. Start the server with
              <code className="mx-1 rounded bg-black/40 px-1">FLASHDROID_ENABLE_EXPERIMENTAL_WRITES=1</code>
              to allow them — only on a device you own and can lose.
            </span>
          </div>
        )}
        {/* top bar */}
        <header className="flex shrink-0 items-center gap-3 border-b border-[rgba(45,255,143,.22)] bg-[rgba(3,10,6,.9)] px-3.5 py-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <Logo size={26} className="text-neon drop-shadow-[0_0_8px_rgba(45,255,143,.6)]" />
            <div>
              <div className="text-[15px] font-extrabold leading-none tracking-[0.1em] text-white">FLASHDROID</div>
              <div className="mt-0.5 hidden text-[7.5px] uppercase tracking-[0.2em] text-muted sm:block">
                Android modern UI flashing tool
              </div>
            </div>
            <span className="ml-1 hidden rounded bg-bright px-1.5 py-[3px] font-term text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#03170a] sm:inline">
              New version V{health?.version || '5.0.0-rc.1'}
            </span>
            <span className="hidden rounded border border-[rgba(45,255,143,.45)] bg-[rgba(45,255,143,.08)] px-1.5 py-[3px] font-term text-[8.5px] uppercase tracking-[0.08em] text-neon md:inline">
              Matrix edition
            </span>
          </div>
          <nav className="ml-2 hidden flex-1 items-center gap-0.5 lg:flex">
            {TOP.map((id) => {
              const item = NAV.find((n) => n.id === id)!;
              return (
                <button
                  key={id}
                  onClick={() => go(id)}
                  className={`relative rounded-md px-2.5 py-1.5 text-[11.5px] ${section === id ? 'text-white' : 'text-muted hover:text-[#e8fff1]'}`}
                >
                  {item.label}
                  {section === id && (
                    <span className="absolute inset-x-2.5 bottom-0.5 h-[2px] rounded bg-bright shadow-[0_0_8px_rgba(0,255,65,.8)]" />
                  )}
                </button>
              );
            })}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <label className="hidden items-center gap-1.5 rounded-lg border border-[rgba(45,255,143,.22)] bg-white/[.03] px-2 py-1.5 text-muted md:flex">
              <Search size={12} />
              <input
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && q.trim()) {
                    const hit = NAV.find((n) => n.label.toLowerCase().includes(q.toLowerCase()));
                    if (hit) {
                      go(hit.id);
                      setQ('');
                    }
                  }
                }}
                placeholder="Search ROMs, devices, logs…"
                className="w-[180px] bg-transparent text-[11px] text-[#e8fff1] outline-none placeholder:text-faint"
              />
              <kbd className="rounded border border-[rgba(45,255,143,.2)] px-1 font-term text-[9px] text-faint">
                Ctrl K
              </kbd>
            </label>
            <span
              className={`rounded border px-1.5 py-[3px] font-term text-[8.5px] font-bold uppercase ${online ? (device ? 'border-[rgba(45,255,143,.45)] bg-[rgba(45,255,143,.08)] text-neon' : 'border-[rgba(255,176,46,.45)] bg-[rgba(255,176,46,.08)] text-amber') : 'border-[rgba(255,84,112,.45)] bg-[rgba(255,84,112,.08)] text-danger'}`}
            >
              {online
                ? device
                  ? `${device.platform.toUpperCase()} · ${device.transport}`
                  : 'BACKEND · NO DEVICE'
                : 'BACKEND OFFLINE'}
            </span>
            <div className="hidden gap-1.5 md:flex">
              <span className="h-3 w-3 rounded-full border border-[rgba(255,84,112,.7)] bg-[rgba(255,84,112,.55)]" />
              <span className="h-3 w-3 rounded-full border border-[rgba(45,255,143,.2)]" />
              <span className="h-3 w-3 rounded-full border border-[rgba(45,255,143,.2)]" />
            </div>
          </div>
        </header>

        {/* mode strip */}
        <div
          className={`shrink-0 border-b border-[rgba(45,255,143,.18)] px-3 py-1 text-center font-term text-[8.5px] uppercase tracking-[0.16em] ${device ? 'bg-[rgba(45,255,143,.06)] text-neon' : 'bg-[rgba(255,176,46,.06)] text-amber'}`}
        >
          {device?.transport === 'sim'
            ? 'TRAINING ONLY — no real hardware'
            : device
              ? `Real device connected (local backend) — actions affect real hardware`
              : online
                ? 'No device connected — the backend is running, simulation is not'
                : 'Backend offline — start it with node server/index.js'}
        </div>

        <div className="flex min-h-0 flex-1">
          {/* sidebar */}
          <nav className="thin-scroll flex w-[58px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-[rgba(45,255,143,.18)] bg-[rgba(2,9,5,.6)] px-1.5 py-2.5 xl:w-[176px]">
            {NAV.map((n) => {
              const Icon = n.icon;
              return (
                <button
                  key={n.id}
                  data-nav={n.id}
                  onClick={() => go(n.id)}
                  className={`flex items-center gap-2.5 rounded-md border-l-2 px-2 py-1.5 text-left text-[11.5px] ${section === n.id ? 'border-bright bg-[rgba(45,255,143,.10)] text-neon' : 'border-transparent text-muted hover:bg-[rgba(45,255,143,.05)] hover:text-[#e8fff1]'}`}
                  title={n.label}
                >
                  <Icon size={15} className="shrink-0" />
                  <span className="hidden truncate xl:inline">{n.label}</span>
                </button>
              );
            })}
            <a
              href="/firmware-lab"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[11.5px] text-muted hover:text-neon"
              title="FlashForge Firmware Lab (separate local workbench)"
            >
              <Archive size={15} className="shrink-0" />
              <span className="hidden truncate xl:inline">Firmware Lab</span>
            </a>
            <div className="mt-auto hidden border-t border-[rgba(45,255,143,.18)] pt-2 xl:block">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(45,255,143,.4)] bg-[rgba(45,255,143,.12)] text-neon">
                  <ShieldCheck size={12} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[10.5px] font-semibold text-[#e8fff1]">Local operator</div>
                  <div className="text-[8.5px] uppercase tracking-[0.08em] text-muted">
                    {online ? 'pro session' : 'offline'}
                  </div>
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 font-term text-[8.5px] tracking-[0.1em] text-neon">
                <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-bright' : 'bg-danger'}`} />
                {online ? 'SYSTEM ONLINE' : 'BACKEND OFFLINE'}
              </div>
              <div className="font-term text-[8.5px] text-faint">v{health?.version || '5.0.0-rc.1'}-preview</div>
            </div>
          </nav>

          <main ref={mainRef} className="main-scroll p-3">
            {body}
          </main>
        </div>

        {/* status bar */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[rgba(45,255,143,.18)] bg-[rgba(2,9,5,.9)] px-3.5 py-1 font-term text-[9px] text-muted">
          <div className="flex min-w-0 items-center gap-1.5 truncate">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${device ? 'bg-bright' : 'bg-faint'}`} />
            <b className="text-neon">Ready</b>
            {device ? (
              <>
                {' '}
                · {device.codename || device.productType || device.model || 'device'} · {transport} · USB
                {serial ? ` · ADB: ${serial.slice(-6)}` : ''}
              </>
            ) : (
              ' · no device'
            )}
          </div>
          <div className="hidden shrink-0 items-center gap-1.5 md:flex">
            Matrix rain engine: <b className={rain ? 'text-neon' : 'text-faint'}>{rain ? 'ACTIVE' : 'PAUSED'}</b> ·
            katakana.exe · gates {gates.length ? `${passed}/${gates.length}` : 'idle'}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={refresh} className="underline decoration-dotted">
              refresh
            </button>
            <span>{clock}</span>
            <span>v{health?.version || '5.0.0-rc.1'}</span>
          </div>
        </footer>
      </div>

      {confirm && (
        <ConfirmWord
          title={confirm.title}
          word={confirm.word}
          warning={confirm.warning}
          steps={confirm.steps}
          dataLoss={confirm.dataLoss}
          rollback={confirm.rollback}
          onDone={(ok) => {
            confirm.resolve(ok);
          }}
        />
      )}
      <Toasts toasts={toasts} />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
