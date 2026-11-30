// ⛩ Torii auto-burn · single-file build 2026-11-29
// Minimal EVM toolkit for the Torii auto-burn worker. No dependencies.
// keccak256 · secp256k1 (RFC 6979, low-s) · RLP · EIP-1559 signing · ABI helpers.

// ---------- bytes ----------
const hexToBytes = (h) => {
  h = String(h).replace(/^0x/, '');
  if (h.length % 2) h = '0' + h;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
};
const bytesToHex = (b) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const concat = (...arrs) => {
  const n = arrs.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
};
const bigToBytes = (n, len) => {
  let h = n.toString(16);
  if (h.length % 2) h = '0' + h;
  let b = hexToBytes(h);
  if (len) { const p = new Uint8Array(len); p.set(b, len - b.length); b = p; }
  return b;
};
const bytesToBig = (b) => (b.length ? BigInt(bytesToHex(b)) : 0n);
const utf8 = (s) => new TextEncoder().encode(s);

// ---------- keccak256 (32-bit lane pairs) ----------
const RC = [
  1, 0, 32898, 0, 32906, 2147483648, 2147516416, 2147483648, 32907, 0, 2147483649, 0, 2147516545, 2147483648, 32777, 2147483648,
  138, 0, 136, 0, 2147516425, 0, 2147483658, 0, 2147516555, 0, 139, 2147483648, 32905, 2147483648, 32771, 2147483648,
  32770, 2147483648, 128, 2147483648, 32778, 0, 2147483658, 2147483648, 2147516545, 2147483648, 32896, 2147483648, 2147483649, 0, 2147516424, 2147483648,
];
function keccakF(s) {
  const c = new Uint32Array(10);
  for (let r = 0; r < 24; r++) {
    for (let x = 0; x < 5; x++) {
      c[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40];
      c[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41];
    }
    for (let x = 0; x < 5; x++) {
      const x1 = (x + 1) % 5, x4 = (x + 4) % 5;
      const lo = c[2 * x4] ^ ((c[2 * x1] << 1) | (c[2 * x1 + 1] >>> 31));
      const hi = c[2 * x4 + 1] ^ ((c[2 * x1 + 1] << 1) | (c[2 * x1] >>> 31));
      for (let y = 0; y < 25; y += 5) { s[2 * (y + x)] ^= lo; s[2 * (y + x) + 1] ^= hi; }
    }
    // rho + pi
    let lo = s[2], hi = s[3];
    for (let t = 0; t < 24; t++) {
      const j = PI[t];
      const rot = RHO[t];
      const nlo = s[2 * j], nhi = s[2 * j + 1];
      let rlo, rhi;
      if (rot === 32) { rlo = hi; rhi = lo; }
      else if (rot < 32) { rlo = (lo << rot) | (hi >>> (32 - rot)); rhi = (hi << rot) | (lo >>> (32 - rot)); }
      else { const k = rot - 32; rlo = (hi << k) | (lo >>> (32 - k)); rhi = (lo << k) | (hi >>> (32 - k)); }
      s[2 * j] = rlo; s[2 * j + 1] = rhi;
      lo = nlo; hi = nhi;
    }
    // chi
    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 10; x++) c[x] = s[2 * y + x];
      for (let x = 0; x < 5; x++) {
        s[2 * (y + x)] = c[2 * x] ^ (~c[2 * ((x + 1) % 5)] & c[2 * ((x + 2) % 5)]);
        s[2 * (y + x) + 1] = c[2 * x + 1] ^ (~c[2 * ((x + 1) % 5) + 1] & c[2 * ((x + 2) % 5) + 1]);
      }
    }
    s[0] ^= RC[2 * r]; s[1] ^= RC[2 * r + 1];
  }
}
const RHO = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44];
const PI = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];
function keccak256(data) {
  if (typeof data === 'string') data = data.startsWith('0x') ? hexToBytes(data) : utf8(data);
  const rate = 136;
  const s = new Uint32Array(50);
  const padLen = rate - (data.length % rate);
  const msg = new Uint8Array(data.length + padLen);
  msg.set(data);
  msg[data.length] ^= 0x01;
  msg[msg.length - 1] ^= 0x80;
  for (let off = 0; off < msg.length; off += rate) {
    for (let i = 0; i < rate / 4; i++) {
      const j = off + i * 4;
      s[i] ^= msg[j] | (msg[j + 1] << 8) | (msg[j + 2] << 16) | (msg[j + 3] << 24);
    }
    keccakF(s);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[i * 4] = s[i] & 255; out[i * 4 + 1] = (s[i] >>> 8) & 255; out[i * 4 + 2] = (s[i] >>> 16) & 255; out[i * 4 + 3] = (s[i] >>> 24) & 255;
  }
  return out;
}

// ---------- secp256k1 ----------
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
function inv(a, m = P) {
  let [lo, hi] = [mod(a, m), m];
  let [x0, x1] = [1n, 0n];
  while (lo > 1n) { const q = hi / lo; [lo, hi] = [hi - q * lo, lo]; [x0, x1] = [x1 - q * x0, x0]; }
  return mod(x0, m);
}
// Jacobian points [X, Y, Z]; Z = 0n is infinity
function jDouble([X, Y, Z]) {
  if (Z === 0n || Y === 0n) return [0n, 1n, 0n];
  const YY = mod(Y * Y), S = mod(4n * X * YY), M = mod(3n * X * X);
  const X3 = mod(M * M - 2n * S);
  return [X3, mod(M * (S - X3) - 8n * YY * YY), mod(2n * Y * Z)];
}
function jAddAffine(p, x2, y2) {
  const [X1, Y1, Z1] = p;
  if (Z1 === 0n) return [x2, y2, 1n];
  const Z1Z1 = mod(Z1 * Z1), U2 = mod(x2 * Z1Z1), S2 = mod(y2 * Z1 * Z1Z1);
  const H = mod(U2 - X1), r = mod(S2 - Y1);
  if (H === 0n) return r === 0n ? jDouble(p) : [0n, 1n, 0n];
  const HH = mod(H * H), HHH = mod(H * HH), V = mod(X1 * HH);
  const X3 = mod(r * r - HHH - 2n * V);
  return [X3, mod(r * (V - X3) - Y1 * HHH), mod(Z1 * H)];
}
function toAffine([X, Y, Z]) {
  if (Z === 0n) return null;
  const zi = inv(Z), zi2 = mod(zi * zi);
  return [mod(X * zi2), mod(Y * zi2 * zi)];
}
// fixed-base table: G * (j << 4w) for 4-bit windows, built lazily once per isolate
let GT = null;
function gTable() {
  if (GT) return GT;
  GT = [];
  let base = [GX, GY];
  for (let w = 0; w < 64; w++) {
    const row = [null];
    let acc = [0n, 1n, 0n];
    for (let j = 1; j < 16; j++) { acc = jAddAffine(acc, base[0], base[1]); row.push(toAffine(acc)); }
    GT.push(row);
    let b = [base[0], base[1], 1n];
    for (let i = 0; i < 4; i++) b = jDouble(b);
    base = toAffine(b);
  }
  return GT;
}
function mulG(k) {
  const T = gTable();
  let acc = [0n, 1n, 0n];
  for (let w = 0; w < 64; w++) {
    const nib = Number((k >> BigInt(4 * w)) & 15n);
    if (nib) acc = jAddAffine(acc, T[w][nib][0], T[w][nib][1]);
  }
  return toAffine(acc);
}
function mulPoint([x, y], k) {
  let acc = [0n, 1n, 0n];
  for (let i = 255; i >= 0; i--) { acc = jDouble(acc); if ((k >> BigInt(i)) & 1n) acc = jAddAffine(acc, x, y); }
  return toAffine(acc);
}

async function hmac(key, ...msgs) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, concat(...msgs)));
}
// RFC 6979 deterministic k (SHA-256), hash is 32 bytes
async function rfc6979(d, h) {
  const x = bigToBytes(d, 32);
  const h1 = bigToBytes(mod(bytesToBig(h), N), 32);
  let V = new Uint8Array(32).fill(1), K = new Uint8Array(32);
  K = await hmac(K, V, Uint8Array.of(0), x, h1); V = await hmac(K, V);
  K = await hmac(K, V, Uint8Array.of(1), x, h1); V = await hmac(K, V);
  for (;;) {
    V = await hmac(K, V);
    const k = bytesToBig(V);
    if (k > 0n && k < N) return k;
    K = await hmac(K, V, Uint8Array.of(0)); V = await hmac(K, V);
  }
}
async function sign(hash32, privHex) {
  const d = BigInt('0x' + String(privHex).replace(/^0x/, ''));
  if (d <= 0n || d >= N) throw new Error('bad private key');
  const z = bytesToBig(hash32);
  const k = await rfc6979(d, hash32);
  const R = mulG(k);
  const r = mod(R[0], N);
  let s = mod(inv(k, N) * (z + r * d), N);
  let recid = Number(R[1] & 1n) | (R[0] >= N ? 2 : 0);
  if (s > N / 2n) { s = N - s; recid ^= 1; }
  return { r, s, recid };
}
function pubFromPriv(privHex) {
  const d = BigInt('0x' + String(privHex).replace(/^0x/, ''));
  return mulG(d);
}
function addressFromPub([x, y]) {
  return toChecksum(bytesToHex(keccak256(concat(bigToBytes(x, 32), bigToBytes(y, 32))).slice(12)));
}
const addressFromPriv = (pk) => addressFromPub(pubFromPriv(pk));
function recover(hash32, r, s, recid) {
  const x = r + (recid & 2 ? N : 0n);
  const y2 = mod(x * x * x + 7n);
  let y = (() => { let res = 1n, b = y2, e = (P + 1n) / 4n; while (e > 0n) { if (e & 1n) res = mod(res * b); b = mod(b * b); e >>= 1n; } return res; })();
  if ((y & 1n) !== BigInt(recid & 1)) y = P - y;
  const z = bytesToBig(hash32), ri = inv(r, N);
  const u1 = mod(-z * ri, N), u2 = mod(s * ri, N);
  const a = mulG(u1), b = mulPoint([x, y], u2);
  let acc = [a[0], a[1], 1n];
  acc = jAddAffine(acc, b[0], b[1]);
  return toAffine(acc);
}
function toChecksum(addr) {
  const a = addr.toLowerCase().replace(/^0x/, '');
  const h = bytesToHex(keccak256(utf8(a))).slice(2);
  let out = '0x';
  for (let i = 0; i < 40; i++) out += parseInt(h[i], 16) >= 8 ? a[i].toUpperCase() : a[i];
  return out;
}

// ---------- RLP ----------
function rlpLen(len, off) {
  if (len < 56) return Uint8Array.of(off + len);
  const lb = bigToBytes(BigInt(len));
  return concat(Uint8Array.of(off + 55 + lb.length), lb);
}
function rlp(item) {
  if (Array.isArray(item)) { const body = concat(...item.map(rlp)); return concat(rlpLen(body.length, 0xc0), body); }
  let b;
  if (item instanceof Uint8Array) b = item;
  else if (typeof item === 'bigint' || typeof item === 'number') { const n = BigInt(item); b = n === 0n ? new Uint8Array(0) : bigToBytes(n); }
  else if (typeof item === 'string') b = hexToBytes(item);
  else b = new Uint8Array(0);
  if (b.length === 1 && b[0] < 0x80) return b;
  return concat(rlpLen(b.length, 0x80), b);
}

// ---------- EIP-1559 ----------
async function signTx1559(tx, privHex) {
  const fields = [BigInt(tx.chainId), BigInt(tx.nonce), BigInt(tx.maxPriorityFeePerGas), BigInt(tx.maxFeePerGas), BigInt(tx.gas), hexToBytes(tx.to), BigInt(tx.value || 0n), hexToBytes(tx.data || '0x'), []];
  const hash = keccak256(concat(Uint8Array.of(2), rlp(fields)));
  const { r, s, recid } = await sign(hash, privHex);
  const raw = concat(Uint8Array.of(2), rlp([...fields, BigInt(recid & 1), r, s]));
  return { raw: bytesToHex(raw), hash: bytesToHex(keccak256(raw)), sighash: hash, r, s, recid };
}

// ---------- ABI ----------
const selector = (sig) => bytesToHex(keccak256(utf8(sig)).slice(0, 4));
const word = (v) => {
  if (typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v)) return v.slice(2).toLowerCase().padStart(64, '0');
  return BigInt(v).toString(16).padStart(64, '0');
};
const encode = (sig, ...args) => selector(sig) + args.map(word).join('');
const decodeUint = (hex, i = 0) => BigInt('0x' + (String(hex).replace(/^0x/, '').substr(i * 64, 64) || '0'));

// ===== worker =====
// Every cron tick: (optional) claim creator fees → send team share → buy $TORII with the rest → send it to 0x…dEaD.
// Env (Settings → Variables):
//   BURN_PK        secret  private key of the dedicated burn wallet (never your main wallet)
//   RPC_URL        Robinhood Chain RPC (same as the site)
//   CURVE          Pons curve address of $TORII (until graduation)
//   TOKEN_CA       $TORII contract (default below)
//   RUN_KEY        secret  password for /run (manual trigger + dry run)
//   MIN_BURN_ETH   minimum ETH to spend per run          (default 0.004)
//   MAX_BURN_ETH   maximum ETH to spend per run          (default 0.2)
//   GAS_RESERVE_ETH ETH always kept for gas              (default 0.0004)
//   SLIPPAGE_BPS   max slippage vs. simulation, in bps   (default 300 = 3%)
//   AUTO_CLAIM     "1" = claim creator fees from the Pons escrow (needs the creator-fee recipient moved to this wallet)
//   TEAM_WALLET    where the team share of claimed fees goes (required for AUTO_CLAIM)
//   BURN_SHARE_BPS burn share of claimed fees in bps     (default: exactly 1/3)
//   ESCROW         Pons V2 fee escrow (default below)
//   LIFI_KEY       optional, used after graduation (DEX route)
//   PAUSED         "1" = do nothing
//   BURN_HOURS     hours (in BURN_TZ) when the cron may burn, e.g. "9,21". Default "3,9,15,21". "all" = every cron tick.
//                  Set the Cloudflare cron to hourly ("0 * * * *"); the worker skips hours not in this list.
//   BURN_TZ        time zone for BURN_HOURS (default Europe/Istanbul)
// Manual: /run?key=RUN_KEY&eth=0.05 spends exactly that amount now (ignores BURN_HOURS and MAX_BURN_ETH). Add &dry=1 to simulate.

const DEAD = '0x000000000000000000000000000000000000dEaD';
const DEF_TOKEN = '0x9fb8d6bddd6965b6e7e5e530f7b6bc812b930119';
const DEF_ESCROW = '0xd3AFEB2a57f70eF218Aa82451c51B2fb0416Ac9e';
const CHAIN_ID = 4663;
const WEI = 10n ** 18n;

const eth = (s, d) => { const v = String(s == null || s === '' ? d : s).trim(); const [a, b = ''] = v.split('.'); return BigInt(a || 0) * WEI + BigInt((b + '0'.repeat(18)).slice(0, 18)); };
const fmt = (w) => { const n = BigInt(w); const s = (n < 0n ? -n : n).toString().padStart(19, '0'); return (n < 0n ? '-' : '') + s.slice(0, -18) + '.' + s.slice(-18).replace(/0+$/, '').padEnd(1, '0'); };
const fmtTok = (w) => { const v = Number(BigInt(w) / 10n ** 12n) / 1e6; return v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(2); };
const hex = (n) => '0x' + BigInt(n).toString(16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let LAST = null;

// ---------- schedule (you decide when) ----------
function schedule(env) {
  const raw = String(env.BURN_HOURS == null || env.BURN_HOURS === '' ? '3,9,15,21' : env.BURN_HOURS).trim().toLowerCase();
  const tz = String(env.BURN_TZ || 'Europe/Istanbul').trim();
  if (raw === 'all') return { hours: null, tz };
  const hours = [...new Set(raw.split(/[\s,;]+/).filter(Boolean).map((h) => {
    const n = Number(h.replace(/:00$/, ''));
    if (!Number.isInteger(n) || n < 0 || n > 23) throw new Error('BURN_HOURS: bad hour "' + h + '" (use 0-23, e.g. 9,21)');
    return n;
  }))].sort((a, b) => a - b);
  if (!hours.length) throw new Error('BURN_HOURS is empty');
  return { hours, tz };
}
const hourIn = (d, tz) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(d));
const localStr = (d, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
function nextSlot(sc, from = new Date()) {
  const t = new Date(Math.floor(from.getTime() / 3600000) * 3600000 + 3600000);
  for (let i = 0; i < 48; i++, t.setTime(t.getTime() + 3600000)) if (!sc.hours || sc.hours.includes(hourIn(t, sc.tz))) return t;
  return null;
}

function cfg(env) {
  const pk = String(env.BURN_PK || '').trim();
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) throw new Error('BURN_PK missing or invalid');
  if (!env.RPC_URL) throw new Error('RPC_URL missing');
  return {
    pk: pk.startsWith('0x') ? pk : '0x' + pk,
    rpcs: [...new Set(String(env.RPC_URL).split(/[\s,]+/).filter(Boolean).concat(FALLBACK_RPCS))],
    token: String(env.TOKEN_CA || DEF_TOKEN).trim(),
    curve: String(env.CURVE || '').trim(),
    escrow: String(env.ESCROW || DEF_ESCROW).trim(),
    team: String(env.TEAM_WALLET || '').trim(),
    autoClaim: String(env.AUTO_CLAIM || '') === '1',
    burnShare: env.BURN_SHARE_BPS ? BigInt(env.BURN_SHARE_BPS) : null, // null = exactly 1/3
    min: eth(env.MIN_BURN_ETH, '0.004'),
    max: eth(env.MAX_BURN_ETH, '0.2'),
    reserve: eth(env.GAS_RESERVE_ETH, '0.0004'),
    slip: BigInt(env.SLIPPAGE_BPS || 300),
    lifiKey: String(env.LIFI_KEY || '').trim(),
    ...schedule(env),
  };
}

// RPC_URL may hold several URLs (comma separated). Public RPCs rate-limit, so each call retries
// across all URLs with a short backoff before giving up.
const FALLBACK_RPCS = ['https://rpc.mainnet.chain.robinhood.com', 'https://rpc.nodeflare.app/robinhood/public'];
async function rpc(c, method, params) {
  const urls = c.rpcs;
  let lastErr;
  for (let attempt = 0; attempt < 3 * urls.length; attempt++) {
    const url = urls[attempt % urls.length];
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      const txt = await r.text();
      let j; try { j = JSON.parse(txt); } catch (e) { throw Object.assign(new Error('HTTP ' + r.status), { retry: true }); }
      if (j.error) {
        const msg = String(j.error.message || JSON.stringify(j.error));
        if (/rate|limit|429|too many|timeout|busy/i.test(msg)) throw Object.assign(new Error(msg), { retry: true });
        throw new Error(method + ': ' + msg);
      }
      return j.result;
    } catch (e) {
      lastErr = e;
      if (!e.retry && !/fetch|network|HTTP/i.test(String(e.message))) throw e;
      await sleep(800 + 700 * Math.floor(attempt / urls.length));
    }
  }
  throw new Error(method + ': ' + (lastErr && lastErr.message));
}
const call = (c, to, data, from, value) => rpc(c, 'eth_call', [{ to, data, ...(from ? { from } : {}), ...(value ? { value: hex(value) } : {}) }, 'latest']);

async function send(c, me, tx, log) {
  const chain = await rpc(c, 'eth_chainId', []); const nonce = await rpc(c, 'eth_getTransactionCount', [me, 'pending']); const gp = await rpc(c, 'eth_gasPrice', []);
  if (Number(chain) !== CHAIN_ID) throw new Error('wrong chain ' + chain);
  const est = BigInt(await rpc(c, 'eth_estimateGas', [{ from: me, to: tx.to, data: tx.data || '0x', value: hex(tx.value || 0n) }]));
  const gas = (est * 13n) / 10n + 5000n;
  const maxFee = (BigInt(gp) * 3n) / 2n + 1n;
  const signed = await signTx1559({ chainId: CHAIN_ID, nonce: BigInt(nonce), maxPriorityFeePerGas: 0n, maxFeePerGas: maxFee, gas, to: tx.to, value: tx.value || 0n, data: tx.data || '0x' }, c.pk);
  let h;
  try { h = await rpc(c, 'eth_sendRawTransaction', [signed.raw]); }
  catch (e) { if (/already known|known transaction|already imported/i.test(String(e.message))) h = signed.hash; else throw e; }
  log.push({ step: tx.label, tx: h });
  for (let i = 0; i < 45; i++) {
    await sleep(2000);
    const rc = await rpc(c, 'eth_getTransactionReceipt', [h]);
    if (rc) {
      if (rc.status !== '0x1') throw new Error(tx.label + ' reverted: ' + h);
      return rc;
    }
  }
  throw new Error(tx.label + ' not mined in 90s: ' + h);
}

const balEth = async (c, a) => BigInt(await rpc(c, 'eth_getBalance', [a, 'latest']));
const balTok = async (c, a) => decodeUint(await call(c, c.token, encode('balanceOf(address)', a)));

async function curveState(c) {
  if (!c.curve) return { ok: false, reason: 'CURVE not set' };
  try {
    const rd = await call(c, c.curve, selector('readyToGraduate()')); const sell = await call(c, c.curve, selector('sellableTokens()'));
    const ready = decodeUint(rd) !== 0n, sellable = decodeUint(sell);
    return { ok: !ready && sellable > 0n, ready, sellable };
  } catch (e) { return { ok: false, reason: String(e.message || e) }; }
}

async function lifiTx(c, me, amount) {
  const u = new URL('https://li.quest/v1/quote');
  Object.entries({ fromChain: CHAIN_ID, toChain: CHAIN_ID, fromToken: '0x0000000000000000000000000000000000000000', toToken: c.token, fromAmount: amount.toString(), fromAddress: me, toAddress: me, slippage: (Number(c.slip) / 10000).toString(), integrator: 'torii-autoburn' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: c.lifiKey ? { 'x-lifi-api-key': c.lifiKey } : {} });
  const j = await r.json();
  if (!j.transactionRequest) throw new Error('no DEX route: ' + (j.message || r.status));
  return { to: j.transactionRequest.to, data: j.transactionRequest.data, value: BigInt(j.transactionRequest.value || amount), label: 'buy (dex)' };
}

async function run(env, opts = {}) {
  const dry = !!opts.dry;
  const t0 = Date.now();
  const log = [];
  const out = { at: new Date().toISOString(), dry, log };
  try {
    if (String(env.PAUSED || '') === '1') { out.result = 'paused'; return out; }
    const c = cfg(env);
    const me = addressFromPriv(c.pk);
    out.wallet = me;

    // 1) creator fees → split
    if (c.autoClaim) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(c.team)) throw new Error('AUTO_CLAIM needs TEAM_WALLET');
      const owed = decodeUint(await call(c, c.escrow, encode('balanceOf(address)', me)));
      out.claimable = fmt(owed);
      if (owed > 0n) {
        const burnPart = c.burnShare == null ? owed / 3n : (owed * c.burnShare) / 10000n;
        const team = owed - burnPart;
        log.push({ step: 'claim', eth: fmt(owed), teamShare: fmt(team), burnShare: fmt(owed - team) });
        if (!dry) {
          await send(c, me, { to: c.escrow, data: selector('claim()'), label: 'claim fees' }, log);
          if (team > 0n) await send(c, me, { to: c.team, value: team, data: '0x', label: 'team share' }, log);
        }
      }
    }

    // 2) budget
    const bal = await balEth(c, me);
    out.ethBalance = fmt(bal);
    let spend;
    if (opts.eth != null) { // manual amount: you decide exactly how much
      spend = eth(opts.eth, '0');
      if (spend <= 0n) throw new Error('eth must be > 0');
      if (spend > bal - c.reserve) throw new Error('not enough ETH: asked ' + fmt(spend) + ', usable ' + fmt(bal > c.reserve ? bal - c.reserve : 0n));
      out.manual = true;
    } else {
      spend = bal - c.reserve;
      if (spend > c.max) spend = c.max;
      if (spend < c.min) { out.result = 'skip: ' + fmt(bal > c.reserve ? bal - c.reserve : 0n) + ' ETH below minimum ' + fmt(c.min); return out; }
    }

    // 3) buy
    const cs = await curveState(c);
    out.curve = cs.ok ? { open: true, sellable: fmtTok(cs.sellable) } : { open: false, ...(cs.reason ? { reason: cs.reason } : { ready: cs.ready }) };
    let buy, direct = false;
    if (cs.ok) {
      // Preferred: one tx that buys straight into 0x…dEaD (swap → burn, tokens never touch this wallet).
      // If the curve refuses that recipient, fall back to buy-to-self + transfer.
      let sim = 0n;
      try { sim = decodeUint(await call(c, c.curve, encode('buy(uint256,uint256,address)', spend, 0n, DEAD), me, spend)); direct = sim > 0n; } catch (e) { direct = false; }
      if (!direct) sim = decodeUint(await call(c, c.curve, encode('buy(uint256,uint256,address)', spend, 0n, me), me, spend));
      if (sim === 0n) throw new Error('simulation returned 0 tokens');
      const minOut = (sim * (10000n - c.slip)) / 10000n;
      out.quote = { spendEth: fmt(spend), expectTorii: fmtTok(sim), minTorii: fmtTok(minOut), mode: direct ? 'buy straight to 0x…dEaD (1 tx)' : 'buy + transfer to 0x…dEaD (2 tx)' };
      buy = { to: c.curve, data: encode('buy(uint256,uint256,address)', spend, minOut, direct ? DEAD : me), value: spend, label: direct ? 'buy → burn (curve, to 0x…dEaD)' : 'buy (curve)' };
    } else {
      buy = await lifiTx(c, me, spend);
      out.quote = { spendEth: fmt(spend), route: 'dex' };
    }
    if (dry) { out.result = 'dry run ok: would spend ' + fmt(spend) + ' ETH'; return out; }
    const dead0 = await balTok(c, DEAD);
    await send(c, me, buy, log);

    // 4) burn whatever the wallet holds (fallback path, or leftovers)
    const tok = await balTok(c, me);
    if (tok > 0n) await send(c, me, { to: c.token, data: encode('transfer(address,uint256)', DEAD, tok), label: 'burn' }, log);
    const burned = (await balTok(c, DEAD)) - dead0;
    if (burned <= 0n) throw new Error('bought but nothing reached 0x…dEaD');
    out.burned = fmtTok(burned);
    out.result = 'burned ' + fmtTok(burned) + ' TORII for ' + fmt(spend) + ' ETH' + (direct ? ' (1 tx, straight to dead)' : '');
    return out;
  } catch (e) {
    out.result = 'error';
    out.error = String((e && e.message) || e);
    return out;
  } finally {
    out.ms = Date.now() - t0;
    if (!dry) LAST = out;
  }
}

const J = (o, s = 200) => new Response(JSON.stringify(o, null, 2), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });

export default {
  async scheduled(event, env, ctx) {
    let sc; try { sc = schedule(env); } catch (e) { LAST = { at: new Date().toISOString(), result: 'error', error: String(e.message || e) }; return; }
    const when = new Date(event && event.scheduledTime ? event.scheduledTime : Date.now());
    if (sc.hours && !sc.hours.includes(hourIn(when, sc.tz))) return; // not a burn hour → do nothing
    ctx.waitUntil(run(env));
  },
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/run') {
      if (!env.RUN_KEY || u.searchParams.get('key') !== String(env.RUN_KEY)) return J({ error: 'unauthorized' }, 401);
      const amt = u.searchParams.get('eth');
      return J(await run(env, { dry: u.searchParams.get('dry') === '1', ...(amt ? { eth: amt } : {}) }));
    }
    if (u.pathname === '/' || u.pathname === '/status') {
      try {
        const c = cfg(env);
        const me = addressFromPriv(c.pk);
        const bal = await balEth(c, me); const cs = await curveState(c); const tok = await balTok(c, me).catch(() => null);
        const owed = await call(c, c.escrow, encode('balanceOf(address)', me)).then(decodeUint).catch(() => null);
        return J({
          name: 'Torii auto-burn', wallet: me, paused: String(env.PAUSED || '') === '1',
          ethBalance: fmt(bal), toriiBalance: tok == null ? null : fmtTok(tok), claimableFees: owed == null ? null : fmt(owed),
          curve: cs.ok ? { open: true, sellable: fmtTok(cs.sellable) } : { open: false, ...(cs.reason ? { reason: cs.reason } : { ready: cs.ready }) },
          rules: { minEth: fmt(c.min), maxEth: fmt(c.max), gasReserveEth: fmt(c.reserve), slippageBps: Number(c.slip), autoClaim: c.autoClaim, burnShare: c.burnShare == null ? '1/3' : Number(c.burnShare) + ' bps' },
          schedule: { hours: c.hours ? c.hours.map((h) => String(h).padStart(2, '0') + ':00').join(', ') : 'every cron tick', tz: c.tz, nextRun: (() => { const n = nextSlot(c); return n ? localStr(n, c.tz) : null; })() },
          lastRun: LAST,
        });
      } catch (e) { return J({ name: 'Torii auto-burn', error: String(e.message || e) }, 500); }
    }
    return J({ error: 'not found' }, 404);
  },
};
