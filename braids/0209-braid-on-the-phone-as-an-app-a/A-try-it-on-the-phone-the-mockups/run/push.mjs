// A web push with node:crypto only: the encryption of RFC 8291 (aes128gcm) and the signature of RFC 8292.
import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from "node:crypto";

const b64 = (b) => Buffer.from(b).toString("base64url");
const bin = (s) => Buffer.from(s, "base64url");

/** The push services a subscription may name; nothing is sent anywhere else. */
export function knownService(endpoint) {
  let u;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  return u.protocol === "https:" && u.port === "" && u.username === "" && (u.hostname === "fcm.googleapis.com" || u.hostname === "updates.push.services.mozilla.com" || u.hostname.endsWith(".push.apple.com"));
}

/** Encrypts `text` for a subscription's keys, padded to `size` bytes. `fixed` (salt, private key) is for the standard's example only. */
export function encrypt(text, keys, size = 0, fixed = {}) {
  const ua = bin(keys.p256dh);
  const ecdh = createECDH("prime256v1");
  if (fixed.key === undefined) ecdh.generateKeys();
  else ecdh.setPrivateKey(bin(fixed.key));
  const mine = ecdh.getPublicKey();
  const salt = fixed.salt === undefined ? randomBytes(16) : bin(fixed.salt);
  const ikm = hkdfSync("sha256", ecdh.computeSecret(ua), bin(keys.auth), Buffer.concat([Buffer.from("WebPush: info\0"), ua, mine]), 32);
  const key = hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16);
  const nonce = hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12);
  const plain = Buffer.from(text);
  const cipher = createCipheriv("aes-128-gcm", Buffer.from(key), Buffer.from(nonce));
  const body = Buffer.concat([cipher.update(Buffer.concat([plain, Buffer.from([2]), Buffer.alloc(Math.max(0, size - plain.length))])), cipher.final(), cipher.getAuthTag()]);
  const head = Buffer.alloc(5);
  head.writeUInt32BE(4096, 0);
  head[4] = mine.length;
  return Buffer.concat([salt, head, mine, body]);
}

/** A signing key pair: the private JWK and the public key as the browser wants it. */
export function newKey() {
  const jwk = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" });
  return { jwk, publicKey: b64(Buffer.concat([Buffer.from([4]), bin(jwk.x), bin(jwk.y)])) };
}

export function vapid(endpoint, key, contact, now = Date.now()) {
  const part = (o) => b64(JSON.stringify(o));
  const said = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  return `vapid t=${said}.${b64(sign("sha256", Buffer.from(said), { key: createPrivateKey({ key: key.jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }))}, k=${key.publicKey}`;
}

/** Sends one push; the answer is the service's status, or what went wrong, never an address. */
export async function sendPush(sub, key, payload, contact, fetcher = fetch) {
  if (!knownService(sub.endpoint)) return { status: null, error: "not a known push service" };
  try {
    const r = await fetcher(sub.endpoint, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { TTL: "43200", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: vapid(sub.endpoint, key, contact) },
      body: encrypt(JSON.stringify(payload), sub.keys, 1500),
    });
    return { status: r.status };
  } catch (e) {
    return { status: null, error: e.name };
  }
}
