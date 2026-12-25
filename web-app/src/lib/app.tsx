import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, nowTime } from './api';
import type { Consent, Device, Devices, Gate, Health, Job, Pkg, Plan, Receipt, UsbEntry, UsbEvent } from './api';

export type LogLevel = 'OK' | 'INFO' | 'WARN' | 'ERR' | 'CMD' | 'SYS';
export type LogLine = { id: number; time: string; level: LogLevel; msg: string };

export type QueueItem = {
  id: string;
  file: File;
  name: string;
  size: number;
  sha256: string | null;
  partition: string;
  status: 'queued' | 'uploading' | 'running' | 'done' | 'failed';
  progress: number;
  error?: string;
};

export type ConfirmRequest = {
  title: string;
  word: string;
  warning?: string;
  steps?: { step: string; expect?: string; abort?: string }[];
  dataLoss?: string;
  rollback?: string;
  resolve: (ok: boolean) => void;
};

type Toast = { id: number; msg: string; tone: 'ok' | 'warn' | 'err' };

type Ctx = {
  health: Health | null;
  online: boolean;
  devices: Devices;
  usb: UsbEntry[];
  usbSource: string | null;
  live: boolean;
  device: Device | null;
  connect: (id: string) => Promise<void>;
  disconnect: () => Promise<void>;
  refresh: () => Promise<void>;
  logs: LogLine[];
  push: (level: LogLevel, msg: string) => void;
  clearLogs: () => void;
  job: Job | null;
  planGates: Gate[] | null;
  cancelJob: () => Promise<void>;
  runOperation: (kind: string, params: Record<string, unknown>, opts?: RunOpts) => Promise<Job | null>;
  consent: Consent;
  trust: { manifest: string; manifestSignature: string };
  setTrust: (patch: Partial<{ manifest: string; manifestSignature: string }>) => void;
  setConsent: (patch: Partial<Consent>) => void;
  receipts: Receipt[];
  chain: { ok: boolean; count?: number; head?: string; reason?: string } | null;
  loadReceipts: () => Promise<void>;
  queue: QueueItem[];
  addFiles: (files: FileList | File[]) => Promise<void>;
  removeFile: (id: string) => void;
  clearQueue: () => void;
  confirm: ConfirmRequest | null;
  toasts: Toast[];
  toast: (msg: string, tone?: Toast['tone']) => void;
  busy: boolean;
};

export type RunOpts = {
  title?: string;
  file?: File | null;
  fileId?: string;
  serverFile?: string;
  expectedSha256?: string;
  hashAcknowledged?: boolean;
  batteryAcknowledged?: boolean;
  warning?: string;
  onPlan?: (plan: Plan) => void;
};

const AppCtx = createContext<Ctx | null>(null);
export const useApp = (): Ctx => {
  const v = useContext(AppCtx);
  if (!v) throw new Error('useApp outside provider');
  return v;
};

const PARTITION_GUESS = (name: string): string => {
  const base = name.replace(/\.(img|lz4|gz|xz|bin|zip)$/i, '').replace(/[_-][ab]$/i, '');
  const known = [
    'init_boot',
    'vendor_boot',
    'vbmeta_system',
    'vbmeta',
    'boot',
    'recovery',
    'dtbo',
    'super',
    'system',
    'vendor',
    'product',
    'odm',
    'userdata',
    'cache',
    'modem',
    'persist',
  ];
  return known.find((k) => base === k || base.startsWith(k + '_') || base.startsWith(k + '-')) || base;
};

let logId = 0;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [devices, setDevices] = useState<Devices>({ android: [], ios: [], samsung: [], qualcomm: [] });
  const [usb, setUsb] = useState<UsbEntry[]>([]);
  const [usbSource, setUsbSource] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [planGates, setPlanGates] = useState<Gate[] | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [chain, setChain] = useState<Ctx['chain']>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const [consent, setConsentState] = useState<Consent>({
    checklist: false,
    backup: false,
    wipe: false,
    codenameConfirmed: '',
  });
  /* RC2 — firmware writes need a vendor-signed manifest. The operator pastes the
     manifest and its signature once; they are kept in this browser only. */
  const [trust, setTrustState] = useState<{ manifest: string; manifestSignature: string }>(() => {
    try {
      const raw = localStorage.getItem('flashdroid.trust');
      if (raw) return JSON.parse(raw) as { manifest: string; manifestSignature: string };
    } catch {
      /* ignore corrupt storage */
    }
    return { manifest: '', manifestSignature: '' };
  });

  const push = useCallback((level: LogLevel, msg: string) => {
    setLogs((prev) => {
      const next = [...prev, { id: ++logId, time: nowTime(), level, msg }];
      return next.length > 600 ? next.slice(next.length - 600) : next;
    });
  }, []);

  const toast = useCallback((msg: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth(h);
    } catch {
      setHealth(null);
      return;
    }
    try {
      const d = await api.devices();
      setDevices(d.devices);
      if (d.usb) setUsb(d.usb);
      if (d.usbSource) setUsbSource(d.usbSource);
      setDevice((cur) => {
        if (!cur) return cur;
        const all = [...d.devices.android, ...d.devices.ios, ...d.devices.samsung, ...d.devices.qualcomm];
        return all.find((x) => x.id === cur.id) || null;
      });
    } catch {
      /* devices stay as they are */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      push('SYS', 'Flashdroid console ready — backend client starting.');
      try {
        const h = await api.health();
        if (!alive) return;
        setHealth(h);
        push('OK', `backend online · v${h.version} · build ${h.build}`);
        push(
          h.ready.android ? 'OK' : 'WARN',
          `Android toolchain (adb+fastboot): ${h.ready.android ? 'ready' : 'incomplete'}`,
        );
        push(
          h.ready.ios ? 'OK' : 'WARN',
          `iOS toolchain (libimobiledevice+idevicerestore): ${h.ready.ios ? 'ready' : 'incomplete'}`,
        );
        const d = await api.devices();
        if (!alive) return;
        setDevices(d.devices);
        if (d.usb) setUsb(d.usb);
        if (d.usbSource) setUsbSource(d.usbSource);
        const n =
          d.devices.android.length + d.devices.ios.length + d.devices.samsung.length + d.devices.qualcomm.length;
        push('SYS', `${n} real device(s) on USB`);
      } catch {
        push('ERR', 'backend offline: real flashing disabled. Start it with: node server/index.js');
      }
    })();
    /* Live updates: the server pushes a `devices` frame whenever a transport appears or
       disappears, or the OS reports a USB connect/disconnect. SSE is the fast path; the
       interval is a safety net for a proxy that buffers the stream. */
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/events');
      source.addEventListener('open', () => {
        if (alive) setLive(true);
      });
      source.addEventListener('error', () => {
        if (alive) setLive(false);
      });
      source.addEventListener('devices', (ev) => {
        if (!alive) return;
        try {
          const frame = JSON.parse((ev as MessageEvent).data) as {
            devices: Devices;
            usb?: UsbEntry[];
            usbSource?: string;
            events?: UsbEvent[];
          };
          if (frame.devices) setDevices(frame.devices);
          if (frame.usb) setUsb(frame.usb);
          if (frame.usbSource) setUsbSource(frame.usbSource);
          for (const e of frame.events || []) {
            const verb = e.type === 'usb-connected' ? 'connected' : 'disconnected';
            push(e.phoneLikely ? 'OK' : 'INFO', `USB ${verb}: ${e.name} (${e.vendorId}:${e.productId})`);
            if (e.phoneLikely) toast(`USB ${verb}: ${e.name}`);
          }
        } catch {
          /* a malformed frame is not worth a toast */
        }
      });
    } catch {
      /* EventSource unavailable — the interval below still keeps the view current */
    }

    const t = setInterval(refresh, 15000);
    return () => {
      alive = false;
      clearInterval(t);
      source?.close();
    };
  }, [push, refresh, toast]);

  useEffect(() => {
    setConsentState((c) =>
      c.codenameConfirmed || !device
        ? c
        : { ...c, codenameConfirmed: device.codename || device.productType || device.model || '' },
    );
  }, [device]);

  const connect = useCallback(
    async (id: string) => {
      try {
        const { device: dev } = await api.connect(id);
        setDevice(dev);
        setConsentState((c) => ({ ...c, codenameConfirmed: dev.codename || dev.productType || dev.model || '' }));
        push(
          'OK',
          `connected: ${dev.platform} · ${dev.transport} · ${dev.codename || dev.productType || dev.model || dev.serial || dev.udid || dev.port}${dev.battery ? ' · battery ' + dev.battery + '%' : ''}`,
        );
        if (dev.platform === 'android' && dev.transport === 'fastboot' && dev.serial) {
          try {
            const r = await api.fastboot(dev.serial, ['getvar:all']);
            push(r.ok ? 'OK' : 'WARN', 'fastboot getvar:all ' + (r.ok ? 'ok' : 'returned an error'));
          } catch (e) {
            push('WARN', 'getvar: ' + (e as Error).message);
          }
        }
        if (dev.platform === 'android' && dev.transport === 'adb' && dev.serial) {
          try {
            const r = await api.shell(dev.serial, 'id');
            if (r.out) push('INFO', 'adb shell id → ' + r.out.trim());
          } catch {
            /* unauthorized devices refuse the shell */
          }
        }
      } catch (e) {
        push('ERR', 'connect failed: ' + (e as Error).message);
        toast('connect failed', 'err');
      }
    },
    [push, toast],
  );

  const disconnect = useCallback(async () => {
    try {
      await api.disconnect();
    } catch {
      /* ignore */
    }
    setDevice(null);
    push('SYS', 'disconnected');
  }, [push]);

  const loadReceipts = useCallback(async () => {
    try {
      const r = await api.receipts();
      setReceipts(r.receipts || []);
      setChain(r.verify);
      push(
        r.verify.ok ? 'OK' : 'ERR',
        `chain ${r.verify.ok ? 'OK' : 'BROKEN'} · ${r.verify.count ?? 0} receipts${r.verify.reason ? ' · ' + r.verify.reason : ''}`,
      );
    } catch (e) {
      push('ERR', 'receipts: ' + (e as Error).message);
    }
  }, [push]);

  const askConfirm = useCallback((req: Omit<ConfirmRequest, 'resolve'>) => {
    return new Promise<boolean>((resolve) => {
      setConfirm({
        ...req,
        resolve: (ok: boolean) => {
          setConfirm(null);
          resolve(ok);
        },
      });
    });
  }, []);

  const trackJob = useCallback(
    async (id: string): Promise<Job | null> => {
      let seen = 0;
      let last: Job | null = null;
      for (;;) {
        let j: Job;
        try {
          j = (await api.job(id)).job;
        } catch (e) {
          push('ERR', 'lost track of job: ' + (e as Error).message);
          return last;
        }
        last = j;
        setJob(j);
        for (; seen < j.steps.length; seen++) {
          const s = j.steps[seen];
          const lvl: LogLevel =
            s.level === 'OKAY'
              ? 'OK'
              : s.level === 'FAIL'
                ? 'ERR'
                : s.level === 'WARN'
                  ? 'WARN'
                  : s.level === 'CMD'
                    ? 'CMD'
                    : s.level === 'SYS'
                      ? 'SYS'
                      : 'INFO';
          push(lvl, s.msg);
        }
        if (j.status === 'done') {
          push(
            'OK',
            `job ${id} finished${j.receipt ? ` · receipt #${j.receipt.seq} ${String(j.receipt.hash).slice(0, 16)}…` : ''}`,
          );
          return j;
        }
        if (j.status === 'failed') {
          push('ERR', `job ${id} failed: ${j.error || 'see log'}`);
          return j;
        }
        if (j.status === 'cancelled') {
          push('WARN', `job ${id} cancelled`);
          return j;
        }
        await new Promise((r) => setTimeout(r, 400));
      }
    },
    [push],
  );

  const runOperation = useCallback(
    async (kind: string, params: Record<string, unknown>, opts: RunOpts = {}): Promise<Job | null> => {
      setBusy(true);
      try {
        let fileId = opts.fileId;
        if (opts.file) {
          push('SYS', `uploading ${opts.file.name} (${(opts.file.size / 1024 / 1024).toFixed(1)} MB)…`);
          const up = await api.upload(opts.file);
          fileId = up.id;
          push('OK', `uploaded · server SHA-256 ${up.sha256.slice(0, 16)}…`);
          if (opts.expectedSha256 && up.sha256.toLowerCase() !== opts.expectedSha256.toLowerCase()) {
            throw new Error(
              `SHA-256 mismatch: server computed ${up.sha256}, you supplied ${opts.expectedSha256}. Nothing was flashed.`,
            );
          }
        }
        let plan: Plan;
        try {
          const paramsWithTrust =
            trust.manifest && trust.manifestSignature
              ? { ...params, manifest: trust.manifest, manifestSignature: trust.manifestSignature }
              : params;
          const r = await api.plan({
            kind,
            params: paramsWithTrust,
            deviceId: device?.id,
            fileId,
            serverFile: opts.serverFile,
            expectedSha256: opts.expectedSha256,
            hashAcknowledged: opts.hashAcknowledged,
            batteryAcknowledged: opts.batteryAcknowledged,
            consent: {
              checklist: consent.checklist,
              backup: consent.backup,
              wipe: consent.wipe,
              codenameConfirmed: consent.codenameConfirmed,
            },
          });
          plan = r.plan;
        } catch (e) {
          const err = e as Error & { plan?: Plan };
          if (err.plan?.gates) setPlanGates(err.plan.gates);
          push('ERR', 'plan refused: ' + err.message);
          throw e;
        }
        setPlanGates(plan.gates);
        push('OK', `plan ${plan.id} · ${plan.steps.length} steps · gates PASS`);
        opts.onPlan?.(plan);
        const ok = await askConfirm({
          title: opts.title || plan.op.label,
          word: plan.word,
          steps: plan.steps,
          dataLoss: plan.dataLoss,
          rollback: plan.rollback,
          warning: opts.warning,
        });
        if (!ok) {
          push('WARN', 'cancelled at the confirmation step — nothing was executed');
          return null;
        }
        const { job: created } = await api.run(plan.id, plan.word, plan.params);
        push('SYS', `job ${created.id} started`);
        return await trackJob(created.id);
      } catch (e) {
        toast((e as Error).message.slice(0, 90), 'err');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [askConfirm, consent, device, push, toast, trackJob],
  );

  const cancelJob = useCallback(async () => {
    if (!job) return;
    try {
      await api.cancel(job.id);
      push('WARN', 'cancel requested');
    } catch (e) {
      push('ERR', (e as Error).message);
    }
  }, [job, push]);

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const items: QueueItem[] = list.map((f) => ({
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 8)}`,
        file: f,
        name: f.name,
        size: f.size,
        sha256: null,
        partition: PARTITION_GUESS(f.name),
        status: 'queued',
        progress: 0,
      }));
      setQueue((q) => [...q, ...items]);
      for (const item of items) {
        try {
          const buf = await item.file.arrayBuffer();
          const digest = await crypto.subtle.digest('SHA-256', buf);
          const sha = Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
          setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, sha256: sha } : x)));
          push(
            'INFO',
            `verified locally: ${item.name} (${(item.size / 1024 / 1024).toFixed(1)} MB) → ${item.partition} · sha256 ${sha.slice(0, 16)}…`,
          );
        } catch {
          push('WARN', `${item.name}: could not hash locally`);
        }
      }
    },
    [push],
  );

  const removeFile = useCallback((id: string) => setQueue((q) => q.filter((x) => x.id !== id)), []);
  const clearQueue = useCallback(() => setQueue([]), []);
  const clearLogs = useCallback(() => setLogs([]), []);
  const setConsent = useCallback((patch: Partial<Consent>) => setConsentState((c) => ({ ...c, ...patch })), []);
  const setTrust = useCallback((patch: Partial<{ manifest: string; manifestSignature: string }>) => {
    setTrustState((t) => {
      const next = { ...t, ...patch };
      try {
        localStorage.setItem('flashdroid.trust', JSON.stringify(next));
      } catch {
        /* storage full or blocked — the value still applies for this session */
      }
      return next;
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      health,
      online: !!health,
      devices,
      usb,
      usbSource,
      live,
      device,
      connect,
      disconnect,
      refresh,
      logs,
      push,
      clearLogs,
      job,
      planGates,
      cancelJob,
      runOperation,
      consent,
      trust,
      setTrust,
      setConsent,
      receipts,
      chain,
      loadReceipts,
      queue,
      addFiles,
      removeFile,
      clearQueue,
      confirm,
      toasts,
      toast,
      busy,
    }),
    [
      health,
      devices,
      device,
      connect,
      disconnect,
      refresh,
      logs,
      push,
      clearLogs,
      job,
      planGates,
      cancelJob,
      runOperation,
      consent,
      setConsent,
      receipts,
      chain,
      loadReceipts,
      queue,
      addFiles,
      removeFile,
      clearQueue,
      confirm,
      toasts,
      toast,
      busy,
    ],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export type { Pkg, Plan, Job, Receipt, Device, Gate, Health, Consent };
export { PARTITION_GUESS };
