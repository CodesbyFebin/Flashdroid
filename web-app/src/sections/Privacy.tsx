import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  EyeOff,
  Globe,
  KeyRound,
  Search,
  Shield,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { DNS_PROVIDERS, PRIVACY_CHECKS, PRIVACY_ROMS, TELEMETRY, TRACKER_APPS } from '../data/suites';
import { Card, Empty, Head, Pill, SegBar } from '../components/ui';

/* ---------------- log scrubber (pure, unit-tested) ---------------- */
export function scrubLog(text: string, serial?: string): { out: string; count: number } {
  let count = 0;
  const sub = (re: RegExp, rep: string) => (s: string) =>
    s.replace(re, () => {
      count++;
      return rep;
    });
  let out = text;
  /* Keyed values first: "IMEI: 35…" / "serial SN…" must be replaced before the
     bare-number rules inject placeholders the key rule could then re-match. */
  out = sub(/\b(?:serial(?:no|number)?|imei|meid|iccid)[:= ]+[A-Za-z0-9._-]+/gi, '[ID REDACTED]')(out);
  if (serial && serial.length >= 6) {
    out = sub(new RegExp(serial.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '[SERIAL REDACTED]')(out);
  }
  out = sub(/\b\d{15}\b/g, '[IMEI REDACTED]')(out);
  out = sub(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g, '[EMAIL REDACTED]')(out);
  out = sub(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP REDACTED]')(out);
  out = sub(/\b(?:[0-9A-F]{2}:){5}[0-9A-F]{2}\b/gi, '[MAC REDACTED]')(out);
  out = sub(/\b[0-9a-f]{16}\b/gi, '[ANDROID-ID REDACTED]')(out);
  out = sub(/\+?\d[\d\s-]{9,}\d/g, '[PHONE REDACTED]')(out);
  return { out, count };
}

const RING = (pct: number) => {
  const r = 34;
  const c = 2 * Math.PI * r;
  return { r, c, dash: (Math.max(0, Math.min(100, pct)) / 100) * c };
};

export const PrivacySection: React.FC = () => {
  const { device, push, toast } = useApp();
  const [checks, setChecks] = useState<Record<string, boolean>>({
    dns: false,
    adid: false,
    lochist: false,
    scanning: false,
    sensors: false,
    mac: false,
    debloat: false,
    firewall: false,
    degoogle: false,
    relock: false,
    vpn: false,
    tracker: false,
  });
  const [rom, setRom] = useState('none');
  const [dns, setDns] = useState(DNS_PROVIDERS[0]);
  const [brand, setBrand] = useState('Google');
  const [profile, setProfile] = useState<'Safe' | 'Medium' | 'Maximal'>('Safe');
  const [opPkg, setOpPkg] = useState(TRACKER_APPS[0].pkg);
  const [op, setOp] = useState('RUN_IN_BACKGROUND');
  const [opMode, setOpMode] = useState('ignore');
  const [scrubIn, setScrubIn] = useState('');
  const [scrubOut, setScrubOut] = useState('');
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const [q, setQ] = useState('');

  const bonus = rom === 'grapheneos' ? 12 : rom === 'calyxos' ? 10 : rom === 'eos' ? 8 : rom === 'iode' ? 8 : 0;
  const raw = PRIVACY_CHECKS.reduce((s, c) => s + (checks[c.id] ? c.pts : 0), 0);
  const score = Math.min(100, raw + bonus);
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : score >= 30 ? 'D' : 'F';
  const fixes = PRIVACY_CHECKS.filter((c) => !checks[c.id])
    .sort((a, b) => b.pts - a.pts)
    .slice(0, 3);
  const ring = RING(score);

  const telePkgs = (TELEMETRY[brand] || []).filter(
    (p) => profile === 'Maximal' || p.level === profile || (profile === 'Medium' && p.level === 'Safe'),
  );
  const script = useMemo(
    () =>
      [
        '#!/bin/sh',
        '# Flashdroid privacy script — review every line before running',
        '# Generated for: ' + (device?.codename || 'unknown device') + ' · brand profile: ' + brand + ' · ' + profile,
        '',
        '# 1. telemetry packages (reversible with pm install-existing)',
        ...telePkgs.map((p) => `adb shell pm uninstall --user 0 ${p.pkg}   # ${p.label}`),
        '',
        '# 2. private DNS (DoT)',
        'adb shell settings put global private_dns_mode hostname',
        `adb shell settings put global private_dns_specifier ${dns.host}`,
        '',
        '# 3. background restrictions for the noisiest apps',
        ...TRACKER_APPS.slice(0, 4).map((a) => `adb shell appops set ${a.pkg} RUN_IN_BACKGROUND ignore   # ${a.app}`),
        '',
        '# 4. check what is still installed',
        'adb shell pm list packages -3',
      ].join('\n'),
    [brand, profile, dns, device, telePkgs],
  );

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(what + ' copied');
    } catch {
      push('WARN', 'clipboard blocked by the browser');
    }
  };
  const download = (name: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    push('OK', `downloaded ${name}`);
  };

  const filtered = TRACKER_APPS.filter((a) => (a.app + a.pkg + a.types).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
        <Card>
          <Head
            icon={<ShieldCheck size={13} />}
            right={
              <Pill tone={score >= 70 ? 'green' : score >= 40 ? 'amber' : 'red'}>
                {score}/100 · GRADE {grade}
              </Pill>
            }
          >
            Privacy score
          </Head>
          <div className="flex items-center gap-4">
            <svg width="86" height="86" viewBox="0 0 86 86" className="shrink-0">
              <circle cx="43" cy="43" r={ring.r} fill="none" stroke="rgba(45,255,143,.12)" strokeWidth="7" />
              <circle
                cx="43"
                cy="43"
                r={ring.r}
                fill="none"
                stroke="#00ff41"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${ring.dash} ${ring.c}`}
                transform="rotate(-90 43 43)"
                style={{ filter: 'drop-shadow(0 0 6px rgba(0,255,65,.6))' }}
              />
              <text
                x="43"
                y="48"
                textAnchor="middle"
                className="font-term"
                fontSize="19"
                fill="#e8fff1"
                fontWeight="700"
              >
                {score}
              </text>
            </svg>
            <div className="min-w-0 flex-1">
              <SegBar pct={score} cells={24} h={9} />
              <p className="mt-1.5 text-[10.5px] text-muted">
                {Object.values(checks).filter(Boolean).length}/{PRIVACY_CHECKS.length} checks done
                {bonus ? ` · +${bonus} ROM bonus` : ''}
              </p>
              <p className="mt-1 text-[10.5px] text-faint">
                Top fixes: {fixes.map((f) => f.label).join(' · ') || 'nothing left — nice.'}
              </p>
            </div>
          </div>
          <div className="mt-2 grid gap-x-3 gap-y-0.5 sm:grid-cols-2">
            {PRIVACY_CHECKS.map((c) => (
              <label
                key={c.id}
                className="flex items-start gap-2 border-b border-[rgba(45,255,143,.06)] py-1 text-[11px]"
              >
                <input
                  type="checkbox"
                  data-testid={`priv-${c.id}`}
                  checked={!!checks[c.id]}
                  onChange={(e) => setChecks((s) => ({ ...s, [c.id]: e.target.checked }))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[#e6fff1]">
                    {c.label} <span className="font-term text-[9px] text-faint">+{c.pts}</span>
                  </span>
                  <span className="block truncate text-[9.5px] text-faint">{c.fix}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] text-muted">ROM in use</span>
            <select className="inp !w-auto !py-1 text-[11px]" value={rom} onChange={(e) => setRom(e.target.value)}>
              <option value="none">stock / not listed</option>
              {PRIVACY_ROMS.map((r) => (
                <option key={r.name} value={r.name.toLowerCase().replace(/[^a-z]/g, '')}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </Card>

        <Card>
          <Head icon={<Globe size={13} />} right={<Pill tone="dim">DoT</Pill>}>
            Private DNS
          </Head>
          <div className="flex flex-col gap-1">
            {DNS_PROVIDERS.map((p) => (
              <label
                key={p.name}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-[11px] ${dns.name === p.name ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.08)]' : 'border-[rgba(45,255,143,.14)]'}`}
              >
                <input type="radio" name="dns" checked={dns.name === p.name} onChange={() => setDns(p)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[#e6fff1]">
                    {p.name} <span className="font-term text-[9.5px] text-neon">{p.host}</span>
                  </span>
                  <span className="block truncate text-[9.5px] text-faint">{p.note}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className="btn btn-sm"
              onClick={() =>
                copy(
                  `adb shell settings put global private_dns_mode hostname\nadb shell settings put global private_dns_specifier ${dns.host}`,
                  'DNS command',
                )
              }
            >
              <Copy size={10} /> Copy ADB
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                setChecks((s) => ({ ...s, dns: true }));
                push('INFO', 'Private DNS marked done — apply it on the phone, this only updates the score');
              }}
            >
              <Check size={10} /> Mark done
            </button>
          </div>
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <Head icon={<Search size={13} />} right={<Pill tone="dim">SAMPLE DATA</Pill>}>
            Tracker &amp; permission audit
          </Head>
          <input
            className="inp !py-1 text-[11px]"
            placeholder="Filter apps…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="term-scroll mt-2 max-h-[240px] overflow-auto">
            {filtered.map((a) => (
              <div key={a.pkg} className="border-b border-[rgba(45,255,143,.06)] py-1">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-[#e6fff1]">{a.app}</span>
                  <Pill tone={a.trackers >= 6 ? 'red' : a.trackers >= 3 ? 'amber' : 'green'}>
                    {a.trackers} trackers
                  </Pill>
                  <span className="ml-auto font-term text-[9px] text-faint">{a.pkg}</span>
                </div>
                <p className="text-[10px] text-faint">
                  {a.types} · {a.perms}
                </p>
              </div>
            ))}
            {filtered.length === 0 && <Empty>No app matches.</Empty>}
          </div>
          <p className="mt-1 text-[10px] text-faint">
            Sample figures for orientation only — install Exodus Privacy or TrackerControl for a scan of what is
            actually on the device.
          </p>
        </Card>

        <Card>
          <Head icon={<KeyRound size={13} />} right={<Pill tone="dim">GENERATOR</Pill>}>
            AppOps command
          </Head>
          <div className="grid gap-2 sm:grid-cols-3">
            <select className="inp !py-1 text-[11px]" value={opPkg} onChange={(e) => setOpPkg(e.target.value)}>
              {TRACKER_APPS.map((a) => (
                <option key={a.pkg} value={a.pkg}>
                  {a.app}
                </option>
              ))}
            </select>
            <select className="inp !py-1 text-[11px]" value={op} onChange={(e) => setOp(e.target.value)}>
              {[
                'RUN_IN_BACKGROUND',
                'RUN_ANY_IN_BACKGROUND',
                'WAKE_LOCK',
                'START_FOREGROUND',
                'POST_NOTIFICATION',
                'BOOT_COMPLETED',
              ].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <select className="inp !py-1 text-[11px]" value={opMode} onChange={(e) => setOpMode(e.target.value)}>
              {['ignore', 'deny', 'default', 'allow'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <pre className="mt-2 overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10.5px] text-[#cfe9d8]">{`adb shell appops set ${opPkg} ${op} ${opMode}\nadb shell appops get ${opPkg} ${op}`}</pre>
          <div className="mt-1 flex gap-2">
            <button
              className="btn btn-sm"
              onClick={() => copy(`adb shell appops set ${opPkg} ${op} ${opMode}`, 'AppOps command')}
            >
              <Copy size={10} /> Copy
            </button>
          </div>
        </Card>
      </div>

      <Card>
        <Head icon={<Trash2 size={13} />} right={<Pill tone="dim">{telePkgs.length} package(s)</Pill>}>
          Telemetry killer
        </Head>
        <div className="flex flex-wrap items-center gap-2">
          <select className="inp !w-auto !py-1 text-[11px]" value={brand} onChange={(e) => setBrand(e.target.value)}>
            {Object.keys(TELEMETRY).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <select
            className="inp !w-auto !py-1 text-[11px]"
            value={profile}
            onChange={(e) => setProfile(e.target.value as 'Safe' | 'Medium' | 'Maximal')}
          >
            {['Safe', 'Medium', 'Maximal'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button className="btn btn-sm" onClick={() => copy(script, 'privacy script')}>
            <Copy size={10} /> Copy script
          </button>
          <button className="btn btn-sm" onClick={() => download('flashdroid-privacy.sh', script)}>
            <Download size={10} /> Download .sh
          </button>
        </div>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {telePkgs.map((p) => (
            <div
              key={p.pkg}
              className="flex items-center gap-2 rounded border border-[rgba(45,255,143,.14)] px-2 py-1 text-[10.5px]"
            >
              <span className="text-[#e6fff1]">{p.label}</span>
              <span className="font-term text-[9px] text-faint">{p.pkg}</span>
              <Pill tone={p.level === 'Safe' ? 'green' : p.level === 'Medium' ? 'amber' : 'red'}>{p.level}</Pill>
            </div>
          ))}
        </div>
        <pre className="term-scroll mt-2 max-h-[180px] overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10px] leading-relaxed text-[#cfe9d8]">
          {script}
        </pre>
        <p className="mt-1 text-[10px] text-faint">
          Every line is a reversible <span className="font-term">pm uninstall --user 0</span>; the matching{' '}
          <span className="font-term">pm install-existing</span> is in ADB → Debloat.
        </p>
      </Card>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <Head icon={<Shield size={13} />} right={<Pill tone="dim">{PRIVACY_ROMS.length} ROMs</Pill>}>
            Privacy ROM comparison
          </Head>
          <table className="w-full border-collapse font-term text-[10px]">
            <thead>
              <tr className="text-left text-[8.5px] uppercase tracking-[0.12em] text-muted">
                {['ROM', 'Devices', 'Relock', 'Play / microG', 'Updates'].map((h) => (
                  <th key={h} className="border-b border-[rgba(45,255,143,.18)] py-1 pr-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PRIVACY_ROMS.map((r) => (
                <tr key={r.name} className="hover:bg-[rgba(45,255,143,.04)]">
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-[#e6fff1]">{r.name}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.devices}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.relock}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{r.play}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 text-muted">{r.updates}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <Head
            icon={<EyeOff size={13} />}
            right={
              <Pill tone={scrubCount ? 'green' : 'dim'}>
                {scrubCount === null ? 'READY' : `${scrubCount} redacted`}
              </Pill>
            }
          >
            Log scrubber
          </Head>
          <textarea
            data-testid="scrub-in"
            className="inp h-[92px] resize-none font-term text-[10.5px]"
            placeholder="Paste a log with IMEI, serial, email, IP, MAC, phone, Android ID…"
            value={scrubIn}
            onChange={(e) => setScrubIn(e.target.value)}
          />
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              data-testid="scrub-run"
              className="btn btn-bright btn-sm"
              disabled={!scrubIn.trim()}
              onClick={() => {
                const { out, count } = scrubLog(scrubIn, device?.serial || device?.udid);
                setScrubOut(out);
                setScrubCount(count);
                push('OK', `log scrubber: ${count} identifier(s) redacted locally`);
              }}
            >
              <EyeOff size={11} /> Scrub
            </button>
            <button className="btn btn-sm" disabled={!scrubOut} onClick={() => copy(scrubOut, 'scrubbed log')}>
              <Copy size={10} /> Copy
            </button>
            <button className="btn btn-sm" disabled={!scrubOut} onClick={() => download('scrubbed.log', scrubOut)}>
              <Download size={10} /> Save
            </button>
          </div>
          <pre
            data-testid="scrub-out"
            className="term-scroll mt-2 h-[92px] overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10.5px] text-[#cfe9d8]"
          >
            {scrubOut || 'redacted output appears here — nothing leaves the browser'}
          </pre>
          <p className="mt-1 flex items-center gap-1.5 text-[10px] text-faint">
            <Terminal size={10} /> Runs locally in the page; the backend never sees the text.
          </p>
        </Card>
      </div>
    </div>
  );
};
