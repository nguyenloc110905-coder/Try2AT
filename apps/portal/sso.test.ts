import assert from 'node:assert/strict';
import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  X509Certificate,
  type KeyObject,
} from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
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
  certDer: Buffer;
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
    certDer,
    certBase64: certDer.toString('base64'),
    fingerprintSha256,
  };
}

function buildSignedSamlResponse(params: {
  issuer: string;
  audience: string;
  email: string;
  displayName?: string;
  notBefore: string;
  notOnOrAfter: string;
  privateKey: KeyObject;
  certBase64: string;
  tamperEmailAfterSign?: string;
  tamperSignature?: boolean;
  omitSignature?: boolean;
}): string {
  const assertionCore = [
    '<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_assert_01" Version="2.0">',
    `  <saml:Issuer>${params.issuer}</saml:Issuer>`,
    '__SIGNATURE_SLOT__',
    '  <saml:Subject>',
    `    <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${params.email}</saml:NameID>`,
    '  </saml:Subject>',
    `  <saml:Conditions NotBefore="${params.notBefore}" NotOnOrAfter="${params.notOnOrAfter}">`,
    '    <saml:AudienceRestriction>',
    `      <saml:Audience>${params.audience}</saml:Audience>`,
    '    </saml:AudienceRestriction>',
    '  </saml:Conditions>',
    ...(params.displayName
      ? [
          '  <saml:AttributeStatement>',
          '    <saml:Attribute Name="displayName">',
          `      <saml:AttributeValue>${params.displayName}</saml:AttributeValue>`,
          '    </saml:Attribute>',
          '  </saml:AttributeStatement>',
        ]
      : []),
    '</saml:Assertion>',
  ].join('\n');

  const canonicalAssertion = assertionCore.replace('__SIGNATURE_SLOT__', '');
  const digestB64 = createHash('sha256').update(canonicalAssertion, 'utf8').digest('base64');

  const signedInfoXml = [
    '<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
    '  <ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>',
    '  <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>',
    '  <ds:Reference URI="#_assert_01">',
    '    <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>',
    `    <ds:DigestValue>${digestB64}</ds:DigestValue>`,
    '  </ds:Reference>',
    '</ds:SignedInfo>',
  ].join('\n');

  const sigBuf = cryptoSign('RSA-SHA256', Buffer.from(signedInfoXml, 'utf8'), params.privateKey);
  if (params.tamperSignature) {
    sigBuf[0] ^= 0xff;
  }
  const sigB64 = sigBuf.toString('base64');

  const signatureXml = params.omitSignature
    ? ''
    : [
        '<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
        signedInfoXml,
        `  <ds:SignatureValue>${sigB64}</ds:SignatureValue>`,
        '  <ds:KeyInfo><ds:X509Data>',
        `    <ds:X509Certificate>${params.certBase64}</ds:X509Certificate>`,
        '  </ds:X509Data></ds:KeyInfo>',
        '</ds:Signature>',
      ].join('\n');

  let finalAssertion = assertionCore.replace('__SIGNATURE_SLOT__', signatureXml);
  if (params.tamperEmailAfterSign) {
    finalAssertion = finalAssertion.replace(params.email, params.tamperEmailAfterSign);
  }

  const responseXml = [
    '<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_resp_01" Version="2.0">',
    `  <saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">${params.issuer}</saml:Issuer>`,
    finalAssertion,
    '</samlp:Response>',
  ].join('\n');

  return Buffer.from(responseXml, 'utf8').toString('base64');
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.mock_signature`;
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

describe('Enterprise SSO Runtime — OIDC PKCE & SAML 2.0 ACS', () => {
  let store: MemoryStore;
  let server: http.Server;
  let baseUrl: string;
  const nowMs = Date.UTC(2026, 11, 18, 12, 0, 0);
  let lastTokenExchangeBody = '';
  let nextOidcClaims: Record<string, unknown> = {};

  const primaryKeypair = generateTestX509Keypair('idp.acme-sso.test');
  const rogueKeypair = generateTestX509Keypair('rogue.attacker.test');

  before(async () => {
    store = new MemoryStore();
    await store.saveOrganization({
      id: 'org_oidc_1',
      name: 'Acme OIDC Corp',
      slug: 'acme-oidc',
      ownerUid: 'u_owner_1',
      seatLimit: 5,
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
      seatLimit: 5,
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
            id_token: makeFakeJwt(nextOidcClaims),
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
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

  it('completes OIDC Authorization Code + PKCE S256 start -> callback -> psess session + org membership and blocks state replay', async () => {
    // Public SSO lookup works for enabled org
    const lookupRes = await fetch(`${baseUrl}/api/auth/sso/lookup/acme-oidc`);
    assert.equal(lookupRes.status, 200);
    const lookupJson = (await lookupRes.json()) as { protocol: string; oidcStartUrl: string };
    assert.equal(lookupJson.protocol, 'oidc');
    assert.equal(lookupJson.oidcStartUrl, '/api/auth/oidc/acme-oidc/start');

    // 1) Start OIDC PKCE flow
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
    assert.equal(authUrl.origin, 'https://idp.acme.com');
    assert.equal(authUrl.pathname, '/authorize');
    assert.equal(authUrl.searchParams.get('client_id'), 'try2at-oidc-prod');
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
    const state = authUrl.searchParams.get('state')!;
    const nonce = authUrl.searchParams.get('nonce')!;
    const codeChallenge = authUrl.searchParams.get('code_challenge')!;
    assert.ok(state && nonce && codeChallenge);

    // 2) Mock IdP returns valid ID token matching iss, aud, nonce, exp, and allowed email domain
    nextOidcClaims = {
      iss: 'https://idp.acme.com',
      aud: 'try2at-oidc-prod',
      nonce,
      exp: Math.floor(nowMs / 1000) + 600,
      email: 'sso.engineer@acme.com',
      name: 'Elena Vance',
    };

    const cbRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_123&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' },
    );
    assert.equal(cbRes.status, 302);
    assert.equal(cbRes.headers.get('location'), 'http://localhost:3001/org?sso=ok');

    // Verify PKCE code_verifier sent to token endpoint matches S256 code_challenge!
    const tokenParams = new URLSearchParams(lastTokenExchangeBody);
    const verifier = tokenParams.get('code_verifier') ?? '';
    assert.ok(verifier.length >= 32);
    const recomputedChallenge = createHash('sha256').update(verifier).digest('base64url');
    assert.equal(recomputedChallenge, codeChallenge);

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

    // 3) Replay the same single-use state -> MUST fail with 401 invalid_sso_state
    const replayRes = await fetch(
      `${baseUrl}/api/auth/oidc/acme-oidc/callback?code=authcode_123&state=${encodeURIComponent(state)}`,
    );
    assert.equal(replayRes.status, 401);
    assert.equal(((await replayRes.json()) as { code: string }).code, 'invalid_sso_state');
  });

  it('serves SAML 2.0 SP Metadata XML and strictly verifies cryptographic RSA-SHA256 signatures, fingerprints, and expiration on ACS', async () => {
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

    // 2) Valid signed SAML 2.0 assertion -> 302 /org?sso=ok + psess cookie + org membership
    const validSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      displayName: 'Sam Analyst',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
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

    // 3) Tampered SignatureValue -> 401 invalid_saml_assertion
    const badSigSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
      tamperSignature: true,
    });
    const badSigRes = await postAcs(badSigSaml);
    assert.equal(badSigRes.status, 401);
    assert.equal(((await badSigRes.json()) as { code: string }).code, 'invalid_saml_assertion');

    // 4) Tampered NameID payload after signing -> digest mismatch -> 401 invalid_saml_assertion
    const tamperedPayloadSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
      tamperEmailAfterSign: 'admin@samlcorp.com',
    });
    const tamperedRes = await postAcs(tamperedPayloadSaml);
    assert.equal(tamperedRes.status, 401);

    // 5) Unsigned assertion -> 401 invalid_saml_assertion
    const unsignedSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
      omitSignature: true,
    });
    assert.equal((await postAcs(unsignedSaml)).status, 401);

    // 6) Signed by rogue certificate (wrong SHA-256 fingerprint) -> 401 invalid_saml_assertion
    const wrongCertSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: rogueKeypair.privateKey,
      certBase64: rogueKeypair.certBase64,
    });
    assert.equal((await postAcs(wrongCertSaml)).status, 401);

    // 7) Expired NotOnOrAfter -> 401 invalid_saml_assertion
    const expiredSaml = buildSignedSamlResponse({
      issuer: 'urn:samlcorp:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: new Date(nowMs - 30 * 60_000).toISOString(),
      notOnOrAfter: new Date(nowMs - 5 * 60_000).toISOString(),
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
    });
    assert.equal((await postAcs(expiredSaml)).status, 401);

    // 8) Wrong Issuer -> 401 invalid_saml_assertion
    const wrongIssuerSaml = buildSignedSamlResponse({
      issuer: 'urn:evil:idp',
      audience: spAudience,
      email: 'sam.analyst@samlcorp.com',
      notBefore: validNotBefore,
      notOnOrAfter: validNotOnOrAfter,
      privateKey: primaryKeypair.privateKey,
      certBase64: primaryKeypair.certBase64,
    });
    assert.equal((await postAcs(wrongIssuerSaml)).status, 401);
  });
});
