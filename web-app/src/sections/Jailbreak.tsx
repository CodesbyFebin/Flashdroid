import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Cpu, KeyRound, ShieldAlert, ShieldOff, Unlock, X } from 'lucide-react';
import { JB_CHIPS, JB_TOOLS } from '../data/suites';
import { Card, Empty, Head, Pill } from '../components/ui';

const IOS_RANGES = [
  { label: 'iOS 11', v: 11.0 },
  { label: 'iOS 12', v: 12.0 },
  { label: 'iOS 13', v: 13.0 },
  { label: 'iOS 14.0–14.3', v: 14.2 },
  { label: 'iOS 14.4–14.8', v: 14.6 },
  { label: 'iOS 15.0–15.4', v: 15.2 },
  { label: 'iOS 15.5–15.8', v: 15.6 },
  { label: 'iOS 16.0–16.1', v: 16.0 },
  { label: 'iOS 16.2–16.6', v: 16.4 },
  { label: 'iOS 16.7–17.0', v: 16.9 },
  { label: 'iOS 17.1–17.8', v: 17.4 },
  { label: 'iOS 18+', v: 18.0 },
];

export const JailbreakSection: React.FC = () => {
  const [chip, setChip] = useState('A12');
  const [ios, setIos] = useState(16.4);
  const matches = useMemo(
    () => JB_TOOLS.filter((t) => t.chips.includes(chip) && ios >= t.min && ios <= t.max),
    [chip, ios],
  );
  const real = matches.filter((t) => t.jailbreak);
  const sideload = matches.filter((t) => !t.jailbreak);

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head icon={<Unlock size={13} />} right={<Pill tone="green">JAILBREAK MATCHER</Pill>}>
          What actually applies to your device
        </Head>
        <p className="text-[11.5px] leading-relaxed text-muted">
          This is a verdict, not a button. Flashdroid does not jailbreak an iPhone — it tells you which public tool
          covers your chip and iOS version, what it costs you (tethered boots, passcode/SEP issues, 7-day certificates)
          and where the official source is. Anything else would be a promise no tool can keep.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-muted">Chip</span>
            <select className="inp" value={chip} onChange={(e) => setChip(e.target.value)}>
              {JB_CHIPS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-muted">iOS</span>
            <select className="inp" value={ios} onChange={(e) => setIos(Number(e.target.value))}>
              {IOS_RANGES.map((r) => (
                <option key={r.label} value={r.v}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Pill tone={real.length ? 'green' : 'amber'}>
            {real.length ? `${real.length} jailbreak option(s)` : 'no jailbreak'}
          </Pill>
          {sideload.length > 0 && <Pill tone="dim">{sideload.length} sideloading option(s)</Pill>}
          {chip === 'A11' && <Pill tone="amber">A11: passcode/Face ID must be off for checkm8 tools</Pill>}
        </div>
      </Card>

      {matches.length === 0 ? (
        <Card>
          <Head icon={<ShieldOff size={13} />} right={<Pill tone="red">NO MATCH</Pill>}>
            No public jailbreak for {chip} on this iOS
          </Head>
          <p className="text-[11.5px] leading-relaxed text-muted">
            That is the honest answer: there is no public jailbreak for this combination. What you can still do:
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[11px] text-muted">
            <li>
              Stay on the iOS version you are on and <b className="text-[#e6fff1]">save SHSH2 blobs</b> (iOS → SHSH2
              blobs) while Apple still signs it — useful only on A7–A11 era devices.
            </li>
            <li>
              Use <b className="text-[#e6fff1]">TrollStore</b> where the CoreTrust bug applies (iOS 14.0–17.0) for
              permanently signed apps — that is sideloading, not a jailbreak.
            </li>
            <li>
              <b className="text-[#e6fff1]">AltStore / SideStore</b> for unsigned apps with a 7-day certificate on any
              iOS.
            </li>
            <li>Check the tool's own compatibility page before updating — a new iOS usually closes the door.</li>
          </ul>
        </Card>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {matches.map((t) => (
            <Card key={t.name}>
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold text-[#e6fff1]">{t.name}</span>
                <Pill tone={t.jailbreak ? 'green' : 'dim'}>{t.jailbreak ? 'JAILBREAK' : 'SIDELOAD'}</Pill>
                <span className="ml-auto font-term text-[9.5px] text-faint">{t.source}</span>
              </div>
              <p className="mt-1 text-[10.5px] text-muted">
                {t.type} · {t.pm}
              </p>
              <p className="text-[10.5px] text-faint">{t.note}</p>
              <div className="mt-1 grid gap-x-3 gap-y-0.5 text-[10px] sm:grid-cols-2">
                <span className="text-muted">
                  computer: <span className="text-[#dff6e8]">{t.computer}</span>
                </span>
                <span className="text-muted">
                  range:{' '}
                  <span className="text-[#dff6e8]">
                    iOS {t.min}–{t.max}
                  </span>
                </span>
                <span className="text-muted sm:col-span-2">
                  risk: <span className="text-amber">{t.risk}</span>
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <Head icon={<KeyRound size={13} />}>Rootless vs rootful</Head>
          <p className="text-[11px] leading-relaxed text-muted">
            <b className="text-[#e6fff1]">Rootful</b> writes to the system volume through a bind mount; tweaks expect{' '}
            <span className="font-term">/Library</span> paths and older packages work.{' '}
            <b className="text-[#e6fff1]">Rootless</b> keeps everything under <span className="font-term">/var/jb</span>
            : safer with the sealed system volume, but a tweak must be built for rootless. Modern tools (Dopamine,
            palera1n's rootless mode) are rootless-first.
          </p>
          <p className="mt-1 text-[10.5px] text-faint">
            Package managers: Sileo and Zebra on modern jailbreaks; Cydia only on the old rootful ones.
          </p>
        </Card>

        <Card>
          <Head icon={<ShieldAlert size={13} />} right={<Pill tone="amber">READ FIRST</Pill>}>
            Removing it again
          </Head>
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted">
            <li>
              <b className="text-[#e6fff1]">Restore RootFS</b> in the jailbreak app removes the jailbreak but keeps user
              data. Do that before selling or servicing the phone.
            </li>
            <li>Uninstalling the app alone leaves the bootstrap behind — always Restore RootFS first.</li>
            <li>Some detections survive removal: banking apps can keep flagging a previously jailbroken device.</li>
            <li>
              <b className="text-[#e6fff1]">SSHRD ramdisk</b> boots a ramdisk over USB for A9–A11 devices; useful for
              data access, not a jailbreak by itself.
            </li>
            <li>
              Detection-bypass tweaks are a moving target — do not treat any of them as reliable for banking apps.
            </li>
            <li>
              <b className="text-amber">A11 warning:</b> with a passcode set, checkm8-based tools break SEP-dependent
              features. Remove the passcode before you start, and know Face ID/passcode may need a restore to recover.
            </li>
          </ul>
        </Card>
      </div>

      <Card>
        <Head icon={<Cpu size={13} />} right={<Pill tone="dim">{JB_TOOLS.length} tools tracked</Pill>}>
          Full matrix
        </Head>
        <div className="term-scroll max-h-[300px] overflow-auto">
          <table className="w-full border-collapse font-term text-[10px]">
            <thead>
              <tr className="text-left text-[8.5px] uppercase tracking-[0.12em] text-muted">
                {['Tool', 'Chips', 'iOS', 'Type', 'Manager', 'Computer'].map((h) => (
                  <th key={h} className="border-b border-[rgba(45,255,143,.18)] py-1 pr-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {JB_TOOLS.map((t) => (
                <tr key={t.name} className="hover:bg-[rgba(45,255,143,.04)]">
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-[#e6fff1]">
                    {t.name}
                    {t.jailbreak ? (
                      <Check size={9} className="ml-1 inline text-neon" />
                    ) : (
                      <X size={9} className="ml-1 inline text-faint" />
                    )}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{t.chips.join(' ')}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">
                    {t.min}–{t.max}
                  </td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{t.type}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 pr-3 text-muted">{t.pm}</td>
                  <td className="border-b border-[rgba(45,255,143,.06)] py-1 text-muted">{t.computer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export const JailbreakNote: React.FC = () => (
  <p className="flex items-start gap-2 text-[10.5px] text-amber">
    <AlertTriangle size={12} className="mt-0.5 shrink-0" /> A jailbreak voids warranty coverage on software faults and
    can break banking apps permanently. The verdict above is guidance from public tool ranges, not a guarantee for your
    exact build.
  </p>
);
