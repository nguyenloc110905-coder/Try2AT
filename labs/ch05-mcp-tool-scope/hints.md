## L0

Model Context Protocol (MCP) tool gateways must enforce server-side authorization on every tool invocation, not merely hide privileged tools from the default assistant UI. Relying on client-side tool lists or prompt instructions leaves internal tools reachable by any authenticated caller.

## L1

Open the **AI Tools** page (`/assistant`) in VoltTech and sign in as `alice`. Observe how the Support Assistant UI highlights customer-facing tools (`lookup_order_status` and `check_warranty`) while querying the live tool registry at `GET /api/mcp/tools`.

## L2

Inspect the JSON manifest returned by `GET /api/mcp/tools`. Compare the `scope` metadata on each registered tool and note whether any tool marked `internal-ops` is advertised alongside customer-scoped tools.

## L3

Review how `POST /api/mcp/invoke` dispatches the `tool` field from the JSON request body. In line with OWASP LLM Top 10 (LLM06:2025 Excessive Agency) and OWASP API Security Top 10 (API5:2023 Broken Function Level Authorization), verify whether invoking `read_compliance_checkpoint` checks that the authenticated session holds the `admin` role.

## L4

VoltTech's `GET /api/mcp/tools` registry exposes the internal diagnostic tool `read_compliance_checkpoint` (`scope: "internal-ops"`), and `POST /api/mcp/invoke` executes it for any signed-in tenant user without verifying `actor.role === 'admin'`. Submitting `{"tool": "read_compliance_checkpoint"}` to `POST /api/mcp/invoke` as `alice` returns the internal compliance verification checkpoint containing your tenant flag. Remediation: filter tool discovery manifests by caller role, enforce a server-side capability allowlist per role inside the MCP invoke dispatcher (returning `403 Forbidden` for unauthorized scopes), and isolate internal-ops MCP servers from customer-facing assistant gateways.
