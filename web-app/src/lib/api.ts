/* Backend client. Every device action goes through the local Flashdroid server;
   this file never touches USB. */

export type Tool = {
  id: string;
  available: boolean;
  purpose: string;
  install: string;
  group: string;
  optional?: boolean;
};
export type Health = {
  ok: boolean;
  version: string;
  build: string;
  dataDir: string;
  edlEnabled: boolean;
  watcher?: WatcherStatus | null;
  experimentalWrites?: boolean;
  trainingEnabled?: boolean;
  tools: Tool[];
  ready: Record<string, boolean>;
  missingTools: { id: string; purpose: string; install: string }[];
};

export type Device = {
  id: string;
  platform: 'android' | 'ios' | 'samsung' | 'qualcomm' | string;
  transport: string;
  state?: string;
  serial?: string;
  udid?: string;
  ecid?: string;
  port?: string;
  codename?: string;
  model?: string;
  productType?: string;
  ios?: string;
  android?: string;
  battery?: number | null;
  unlocked?: boolean;
  slot?: string;
  getvar?: Record<string, string>;
  detailError?: string;
  verifiedBoot?: string;
  securityPatch?: string;
  build?: string;
  rooted?: boolean;
};

export type Devices = { android: Device[]; ios: Device[]; samsung: Device[]; qualcomm: Device[] };

/* What the operating system sees on the USB bus. Observation only: a row here never
   authorises a device or starts a job. */
export type UsbEntry = {
  id: string;
  kind: 'android' | 'android-bootloader' | 'apple' | 'edl' | 'hub' | 'other';
  vendorId: string;
  productId: string;
  vendor: string;
  name: string;
  serial: string;
  bus: string;
  address: string;
  speed: string;
  source: string;
  phoneLikely: boolean;
};

export type UsbEvent = {
  type: 'usb-connected' | 'usb-disconnected';
  at: string;
  name: string;
  kind: UsbEntry['kind'];
  vendorId: string;
  productId: string;
  phoneLikely: boolean;
};

export type WatcherStatus = {
  intervalMs: number;
  scans: number;
  lastScanAt: string | null;
  usbSource: string | null;
  usbError: string | null;
  usbEntries: number;
};

export type Gate = { id: string; label: string; pass: boolean; detail: string; fix: string };

export type Plan = {
  id: string;
  kind: string;
  op: { label: string; platform: string; transport: string; destructive: boolean };
  gates: Gate[];
  blocked: string[];
  steps: { step: string; expect?: string; abort?: string }[];
  dataLoss: string;
  rollback: string;
  word: string;
  params: Record<string, unknown>;
  device: { id: string; name: string } | null;
};

export type JobStep = { at: string; level: string; msg: string };
export type Job = {
  id: string;
  kind: string;
  title: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  progress: number;
  phase: string;
  steps: JobStep[];
  result?: Record<string, unknown> | null;
  error?: string | null;
  receipt?: { seq: number; hash: string } | null;
  device?: { id: string; platform: string; transport: string; name: string } | null;
  params?: Record<string, unknown>;
  createdAt?: string;
  startedAt?: string | null;
  endedAt?: string | null;
};

export type Receipt = {
  seq: number;
  at: string;
  kind: string;
  title: string;
  status: string;
  hash: string;
  prevHash: string;
  device?: { name?: string } | null;
  error?: string | null;
};

export type Pkg = {
  kind: string;
  name: string;
  size: number;
  partitions: { name: string; partition: string; size?: number; odinSlot?: string | null; operations?: number }[];
  md5?: { ok: boolean; expected?: string; reason?: string; actual?: string };
  ota?: { preDevice?: string; postBuild?: string; downgrade?: string; postTimestamp?: string; type?: string };
  warnings: string[];
  notes: string[];
  androidInfo?: string;
  board?: string;
  payloadPath?: string;
};

export type Consent = { checklist: boolean; backup: boolean; wipe: boolean; codenameConfirmed: string };

const HEADERS: Record<string, string> = { 'x-flashdroid': '1' };
// Import a manually supplied local-only session token from the fragment, never a query string.
const localhost = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
if (localhost) {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('fd-token');
  if (token) {
    HEADERS['x-flashdroid-token'] = token;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...HEADERS,
      ...(init.body && !(init.body instanceof Blob) ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const err = data as { error?: string } | null;
    const e = new Error(err?.error || `HTTP ${res.status} ${path}`) as Error & { status?: number; plan?: Plan };
    e.status = res.status;
    e.plan = (data as { plan?: Plan } | null)?.plan;
    throw e;
  }
  return data as T;
}

export const api = {
  health: async () => {
    const h = await req<Health & { authenticationRequired?: boolean }>('/api/health');
    if (h.authenticationRequired) throw new Error('Local API token required; reopen the authorized session URL.');
    return h;
  },
  devices: () => req<{ devices: Devices; usb?: UsbEntry[]; usbSource?: string; at: string }>('/api/devices?detail=1'),
  usb: () => req<{ entries: UsbEntry[]; source: string; error: string | null; at: string }>('/api/usb'),
  device: (id: string) => req<{ device: Device }>(`/api/devices/${encodeURIComponent(id)}`),
  connect: (id: string) => req<{ device: Device }>('/api/connect', { method: 'POST', body: JSON.stringify({ id }) }),
  disconnect: () => req<{ ok: boolean }>('/api/disconnect', { method: 'POST', body: '{}' }),

  upload: async (file: File) => {
    const res = await fetch(`/api/files/${encodeURIComponent(file.name)}`, {
      method: 'PUT',
      headers: HEADERS,
      body: file,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'upload failed');
    return data.file as { id: string; name: string; size: number; sha256: string };
  },
  inspect: (fileId: string) =>
    req<{ package: Pkg; file: { id: string; name: string; size: number } }>('/api/inspect', {
      method: 'POST',
      body: JSON.stringify({ fileId }),
    }),
  extracted: () =>
    req<{ images: { name: string; path: string; size: number; at: string; partition: string }[] }>('/api/extracted'),

  plan: (body: Record<string, unknown>) =>
    req<{ ok: boolean; plan: Plan }>('/api/plan', { method: 'POST', body: JSON.stringify(body) }),
  jobs: () => req<{ jobs: Job[] }>('/api/jobs'),
  job: (id: string) => req<{ job: Job }>(`/api/jobs/${id}`),
  run: (planId: string, word: string, params: Record<string, unknown>) =>
    req<{ job: Job }>('/api/jobs', { method: 'POST', body: JSON.stringify({ planId, word, params }) }),
  cancel: (id: string) => req<{ ok: boolean }>(`/api/jobs/${id}/cancel`, { method: 'POST', body: '{}' }),

  receipts: () =>
    req<{ receipts: Receipt[]; verify: { ok: boolean; count?: number; head?: string; reason?: string; at?: number } }>(
      '/api/receipts',
    ),
  verify: () => req<{ ok: boolean; count?: number; head?: string; reason?: string }>('/api/receipts/verify'),

  shell: (serial: string, cmd: string) =>
    req<{ ok: boolean; code: number; out: string }>('/api/adb/shell', {
      method: 'POST',
      body: JSON.stringify({ serial, cmd }),
    }),
  fastboot: (serial: string, args: string[]) =>
    req<{ ok: boolean; code: number; out: string }>('/api/fastboot/raw', {
      method: 'POST',
      body: JSON.stringify({ serial, args }),
    }),
  backups: () => req<{ backups: { path: string; size?: number; dir?: boolean }[] }>('/api/backups'),
  record: (collection: string, value: Record<string, unknown>) =>
    req<{ id: string }>('/api/records', { method: 'POST', body: JSON.stringify({ collection, value }) }),
};

/* ---------- helpers ---------- */
export const fmtSize = (bytes?: number | null): string => {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

export const maskSerial = (s?: string): string => {
  if (!s) return '—';
  if (s.length <= 6) return s;
  return '••••' + s.slice(-4);
};

export const nowTime = (): string => new Date().toLocaleTimeString('en-GB', { hour12: false });

export const hexSize = (hex?: string): number | null => {
  if (!hex) return null;
  const n = parseInt(String(hex), 16);
  return Number.isFinite(n) ? n : null;
};
