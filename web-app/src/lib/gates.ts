import type { Consent, Device, Gate } from './api';
import type { QueueItem } from './app';

/* A local mirror of the server's gates, for display only. The server re-evaluates
   everything from data it collected itself; this is what the operator sees while
   filling the form in. */
export function localGates(device: Device | null, consent: Consent, queue: QueueItem[]): Gate[] {
  const identity: Gate = {
    id: 'identity',
    label: '1 · Device identity',
    pass: !!device,
    detail: device
      ? `${device.platform.toUpperCase()} · ${device.transport} · ${device.codename || device.productType || device.model || device.serial || device.udid || device.port || 'device'}${device.slot ? ' · slot ' + device.slot : ''}${device.unlocked === true ? ' · unlocked' : device.unlocked === false ? ' · locked' : ''}`
      : 'No device connected.',
    fix: 'Connect a device from the Dashboard.',
  };

  const battery = Number(device?.battery);
  const batteryKnown = Number.isFinite(battery) && battery > 0;
  const compatProblems: string[] = [];
  if (!device) compatProblems.push('no device');
  else if (batteryKnown && battery < 30) compatProblems.push(`battery ${battery}% is below the 30% floor`);
  const compat: Gate = {
    id: 'compatibility',
    label: '2 · Compatibility',
    pass: compatProblems.length === 0,
    detail: compatProblems.length
      ? compatProblems.join('; ')
      : `battery ${batteryKnown ? battery + '%' : 'not readable (confirm manually)'} · transport ${device?.transport} · no protected partition targeted`,
    fix: 'Charge above 30% and use firmware built for this exact codename.',
  };

  const hashed = queue.length > 0 && queue.every((q) => !!q.sha256);
  const sig: Gate = {
    id: 'signatures',
    label: '3 · Signatures & hashes',
    pass: queue.length === 0 ? true : hashed,
    detail:
      queue.length === 0
        ? 'No image queued — not applicable.'
        : hashed
          ? `${queue.length} image(s) hashed locally; the server re-hashes on upload.`
          : 'Some queued files are still being hashed.',
    fix: 'Paste the expected SHA-256 from the official source in the queue.',
  };

  const codename = device?.codename || device?.productType || device?.model || '';
  const missing: string[] = [];
  if (!consent.checklist) missing.push('pre-flight checklist');
  if (!consent.backup) missing.push('backup acknowledged');
  if (!consent.wipe) missing.push('data-loss acknowledgement');
  if (codename && consent.codenameConfirmed !== codename) missing.push(`typed device identity "${codename}"`);
  const consentGate: Gate = {
    id: 'consent',
    label: '4 · Consent',
    pass: missing.length === 0,
    detail: missing.length ? 'Missing: ' + missing.join(', ') : `Consent recorded for ${codename || 'device'}`,
    fix: 'Tick the consent boxes in Safety and type the exact codename.',
  };

  return [identity, compat, sig, consentGate];
}
