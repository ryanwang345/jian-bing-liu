export interface PasskeyJwk {
  kty: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
  alg?: string;
  ext?: boolean;
}

export interface VerifiedPasskeyRegistration {
  credentialId: string;
  publicKeyJwk: PasskeyJwk;
  alg: number;
  counter: number;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(input.length / 4) * 4, "=");
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function generateWebAuthnChallenge(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function deriveRpAndOrigins(request: Request): {
  rpId: string;
  allowedOrigins: Set<string>;
} {
  const url = new URL(request.url);
  const hostHeader =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    url.host;
  const protoHeader =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    url.protocol.replace(/:$/, "");

  const hostname = hostHeader.split(":")[0].toLowerCase();
  const rpId = hostname || "jianbingliu.uk";

  const allowedOrigins = new Set<string>([
    `${protoHeader}://${hostHeader}`,
    url.origin,
    "https://jianbingliu.uk",
    "https://www.jianbingliu.uk",
  ]);
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    allowedOrigins.add(`http://${hostHeader}`);
  }

  return { rpId, allowedOrigins };
}

/* ───────────────────── Minimal RFC 8949 CBOR Decoder ───────────────────── */

type CborValue =
  | number
  | string
  | Uint8Array
  | boolean
  | null
  | CborValue[]
  | Map<number | string, CborValue>;

class CborReader {
  private view: DataView;
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private readLength(ai: number): number {
    if (ai < 24) return ai;
    if (ai === 24) {
      const v = this.view.getUint8(this.offset);
      this.offset += 1;
      return v;
    }
    if (ai === 25) {
      const v = this.view.getUint16(this.offset, false);
      this.offset += 2;
      return v;
    }
    if (ai === 26) {
      const v = this.view.getUint32(this.offset, false);
      this.offset += 4;
      return v;
    }
    throw new Error(`Unsupported CBOR length info: ${ai}`);
  }

  readValue(): CborValue {
    if (this.offset >= this.bytes.length) {
      throw new Error("Unexpected end of CBOR data");
    }
    const initial = this.bytes[this.offset];
    this.offset += 1;
    const major = initial >> 5;
    const ai = initial & 0x1f;

    switch (major) {
      case 0: // Unsigned integer
        return this.readLength(ai);
      case 1: // Negative integer (-1 - n)
        return -1 - this.readLength(ai);
      case 2: {
        // Byte string
        const len = this.readLength(ai);
        const slice = this.bytes.subarray(this.offset, this.offset + len);
        this.offset += len;
        return slice;
      }
      case 3: {
        // UTF-8 string
        const len = this.readLength(ai);
        const slice = this.bytes.subarray(this.offset, this.offset + len);
        this.offset += len;
        return new TextDecoder().decode(slice);
      }
      case 4: {
        // Array
        const len = this.readLength(ai);
        const arr: CborValue[] = [];
        for (let i = 0; i < len; i += 1) {
          arr.push(this.readValue());
        }
        return arr;
      }
      case 5: {
        // Map
        const len = this.readLength(ai);
        const map = new Map<number | string, CborValue>();
        for (let i = 0; i < len; i += 1) {
          const k = this.readValue();
          const v = this.readValue();
          if (typeof k === "number" || typeof k === "string") {
            map.set(k, v);
          }
        }
        return map;
      }
      case 7: {
        if (ai === 20) return false;
        if (ai === 21) return true;
        if (ai === 22 || ai === 23) return null;
        throw new Error(`Unsupported CBOR simple value: ${ai}`);
      }
      default:
        throw new Error(`Unsupported CBOR major type: ${major}`);
    }
  }
}

function coseKeyToJwk(coseMap: Map<number | string, CborValue>): {
  jwk: PasskeyJwk;
  alg: number;
} {
  const kty = coseMap.get(1);
  const alg = typeof coseMap.get(3) === "number" ? (coseMap.get(3) as number) : -7;

  // COSE EC2 (kty=2), curve P-256 (crv=1), ES256 (alg=-7)
  if (kty === 2 && alg === -7) {
    const crv = coseMap.get(-1);
    const xBytes = coseMap.get(-2);
    const yBytes = coseMap.get(-3);
    if (
      crv !== 1 ||
      !(xBytes instanceof Uint8Array) ||
      !(yBytes instanceof Uint8Array) ||
      xBytes.length !== 32 ||
      yBytes.length !== 32
    ) {
      throw new Error("Unsupported EC2 curve or coordinates");
    }
    return {
      alg: -7,
      jwk: {
        kty: "EC",
        crv: "P-256",
        x: bytesToBase64Url(xBytes),
        y: bytesToBase64Url(yBytes),
        ext: true,
      },
    };
  }

  // COSE RSA (kty=3), RS256 (alg=-257)
  if (kty === 3 && alg === -257) {
    const nBytes = coseMap.get(-1);
    const eBytes = coseMap.get(-2);
    if (!(nBytes instanceof Uint8Array) || !(eBytes instanceof Uint8Array)) {
      throw new Error("Invalid RSA key parameters");
    }
    return {
      alg: -257,
      jwk: {
        kty: "RSA",
        n: bytesToBase64Url(nBytes),
        e: bytesToBase64Url(eBytes),
        alg: "RS256",
        ext: true,
      },
    };
  }

  throw new Error(`Unsupported COSE key type or algorithm: kty=${String(kty)}, alg=${alg}`);
}

async function importWebAuthnPublicKey(
  jwk: PasskeyJwk,
  alg: number
): Promise<CryptoKey> {
  if (alg === -7) {
    return crypto.subtle.importKey(
      "jwk",
      jwk as JsonWebKey,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
  }
  if (alg === -257) {
    return crypto.subtle.importKey(
      "jwk",
      jwk as JsonWebKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
  }
  throw new Error(`Unsupported WebAuthn algorithm: ${alg}`);
}

/**
 * Converts an ASN.1 DER-encoded ECDSA signature (`SEQUENCE { INTEGER r, INTEGER s }`)
 * from WebAuthn into raw IEEE P1363 `(r || s)` bytes expected by Web Crypto.
 */
function derEcdsaSigToP1363(der: Uint8Array, coordLen = 32): Uint8Array {
  if (der.length < 8 || der[0] !== 0x30) {
    throw new Error("Invalid DER ECDSA sequence");
  }
  let pos = 2;
  if ((der[1] & 0x80) !== 0) {
    const lenBytes = der[1] & 0x7f;
    pos = 2 + lenBytes;
  }

  const readInt = (): Uint8Array => {
    if (der[pos] !== 0x02) throw new Error("Expected ASN.1 INTEGER");
    const len = der[pos + 1];
    const start = pos + 2;
    const raw = der.subarray(start, start + len);
    pos = start + len;

    // Strip leading sign-padding 0x00 bytes, then left-pad to coordLen
    let trim = raw;
    while (trim.length > coordLen && trim[0] === 0x00) {
      trim = trim.subarray(1);
    }
    if (trim.length > coordLen) {
      throw new Error("ECDSA integer exceeds curve size");
    }
    const out = new Uint8Array(coordLen);
    out.set(trim, coordLen - trim.length);
    return out;
  };

  const r = readInt();
  const s = readInt();
  const combined = new Uint8Array(coordLen * 2);
  combined.set(r, 0);
  combined.set(s, coordLen);
  return combined;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyClientData(
  clientDataJSONB64: string,
  expectedType: "webauthn.create" | "webauthn.get",
  expectedChallenge: string,
  allowedOrigins: Set<string>
): Promise<Uint8Array> {
  const clientDataBytes = base64UrlToBytes(clientDataJSONB64);
  if (!clientDataBytes) {
    throw new Error("Invalid clientDataJSON base64url");
  }
  const parsed = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
    crossOrigin?: boolean;
  };
  if (parsed.type !== expectedType) {
    throw new Error("Invalid WebAuthn ceremony type");
  }
  if (parsed.challenge !== expectedChallenge) {
    throw new Error("Challenge mismatch");
  }
  if (!parsed.origin || !allowedOrigins.has(parsed.origin)) {
    throw new Error(`Origin not allowed: ${String(parsed.origin)}`);
  }
  if (parsed.crossOrigin) {
    throw new Error("Cross-origin WebAuthn rejected");
  }
  return clientDataBytes;
}

export async function parseAndVerifyAttestation(input: {
  attestationObjectB64: string;
  clientDataJSONB64: string;
  expectedChallenge: string;
  expectedRpId: string;
  allowedOrigins: Set<string>;
}): Promise<VerifiedPasskeyRegistration> {
  await verifyClientData(
    input.clientDataJSONB64,
    "webauthn.create",
    input.expectedChallenge,
    input.allowedOrigins
  );

  const attBytes = base64UrlToBytes(input.attestationObjectB64);
  if (!attBytes) throw new Error("Invalid attestationObject");

  const attObj = new CborReader(attBytes).readValue();
  if (!(attObj instanceof Map)) throw new Error("Invalid attestation CBOR map");

  const authData = attObj.get("authData");
  if (!(authData instanceof Uint8Array) || authData.length < 55) {
    throw new Error("Invalid authenticatorData length");
  }

  const rpIdHash = authData.subarray(0, 32);
  const expectedRpHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.expectedRpId))
  );
  if (!bytesEqual(rpIdHash, expectedRpHash)) {
    throw new Error("RP ID hash mismatch");
  }

  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const attestedCredentialData = (flags & 0x40) !== 0;
  if (!userPresent || !attestedCredentialData) {
    throw new Error("Attestation missing UP or AT flag");
  }

  const view = new DataView(
    authData.buffer,
    authData.byteOffset,
    authData.byteLength
  );
  const counter = view.getUint32(33, false);
  const credIdLen = view.getUint16(53, false);
  if (authData.length < 55 + credIdLen + 2) {
    throw new Error("Truncated attested credential data");
  }

  const credentialIdBytes = authData.subarray(55, 55 + credIdLen);
  const coseKeyBytes = authData.subarray(55 + credIdLen);
  const coseMap = new CborReader(coseKeyBytes).readValue();
  if (!(coseMap instanceof Map)) {
    throw new Error("Invalid COSE public key map");
  }

  const { jwk, alg } = coseKeyToJwk(coseMap);
  // Ensure key imports cleanly into Web Crypto
  await importWebAuthnPublicKey(jwk, alg);

  return {
    credentialId: bytesToBase64Url(credentialIdBytes),
    publicKeyJwk: jwk,
    alg,
    counter,
  };
}

export async function verifyAssertionSignature(input: {
  clientDataJSONB64: string;
  authenticatorDataB64: string;
  signatureB64: string;
  expectedChallenge: string;
  expectedRpId: string;
  allowedOrigins: Set<string>;
  storedPublicKeyJwk: PasskeyJwk;
  storedAlg: number;
  storedCounter: number;
}): Promise<{ newCounter: number }> {
  const clientDataBytes = await verifyClientData(
    input.clientDataJSONB64,
    "webauthn.get",
    input.expectedChallenge,
    input.allowedOrigins
  );

  const authData = base64UrlToBytes(input.authenticatorDataB64);
  const sigBytes = base64UrlToBytes(input.signatureB64);
  if (!authData || authData.length < 37 || !sigBytes) {
    throw new Error("Invalid authenticatorData or signature");
  }

  const rpIdHash = authData.subarray(0, 32);
  const expectedRpHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.expectedRpId))
  );
  if (!bytesEqual(rpIdHash, expectedRpHash)) {
    throw new Error("RP ID hash mismatch");
  }

  const flags = authData[32];
  if ((flags & 0x01) === 0) {
    throw new Error("User presence flag not set");
  }

  const newCounter = new DataView(
    authData.buffer,
    authData.byteOffset,
    authData.byteLength
  ).getUint32(33, false);

  if (input.storedCounter > 0 && newCounter > 0 && newCounter <= input.storedCounter) {
    throw new Error("Passkey signCount regression detected");
  }

  const clientDataHash = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      clientDataBytes as BufferSource
    )
  );
  const signedData = new Uint8Array(authData.length + clientDataHash.length);
  signedData.set(authData, 0);
  signedData.set(clientDataHash, authData.length);

  const key = await importWebAuthnPublicKey(
    input.storedPublicKeyJwk,
    input.storedAlg
  );

  let ok = false;
  if (input.storedAlg === -7) {
    const p1363 = derEcdsaSigToP1363(sigBytes, 32);
    ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      p1363 as BufferSource,
      signedData as BufferSource
    );
  } else if (input.storedAlg === -257) {
    ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      sigBytes as BufferSource,
      signedData as BufferSource
    );
  }

  if (!ok) {
    throw new Error("Invalid Passkey signature");
  }

  return { newCounter };
}
