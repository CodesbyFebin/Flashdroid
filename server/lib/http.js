'use strict';
/* Minimal HTTP helpers — no external dependencies. */
const { URL } = require('node:url');

const MAX_BODY = 16 * 1024; // JSON API bodies only; file uploads use a stream path

function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj, null, 2));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  const body = Buffer.from(text);
  res.writeHead(status, { 'content-type': type, 'content-length': body.length, 'cache-control': 'no-store' });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(Object.assign(new Error('invalid JSON body: ' + e.message), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

/* Server-Sent Events fan-out. */
class Hub {
  constructor() {
    this.clients = new Set();
  }
  attach(req, res) {
    if (this.clients.size >= 64) return sendJson(res, 503, { ok: false, error: 'too many event streams' });
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.write(': connected\n\n');
    const client = { res };
    this.clients.add(client);
    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        /* closed */
      }
    }, 15000);
    req.on('close', () => {
      clearInterval(ping);
      this.clients.delete(client);
    });
  }
  emit(type, data) {
    const frame = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const c of this.clients) {
      try {
        if (!c.res.write(frame)) c.res.destroy();
      } catch {
        this.clients.delete(c);
      }
    }
  }
}

/* Tiny router: exact path match plus /:param segments. */
function createRouter() {
  const routes = [];
  const add = (method, pattern, handler) => {
    const parts = pattern.split('/').filter(Boolean);
    routes.push({ method, parts, handler });
  };
  const match = (method, pathname) => {
    const segs = pathname.split('/').filter(Boolean);
    for (const r of routes) {
      if (r.method !== method || r.parts.length !== segs.length) continue;
      const params = {};
      let ok = true;
      for (let i = 0; i < r.parts.length; i++) {
        const p = r.parts[i];
        if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(segs[i]);
        else if (p !== segs[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return { handler: r.handler, params };
    }
    return null;
  };
  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    put: (p, h) => add('PUT', p, h),
    del: (p, h) => add('DELETE', p, h),
    match,
  };
}

function parseUrl(req) {
  return new URL(req.url, 'http://localhost');
}

module.exports = { sendJson, sendText, readJson, Hub, createRouter, parseUrl, MAX_BODY };
