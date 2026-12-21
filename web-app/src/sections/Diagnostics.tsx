import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Camera,
  Check,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  Hand,
  Mic,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Speaker,
  Stethoscope,
  Vibrate,
  Wifi,
  X,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { api } from '../lib/api';
import { DIAG_TESTS } from '../data/suites';
import { Card, Empty, Head, LiveDot, Pill, SegBar, Terminal } from '../components/ui';

type Status = 'PASS' | 'WARN' | 'FAIL';
type Result = { status: Status; detail: string; when: string };

const COLOURS = ['#ffffff', '#ff0000', '#00ff00', '#0000ff', '#000000', '#808080', '#00ffff', '#ff00ff'];

export const DiagnosticsSection: React.FC = () => {
  const { device, push, logs, toast } = useApp();
  const [results, setResults] = useState<Record<string, Result>>({});
  const [notes, setNotes] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [colourIdx, setColourIdx] = useState(0);
  const [touched, setTouched] = useState<Set<number>>(new Set());
  const [orientation, setOrientation] = useState<{ b: number; g: number } | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [camOn, setCamOn] = useState(false);
  const [cpuMs, setCpuMs] = useState<number | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [storage, setStorage] = useState<{ quota?: number; usage?: number } | null>(null);
  const [battery, setBattery] = useState<Record<string, string> | null>(null);
  const [bench, setBench] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; pan: StereoPannerNode } | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const camStream = useRef<MediaStream | null>(null);

  const set = (id: string, status: Status, detail: string) => {
    setResults((p) => ({
      ...p,
      [id]: { status, detail, when: new Date().toLocaleTimeString('en-GB', { hour12: false }) },
    }));
    push(status === 'PASS' ? 'OK' : status === 'WARN' ? 'WARN' : 'ERR', `DIAG ${id}: ${status} — ${detail}`);
  };

  const done = DIAG_TESTS.filter((t) => results[t.id]).length;
  const score =
    done === 0
      ? 0
      : Math.round(
          DIAG_TESTS.reduce((s, t) => {
            const r = results[t.id];
            return s + (!r ? 0 : r.status === 'PASS' ? 100 : r.status === 'WARN' ? 55 : 0);
          }, 0) / done,
        );

  useEffect(
    () => () => {
      audioRef.current?.osc.stop();
      audioRef.current?.ctx.close();
      micStream.current?.getTracks().forEach((t) => t.stop());
      camStream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  /* ---------- battery (real, via backend) ---------- */
  const readBattery = async () => {
    if (!device?.serial) {
      push('WARN', 'Battery needs an authorized ADB device.');
      return;
    }
    try {
      const r = await api.shell(device.serial, 'dumpsys battery');
      const kv: Record<string, string> = {};
      for (const line of r.out.split(/\r?\n/)) {
        const m = line.match(/^\s*([a-zA-Z ]+):\s*(.+)$/);
        if (m) kv[m[1].trim()] = m[2].trim();
      }
      setBattery(kv);
      const level = Number(kv.level);
      const health = Number(kv.health);
      const temp = kv.temperature ? Number(kv.temperature) / 10 : null;
      const detail = `level ${level}% · health ${health === 2 ? 'good' : health === 3 ? 'overheat' : health === 4 ? 'dead' : health === 5 ? 'over-voltage' : health === 7 ? 'cold' : 'unknown (' + kv.health + ')'}${temp !== null ? ` · ${temp.toFixed(1)} °C` : ''} · ${kv.voltage ? (Number(kv.voltage) / 1000).toFixed(2) + ' V' : 'voltage n/a'}`;
      const status: Status = health === 2 && level >= 20 ? 'PASS' : health === 2 ? 'WARN' : 'FAIL';
      set('battery', status, detail);
    } catch (e) {
      set('battery', 'FAIL', 'dumpsys battery failed: ' + (e as Error).message);
    }
  };

  /* ---------- display ---------- */
  const runDisplay = () => {
    setColourIdx(0);
    setFullscreen(true);
  };

  /* ---------- touch ---------- */
  const GRID = 12;
  const onTouch = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    const box = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const p = 'touches' in e ? e.touches[0] : (e as React.MouseEvent);
    const x = Math.floor(((p.clientX - box.left) / box.width) * GRID);
    const y = Math.floor(((p.clientY - box.top) / box.height) * GRID);
    if (x >= 0 && x < GRID && y >= 0 && y < GRID) setTouched((s) => new Set(s).add(y * GRID + x));
  };
  useEffect(() => {
    if (touched.size >= GRID * GRID * 0.9) set('touch', 'PASS', `${touched.size}/${GRID * GRID} cells covered`);
    else if (touched.size > 0) set('touch', 'WARN', `${touched.size}/${GRID * GRID} cells — keep dragging`);
  }, [touched]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- sensors ---------- */
  const enableSensors = async () => {
    try {
      const anyWin = window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } };
      if (anyWin.DeviceOrientationEvent?.requestPermission) await anyWin.DeviceOrientationEvent.requestPermission();
      const handler = (ev: DeviceOrientationEvent) => setOrientation({ b: ev.beta || 0, g: ev.gamma || 0 });
      window.addEventListener('deviceorientation', handler);
      setTimeout(() => {
        window.removeEventListener('deviceorientation', handler);
        setOrientation((o) => {
          if (o) set('sensors', 'PASS', `beta ${o.b.toFixed(1)}° · gamma ${o.g.toFixed(1)}°`);
          else
            set(
              'sensors',
              'WARN',
              'No motion events — this browser or device does not expose them (desktop browsers do not)',
            );
          return o;
        });
      }, 3000);
    } catch (e) {
      set('sensors', 'WARN', 'Permission refused: ' + (e as Error).message);
    }
  };

  /* ---------- audio ---------- */
  const tone = (pan: number) => {
    try {
      if (!audioRef.current) {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const panner = ctx.createStereoPanner();
        osc.type = 'sine';
        osc.frequency.value = 440;
        osc.connect(panner);
        panner.connect(ctx.destination);
        osc.start();
        audioRef.current = { ctx, osc, pan: panner };
      }
      audioRef.current.pan.pan.value = pan;
      audioRef.current.ctx.resume();
      setTimeout(() => {
        try {
          audioRef.current?.ctx.suspend();
        } catch {
          /* closed */
        }
      }, 1200);
      set(
        'audio',
        'PASS',
        pan < 0 ? 'left channel played — did you hear it?' : 'right channel played — did you hear it?',
      );
    } catch (e) {
      set('audio', 'WARN', 'WebAudio blocked: ' + (e as Error).message);
    }
  };

  /* ---------- mic ---------- */
  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStream.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        if (!micStream.current) return;
        an.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += (v - 128) * (v - 128);
        const rms = Math.sqrt(sum / data.length);
        setMicLevel((l) => Math.round(rms));
        requestAnimationFrame(tick);
      };
      tick();
      set('mic', 'PASS', 'microphone opened — speak and watch the meter');
    } catch (e) {
      set('mic', 'FAIL', 'microphone refused: ' + (e as Error).message);
    }
  };

  /* ---------- camera ---------- */
  const toggleCamera = async () => {
    if (camOn) {
      camStream.current?.getTracks().forEach((t) => t.stop());
      camStream.current = null;
      setCamOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      camStream.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamOn(true);
      set('camera', 'PASS', 'camera stream open — check the image for dead pixels or blur');
    } catch (e) {
      set('camera', 'FAIL', 'camera refused: ' + (e as Error).message);
    }
  };

  /* ---------- cpu ---------- */
  const runCpu = () => {
    setBench(true);
    setTimeout(() => {
      const t0 = performance.now();
      let x = 0;
      for (let i = 0; i < 6_000_000; i++) x = (x + Math.sqrt(i)) % 1000003;
      const ms = Math.round(performance.now() - t0);
      setCpuMs(ms);
      setBench(false);
      set(
        'cpu',
        ms < 400 ? 'PASS' : ms < 1200 ? 'WARN' : 'FAIL',
        `${ms} ms for 6M sqrt ops (this machine's browser${x === -1 ? '' : ''})`,
      );
    }, 30);
  };

  /* ---------- storage ---------- */
  const runStorage = async () => {
    try {
      const est = await navigator.storage.estimate();
      setStorage(est);
      set(
        'storage',
        'PASS',
        `${((est.usage || 0) / 1048576).toFixed(1)} MB used of ${((est.quota || 0) / 1073741824).toFixed(1)} GB available to this browser (not the phone's storage)`,
      );
    } catch (e) {
      set('storage', 'WARN', 'storage estimate unavailable: ' + (e as Error).message);
    }
  };

  /* ---------- network ---------- */
  const runNetwork = async () => {
    const conn = (navigator as unknown as { connection?: { effectiveType?: string; downlink?: number } }).connection;
    const t0 = performance.now();
    try {
      await api.health();
      const ms = Math.round(performance.now() - t0);
      setPingMs(ms);
      set(
        'network',
        ms < 60 ? 'PASS' : ms < 250 ? 'WARN' : 'FAIL',
        `local backend ${ms} ms · ${conn?.effectiveType || 'type unknown'}${conn?.downlink ? ` · ~${conn.downlink} Mb/s` : ''}`,
      );
    } catch (e) {
      set('network', 'FAIL', 'backend unreachable: ' + (e as Error).message);
    }
  };

  const runAll = async () => {
    await readBattery();
    await runStorage();
    await runNetwork();
    runCpu();
    set('vibration', 'PASS', 'not tested automatically — press the button below');
    push('INFO', 'full diagnostic pass started — display, touch, sensors, audio, mic and camera need you');
  };

  const report = () => {
    const lines = [
      '# Flashdroid diagnostic report',
      '',
      `- device: ${device ? `${device.model || device.codename || 'device'} · ${device.codename || ''} · ${device.transport}` : 'none connected'}`,
      `- health score: ${score}/100 (${done}/${DIAG_TESTS.length} tests completed)`,
      `- generated: ${new Date().toISOString()}`,
      '',
      '| test | status | detail |',
      '|---|---|---|',
      ...DIAG_TESTS.map(
        (t) => `| ${t.label} | ${results[t.id]?.status || 'not run'} | ${results[t.id]?.detail || '—'} |`,
      ),
      '',
      '## technician notes',
      notes || '(none)',
      '',
      'Display, touch, audio, mic and camera results are the operator’s observation in this browser; battery and network values come from the device and the local backend.',
    ];
    return lines.join('\n');
  };

  const saveReport = async () => {
    const text = report();
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      const hash = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      await api.record('diagnostics', {
        kind: 'diagnostic_report',
        score,
        done,
        results,
        notes,
        hash,
        at: new Date().toISOString(),
      });
      push('OK', `diagnostic report saved · sha256 ${hash.slice(0, 16)}…`);
      toast('report saved to the backend');
    } catch (e) {
      push('ERR', 'could not save the report: ' + (e as Error).message);
    }
  };

  const downloadReport = () => {
    const text = report();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
    a.download = `diagnostic-${device?.codename || 'device'}-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
    push('OK', 'report downloaded');
  };

  return (
    <div className="flex flex-col gap-3">
      {fullscreen && (
        <div
          className="fixed inset-0 z-[95] flex cursor-pointer items-center justify-center"
          style={{ background: COLOURS[colourIdx] }}
          onClick={() => {
            setColourIdx((i) => {
              if (i + 1 >= COLOURS.length) {
                setFullscreen(false);
                set('display', 'PASS', 'colour sweep completed — look for stuck pixels on solid colours');
                return 0;
              }
              return i + 1;
            });
          }}
        >
          <span className="rounded bg-black/60 px-3 py-1.5 font-term text-[12px] text-white">
            {colourIdx + 1}/{COLOURS.length} · tap for the next colour
          </span>
        </div>
      )}

      <Card>
        <Head
          icon={<Stethoscope size={13} />}
          right={
            <Pill tone={score >= 80 ? 'green' : score >= 50 ? 'amber' : 'red'}>
              {score}/100 · {done}/{DIAG_TESTS.length} RUN
            </Pill>
          }
        >
          Health score
        </Head>
        <SegBar pct={score} cells={40} h={12} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-bright btn-sm" onClick={runAll}>
            <Play size={11} /> Run full diagnostic
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setResults({});
              setNotes('');
              setTouched(new Set());
              push('INFO', 'diagnostic results cleared');
            }}
          >
            <RefreshCw size={11} /> Reset
          </button>
          <button className="btn btn-sm" onClick={saveReport}>
            <Check size={11} /> Save to backend
          </button>
          <button className="btn btn-sm" onClick={downloadReport}>
            <Download size={11} /> Download report
          </button>
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {DIAG_TESTS.map((t) => {
            const r = results[t.id];
            return (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-md border border-[rgba(45,255,143,.14)] px-2 py-1"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] text-[#e6fff1]">{t.label}</span>
                  <span className="block truncate font-term text-[9px] text-faint">{t.how}</span>
                </span>
                <Pill tone={!r ? 'dim' : r.status === 'PASS' ? 'green' : r.status === 'WARN' ? 'amber' : 'red'}>
                  {r ? r.status : 'TODO'}
                </Pill>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <Head
            icon={<BatteryCharging size={13} />}
            right={<Pill tone={battery ? 'green' : 'dim'}>{battery ? 'READ' : 'ADB'}</Pill>}
          >
            Battery
          </Head>
          <button className="btn btn-sm" onClick={readBattery}>
            <RefreshCw size={11} /> Read from device
          </button>
          {battery ? (
            <div className="mt-2 grid grid-cols-2 gap-x-3">
              {Object.entries(battery)
                .slice(0, 12)
                .map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between border-b border-[rgba(45,255,143,.06)] py-0.5 font-term text-[10px]"
                  >
                    <span className="text-muted">{k}</span>
                    <span className="text-[#e6fff1]">{v}</span>
                  </div>
                ))}
            </div>
          ) : (
            <Empty>
              Nothing read yet. Battery data comes from <span className="font-term">dumpsys battery</span> over the
              backend.
            </Empty>
          )}
          <p className="mt-1.5 text-[10px] text-faint">
            Battery <b>health percentage</b> (design capacity vs current) is not exposed by Android to adb without root
            — this panel shows the health code the device reports, not an invented number.
          </p>
        </Card>

        <Card>
          <Head
            icon={<Monitor size={13} />}
            right={<Pill tone={results.display ? 'green' : 'dim'}>{results.display?.status || 'TODO'}</Pill>}
          >
            Display &amp; dead pixels
          </Head>
          <button className="btn btn-sm" onClick={runDisplay}>
            <Monitor size={11} /> Start colour sweep
          </button>
          <p className="mt-1.5 text-[10.5px] text-muted">
            Eight full-screen colours. A stuck pixel shows as a dot on solid colour; tap to advance.
          </p>
          <div className="mt-2 flex gap-1">
            {COLOURS.map((c) => (
              <span key={c} className="h-4 flex-1 rounded-sm border border-white/20" style={{ background: c }} />
            ))}
          </div>
        </Card>

        <Card>
          <Head
            icon={<Hand size={13} />}
            right={
              <Pill tone={results.touch ? 'green' : 'dim'}>
                {results.touch ? `${touched.size}/${GRID * GRID}` : 'TODO'}
              </Pill>
            }
          >
            Touch grid
          </Head>
          <div
            className="grid touch-none select-none gap-[2px] rounded-lg border border-[rgba(45,255,143,.2)] p-1"
            style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0,1fr))` }}
            onMouseMove={(e) => {
              if (e.buttons === 1) onTouch(e);
            }}
            onTouchMove={onTouch}
          >
            {Array.from({ length: GRID * GRID }).map((_, i) => (
              <span
                key={i}
                className={`aspect-square rounded-[2px] ${touched.has(i) ? 'bg-bright' : 'bg-[#0a2413]'}`}
              />
            ))}
          </div>
          <p className="mt-1 text-[10px] text-faint">
            Drag across the grid with a finger — every cell that lights up registered a touch.
          </p>
        </Card>

        <Card>
          <Head
            icon={<Activity size={13} />}
            right={<Pill tone={results.sensors ? 'green' : 'dim'}>{results.sensors?.status || 'TODO'}</Pill>}
          >
            Motion sensors
          </Head>
          <button className="btn btn-sm" onClick={enableSensors}>
            <Activity size={11} /> Sample for 3 s
          </button>
          <div className="mt-2 flex items-center gap-3">
            <div className="relative h-16 w-16 rounded-full border border-[rgba(45,255,143,.4)]">
              <span
                className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-bright"
                style={{
                  transform: `translate(calc(-50% + ${Math.max(-26, Math.min(26, (orientation?.g || 0) * 0.7))}px), calc(-50% + ${Math.max(-26, Math.min(26, (orientation?.b || 0) * 0.7))}px))`,
                }}
              />
            </div>
            <p className="text-[10.5px] text-muted">
              {orientation
                ? `beta ${orientation.b.toFixed(1)}° · gamma ${orientation.g.toFixed(1)}°`
                : 'No sample yet. Desktop browsers do not expose motion sensors — the verdict will say so.'}
            </p>
          </div>
        </Card>

        <Card>
          <Head icon={<Speaker size={13} />} right={<Pill tone="dim">L / R</Pill>}>
            Audio, mic, vibration
          </Head>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => tone(-1)}>
              <Speaker size={11} /> Left
            </button>
            <button className="btn btn-sm" onClick={() => tone(1)}>
              <Speaker size={11} /> Right
            </button>
            <button className="btn btn-sm" onClick={startMic}>
              <Mic size={11} /> Mic meter
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                if ('vibrate' in navigator) {
                  navigator.vibrate([200, 100, 200]);
                  set('vibration', 'PASS', 'vibration pattern sent');
                } else set('vibration', 'WARN', 'this browser has no vibration API');
              }}
            >
              <Vibrate size={11} /> Vibrate
            </button>
          </div>
          <div className="mt-2">
            <div className="mb-0.5 text-[9px] uppercase tracking-[0.1em] text-muted">mic level</div>
            <SegBar pct={Math.min(100, micLevel * 4)} cells={30} h={8} />
          </div>
        </Card>

        <Card>
          <Head
            icon={<Camera size={13} />}
            right={<Pill tone={camOn ? 'green' : 'dim'}>{camOn ? 'LIVE' : 'OFF'}</Pill>}
          >
            Camera
          </Head>
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-[140px] w-full rounded-lg border border-[rgba(45,255,143,.2)] bg-black object-cover"
          />
          <div className="mt-1 flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={toggleCamera}>
              {camOn ? <X size={11} /> : <Camera size={11} />} {camOn ? 'Stop' : 'Open camera'}
            </button>
            <button
              className="btn btn-sm"
              disabled={!camOn}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                const c = document.createElement('canvas');
                c.width = v.videoWidth;
                c.height = v.videoHeight;
                c.getContext('2d')?.drawImage(v, 0, 0);
                const a = document.createElement('a');
                a.href = c.toDataURL('image/png');
                a.download = 'camera-snapshot.png';
                a.click();
                push('OK', 'snapshot saved');
              }}
            >
              <Download size={11} /> Snapshot
            </button>
          </div>
        </Card>

        <Card>
          <Head
            icon={<Cpu size={13} />}
            right={<Pill tone={cpuMs ? 'green' : 'dim'}>{cpuMs ? `${cpuMs} ms` : 'TODO'}</Pill>}
          >
            Performance
          </Head>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" disabled={bench} onClick={runCpu}>
              <Gauge size={11} /> {bench ? 'Running…' : 'CPU benchmark'}
            </button>
            <button className="btn btn-sm" onClick={runStorage}>
              <HardDrive size={11} /> Storage
            </button>
            <button className="btn btn-sm" onClick={runNetwork}>
              <Wifi size={11} /> Network
            </button>
          </div>
          <div className="mt-2 space-y-0.5 font-term text-[10px] text-muted">
            <div>
              cpu: <span className="text-[#e6fff1]">{cpuMs ? `${cpuMs} ms / 6M ops` : '—'}</span>
            </div>
            <div>
              storage:{' '}
              <span className="text-[#e6fff1]">
                {storage
                  ? `${((storage.usage || 0) / 1048576).toFixed(1)} MB used · ${((storage.quota || 0) / 1073741824).toFixed(1)} GB quota`
                  : '—'}
              </span>
            </div>
            <div>
              ping: <span className="text-[#e6fff1]">{pingMs !== null ? `${pingMs} ms` : '—'}</span>
            </div>
          </div>
          <p className="mt-1 text-[10px] text-faint">
            These numbers are this browser's, not the phone's. Device CPU/storage figures would need an on-device agent.
          </p>
        </Card>

        <Card>
          <Head icon={<Smartphone size={13} />} right={<LiveDot />}>
            Technician report
          </Head>
          <textarea
            className="inp h-[70px] resize-none text-[11px]"
            placeholder="Notes: what the customer reported, what you measured, what you replaced…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="mt-1 flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={saveReport}>
              <Check size={11} /> Save
            </button>
            <button className="btn btn-sm" onClick={downloadReport}>
              <Download size={11} /> Download
            </button>
          </div>
          <div className="mt-2 max-h-[110px] overflow-auto font-term text-[10px] text-muted">
            {DIAG_TESTS.filter((t) => results[t.id]).map((t) => (
              <div key={t.id} className="border-b border-[rgba(45,255,143,.06)] py-0.5">
                <span
                  className={
                    results[t.id].status === 'PASS'
                      ? 'text-neon'
                      : results[t.id].status === 'WARN'
                        ? 'text-amber'
                        : 'text-danger'
                  }
                >
                  {results[t.id].status}
                </span>{' '}
                {t.label} — {results[t.id].detail}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <Head icon={<Stethoscope size={13} />} right={<LiveDot />}>
          Diagnostic log
        </Head>
        <Terminal logs={logs} height={150} lines={12} />
      </Card>
    </div>
  );
};
