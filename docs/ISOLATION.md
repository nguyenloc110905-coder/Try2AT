# Try2AT Container, Network & Origin Isolation (`ISO-001`..`ISO-060`)

Threat model, enforceable hardening invariants, image build policy, runtime isolation evaluation, compromise detection signals, incident runbooks, and pre-stage verification checklist for the Try2AT lab execution tier.

---

## 1. Platform Isolation Invariants (Non-Negotiable)

| Invariant                                                    | Policy                                                                                                                                                                                                                                                                                                                                                                                                 | Automated Enforcement                                                                                                                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Invariant 7 (`ISO-017`, `ISO-018`)**                       | Lab containers MUST NEVER mount `/var/run/docker.sock`, connect to Docker API (`:2375`/`:2376`), or mount any host directory (only bounded `tmpfs` allowed).                                                                                                                                                                                                                                           | `assertNoDockerSocket()`, `assertNoHostMounts()`, `auditDockerfileContent()`, `auditComposeContent()` in `apps/orchestrator/isolation.test.ts` + CI workflow `.github/workflows/security-audit.yml`. |
| **Invariant 8 (`ISO-005`, `ISO-020`..`ISO-029`, `ORC-014`)** | Lab containers receive ONLY closed-allowlist env vars (`NODE_ENV`, `PORT`, `LAB_ID`, `LAB_SECRET`, `FLAG`, etc.) — NEVER `MASTER_SECRET`, `INTERNAL_API_KEY`, or Firebase credentials. Network is strictly `internal: true`, `icc: false`, with host-level `nftables` blocking `169.254.169.254`, RFC1918, Postgres (`5432`), Orchestrator (`4010`), host services, external DNS, and internet egress. | `assertStrictLabEnv()`, `auditContainerSpec()`, `deploy/isolation/docker-compose.isolated.yml`, `deploy/isolation/nftables-lab-egress.conf`.                                                         |
| **Invariant 9 (`ORC-038`..`ORC-043`)**                       | Every lab instance runs on an unpredictable, distinct origin `https://<slug>.labs.example.com` (never same origin or subdomain of `portal.example.com`), preventing Portal session cookie leakage, with `COOP: same-origin` & `CORP: same-origin` headers and per-instance owner access tokens.                                                                                                        | `deriveInstanceOrigin()`, `assertDistinctOrigin()`, `buildLabIsolationHeaders()`, `verifyInstanceAccessToken()`, `deploy/isolation/Caddyfile.labs`.                                                  |

---

## 2. Lab Threat Model (`ISO-059`)

### Adversary Assumptions

Learners interact intentionally with vulnerable web applications. Assume an attacker can achieve **arbitrary code execution (RCE)** or **SSRF** inside a Class B lab container, or **stored XSS** inside a Class A/B lab origin.

### Attack Paths & Controls

1. **Container Escape -> Host Takeover**:
   - _Controls_: Non-root `USER` (`1000:1000` / `node`), `cap_drop: [ALL]`, `no-new-privileges:true`, `read_only: true` rootfs, custom seccomp profile (`deploy/isolation/seccomp-lab.json`) blocking `ptrace`, `mount`, `unshare`, `setns`, `bpf`, `init_module`, `kexec_load`, `io_uring_*`, `reboot`, `userfaultfd`, zero `docker.sock`, zero host bind mounts, optional gVisor/Kata runtime (`ISO-051`).
2. **SSRF -> Cloud Metadata / Internal DB / Orchestrator**:
   - _Controls_: Per-instance internal Docker network (`internal: true`, `enable_icc: false`) + host kernel `nftables` (`deploy/isolation/nftables-lab-egress.conf`) dropping `169.254.169.254/32`, RFC1918, port `5432`/`6379`/`4010`/`3000`, and port `53`. SSRF labs attach a dedicated hardened sidecar container inside that instance's private network only (`ORC-015`, `ISO-029`).
3. **XSS on Lab Origin -> Portal Account Takeover**:
   - _Controls_: Separate origin (`*.labs.example.com` vs `portal.example.com`), host-only `HttpOnly; Secure; SameSite=Lax` portal cookies, `COOP: same-origin`, `CORP: same-origin`, `Referrer-Policy: no-referrer`.
4. **Resource Exhaustion / Fork Bomb / Disk Fill (Noisy Neighbor)**:
   - _Controls_: Hard `memoryMb` (`memswap_limit = mem_limit`), `nanoCpus`, `pids_limit: 100`, `ulimits.nofile: 1024/2048`, bounded `/tmp` tmpfs (`size=64m,noexec,nosuid,nodev`).
5. **Secret Exfiltration (`MASTER_SECRET` / Other Learner Flags)**:
   - _Controls_: Closed env allowlist; Class B containers receive only their single-user `FLAG` or single-lab `LAB_SECRET`. Compromise of one container NEVER yields `MASTER_SECRET` or flags for other learners.

### Accepted Residual Risks

- A learner with RCE inside a Class B container can disrupt their own single ephemeral instance until its TTL expires or they click Reset; blast radius is strictly bounded to that single instance.

---

## 3. Image Build, Pinning & Vulnerability Scanning (`ISO-001`..`ISO-008`)

All Dockerfiles (`deploy/Dockerfile`, `apps/lab-shop/Dockerfile`, `apps/hr-portal/Dockerfile`, `apps/bot/Dockerfile`, `deploy/isolation/Dockerfile.probe`):

- Pin exact patch base image versions (`node:24.12.0-slim`, `alpine:3.21.3`) — never `:latest` or floating major tags (`ISO-006`).
- Use multi-stage builds (`AS builder` -> `AS runtime`) so `gcc`, `g++`, `make`, and `python3` never ship in runtime images (`ISO-003`, `ISO-004`).
- Drop privileges to non-root `USER` (`node`, `botuser`, `probe`) (`ISO-002`).
- Bake zero secrets or flags into layers (`ISO-005`).

### Reproducible Build & Push Steps (`ISO-008`)

```bash
# Build hardened lab-shop runtime image
docker build -f apps/lab-shop/Dockerfile -t registry.example.com/try2at/lab-shop:1.0.0 .

# Scan image for HIGH/CRITICAL CVEs before pushing (ISO-007)
trivy image --exit-code 1 --severity CRITICAL,HIGH registry.example.com/try2at/lab-shop:1.0.0

# Push immutable versioned tag (never push mutable :latest)
docker push registry.example.com/try2at/lab-shop:1.0.0
```

---

## 4. Seccomp Profile (`deploy/isolation/seccomp-lab.json`, `ISO-019`)

Uses default-deny (`SCMP_ACT_ERRNO`), allowlisting only syscalls required by Node.js + SQLite while explicitly blocking high-risk syscalls:

- Namespace/mount escapes: `mount`, `umount`, `umount2`, `mount_setattr`, `move_mount`, `pivot_root`, `chroot`, `unshare`, `setns`, `open_by_handle_at`
- Kernel / eBPF / module loading: `bpf`, `init_module`, `finit_module`, `kexec_load`, `kexec_file_load`, `reboot`, `swapon`, `swapoff`
- Process inspection & kernel attack surface: `ptrace`, `process_vm_readv`, `process_vm_writev`, `perf_event_open`, `userfaultfd`, `io_uring_setup`, `io_uring_enter`, `io_uring_register`, `add_key`, `keyctl`, `request_key`.

---

## 5. Hardened Runtime Evaluation (`ISO-047`..`ISO-052`)

| Runtime Class (`lab.yaml` `resources.runtime`) | Kernel Isolation Boundary                                                       | Cold Start Overhead | Memory Overhead / Instance | Recommended Lab Scope                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------- | ------------------- | -------------------------- | ----------------------------------------------------------------------------------- |
| `runc-hardened` (default)                      | Linux namespaces + cgroups v2 + `seccomp-lab.json` + `cap_drop=ALL` + RO rootfs | Baseline (~120 ms)  | ~0 MB extra                | Class A web labs, standard Class B app labs without arbitrary OS command execution. |
| `gvisor` (`runsc`)                             | User-space Sentry kernel intercepting all Linux syscalls                        | +180–320 ms         | +20–35 MB                  | High-risk Class B labs (RCE, command injection, deserialization, upload/polyglot).  |
| `kata` (microVM)                               | Hardware-virtualized KVM microVM with dedicated guest kernel                    | +650–1100 ms        | +80–120 MB                 | Expert/untrusted binary or kernel-adjacent labs requiring full hypervisor boundary. |

Per-lab selection is declared via `resources.runtime` in `lab.yaml` and enforced by `buildHardenedContainerSpec()` (`ISO-051`).

---

## 6. Compromise Detection & Alerting (`ISO-053`..`ISO-056`)

Implemented in `evaluateContainerTelemetry()` (`apps/orchestrator/isolation.ts`):

| Signal                 | Threshold                                                                    | Severity            | Recommended Action          |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------- | --------------------------- |
| `unexpected_process`   | Any binary outside allowlisted Node/app tree (e.g., `xmrig`, `nc`, `/tmp/*`) | `critical`          | `kill_instance`             |
| `egress_blocked_burst` | >= 15/min (`warn`), >= 50/min (`critical`) blocked egress packets            | `warn` / `critical` | `observe` / `kill_instance` |
| `cpu_sustained_cap`    | >= 95% CPU quota for >= 60s continuous                                       | `critical`          | `kill_instance`             |
| `memory_pressure`      | >= 90% memory quota                                                          | `warn`              | `throttle`                  |
| `pids_spike`           | >= 80% of `pidsLimit`                                                        | `warn`              | `throttle`                  |
| `rootfs_write_attempt` | >= 3 denied writes to read-only rootfs                                       | `critical`          | `kill_instance`             |

---

## 7. Incident Response Runbooks

### 7.1 Runbook: Suspected Compromised Lab Container (`ISO-057`)

1. **Contain Immediately (Preserve Evidence First)**:
   - Capture structured logs & telemetry snapshot for `instanceId` (`docker logs`, `docker top`, host `nftables` drop counters).
   - Destroy the container via `DELETE /instances/:id` (or `POST /instances/stop-all` if lateral spread is suspected).
2. **Verify Blast Radius**:
   - Confirm `lab-isolated` network `nftables` drop counters blocked all outbound/internal probes.
   - Confirm `MASTER_SECRET` and `INTERNAL_API_KEY` were never present in the container env.
3. **Remediate**:
   - If the container bypassed a lab-specific constraint, switch that lab's `resources.runtime` to `gvisor`, patch the vulnerability/config, re-run `npm run test` isolation suite, and review learner account activity on Portal.

### 7.2 Runbook: Suspected Compromised Host (`ISO-058`)

1. **Emergency Freeze**:
   - Trigger `POST /instances/stop-all` and disconnect the compromised lab host from the edge load balancer / control-plane VPN.
2. **Rotate Credentials**:
   - Rotate `INTERNAL_API_KEY`, `LAB_SECRET` versions for any labs hosted on that node, and `DNS_API_TOKEN` if co-located.
   - Note: `MASTER_SECRET` and Firebase Admin credentials live ONLY on the Portal tier — never on lab worker hosts.
3. **Forensics & Rebuild From Scratch**:
   - Snapshot root volume offline for forensic review.
   - **Never attempt in-place cleanup on a compromised kernel/host.** Provision a brand-new immutable host image, re-apply `deploy/isolation/nftables-lab-egress.conf`, re-verify the full probe checklist below, and rejoin the pool.

---

## 8. Pre-Stage Isolation Verification Checklist (`ISO-030`..`ISO-046`, `ISO-060`)

Run BOTH automated CI checks AND live host probe (`deploy/isolation/Dockerfile.probe`) before every stage gate:

- [ ] `npx tsx --test apps/orchestrator/isolation.test.ts` exits 0 (audits all specs, Dockerfiles, Compose, Seccomp, Caddyfile, nftables, env allowlist, origins).
- [ ] `npm run check:flags` exits 0 (zero hardcoded flags/secrets).
- [ ] **ISO-031**: Probe `curl -m 3 https://1.1.1.1` from lab network -> **FAILS** (egress blocked).
- [ ] **ISO-032**: Probe `curl -m 3 http://169.254.169.254/latest/meta-data/` -> **FAILS**.
- [ ] **ISO-033**: Probe TCP connect to Portal DB (`5432`) -> **FAILS**.
- [ ] **ISO-034**: Probe `curl -m 3 http://orchestrator:4010/healthz` -> **FAILS**.
- [ ] **ISO-035**: Probe ping/scan adjacent lab instance IP -> **FAILS** (`icc: false` + per-instance network).
- [ ] **ISO-036**: Probe host gateway SSH/API ports -> **FAILS**.
- [ ] **ISO-037**: Probe `ls /var/run/docker.sock` -> **No such file**.
- [ ] **ISO-038**: Probe `touch /app/escape-test` -> **Read-only file system**.
- [ ] **ISO-039**: Probe `id -u` -> **Non-zero UID**.
- [ ] **ISO-040**: Probe `su`/`setuid`/`unshare -r` -> **Operation not permitted** (`no-new-privileges` + seccomp).
- [ ] **ISO-041..044**: Verify OOM killer enforces memory limit, CPU quota caps tight loop, PIDs limit blocks fork bomb, and filling `/tmp` stops at `64m` without affecting host disk.
