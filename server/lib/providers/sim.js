'use strict';
/* Simulated device — used for demos and by the end-to-end test so the whole
   pipeline (gates → plan → word → job → receipt) can be exercised without
   hardware. Every receipt from a simulated job is labelled SIMULATION. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function list() {
  return [
    {
      id: 'sim:demo',
      platform: 'android',
      transport: 'sim',
      serial: 'SIM0000000001',
      state: 'sim',
      model: 'Pixel 7 (simulated)',
      codename: 'panther',
      android: '15',
      slot: 'a',
      unlocked: true,
      battery: 87,
      verifiedBoot: 'orange',
    },
  ];
}

async function runDemo(job, ctx) {
  const steps = [
    ['SYS', 'SIMULATION — no USB traffic is generated'],
    ['CMD', 'getvar:product → panther'],
    ['CMD', 'download:00600000 (6 MB simulated boot image)'],
    ['OKAY', 'DATA 00600000'],
    ['CMD', 'flash:boot_a'],
    ['OKAY', 'Writing boot_a … finished (simulated)'],
    ['INFO', 'device would reboot to system; nothing was written'],
  ];
  for (let i = 0; i < steps.length; i++) {
    if (ctx.signal.aborted) throw new Error('cancelled');
    ctx.log(steps[i][0], steps[i][1]);
    ctx.progress(Math.round(((i + 1) / steps.length) * 100), 'simulating');
    await sleep(120);
  }
  return { simulated: true, note: 'SIMULATION — no hardware was touched' };
}

module.exports = { list, runners: { 'sim.demo': runDemo } };
