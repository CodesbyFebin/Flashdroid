import React, { useMemo, useState } from 'react';
import { Calculator, Check, Copy, Cpu, Download, Hash, Monitor, QrCode, ShieldCheck, Terminal, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { api } from '../lib/api';
import { Card, Empty, Head, Pill } from '../components/ui';

/* ---------------- IMEI (Luhn) ---------------- */
export function luhnValid(input: string): boolean {
  const digits = input.replace(/\D/g, '');
  if (digits.length < 12) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const sha256Hex = async (data: BufferSource) => {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

/* ---------------- Toolbox ---------------- */
export const ToolboxSection: React.FC = () => {
  const { device, push, toast, health } = useApp();
  const [text, setText] = useState('');
  const [hash, setHash] = useState('');
  const [fileHash, setFileHash] = useState<{ name: string; size: number; sha: string } | null>(null);
  const [imei, setImei] = useState('');
  const [hexIn, setHexIn] = useState('48656c6c6f');
  const [scrcpy, setScrcpy] = useState({
    bitrate: '8M',
    maxSize: '1024',
    turnScreenOff: true,
    stayAwake: true,
    record: false,
  });

  const imeiDigits = imei.replace(/\D/g, '');
  const imeiOk = imeiDigits.length >= 12 && luhnValid(imei);

  const hexOut = useMemo(() => {
    const clean = hexIn.replace(/[^0-9a-fA-F]/g, '');
    const bytes = clean.match(/.{1,2}/g) || [];
    return bytes
      .map((b) => {
        const code = parseInt(b, 16);
        const ch = Number.isFinite(code) && code >= 32 && code < 127 ? String.fromCharCode(code) : '·';
        return `${b.padEnd(2, '0')} ${ch}`;
      })
      .join('  ');
  }, [hexIn]);

  const cmd = [
    'scrcpy',
    device?.serial ? `--serial ${device.serial}` : '',
    `--video-bit-rate ${scrcpy.bitrate}`,
    `--max-size ${scrcpy.maxSize}`,
    scrcpy.turnScreenOff ? '--turn-screen-off' : '',
    scrcpy.stayAwake ? '--stay-awake' : '',
    scrcpy.record ? '--record mirror.mp4' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const copy = async (t: string, what: string) => {
    try {
      await navigator.clipboard.writeText(t);
      toast(what + ' copied');
    } catch {
      push('WARN', 'clipboard blocked');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <Head icon={<Hash size={13} />} right={<Pill tone="dim">SHA-256</Pill>}>
            Hasher
          </Head>
          <textarea
            className="inp h-[70px] resize-none font-term text-[11px]"
            placeholder="Text to hash…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              className="btn btn-sm"
              disabled={!text}
              onClick={async () => {
                const h = await sha256Hex(new TextEncoder().encode(text));
                setHash(h);
                push('OK', `sha256 ${h.slice(0, 16)}…`);
              }}
            >
              <Calculator size={11} /> Hash text
            </button>
            <label className="btn btn-sm cursor-pointer">
              Hash a file…
              <input
                type="file"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const sha = await sha256Hex(await f.arrayBuffer());
                  setFileHash({ name: f.name, size: f.size, sha });
                  push('OK', `${f.name}: sha256 ${sha.slice(0, 16)}…`);
                }}
              />
            </label>
            {hash && (
              <button className="btn btn-sm" onClick={() => copy(hash, 'hash')}>
                <Copy size={10} /> Copy
              </button>
            )}
          </div>
          <pre className="mt-2 overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10.5px] break-all text-[#cfe9d8]">
            {hash || 'text hash appears here'}
          </pre>
          {fileHash && (
            <div className="mt-1.5 text-[10.5px]">
              <div className="flex items-center gap-2 text-[#e6fff1]">
                <Check size={11} className="text-neon" /> {fileHash.name}{' '}
                <span className="font-term text-[9.5px] text-faint">{fileHash.size} bytes</span>
              </div>
              <div className="break-all font-term text-[10px] text-muted">{fileHash.sha}</div>
            </div>
          )}
          <p className="mt-1 text-[10px] text-faint">
            Computed in the page. Paste it into the queue's expected-hash field — the server re-hashes on upload.
          </p>
        </Card>

        <Card>
          <Head
            icon={<ShieldCheck size={13} />}
            right={
              <Pill tone={imei ? (imeiOk ? 'green' : 'red') : 'dim'}>
                {imei ? (imeiOk ? 'VALID' : 'INVALID') : '—'}
              </Pill>
            }
          >
            IMEI / Luhn validator
          </Head>
          <input
            className="inp font-term"
            placeholder="356938035643809"
            value={imei}
            onChange={(e) => setImei(e.target.value)}
          />
          <p className="mt-1.5 text-[10.5px] text-muted">
            {imeiDigits.length === 0
              ? 'Paste an IMEI or any 12–16 digit identifier.'
              : `${imeiDigits.length} digits · check digit ${imeiDigits.slice(-1)} · Luhn ${imeiOk ? 'passes' : 'fails'}`}
          </p>
          <p className="mt-1 text-[10px] text-faint">
            Luhn proves the number is well-formed, not that it belongs to a device. TAC (first 8 digits) identifies the
            model.
          </p>
        </Card>

        <Card>
          <Head icon={<Terminal size={13} />} right={<Pill tone="dim">HEX</Pill>}>
            Hex viewer
          </Head>
          <textarea
            className="inp h-[60px] resize-none font-term text-[11px]"
            placeholder="48 65 6c 6c 6f"
            value={hexIn}
            onChange={(e) => setHexIn(e.target.value)}
          />
          <pre className="term-scroll mt-2 max-h-[120px] overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[10.5px] leading-relaxed text-[#cfe9d8]">
            {hexOut || 'nothing to show'}
          </pre>
          <p className="mt-1 text-[10px] text-faint">Pairs of hex digits with the printable character beside them.</p>
        </Card>

        <Card>
          <Head icon={<QrCode size={13} />} right={<Pill tone="amber">NOT PORTED</Pill>}>
            QR generator
          </Head>
          <p className="text-[11px] text-muted">
            A QR encoder is a self-contained algorithm; it was not in the v4.0.0 build's scope that this app needed, and
            adding a half-tested one would be worse than not having it. Use <span className="font-term">qrencode</span>{' '}
            on the host, or any offline generator.
          </p>
        </Card>
      </div>

      <Card>
        <Head icon={<Monitor size={13} />} right={<Pill tone="green">SCREEN MIRROR</Pill>}>
          scrcpy builder
        </Head>
        <p className="text-[11px] text-muted">
          Screen mirroring runs <span className="font-term text-neon">scrcpy</span> on the host, not in the browser.
          This builds the exact command for the connected device and tells you whether scrcpy is installed.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="text-[10.5px] text-muted">
            bitrate
            <select
              className="inp mt-0.5 !py-1 text-[11px]"
              value={scrcpy.bitrate}
              onChange={(e) => setScrcpy({ ...scrcpy, bitrate: e.target.value })}
            >
              {['2M', '4M', '8M', '16M', '24M'].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10.5px] text-muted">
            max size
            <select
              className="inp mt-0.5 !py-1 text-[11px]"
              value={scrcpy.maxSize}
              onChange={(e) => setScrcpy({ ...scrcpy, maxSize: e.target.value })}
            >
              {['480', '720', '1024', '1440', '1920', '0'].map((s) => (
                <option key={s} value={s}>
                  {s === '0' ? 'native' : s + ' px'}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10.5px] text-muted">
            record
            <select
              className="inp mt-0.5 !py-1 text-[11px]"
              value={scrcpy.record ? 'yes' : 'no'}
              onChange={(e) => setScrcpy({ ...scrcpy, record: e.target.value === 'yes' })}
            >
              <option value="no">no</option>
              <option value="yes">mirror.mp4</option>
            </select>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={scrcpy.turnScreenOff}
              onChange={(e) => setScrcpy({ ...scrcpy, turnScreenOff: e.target.checked })}
            />{' '}
            turn screen off
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={scrcpy.stayAwake}
              onChange={(e) => setScrcpy({ ...scrcpy, stayAwake: e.target.checked })}
            />{' '}
            stay awake
          </label>
        </div>
        <pre className="mt-2 overflow-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] p-2 font-term text-[11px] text-[#cfe9d8]">
          {cmd}
        </pre>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => copy(cmd, 'scrcpy command')}>
            <Copy size={10} /> Copy command
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([`#!/bin/sh\n${cmd}\n`], { type: 'text/plain' }));
              a.download = 'mirror.sh';
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            <Download size={10} /> Save .sh
          </button>
          <span className="text-[10.5px] text-muted">
            scrcpy on this host:{' '}
            {health?.tools.some((t) => t.id === 'scrcpy' && t.available) ? (
              <span className="text-neon">installed</span>
            ) : (
              <span className="text-amber">not detected — sudo apt install scrcpy / brew install scrcpy</span>
            )}
          </span>
        </div>
        {device?.platform === 'ios' && (
          <p className="mt-1.5 text-[10.5px] text-amber">
            scrcpy is Android-only. For an iPhone, QuickTime (macOS) or an AirPlay receiver is the honest route.
          </p>
        )}
      </Card>

      <Card>
        <Head icon={<Cpu size={13} />} right={<Pill tone="dim">SCORECARD</Pill>}>
          What is real in this build
        </Head>
        <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ['Flash / fastboot', 'LIVE · backend'],
            ['ADB shell + debloat', 'LIVE · backend'],
            ['Package lab / payload', 'LIVE · backend'],
            ['Odin (tar.md5)', 'LIVE · heimdall'],
            ['iOS restore', 'LIVE · idevicerestore'],
            ['Root pipeline', 'LIVE · backend'],
            ['Receipts chain', 'LIVE · server'],
            ['Recovery+ (Android)', 'LIVE · fastboot'],
            ['DFU helper', 'GUIDED · timer'],
            ['iTunes error decoder', 'REFERENCE'],
            ['Jailbreak matcher', 'VERDICT · no automation'],
            ['Privacy score', 'LOCAL · your answers'],
            ['Log scrubber', 'LIVE · local'],
            ['Telemetry killer', 'GENERATOR · script'],
            ['Diagnostics (browser tests)', 'LIVE · this device'],
            ['Diagnostics (battery)', 'LIVE · dumpsys'],
            ['Screen mirror', 'GUIDED · scrcpy'],
            ['App Manager', 'NOT BUILT'],
            ['File Transfer', 'PARTIAL · adb push/pull'],
            ['Repair Shop tickets', 'NOT BUILT'],
            ['QR generator', 'NOT BUILT'],
          ].map(([name, state]) => (
            <div
              key={name}
              className="flex items-center justify-between gap-2 rounded border border-[rgba(45,255,143,.12)] px-2 py-1 text-[10.5px]"
            >
              <span className="truncate text-[#e6fff1]">{name}</span>
              <span
                className={`shrink-0 font-term text-[9px] ${/^LIVE/.test(state) ? 'text-neon' : /^GUIDED|PARTIAL|GENERATOR|LOCAL|VERDICT|REFERENCE/.test(state) ? 'text-amber' : 'text-danger'}`}
              >
                {state}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-faint">
          LIVE means it drives real tooling on your machine. GUIDED/GENERATOR means it prepares the command. NOT BUILT
          is listed so the scorecard cannot lie.
        </p>
      </Card>
    </div>
  );
};

export const ToolboxIcons = { Check, X };
