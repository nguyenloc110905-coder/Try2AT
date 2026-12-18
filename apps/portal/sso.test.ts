import assert from 'node:assert/strict';
import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  X509Certificate,
  type JsonWebKey,
  type KeyObject,
} from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { SignedXml } from 'xml-crypto';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';

// ---------------------------------------------------------------------------
// Minimal zero-dependency ASN.1 DER builder to create a real RFC 5280 self-signed
// X.509 certificate in-memory for cryptographic SAML 2.0 XML signature tests.
// ---------------------------------------------------------------------------
function derLen(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(...items: Buffer[]): Buffer {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(...items: Buffer[]): Buffer {
  return derTag(0x31, Buffer.concat(items));
}

function derInt(val: number | Buffer): Buffer {
  let buf = typeof val === 'number' ? Buffer.from([val]) : val;
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0x00]), buf]);
  return derTag(0x02, buf);
}

function derBitString(content: Buffer): Buffer {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), content]));
}

function derOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const enc: number[] = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      enc.unshift((v & 0x7f) | 0x80);
      v >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
}

function derUtf8(str: string): Buffer {
  return derTag(0x0c, Buffer.from(str, 'utf8'));
}

function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yy = String(date.getUTCFullYear()).slice(-2);
  const str = `${yy}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return derTag(0x17, Buffer.from(str, 'ascii'));
}

function generateTestX509Keypair(cn: string): {
  privateKey: KeyObject;
  privateKeyPem: string;
  certDer: Buffer;
  certPem: string;
  certBase64: string;
  fingerprintSha256: string;
} {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const sha256WithRsaOid = derSeq(derOid('1.2.840.113549.1.1.11'), derTag(0x05, Buffer.alloc(0)));
  const subject = derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8(cn))));
  const validity = derSeq(
    derUtcTime(new Date(Date.now() - 3600_000)),
    derUtcTime(new Date(Date.now() + 365 * 86_400_000)),
  );
  const versionV3 = derTag(0xa0, derInt(2));
  const serial = derInt(Buffer.from([0x12, 0x34, 0x56, 0x78]));
  const tbsCert = derSeq(versionV3, serial, sha256WithRsaOid, subject, validity, subject, spkiDer);
  const sig = cryptoSign('RSA-SHA256', tbsCert, privateKey);
  const certDer = derSeq(tbsCert, sha256WithRsaOid, derBitString(sig));

  // Verify Node X509Certificate parses our generated DER cleanly
  const x509 = new X509Certificate(certDer);
  const fingerprintSha256 = createHash('sha256').update(x509.raw).digest('hex').toUpperCase();
  return {
    privateKey,
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    certDer,
    certPem: x509.toString(),
    certBase64: certDer.toString('base64'),
    fingerprintSha256,
  };
}

let samlAssertionCounter = 0;

function buildSignedSamlResponse(params: {
  issuer: string;
  audience: string;
  email: string;
  displayName?: string;
  notBefore: string;
  notOnOrAfter: string;
  privateKeyPem: string;
  certPem: string;
  assertionId?: string;
  responseId?: string;
  signTarget?: 'assertion' | 'response';
  includeExtraNamespacesAndComments?: boolean;
  injectCommentInNameId?: boolean;
  tamperEmailAfterSign?: string;
  tamperSignature?: boolean;
  omitSignature?: boolean;
  wrapExtraUnsignedAssertionEmail?: string;
  moveSignedAssertionIntoExtensionsWithUnsignedEmail?: string;
}): string {
  samlAssertionCounter += 1;
  const assertionId = params.assertionId ?? `_assert_${samlAssertionCounter}`;
  const responseId = params.responseId ?? `_resp_${samlAssertionCounter}`;
  const signTarget = params.signTarget ?? 'assertion';

  const nameIdContent = params.injectCommentInNameId
    ? `${params.email}<!--split-->.attacker.invalid`
    : params.email;

  // Unordered attributes + extra namespaces + XML comments to exercise Exclusive C14N
  const assertionOpenTag = params.includeExtraNamespacesAndComments
    ? `<saml:Assertion Version="2.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ID="${assertionId}" xmlns:xs="http://www.w3.org/2001/XMLSchema" IssueInstant="${params.notBefore}" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">`
    : `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${assertionId}" Version="2.0">`;

  const outerComment = params.includeExtraNamespacesAndComments
    ? '  <!-- Enterprise IdP Exclusive C14N test comment -->'
    : '';

  const unsignedXml = [
    `<samlp:Response Version="2.0" xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="${responseId}" xmlns:extra="urn:example:unused">`,
    `  <saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">${params.issuer}</saml:Issuer>`,
    outerComment,
    assertionOpenTag,
    `    <saml:Issuer>${params.issuer}</saml:Issuer>`,
    outerComment,
    '    <saml:Subject>',
    `      <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${nameIdContent}</saml:NameID>`,
    '    </saml:Subject>',
    `    <saml:Conditions NotOnOrAfter="${params.notOnOrAfter}" NotBefore="${params.notBefore}">`,
    '      <saml:AudienceRestriction>',
    `        <saml:Audience>${params.audience}</saml:Audience>`,
    '      </saml:AudienceRestriction>',
    '    </saml:Conditions>',
    ...(params.displayName
      ? [
          '    <saml:AttributeStatement>',
          '      <saml:Attribute Name="displayName">',
          `        <saml:AttributeValue>${params.displayName}</saml:AttributeValue>`,
          '      </saml:Attribute>',
          '    </saml:AttributeStatement>',
        ]
      : []),
    '  </saml:Assertion>',
    '</samlp:Response>',
  ]
    .filter(Boolean)
    .join('\n');

  let finalXml = unsignedXml;

  if (!params.omitSignature) {
    const signer = new SignedXml({
      privateKey: params.privateKeyPem,
      publicCert: params.certPem,
      canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
      signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    });
    if (signTarget === 'response') {
      signer.addReference({
        xpath: "//*[local-name(.)='Response']",
        transforms: [
          'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
          'http://www.w3.org/2001/10/xml-exc-c14n#',
        ],
        digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
      });
      signer.computeSignature(unsignedXml, {
        location: {
          reference: "//*[local-name(.)='Response']/*[local-name(.)='Issuer']",
          action: 'after',
        },
      });
    } else {
      signer.addReference({
        xpath: "//*[local-name(.)='Assertion']",
        transforms: [
          'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
          'http://www.w3.org/2001/10/xml-exc-c14n#',
        ],
        digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
      });
      signer.computeSignature(unsignedXml, {
        location: {
          reference: "//*[local-name(.)='Assertion']/*[local-name(.)='Issuer']",
          action: 'after',
        },
      });
    }
    finalXml = signer.getSignedXml();
  }

  if (params.tamperSignature) {
    finalXml = finalXml.replace(
      /<SignatureValue>([^<]+)<\/SignatureValue>/,
      (_m, sigB64: string) => {
        const buf = Buffer.from(sigB64.trim(), 'base64');
        buf[0] ^= 0xff;
        return `<SignatureValue>${buf.toString('base64')}</SignatureValue>`;
      },
    );
  }

  if (params.tamperEmailAfterSign) {
    finalXml = finalXml.replace(params.email, params.tamperEmailAfterSign);
  }

  if (params.wrapExtraUnsignedAssertionEmail) {
    const rogueAssertion = [
      `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_evil_wrap_${samlAssertionCounter}" Version="2.0">`,
      `  <saml:Issuer>${params.issuer}</saml:Issuer>`,
      '  <saml:Subject>',
      `    <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${params.wrapExtraUnsignedAssertionEmail}</saml:NameID>`,
      '  </saml:Subject>',
      `  <saml:Conditions NotBefore="${params.notBefore}" NotOnOrAfter="${params.notOnOrAfter}">`,
      '    <saml:AudienceRestriction>',
      `      <saml:Audience>${params.audience}</saml:Audience>`,
      '    </saml:AudienceRestriction>',
      '  </saml:Conditions>',
      '</saml:Assertion>',
    ].join('\n');
    finalXml = finalXml.replace('</samlp:Response>', `${rogueAssertion}\n</samlp:Response>`);
  }

  if (params.moveSignedAssertionIntoExtensionsWithUnsignedEmail) {
    const assertionMatch = /<saml:Assertion[\s\S]*<\/saml:Assertion>/.exec(finalXml);
    if (assertionMatch) {
      const signedAssertionBlock = assertionMatch[0];
      const evilAssertion = [
        `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_evil_top_${samlAssertionCounter}" Version="2.0">`,
        `  <saml:Issuer>${params.issuer}</saml:Issuer>`,
        '  <saml:Subject>',
        `    <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${params.moveSignedAssertionIntoExtensionsWithUnsignedEmail}</saml:NameID>`,
        '  </saml:Subject>',
        `  <saml:Conditions NotBefore="${params.notBefore}" NotOnOrAfter="${params.notOnOrAfter}">`,
        '    <saml:AudienceRestriction>',
        `      <saml:Audience>${params.audience}</saml:Audience>`,
        '    </saml:AudienceRestriction>',
        '  </saml:Conditions>',
        '</saml:Assertion>',
      ].join('\n');
      finalXml = finalXml.replace(
        signedAssertionBlock,
        `<samlp:Extensions>${signedAssertionBlock}</samlp:Extensions>\n${evilAssertion}`,
      );
    }
  }

  return Buffer.from(finalXml, 'utf8').toString('base64');
}

function signOidcJwt(params: {
  header: { alg: string; typ?: string; kid?: string };
  payload: Record<string, unknown>;
  privateKey?: KeyObject;
  tamperSignature?: boolean;
  tamperPayloadAfterSign?: Record<string, unknown>;
}): string {
  const headerB64 = Buffer.from(JSON.stringify(params.header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(params.payload)).toString('base64url');
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'ascii');

  let sigBuf: Buffer;
  if (params.header.alg === 'none' || !params.privateKey) {
    sigBuf = Buffer.from('unsigned');
  } else if (params.header.alg === 'ES256') {
    sigBuf = cryptoSign('sha256', signingInput, {
      key: params.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
  } else if (params.header.alg === 'ES384') {
    sigBuf = cryptoSign('sha384', signingInput, {
      key: params.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
  } else {
    const digest =
      params.header.alg === 'RS512'
        ? 'sha512'
        : params.header.alg === 'RS384'
          ? 'sha384'
          : 'sha256';
    sigBuf = cryptoSign(digest, signingInput, params.privateKey);
  }

  if (params.tamperSignature) {
    sigBuf[0] ^= 0xff;
  }

  const finalPayloadB64 = params.tamperPayloadAfterSign
    ? Buffer.from(JSON.stringify(params.tamperPayloadAfterSign)).toString('base64url')
    : payloadB64;

  return `${headerB64}.${finalPayloadB64}.${sigBuf.toString('base64url')}`;
}

function makeConfig(): Config {
  return {
    master: 'sso-test-master-secret-at-least-32-chars-0123456789',
    port: 0,
    labUrlTemplate: 'http://127.0.0.1:4100',
    webOrigin: 'http://localhost:3001',
    allowUnverified: true,
    secureCookies: false,
    trustProxy: false,
    healthFile: '',
    codeLogin: true,
    socialLogin: false,
    invites: new Map(),
  };
}

describe('Enterprise SSO Runtime — OIDC JWKS PKCE & SAML 2.0 Exclusive C14N ACS', () => {
  let store: MemoryStore;
  let server: http.Server;
  let baseUrl: string;
  const nowMs = Date.UTC(2026, 11, 18, 12, 0, 0);
  let lastTokenExchangeBody = '';
  let nextOidcIdToken = '';
  let jwksFetchCount = 0;

  const primaryKeypair = generateTestX509Keypair('idp.acme-sso.test');
  const rogueKeypair = generateTestX509Keypair('rogue.attacker.test');

  // Real OIDC signing keys (RS256 + ES256 + rotated RS256)
  const oidcRsaKeypair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const oidcEcKeypair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const oidcRotatedRsaKeypair = generateKeyPairSync('rsa', { modulusLength: 2048 });

  const initialJwksKeys: Array<JsonWebKey & { kid: string; use: string; alg: string }> = [
    {
      ...(oidcRsaKeypair.publicKey.export({ format: 'jwk' }) as JsonWebKey),
      kid: 'rsa-key-1',
      use: 'sig',
      alg: 'RS256',
    },
    {
      ...(oidcEcKeypair.publicKey.export({ format: 'jwk' }) as JsonWebKey),
      kid: 'ec-key-1',
      use: 'sig',
      alg: 'ES256',
    },
  ];
  let activeJwksKeys = [...initialJwksKeys];

  before(async () => {
    store = new MemoryStore();
    await store.saveOrganization({
      id: 'org_oidc_1',
      name: 'Acme OIDC Corp',
      slug: 'acme-oidc',
      ownerUid: 'u_owner_1',
      seatLimit: 10,
      ssoDomain: 'acme.com',
      ssoConfig: {
        protocol: 'oidc',
        enabled: true,
        allowedDomain: 'acme.com',
        issuerUrl: 'https://idp.acme.com',
        clientId: 'try2at-oidc-prod',
        updatedAt: nowMs,
      },
      members: [
        {
          uid: 'u_owner_1',
          email: 'owner@acme.com',
          displayName: 'Org Owner',
          role: 'owner',
          joinedAt: nowMs,
          consentedAt: new Date(nowMs).toISOString(),
          provisionedBy: 'manual',
        },
      ],
      cohorts: [],
      assignments: [],
      createdAt: nowMs,
      updatedAt: nowMs,
    });

    await store.saveOrganization({
      id: 'org_saml_1',
      name: 'Acme SAML Corp',
      slug: 'acme-saml',
      ownerUid: 'u_owner_2',
      seatLimit: 10,
      ssoDomain: 'samlcorp.com',
      ssoConfig: {
        protocol: 'saml2',
        enabled: true,
        allowedDomain: 'samlcorp.com',
        idpEntityId: 'urn:samlcorp:idp',
        ssoUrl: 'https://idp.samlcorp.com/sso',
        certificateFingerprint: primaryKeypair.fingerprintSha256,
        updatedAt: nowMs,
      },
      members: [
        {
          uid: 'u_owner_2',
          email: 'owner@samlcorp.com',
          displayName: 'SAML Owner',
          role: 'owner',
          joinedAt: nowMs,
          consentedAt: new Date(nowMs).toISOString(),
          provisionedBy: 'manual',
        },
      ],
      cohorts: [],
      assignments: [],
      createdAt: nowMs,
      updatedAt: nowMs,
    });

    const mockFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === 'https://idp.acme.com/token') {
        lastTokenExchangeBody = typeof init?.body === 'string' ? init.body : '';
        return new Response(
          JSON.stringify({
            access_token: 'mock_access_token',
            token_type: 'Bearer',
            id_token: nextOidcIdToken,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === 'https://idp.acme.com/.well-known/openid-configuration') {
        return new Response(
          JSON.stringify({
            issuer: 'https://idp.acme.com',
            jwks_uri: 'https://idp.acme.com/jwks.json',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === 'https://idp.acme.com/jwks.json') {
        jwksFetchCount += 1;
        return new Response(JSON.stringify({ keys: activeJwksKeys }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      throw new Error(`Unexpected SSO upstream fetch: ${url}`);
    };

    const app = createApp(makeConfig(), store, undefined, {
      fetchImpl: mockFetch,
      ssoNow: () => nowMs,
    });
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function startOidcFlow(): Promise<{
    state: string;
    nonce: string;
    codeChallenge: string;
    authUrl: URL;
  }> {
    const startRes = await fetch(`${baseUrl}/api/auth/oidc/acme-oidc/start?format=json`);
    assert.equal(startRes.status, 200);
    const startJson = (await startRes.json()) as {
      ok: boolean;
      authorizeUrl: string;
      state: string;
      codeChallengeMethod: string;
    };
    assert.equal(startJson.ok, true);
    assert.equal(startJson.codeChallengeMethod, 'S256');
    const authUrl = new URL(startJson.authorizeUrl);
    return {
      state: authUrl.searchParams.get('state')!,
      nonce: authUrl.searchParams.get('nonce')!,
      codeChallenge: authUrl.searchParams.get('code_challenge')!,
      authUrl,
    };
  }

  it('completes OIDC PKCE S256 with real RS256 + ES256 JWKS verification, key rotation, and rejects tampered/none/unknown-kid tokens', async () => {
    // Public SSO lookup works for enabled org
    const lookupRes = await fetch(`${baseUrl}/api/auth/sso/lookup/acme-oidc`);
    assert.equal(lookupRes.status, 200);
    const lookupJson = (await lookupRes.json()) as { protocol: string; oidcStartUrl: string };
    assert.equal(lookupJson.protocol, 'oidc');
    assert.equal(lookupJson.oidcStartUrl, '/api/auth/oidc/acme-oidc/start');

    // 1) Real RS256 signed id_token verified via OIDC discovery + JWKS
    const rsaFlow = await startOidcFlow();
    assert.equal(rsaFlow.authUrl.origin, 'https://idp.acme.com');
    assert.equal(rsaFlow.authUrl.pathname, '/authorize');
    assert.equal(rsaFlow.authUrl.searchParams.get('client_id'), 'try2at-oidc-prod');

    nextOidcIdToken = signOidcJwt({
      header: { alg: 'RS256', typ: 'JWT', kid: 'rsa-key-1' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: rsaFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'sso.engineer@acme.com',
        name: 'Elena Vance',
      },
      privateKey: oidcRsaKeypair.privateKey,
    });

    const cbRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_123&state=${encodeURIComponent(rsaFlow.state)}`,
      { redirect: 'manual' },
    );
    assert.equal(cbRes.status, 302);
    assert.equal(cbRes.headers.get('location'), 'http://localhost:3001/org?sso=ok');

    // Verify PKCE code_verifier sent to token endpoint matches S256 code_challenge!
    const tokenParams = new URLSearchParams(lastTokenExchangeBody);
    const verifier = tokenParams.get('code_verifier') ?? '';
    assert.ok(verifier.length >= 32);
    const recomputedChallenge = createHash('sha256').update(verifier).digest('base64url');
    assert.equal(recomputedChallenge, rsaFlow.codeChallenge);

    // Verify psess cookie authenticates /api/me cleanly
    const setCookie = cbRes.headers.get('set-cookie') ?? '';
    const psessMatch = /psess=[^;]+/.exec(setCookie);
    assert.ok(psessMatch, 'OIDC callback must issue psess cookie');
    const meRes = await fetch(`${baseUrl}/api/me`, { headers: { cookie: psessMatch[0] } });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as { email: string; name: string };
    assert.equal(meJson.email, 'sso.engineer@acme.com');
    assert.equal(meJson.name, 'Elena Vance');

    // Verify user was provisioned into org with consentedAt & provisionedBy: 'sso'
    const orgAfter = await store.getOrganization('org_oidc_1');
    const ssoMember = orgAfter?.members.find((m) => m.email === 'sso.engineer@acme.com');
    assert.ok(ssoMember);
    assert.equal(ssoMember.provisionedBy, 'sso');
    assert.ok(ssoMember.consentedAt);

    // Replay the same single-use state -> MUST fail with 401 invalid_sso_state
    const replayRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_123&state=${encodeURIComponent(rsaFlow.state)}`,
    );
    assert.equal(replayRes.status, 401);
    assert.equal(((await replayRes.json()) as { code: string }).code, 'invalid_sso_state');

    // 2) Real ES256 (ECDSA P-256 IEEE-P1363) signed id_token -> PASS (uses cached JWKS!)
    const fetchCountBeforeEc = jwksFetchCount;
    const ecFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'ES256', typ: 'JWT', kid: 'ec-key-1' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: ecFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'ecdsa.lead@acme.com',
        name: 'Marcus Chen',
      },
      privateKey: oidcEcKeypair.privateKey,
    });
    const ecRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_ec&state=${encodeURIComponent(ecFlow.state)}`,
      { redirect: 'manual' },
    );
    assert.equal(ecRes.status, 302);
    assert.equal(jwksFetchCount, fetchCountBeforeEc, 'JWKS should be served from DistributedCache');

    // 3) JWKS key rotation: add a new signing key after cache warm -> refetches JWKS and PASSES
    activeJwksKeys = [
      ...initialJwksKeys,
      {
        ...(oidcRotatedRsaKeypair.publicKey.export({ format: 'jwk' }) as JsonWebKey),
        kid: 'rsa-key-rotated-2',
        use: 'sig',
        alg: 'RS256',
      },
    ];
    const rotatedFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'RS256', typ: 'JWT', kid: 'rsa-key-rotated-2' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: rotatedFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'rotated.user@acme.com',
        name: 'Rotated User',
      },
      privateKey: oidcRotatedRsaKeypair.privateKey,
    });
    const rotatedRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_rot&state=${encodeURIComponent(rotatedFlow.state)}`,
      { redirect: 'manual' },
    );
    assert.equal(rotatedRes.status, 302);
    assert.ok(
      jwksFetchCount > fetchCountBeforeEc,
      'Unknown kid should trigger one fresh JWKS refetch',
    );

    // 3b) OIDC token without kid header resolves single matching EC key in JWKS -> PASS
    const noKidEcFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'ES256', typ: 'JWT' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: noKidEcFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'nokid.ecdsa@acme.com',
        name: 'NoKid ECDSA',
      },
      privateKey: oidcEcKeypair.privateKey,
    });
    const noKidEcRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_nokid&state=${encodeURIComponent(noKidEcFlow.state)}`,
      { redirect: 'manual' },
    );
    assert.equal(noKidEcRes.status, 302);

    // 4) Tampered payload -> 401 invalid_id_token_signature
    const tamperPayloadFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'RS256', typ: 'JWT', kid: 'rsa-key-1' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: tamperPayloadFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'sso.engineer@acme.com',
      },
      tamperPayloadAfterSign: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: tamperPayloadFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'owner@acme.com',
      },
      privateKey: oidcRsaKeypair.privateKey,
    });
    const tamperPayloadRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=c1&state=${encodeURIComponent(tamperPayloadFlow.state)}`,
    );
    assert.equal(tamperPayloadRes.status, 401);
    assert.equal(
      ((await tamperPayloadRes.json()) as { code: string }).code,
      'invalid_id_token_signature',
    );

    // 5) Tampered signature -> 401 invalid_id_token_signature
    const tamperSigFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'RS256', typ: 'JWT', kid: 'rsa-key-1' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: tamperSigFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'sso.engineer@acme.com',
      },
      privateKey: oidcRsaKeypair.privateKey,
      tamperSignature: true,
    });
    const tamperSigRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=c2&state=${encodeURIComponent(tamperSigFlow.state)}`,
    );
    assert.equal(tamperSigRes.status, 401);
    assert.equal(
      ((await tamperSigRes.json()) as { code: string }).code,
      'invalid_id_token_signature',
    );

    // 6) alg: "none" -> 401 invalid_id_token_signature
    const algNoneFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'none', typ: 'JWT' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: algNoneFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'owner@acme.com',
      },
    });
    const algNoneRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=c3&state=${encodeURIComponent(algNoneFlow.state)}`,
    );
    assert.equal(algNoneRes.status, 401);
    assert.equal(
      ((await algNoneRes.json()) as { code: string }).code,
      'invalid_id_token_signature',
    );

    // 7) Unknown kid (missing even after fresh JWKS refetch) -> 401 jwks_key_not_found
    const unknownKidFlow = await startOidcFlow();
    nextOidcIdToken = signOidcJwt({
      header: { alg: 'RS256', typ: 'JWT', kid: 'non-existent-kid-999' },
      payload: {
        iss: 'https://idp.acme.com',
        aud: 'try2at-oidc-prod',
        nonce: unknownKidFlow.nonce,
        exp: Math.floor(nowMs / 1000) + 600,
        email: 'sso.engineer@acme.com',
      },
      privateKey: oidcRsaKeypair.privateKey,
    });
    const unknownKidRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=c4&state=${encodeURIComponent(unknownKidFlow.state)}`,
    );
    assert.equal(unknownKidRes.status, 401);
    assert.equal(((await unknownKidRes.json()) as { code: string }).code, 'jwks_key_not_found');
  });

  it('verifies SAML 2.0 Exclusive C14N signatures and enforces Assertion replay, XSW, XXE/DOCTYPE, comment-splitting, fingerprint, and expiration guards', async () => {
    // 1) SP Metadata XML
    const metaRes = await fetch(`${baseUrl}/api/auth/saml/acme-saml/metadata`);
    assert.equal(metaRes.status, 200);
    assert.match(metaRes.headers.get('content-type') ?? '', /samlmetadata\+xml/i);
    const metaXml = await metaRes.text();
    assert.ok(metaXml.includes('http://localhost:3001/api/auth/saml/acme-saml/metadata'));
    assert.ok(metaXml.includes('http://localhost:3001/api/auth/saml/acme-saml/acs'));

    const spAudience = 'http://localhost:3001/api/auth/saml/acme-saml/metadata';
    const validNotBefore = new Date(nowMs - 60_000).toISOString();
    const validNotOnOrAfter = new Date(nowMs + 5 * 60_000).toISOString();

    const postAcs = (samlResponseB64: string) =>
      fetch(`${baseUrl}/api/auth/saml/acme-saml/acs`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ SAMLResponse: samlResponseB64 }).toString(),
        redirect: 'manual',
      });

    // 2) Valid Exclusive C14N signed SAML 2.0 assertion with unordered attributes, extra namespaces & XML comments -> 302 /org?sso=ok + psess
    const validSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      displayName: 'Sam Analyst',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      assertionId: '_assert_exc_c14n_01',
      includeExtraNamespacesAndComments: true,
    });
    const okRes = await postAcs(validSaml);
    assert.equal(okRes.status, 302);
    assert.equal(okRes.headers.get('location'), 'http://localhost:3001/org?sso=ok');

    const psessMatch = /psess=[^;]+/.exec(okRes.headers.get('set-cookie') ?? '');
    assert.ok(psessMatch, 'Valid SAML ACS must issue psess cookie');
    const meRes = await fetch(`${baseUrl}/api/me`, { headers: { cookie: psessMatch[0] } });
    assert.equal(meRes.status, 200);
    assert.equal(((await meRes.json()) as { email: string }).email, 'sam.analyst@samlcorp.com');

    const samlOrg = await store.getOrganization('org_saml_1');
    const samlMember = samlOrg?.members.find((m) => m.email === 'sam.analyst@samlcorp.com');
    assert.ok(samlMember);
    assert.equal(samlMember.provisionedBy, 'sso');
    assert.ok(samlMember.consentedAt);

    // 3) SAML Assertion Replay Guard: re-submitting exact same valid signed SAMLResponse -> 401 assertion_replayed
    const replayRes = await postAcs(validSaml);
    assert.equal(replayRes.status, 401);
    assert.equal(((await replayRes.json()) as { code: string }).code, 'assertion_replayed');

    // 4) Valid Response-level Exclusive C14N signature (Reference URI="#_resp_signed_01") -> 302 /org?sso=ok
    const responseSignedSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'resp.signed@samlcorp.com',
      displayName: 'Response Signed',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      assertionId: '_assert_under_resp_01',
      responseId: '_resp_signed_01',
      signTarget: 'response',
      includeExtraNamespacesAndComments: true,
    });
    const respSignedRes = await postAcs(responseSignedSaml);
    assert.equal(respSignedRes.status, 302);

    // 5) XSW Attack Guard #1: wrapping a second unsigned <Assertion> alongside a valid signed <Assertion> -> 401
    const xswWrappedSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      wrapExtraUnsignedAssertionEmail: 'owner@samlcorp.com',
    });
    assert.equal((await postAcs(xswWrappedSaml)).status, 401);

    // 6) XSW Attack Guard #2: hiding valid signed <Assertion> inside <samlp:Extensions> with unsigned top-level <Assertion> -> 401
    const xswExtSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      moveSignedAssertionIntoExtensionsWithUnsignedEmail: 'owner@samlcorp.com',
    });
    assert.equal((await postAcs(xswExtSaml)).status, 401);

    // 6b) XSW Attack Guard #3: valid signature only covers a decoy <samlp:Extensions ID="_decoy">, leaving the single <Assertion> unsigned -> 401
    const decoyXml = [
      '<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_resp_decoy" Version="2.0">',
      '  <samlp:Extensions ID="_decoy_elem"><Note>benign</Note></samlp:Extensions>',
      '  <saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_unsigned_assert" Version="2.0">',
      '    <saml:Issuer>urn:samlcorp:idp</saml:Issuer>',
      '    <saml:Subject><saml:NameID>owner@samlcorp.com</saml:NameID></saml:Subject>',
      `    <saml:Conditions NotBefore="${validNotBefore}" NotOnOrAfter="${validNotOnOrAfter}">`,
      `      <saml:AudienceRestriction><saml:Audience>${spAudience}</saml:Audience></saml:AudienceRestriction>`,
      '    </saml:Conditions>',
      '  </saml:Assertion>',
      '</samlp:Response>',
    ].join('\n');
    const decoySigner = new SignedXml({
      privateKey: primaryKeypair.privateKeyPem,
      publicCert: primaryKeypair.certPem,
      canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
      signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    });
    decoySigner.addReference({
      xpath: "//*[local-name(.)='Extensions']",
      transforms: [
        'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
        'http://www.w3.org/2001/10/xml-exc-c14n#',
      ],
      digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    });
    decoySigner.computeSignature(decoyXml, {
      location: {
        reference: "//*[local-name(.)='Assertion']/*[local-name(.)='Issuer']",
        action: 'after',
      },
    });
    const decoySamlB64 = Buffer.from(decoySigner.getSignedXml(), 'utf8').toString('base64');
    assert.equal((await postAcs(decoySamlB64)).status, 401);

    // 7) XML Comment-Splitting Attack inside <NameID> -> 401
    const commentSplitSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'owner@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      injectCommentInNameId: true,
    });
    assert.equal((await postAcs(commentSplitSaml)).status, 401);

    // 8) XXE / DOCTYPE Guard -> 400
    const xxePayload = Buffer.from(
      '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol">&xxe;</samlp:Response>',
      'utf8',
    ).toString('base64');
    assert.equal((await postAcs(xxePayload)).status, 400);

    // 9) Malformed XML -> 400
    const malformedXml = Buffer.from('<samlp:Response><unclosed>', 'utf8').toString('base64');
    assert.equal((await postAcs(malformedXml)).status, 400);

    // 10) Tampered SignatureValue -> 401 invalid_saml_assertion
    const badSigSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      tamperSignature: true,
    });
    const badSigRes = await postAcs(badSigSaml);
    assert.equal(badSigRes.status, 401);
    assert.equal(((await badSigRes.json()) as { code: string }).code, 'invalid_saml_assertion');

    // 11) Tampered NameID payload after signing -> digest mismatch -> 401
    const tamperedPayloadSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      tamperEmailAfterSign: 'admin@samlcorp.com',
    });
    assert.equal((await postAcs(tamperedPayloadSaml)).status, 401);

    // 12) Unsigned assertion -> 401
    const unsignedSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
      omitSignature: true,
    });
    assert.equal((await postAcs(unsignedSaml)).status, 401);

    // 13) Signed by rogue certificate (wrong SHA-256 fingerprint) -> 401
    const wrongCertSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: rogueKeypair.privateKeyPem,
      certPem: rogueKeypair.certPem,
    });
    assert.equal((await postAcs(wrongCertSaml)).status, 401);

    // 14) Expired NotOnOrAfter -> 401
    const expiredSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: new Date(nowMs - 30 * 60_000).toISOString(),
      notOnOrAfter: new Date(nowMs - 5 * 60_000).toISOString(),
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
    });
    assert.equal((await postAcs(expiredSaml)).status, 401);

    // 15) Wrong Issuer -> 401
    const wrongIssuerSaml = buildSignedSamlResponse({
      issuer: 'urn:evil:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKeyPem: primaryKeypair.privateKeyPem,
      certPem: primaryKeypair.certPem,
    });
    assert.equal((await postAcs(wrongIssuerSaml)).status, 401);
  });
});
