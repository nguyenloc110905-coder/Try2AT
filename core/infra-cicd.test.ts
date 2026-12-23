import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { build } from 'esbuild';
import { parse as parseYaml } from 'yaml';
import { assertSafeEnvironment, loadConfig } from '../apps/portal/config.ts';
import { runPreflightChecks } from '../deploy/scripts/preflight-check.ts';

const ROOT = resolve(import.meta.dirname, '..');

function readRoot(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

interface WorkflowStep {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
}

interface WorkflowJob {
  'runs-on'?: string;
  'timeout-minutes'?: number;
  environment?: string | { name?: string };
  if?: string;
  needs?: string | string[];
  steps?: WorkflowStep[];
}

interface WorkflowDoc {
  name?: string;
  on?: Record<string, unknown>;
  permissions?: Record<string, string>;
  jobs?: Record<string, WorkflowJob>;
}

describe('CID-001..CID-045: GitHub Actions CI/CD Workflows Validation', () => {
  const workflowDir = join(ROOT, '.github', 'workflows');
  const expectedWorkflows = [
    'ci.yml',
    'deploy-staging.yml',
    'deploy-production.yml',
    'nightly-verify.yml',
    'verify.yml',
    'security-audit.yml',
  ];

  it('all expected workflow files exist, parse as valid YAML, set minimal permissions, and pin Node 24', () => {
    const files = readdirSync(workflowDir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
    for (const expected of expectedWorkflows) {
      assert.ok(files.includes(expected), `Missing workflow: ${expected}`);
    }

    const secretPatterns = [
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
      /AIza[0-9A-Za-z_-]{35}/,
      /ghp_[0-9A-Za-z]{36}/,
      /FLAG\{[0-9a-fA-F]{8,64}\}/,
    ];

    for (const file of files) {
      const raw = readFileSync(join(workflowDir, file), 'utf8');
      for (const re of secretPatterns) {
        assert.ok(!re.test(raw), `Hardcoded secret/flag pattern detected in ${file}`);
      }
      assert.ok(!/docker\.sock/i.test(raw), `Forbidden docker.sock reference in ${file}`);

      const doc = parseYaml(raw) as WorkflowDoc;
      assert.ok(doc && typeof doc === 'object', `${file} must parse to an object`);
      assert.ok(
        doc.permissions && typeof doc.permissions === 'object',
        `${file} must declare explicit permissions`,
      );
      assert.equal(
        doc.permissions.contents,
        'read',
        `${file} must restrict contents permission to read`,
      );
      assert.ok(
        doc.jobs && Object.keys(doc.jobs).length > 0,
        `${file} must declare at least one job`,
      );

      const setupNodeSteps: WorkflowStep[] = [];
      for (const [jobName, job] of Object.entries(doc.jobs)) {
        assert.ok(
          typeof job['timeout-minutes'] === 'number' && job['timeout-minutes'] <= 60,
          `${file}:${jobName} must set a bounded timeout-minutes`,
        );
        for (const step of job.steps ?? []) {
          if (step.uses?.startsWith('actions/setup-node@')) {
            setupNodeSteps.push(step);
          }
        }
      }

      assert.ok(setupNodeSteps.length > 0, `${file} must use actions/setup-node`);
      for (const step of setupNodeSteps) {
        assert.equal(
          String(step.with?.['node-version']),
          '24',
          `${file} must pin Node 24 in actions/setup-node`,
        );
      }
    }
  });

  it('ci.yml runs all required PR quality, security, verification, and build gates with npm cache', () => {
    const raw = readRoot('.github/workflows/ci.yml');
    const doc = parseYaml(raw) as WorkflowDoc;
    const allRuns = Object.values(doc.jobs ?? {})
      .flatMap((j) => j.steps ?? [])
      .map((s) => s.run ?? '')
      .join('\n');

    for (const requiredCmd of [
      'npm run typecheck',
      'npm run lint',
      'npm run format:check',
      'npm test',
      'npm run check:flags',
      'npm run preflight',
      'cli/lab.ts validate --all',
      'npm run verify -- --json --report verify-report.json',
      'npm run web:build',
      'npm run e2e',
      'npm run test:firestore',
    ]) {
      assert.ok(
        allRuns.includes(requiredCmd),
        `ci.yml missing required gate command: ${requiredCmd}`,
      );
    }

    assert.match(raw, /cache:\s*['"]?npm['"]?/, 'ci.yml must enable npm dependency cache');
    assert.match(raw, /actions\/upload-artifact@v4/, 'ci.yml must upload verifier report artifact');
  });

  it('deploy-staging.yml gates deploy behind verification and isolates fork PRs from secrets', () => {
    const raw = readRoot('.github/workflows/deploy-staging.yml');
    const doc = parseYaml(raw) as WorkflowDoc;

    assert.ok(
      doc.jobs?.['verify-before-deploy'],
      'deploy-staging.yml missing verify-before-deploy job',
    );
    assert.ok(doc.jobs?.['deploy-staging'], 'deploy-staging.yml missing deploy-staging job');
    assert.ok(doc.jobs?.['pr-preview'], 'deploy-staging.yml missing pr-preview job');
    assert.ok(
      doc.jobs?.['pr-preview-cleanup'],
      'deploy-staging.yml missing pr-preview-cleanup job',
    );

    // Fork PR protection (CID-041 / CID-042)
    assert.match(
      raw,
      /github\.event\.pull_request\.head\.repo\.full_name\s*==\s*github\.repository/,
      'deploy-staging.yml must guard PR jobs against external forks',
    );
    assert.match(raw, /--project staging/, 'deploy-staging.yml must deploy to staging alias');
    assert.match(raw, /firestore:rules,firestore:indexes,storage,functions,hosting/);
  });

  it('deploy-production.yml enforces release gate, production environment approval, healthz smoke check, and rollback guidance', () => {
    const raw = readRoot('.github/workflows/deploy-production.yml');
    const doc = parseYaml(raw) as WorkflowDoc;

    assert.ok(
      doc.jobs?.['verify-release-gate'],
      'deploy-production.yml missing verify-release-gate',
    );
    const deployJob = doc.jobs?.['deploy-production'];
    assert.ok(deployJob, 'deploy-production.yml missing deploy-production job');

    const envName =
      typeof deployJob.environment === 'string'
        ? deployJob.environment
        : deployJob.environment?.name;
    assert.equal(
      envName,
      'production',
      'deploy-production job must require environment: production',
    );
    assert.match(raw, /--project prod/, 'deploy-production.yml must target prod alias');
    assert.match(
      raw,
      /\/api\/healthz/,
      'deploy-production.yml must run post-deploy /api/healthz smoke check',
    );
    assert.match(
      raw,
      /hosting:rollback/,
      'deploy-production.yml must provide rollback instructions on failure',
    );
  });

  it('every package installed with `npm --prefix <dir> ci` has a lockfile matching its package.json', () => {
    const dirs = new Set<string>();
    for (const file of readdirSync(workflowDir)) {
      const raw = readFileSync(join(workflowDir, file), 'utf8');
      for (const m of raw.matchAll(/npm --prefix (\S+) ci\b/g)) dirs.add(m[1]!);
    }
    assert.ok(dirs.has('functions'));
    for (const dir of dirs) {
      assert.ok(
        existsSync(join(ROOT, dir, 'package-lock.json')),
        `Missing ${dir}/package-lock.json`,
      );
      const pkg = JSON.parse(readRoot(`${dir}/package.json`));
      const locked = JSON.parse(readRoot(`${dir}/package-lock.json`)).packages[''];
      assert.deepEqual(locked.dependencies, pkg.dependencies, `${dir}: lockfile is out of date`);
      assert.deepEqual(
        locked.devDependencies,
        pkg.devDependencies,
        `${dir}: lockfile is out of date`,
      );
    }
  });

  it('functions/package.json declares every package its bundle leaves external', async () => {
    const { metafile } = await build({
      entryPoints: [join(ROOT, 'functions/src/index.ts')],
      tsconfig: join(ROOT, 'functions/tsconfig.json'),
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      outfile: join(ROOT, 'functions/lib/index.mjs'),
      write: false,
      metafile: true,
      logLevel: 'silent',
    });
    const used = new Set<string>();
    for (const input of Object.values(metafile.inputs)) {
      for (const { path, external } of input.imports) {
        if (!external || isBuiltin(path)) continue;
        used.add(path.split('/', path.startsWith('@') ? 2 : 1).join('/'));
      }
    }
    const declared = Object.keys(JSON.parse(readRoot('functions/package.json')).dependencies);
    assert.deepEqual(
      [...used].filter((name) => !declared.includes(name)),
      [],
    );
  });

  it('nightly-verify.yml schedules nightly verification, audits dependencies, and publishes health artifact', () => {
    const raw = readRoot('.github/workflows/nightly-verify.yml');
    const doc = parseYaml(raw) as WorkflowDoc;

    assert.ok(doc.on && 'schedule' in doc.on, 'nightly-verify.yml must define a cron schedule');
    assert.match(raw, /npm run verify -- --json --report verify-report\.json/);
    assert.match(raw, /npm audit --audit-level=high/);
    assert.match(raw, /actions\/upload-artifact@v4/);
  });
});

describe('INF-001..INF-070: Production Infrastructure-as-Code & Preflight Validation', () => {
  it('.firebaserc defines isolated default, dev, staging, and prod project aliases', () => {
    const rc = JSON.parse(readRoot('.firebaserc')) as { projects: Record<string, string> };
    assert.equal(rc.projects.default, 'demo-try2at');
    assert.ok(rc.projects.dev, 'missing dev alias');
    assert.ok(rc.projects.staging, 'missing staging alias');
    assert.ok(rc.projects.prod, 'missing prod alias');
    assert.notEqual(rc.projects.staging, rc.projects.prod);
    assert.notEqual(rc.projects.dev, rc.projects.prod);
  });

  it('deploy/Caddyfile.production enforces separate origins, DNS-01 wildcard TLS, security headers, and loopback admin API', () => {
    const caddy = readRoot('deploy/Caddyfile.production');
    assert.match(caddy, /admin\s+127\.0\.0\.1:2019/);
    assert.match(caddy, /PORTAL_DOMAIN:academy\.try2at\.dev/);
    assert.match(caddy, /\*\.\{\$LABS_DOMAIN:labs\.try2at-sandbox\.dev\}/);
    assert.match(caddy, /dns\s+\{\$DNS_PROVIDER:cloudflare\}\s+\{env\.DNS_API_TOKEN\}/);
    assert.match(caddy, /Strict-Transport-Security/);
    assert.match(caddy, /Cross-Origin-Opener-Policy\s+"same-origin"/);
    assert.match(caddy, /Cross-Origin-Resource-Policy\s+"same-origin"/);
    assert.match(caddy, /max_size\s+2MB/);
    assert.match(caddy, /instance-expired\.html/);
  });

  it('deploy/docker-compose.prod.yml enforces isolation, healthchecks, restart policies, log caps, and zero docker.sock', () => {
    const raw = readRoot('deploy/docker-compose.prod.yml');
    const codeOnly = raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('#'))
      .join('\n');
    assert.ok(
      !/docker\.sock/i.test(codeOnly),
      'docker-compose.prod.yml must never mount docker.sock',
    );

    const doc = parseYaml(raw) as {
      services: Record<
        string,
        {
          restart?: string;
          healthcheck?: { test?: unknown };
          logging?: { driver?: string; options?: Record<string, string> };
          networks?: string[];
          environment?: Record<string, string>;
          read_only?: boolean;
          cap_drop?: string[];
        }
      >;
      networks: Record<string, { internal?: boolean; driver_opts?: Record<string, string> }>;
    };

    for (const svcName of ['portal', 'orchestrator', 'lab-hub', 'caddy']) {
      const svc = doc.services[svcName];
      assert.ok(svc, `Missing service ${svcName}`);
      assert.equal(svc.restart, 'unless-stopped', `${svcName} must set restart: unless-stopped`);
      assert.ok(svc.healthcheck?.test, `${svcName} must define a healthcheck`);
      assert.equal(
        svc.logging?.driver,
        'json-file',
        `${svcName} must configure json-file log driver`,
      );
      assert.ok(svc.logging?.options?.['max-size'], `${svcName} must cap log max-size`);
      assert.ok(svc.cap_drop?.includes('ALL'), `${svcName} must drop ALL Linux capabilities`);
    }

    assert.equal(doc.networks['control-plane'].internal, true);
    assert.equal(doc.networks['lab-isolated'].internal, true);
    assert.equal(
      doc.networks['lab-isolated'].driver_opts?.['com.docker.network.bridge.enable_icc'],
      'false',
    );
    assert.deepEqual(doc.services['lab-hub'].networks, ['lab-isolated']);
    assert.equal(doc.services['lab-hub'].read_only, true);
    assert.ok(!('MASTER_SECRET' in (doc.services['lab-hub'].environment ?? {})));
    assert.ok(!('INTERNAL_API_KEY' in (doc.services['lab-hub'].environment ?? {})));
  });

  it('deploy/systemd/try2at-orchestrator.service runs non-root with systemd sandboxing', () => {
    const unit = readRoot('deploy/systemd/try2at-orchestrator.service');
    assert.match(unit, /^User=try2at$/m);
    assert.match(unit, /^Group=try2at$/m);
    assert.match(unit, /^NoNewPrivileges=true$/m);
    assert.match(unit, /^ProtectSystem=strict$/m);
    assert.match(unit, /^Restart=on-failure$/m);
  });

  it('Cloud Run manifests parse cleanly, enforce non-root read-only containers, and isolate lab-hub secrets', () => {
    interface KnativeService {
      apiVersion: string;
      kind: string;
      spec: {
        template: {
          metadata?: {
            annotations?: Record<string, string>;
          };
          spec: {
            containers: Array<{
              securityContext?: {
                runAsNonRoot?: boolean;
                readOnlyRootFilesystem?: boolean;
                allowPrivilegeEscalation?: boolean;
              };
              env?: Array<{
                name: string;
                value?: string;
                valueFrom?: { secretKeyRef?: { name: string } };
              }>;
              startupProbe?: { httpGet?: { path?: string } };
              livenessProbe?: { httpGet?: { path?: string } };
            }>;
          };
        };
      };
    }

    const portal = parseYaml(readRoot('deploy/cloud-run/service-portal.yaml')) as KnativeService;
    assert.equal(portal.apiVersion, 'serving.knative.dev/v1');
    assert.equal(portal.kind, 'Service');
    const portalC = portal.spec.template.spec.containers[0];
    assert.equal(portalC.securityContext?.runAsNonRoot, true);
    assert.equal(portalC.securityContext?.readOnlyRootFilesystem, true);
    assert.equal(portalC.securityContext?.allowPrivilegeEscalation, false);
    assert.equal(portalC.livenessProbe?.httpGet?.path, '/api/healthz');
    assert.ok(
      portalC.env?.some(
        (e) => e.name === 'MASTER_SECRET' && e.valueFrom?.secretKeyRef?.name === 'MASTER_SECRET',
      ),
      'portal Cloud Run manifest must inject MASTER_SECRET from Secret Manager',
    );

    const labHub = parseYaml(readRoot('deploy/cloud-run/service-lab-hub.yaml')) as KnativeService;
    assert.equal(labHub.apiVersion, 'serving.knative.dev/v1');
    assert.equal(labHub.kind, 'Service');
    assert.equal(
      labHub.spec.template.metadata?.annotations?.['run.googleapis.com/sessionAffinity'],
      'true',
      'lab-hub Cloud Run manifest must enable sessionAffinity for multi-instance :memory: state',
    );
    const labC = labHub.spec.template.spec.containers[0];
    assert.equal(labC.securityContext?.runAsNonRoot, true);
    assert.equal(labC.securityContext?.readOnlyRootFilesystem, true);
    assert.equal(labC.livenessProbe?.httpGet?.path, '/healthz');
    const labEnvNames = new Set((labC.env ?? []).map((e) => e.name));
    assert.ok(labEnvNames.has('LAB_SECRETS_JSON'));
    assert.ok(!labEnvNames.has('MASTER_SECRET'), 'lab-hub must NEVER receive MASTER_SECRET');
    assert.ok(!labEnvNames.has('INTERNAL_API_KEY'), 'lab-hub must NEVER receive INTERNAL_API_KEY');
  });

  it('deploy/gateway Caddyfile, Envoy config, and README enforce sticky wildcard affinity, TLS headers, and XFF sanitization', () => {
    const caddy = readRoot('deploy/gateway/Caddyfile');
    assert.match(caddy, /academy\.try2at\.com/);
    assert.match(caddy, /\*\.\{\$LABS_DOMAIN:labs-try2at\.net\}/);
    assert.match(caddy, /X-Try2AT-Tenant/);
    assert.match(caddy, /lb_policy\s+cookie\s+lb_affinity/);
    assert.match(caddy, /X-Try2AT-Instance-Slug/);
    assert.match(caddy, /header_up\s+-X-Forwarded-For/);
    assert.match(caddy, /header_up\s+X-Forwarded-For\s+\{remote_host\}/);
    assert.match(caddy, /Strict-Transport-Security/);
    assert.match(caddy, /Cross-Origin-Resource-Policy\s+"same-origin"/);
    assert.match(caddy, /health_uri\s+\/healthz/);

    const envoyRaw = readRoot('deploy/gateway/envoy.yaml');
    const envoy = parseYaml(envoyRaw) as {
      admin?: { address?: { socket_address?: { address?: string } } };
      static_resources?: {
        listeners?: Array<{
          filter_chains?: Array<{
            filters?: Array<{
              typed_config?: {
                use_remote_address?: boolean;
                xff_num_trusted_hops?: number;
                route_config?: {
                  virtual_hosts?: Array<{
                    name?: string;
                    domains?: string[];
                    response_headers_to_add?: Array<{ header?: { key?: string } }>;
                    routes?: Array<{
                      route?: {
                        cluster?: string;
                        hash_policy?: Array<{
                          header?: { header_name?: string };
                          cookie?: { name?: string };
                        }>;
                      };
                    }>;
                  }>;
                };
              };
            }>;
          }>;
        }>;
        clusters?: Array<{
          name?: string;
          lb_policy?: string;
          health_checks?: Array<{ http_health_check?: { path?: string } }>;
        }>;
      };
    };

    assert.equal(envoy.admin?.address?.socket_address?.address, '127.0.0.1');
    const hcm =
      envoy.static_resources?.listeners?.[0]?.filter_chains?.[0]?.filters?.[0]?.typed_config;
    assert.ok(hcm, 'Envoy HTTP connection manager must be configured');
    assert.equal(
      hcm.use_remote_address,
      true,
      'Envoy must enable use_remote_address for XFF sanitization',
    );
    assert.equal(hcm.xff_num_trusted_hops, 0, 'Envoy must trust 0 upstream XFF hops at edge');

    const vhosts = hcm.route_config?.virtual_hosts ?? [];
    const portalVhost = vhosts.find((v) => v.domains?.includes('academy.try2at.com'));
    const labsVhost = vhosts.find((v) => v.domains?.includes('*.labs-try2at.net'));
    assert.ok(portalVhost, 'Envoy must route academy.try2at.com');
    assert.ok(labsVhost, 'Envoy must route *.labs-try2at.net');

    const labHeaderKeys = new Set(
      (labsVhost.response_headers_to_add ?? []).map((h) => h.header?.key),
    );
    assert.ok(labHeaderKeys.has('Strict-Transport-Security'));
    assert.ok(labHeaderKeys.has('Cross-Origin-Opener-Policy'));
    assert.ok(labHeaderKeys.has('Cross-Origin-Resource-Policy'));

    const labHubRoute = labsVhost.routes?.find((r) => r.route?.cluster === 'lab_hub_pool');
    assert.ok(labHubRoute, 'Envoy must route wildcard lab traffic to lab_hub_pool');
    const hashPolicies = labHubRoute.route?.hash_policy ?? [];
    assert.ok(
      hashPolicies.some((p) => p.header?.header_name === 'X-Try2AT-Tenant'),
      'lab_hub_pool route must hash on X-Try2AT-Tenant header',
    );
    assert.ok(
      hashPolicies.some((p) => p.cookie?.name === 'lb_affinity'),
      'lab_hub_pool route must hash on lb_affinity cookie',
    );
    assert.ok(
      hashPolicies.some((p) => p.header?.header_name === ':authority'),
      'lab_hub_pool route must fall back to :authority (<instance-slug>) hash',
    );

    const clusters = envoy.static_resources?.clusters ?? [];
    const labHubCluster = clusters.find((c) => c.name === 'lab_hub_pool');
    const classBCluster = clusters.find((c) => c.name === 'class_b_pool');
    const portalCluster = clusters.find((c) => c.name === 'portal_cluster');
    assert.equal(labHubCluster?.lb_policy, 'RING_HASH');
    assert.equal(classBCluster?.lb_policy, 'RING_HASH');
    assert.equal(labHubCluster?.health_checks?.[0]?.http_health_check?.path, '/healthz');
    assert.equal(portalCluster?.health_checks?.[0]?.http_health_check?.path, '/api/healthz');

    const gatewayReadme = readRoot('deploy/gateway/README.md');
    assert.match(gatewayReadme, /academy\.try2at\.com/);
    assert.match(gatewayReadme, /\*\.labs-try2at\.net/);
    assert.match(gatewayReadme, /lb_affinity/);
    assert.match(gatewayReadme, /X-Try2AT-Tenant/);
  });

  it('deploy/scripts/preflight-check.ts passes on repo and enforces strict-env & INF-010 dev-to-prod guard', () => {
    const repoReport = runPreflightChecks({ rootDir: ROOT, env: {}, strictEnv: false });
    assert.equal(
      repoReport.ok,
      true,
      `Preflight failed: ${repoReport.checks
        .filter((c) => !c.ok)
        .map((c) => `${c.id}: ${c.message}`)
        .join('; ')}`,
    );

    // INF-010: non-prod pointing to *-prod Firebase project must fail
    const devToProd = runPreflightChecks({
      rootDir: ROOT,
      env: { NODE_ENV: 'development', FIREBASE_PROJECT_ID: 'try2at-prod' },
      strictEnv: false,
    });
    assert.equal(devToProd.ok, false);
    assert.equal(devToProd.checks.find((c) => c.id === 'env.dev-prod-guard')?.ok, false);

    // Strict prod check fails on placeholder secret & non-HTTPS origin
    const weakProd = runPreflightChecks({
      rootDir: ROOT,
      env: {
        NODE_ENV: 'production',
        MASTER_SECRET: 'change-me-to-64-hex-chars-0000000000000000000000000000000000000000',
        FIREBASE_PROJECT_ID: 'try2at-prod',
        WEB_ORIGIN: 'http://academy.try2at.dev',
        TRUST_PROXY: '0',
        CODE_LOGIN: '1',
      },
      strictEnv: true,
    });
    assert.equal(weakProd.ok, false);
    assert.equal(weakProd.checks.find((c) => c.id === 'env.production-required')?.ok, false);

    // Strict prod check passes with strong valid production env
    const validProd = runPreflightChecks({
      rootDir: ROOT,
      env: {
        NODE_ENV: 'production',
        MASTER_SECRET: '9f8e7d6c5b4a39281716151413121110fedcba9876543210abcdef0123456789',
        FIREBASE_PROJECT_ID: 'try2at-prod',
        WEB_ORIGIN: 'https://academy.try2at.dev',
        TRUST_PROXY: '1',
        CODE_LOGIN: '0',
      },
      strictEnv: true,
    });
    assert.equal(validProd.ok, true);
  });

  it('apps/portal/config.ts enforces INF-010 dev-to-prod guard at startup', () => {
    assert.throws(
      () =>
        loadConfig({
          NODE_ENV: 'development',
          FIREBASE_PROJECT_ID: 'try2at-prod',
          MASTER_SECRET: 'a'.repeat(40),
        }),
      /INF-010/,
    );

    // Allowed when emulator is active or NODE_ENV=production
    assert.doesNotThrow(() =>
      assertSafeEnvironment({
        NODE_ENV: 'development',
        FIREBASE_PROJECT_ID: 'try2at-prod',
        FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      }),
    );
    assert.doesNotThrow(() =>
      assertSafeEnvironment({
        NODE_ENV: 'production',
        FIREBASE_PROJECT_ID: 'try2at-prod',
      }),
    );
  });

  it('infrastructure, deployment runbook, and CI/CD docs exist and contain no reviewer/signer lines', () => {
    for (const docPath of [
      'docs/INFRASTRUCTURE.md',
      'docs/runbooks/DEPLOYMENT.md',
      'docs/CICD.md',
    ]) {
      assert.ok(existsSync(join(ROOT, docPath)), `Missing doc: ${docPath}`);
      const content = readRoot(docPath);
      assert.ok(content.length > 500, `${docPath} looks unexpectedly short`);
      assert.ok(
        !/^\s*(Reviewer|Signed-off-by|Approved by):/im.test(content),
        `${docPath} must not contain signer/reviewer lines`,
      );
    }
  });
});
