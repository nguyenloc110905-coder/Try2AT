/**
 * Static & runtime Container, Network & Origin Isolation audit suite (`ISO-001`..`ISO-060`).
 *
 * Enforces Non-Negotiable Platform Invariants:
 * - Invariant 7: ZERO `docker.sock` or host mount exposure across all specs, Dockerfiles, and Compose files.
 * - Invariant 8: Closed env-var allowlist (NEVER `MASTER_SECRET` or `INTERNAL_API_KEY`), isolated internal
 *   network blocking cloud metadata (`169.254.169.254`), RFC1918, Postgres/orchestrator ports, and ICC.
 * - Invariant 9: Per-instance distinct origin (zero portal cookie leakage) + COOP/CORP headers.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  IsolationViolationError,
  assertDistinctOrigin,
  assertNoDockerSocket,
  assertNoHostMounts,
  assertStrictLabEnv,
  auditComposeContent,
  auditContainerSpec,
  auditDockerfileContent,
  buildHardenedContainerSpec,
  buildLabIsolationHeaders,
  deriveInstanceOrigin,
  deriveInstanceSlug,
  evaluateContainerTelemetry,
  generateHostEgressFirewallRules,
} from './isolation.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

describe('ISO-001..ISO-060: Container, Network & Origin Isolation (Invariants 7, 8, 9)', () => {
  it('Invariant 7 (ISO-017 / ISO-018): strictly forbids docker.sock, Docker API ports, and host bind mounts', () => {
    assert.throws(
      () => assertNoDockerSocket('volumes: ["/var/run/docker.sock:/var/run/docker.sock"]'),
      (err: unknown) => err instanceof IsolationViolationError && err.invariant === 'INV-7',
    );
    assert.throws(
      () => assertNoDockerSocket('DOCKER_HOST=tcp://host.docker.internal:2375'),
      (err: unknown) => err instanceof IsolationViolationError && err.invariant === 'INV-7',
    );
    assert.throws(
      () => assertNoDockerSocket('//./pipe/docker_engine'),
      (err: unknown) => err instanceof IsolationViolationError && err.invariant === 'INV-7',
    );

    const spec = buildHardenedContainerSpec({
      instanceId: 'inst_iso_1',
      labId: 'ch01-orders-idor',
      image: 'try2at/lab-shop:1.0.0',
      labSecret: 'lab-secret-only',
    });
    assertNoDockerSocket(spec);
    assertNoHostMounts(spec);

    // Mutated spec with host bind mount must fail audit
    const tampered = { ...spec, bindMounts: ['/etc/passwd:/mnt/passwd:ro'] };
    const audit = auditContainerSpec(tampered);
    assert.equal(audit.ok, false);
    assert.ok(audit.violations.some((v) => v.code === 'HOST_BIND_MOUNT_FORBIDDEN'));
  });

  it('Invariant 8 (ISO-005 / ORC-014): enforces closed env-var allowlist and rejects platform secrets', () => {
    const safe = assertStrictLabEnv({
      NODE_ENV: 'production',
      PORT: '4100',
      LAB_ID: 'ch01-orders-idor',
      LAB_SECRET: 'derived-lab-secret',
    });
    assert.equal(safe.LAB_ID, 'ch01-orders-idor');
    assert.equal(safe.LAB_SECRET, 'derived-lab-secret');

    for (const forbidden of [
      'MASTER_SECRET',
      'INTERNAL_API_KEY',
      'FIREBASE_SERVICE_ACCOUNT_JSON',
      'ADMIN_API_KEY',
      'DATABASE_URL',
      'DOCKER_HOST',
    ]) {
      assert.throws(
        () => assertStrictLabEnv({ LAB_ID: 'ch01-orders-idor', [forbidden]: 'leaked-value' }),
        (err: unknown) => err instanceof IsolationViolationError && err.invariant === 'INV-8',
        `Forbidden secret ${forbidden} must be rejected`,
      );
    }

    // Unknown arbitrary env var outside closed allowlist must also be rejected
    assert.throws(
      () => assertStrictLabEnv({ LAB_ID: 'ch01-orders-idor', AWS_SECRET_ACCESS_KEY: 'abc' }),
      (err: unknown) => err instanceof IsolationViolationError && err.code === 'UNALLOWED_ENV_KEY',
    );
  });

  it('Invariant 9 (ORC-038..ORC-043): enforces distinct per-instance origins and COOP/CORP headers', () => {
    const slug1 = deriveInstanceSlug('lab');
    const slug2 = deriveInstanceSlug('lab');
    assert.notEqual(slug1, slug2);
    assert.ok(slug1.length >= 20, 'Instance slug must be unpredictable');

    const origin = deriveInstanceOrigin(slug1, 'labs.try2at.local', 'https://portal.try2at.local');
    assert.equal(origin, `https://${slug1}.labs.try2at.local`);

    // Same origin as portal MUST throw
    assert.throws(
      () => assertDistinctOrigin('https://portal.try2at.local', 'https://portal.try2at.local'),
      (err: unknown) => err instanceof IsolationViolationError && err.invariant === 'INV-9',
    );
    // Direct subdomain of portal MUST throw (would leak portal cookies!)
    assert.throws(
      () =>
        assertDistinctOrigin('https://inst1.portal.try2at.local', 'https://portal.try2at.local'),
      (err: unknown) =>
        err instanceof IsolationViolationError && err.code === 'SUBDOMAIN_OF_PORTAL',
    );

    const headers = buildLabIsolationHeaders(origin);
    assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin');
    assert.equal(headers['Cross-Origin-Resource-Policy'], 'same-origin');
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(headers['Referrer-Policy'], 'no-referrer');
  });

  it('ISO-009..ISO-029 / ISO-051: builds & audits hardened container spec (incl. SSRF sidecars & gVisor runtime)', () => {
    const spec = buildHardenedContainerSpec({
      instanceId: 'inst_ssrf_01',
      labId: 'ch07-ssrf-internal',
      image: 'try2at/lab-shop:1.2.0',
      labSecret: 'scoped-secret',
      memoryMb: 512,
      cpus: 1.0,
      pidsLimit: 100,
      runtime: 'gvisor',
      sidecars: [
        {
          name: 'internal-meta',
          image: 'try2at/ssrf-mock:1.0.0',
          port: 8081,
        },
      ],
    });

    assert.equal(spec.readOnlyRootfs, true);
    assert.deepEqual(spec.capDrop, ['ALL']);
    assert.deepEqual(spec.capAdd, []);
    assert.equal(spec.noNewPrivileges, true);
    assert.equal(spec.user, '1000:1000');
    assert.equal(spec.runtime, 'gvisor');
    assert.equal(spec.network.internal, true);
    assert.equal(spec.network.icc, false);
    assert.ok(spec.network.blockedCidrs.includes('169.254.169.254/32'));
    assert.ok(spec.network.blockedPorts.includes(5432));
    assert.ok(spec.network.blockedPorts.includes(4010));
    assert.equal(spec.sidecars.length, 1);
    assert.equal(spec.sidecars[0].readOnlyRootfs, true);

    const audit = auditContainerSpec(spec);
    assert.equal(audit.ok, true, JSON.stringify(audit.violations));

    // Weakening ANY single hardening control must make the auditor fail
    const weakSpecs = [
      { ...spec, readOnlyRootfs: false },
      { ...spec, noNewPrivileges: false },
      { ...spec, capDrop: [] },
      { ...spec, user: 'root' },
      { ...spec, seccompProfile: 'unconfined' },
      { ...spec, network: { ...spec.network, internal: false } },
      { ...spec, network: { ...spec.network, icc: true } },
    ];
    for (const weak of weakSpecs) {
      assert.equal(auditContainerSpec(weak).ok, false);
    }
  });

  it('ISO-001..ISO-006 / ISO-017: statically audits EVERY Dockerfile in the repository', () => {
    const dockerfiles = [
      'deploy/Dockerfile',
      'apps/lab-shop/Dockerfile',
      'apps/hr-portal/Dockerfile',
      'apps/bot/Dockerfile',
      'deploy/isolation/Dockerfile.probe',
    ];
    for (const rel of dockerfiles) {
      const full = join(REPO_ROOT, rel);
      assert.ok(existsSync(full), `Expected Dockerfile at ${rel}`);
      const content = readFileSync(full, 'utf8');
      const result = auditDockerfileContent(content, rel);
      assert.equal(
        result.ok,
        true,
        `Dockerfile ${rel} failed isolation audit: ${JSON.stringify(result.violations)}`,
      );
    }

    // Verify auditor catches floating tag, root user, baked secret, and docker.sock
    const badDockerfile = `
FROM node:latest
ENV MASTER_SECRET=supersecret
VOLUME /var/run/docker.sock
USER root
`;
    const badRes = auditDockerfileContent(badDockerfile, 'bad.Dockerfile');
    assert.equal(badRes.ok, false);
    const codes = new Set(badRes.violations.map((v) => v.code));
    assert.ok(codes.has('FLOATING_BASE_IMAGE'));
    assert.ok(codes.has('FINAL_STAGE_ROOT_USER'));
    assert.ok(codes.has('BAKED_SECRET_IN_DOCKERFILE'));
    assert.ok(codes.has('DOCKER_SOCKET_IN_DOCKERFILE'));
  });

  it('ISO-017 / ISO-019 / ISO-020..ISO-027: audits deploy/isolation/* Compose, Seccomp, Caddyfile & nftables', () => {
    // 1. Compose files
    for (const rel of [
      'deploy/docker-compose.yml',
      'deploy/isolation/docker-compose.isolated.yml',
    ]) {
      const full = join(REPO_ROOT, rel);
      assert.ok(existsSync(full), `Missing ${rel}`);
      const content = readFileSync(full, 'utf8');
      const res = auditComposeContent(content, rel);
      assert.equal(res.ok, true, `${rel} failed audit: ${JSON.stringify(res.violations)}`);
      assert.ok(content.includes('internal: true'), `${rel} must define an internal lab network`);
      assert.ok(
        content.includes('enable_icc'),
        `${rel} must disable inter-container communication on lab network`,
      );
    }

    // 2. Seccomp profile JSON (`ISO-019`)
    const seccompPath = join(REPO_ROOT, 'deploy/isolation/seccomp-lab.json');
    assert.ok(existsSync(seccompPath));
    const seccomp = JSON.parse(readFileSync(seccompPath, 'utf8')) as {
      defaultAction: string;
      syscalls: Array<{ names: string[]; action: string }>;
    };
    assert.equal(seccomp.defaultAction, 'SCMP_ACT_ERRNO');
    const denyRule = seccomp.syscalls.find((s) => s.action === 'SCMP_ACT_ERRNO');
    assert.ok(denyRule, 'Seccomp profile must have explicit SCMP_ACT_ERRNO deny block');
    for (const dangerous of [
      'ptrace',
      'mount',
      'unshare',
      'setns',
      'bpf',
      'init_module',
      'reboot',
    ]) {
      assert.ok(denyRule.names.includes(dangerous), `Seccomp must explicitly block ${dangerous}`);
    }

    // 3. Caddyfile wildcard TLS & origin isolation (`ORC-038..ORC-042`, Invariant 9)
    const caddyPath = join(REPO_ROOT, 'deploy/isolation/Caddyfile.labs');
    assert.ok(existsSync(caddyPath));
    const caddy = readFileSync(caddyPath, 'utf8');
    assert.ok(caddy.includes('*.labs.example.com'));
    assert.ok(caddy.includes('Cross-Origin-Opener-Policy "same-origin"'));
    assert.ok(caddy.includes('Cross-Origin-Resource-Policy "same-origin"'));
    assert.ok(caddy.includes('instance-expired.html'));
    assert.ok(caddy.includes('admin 127.0.0.1:2019'));

    // 4. Host-level nftables egress rules (`ISO-021..ISO-028`)
    const nftPath = join(REPO_ROOT, 'deploy/isolation/nftables-lab-egress.conf');
    assert.ok(existsSync(nftPath));
    const nft = readFileSync(nftPath, 'utf8');
    assert.ok(nft.includes('169.254.169.254/32'));
    assert.ok(nft.includes('5432'));
    assert.ok(nft.includes('4010'));
    assert.ok(nft.includes('udp dport 53'));

    // Generated rules with narrow allowlist (`ISO-028`)
    const generated = generateHostEgressFirewallRules({
      labSubnetCidr: '172.30.10.0/24',
      egressAllowlist: ['203.0.113.10/32'],
    });
    assert.ok(generated.includes('ip daddr 203.0.113.10/32 accept'));
    assert.ok(generated.includes('ip daddr 169.254.169.254/32 counter drop'));
  });

  it('ISO-053..ISO-056: evaluates container compromise telemetry accurately without false alarms', () => {
    const cleanAlerts = evaluateContainerTelemetry({
      instanceId: 'inst_clean',
      labId: 'ch01-orders-idor',
      uid: 'u1',
      unexpectedProcesses: [],
      egressBlockedPerMin: 2,
      cpuUtilizationPct: 25,
      cpuSustainedSec: 10,
      memoryUtilizationPct: 40,
      activePids: 14,
      pidsLimit: 100,
      rootfsWriteDeniedCount: 0,
    });
    assert.equal(cleanAlerts.length, 0);

    const compromisedAlerts = evaluateContainerTelemetry({
      instanceId: 'inst_compromised',
      labId: 'ch07-ssrf',
      uid: 'u_bad',
      unexpectedProcesses: ['/tmp/xmrig', 'nc'],
      egressBlockedPerMin: 85,
      cpuUtilizationPct: 99,
      cpuSustainedSec: 90,
      memoryUtilizationPct: 94,
      activePids: 92,
      pidsLimit: 100,
      rootfsWriteDeniedCount: 5,
    });
    assert.ok(
      compromisedAlerts.some(
        (a) => a.signal === 'unexpected_process' && a.recommendedAction === 'kill_instance',
      ),
    );
    assert.ok(
      compromisedAlerts.some(
        (a) => a.signal === 'egress_blocked_burst' && a.severity === 'critical',
      ),
    );
    assert.ok(
      compromisedAlerts.some((a) => a.signal === 'cpu_sustained_cap' && a.severity === 'critical'),
    );
    assert.ok(
      compromisedAlerts.some(
        (a) => a.signal === 'rootfs_write_attempt' && a.severity === 'critical',
      ),
    );
  });
});
