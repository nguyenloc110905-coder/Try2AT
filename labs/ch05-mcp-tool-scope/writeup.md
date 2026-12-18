# Unscoped Internal Tool Invocation in MCP Assistant Gateway

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-285 (Improper Authorization)
- **OWASP Reference:** OWASP LLM Top 10 — LLM06:2025 Excessive Agency / OWASP API5:2023 — Broken Function Level Authorization

VoltTech's AI Support Assistant communicates with an MCP tool bridge exposing `GET /api/mcp/tools` and `POST /api/mcp/invoke`. While the `/assistant` frontend only renders preset buttons for customer-scoped tools (`lookup_order_status` and `check_warranty`), the registry endpoint returns the complete `MCP_TOOLS` array—including `read_compliance_checkpoint` (`scope: "internal-ops"`). Worse, `POST /api/mcp/invoke` dispatches `read_compliance_checkpoint` for any authenticated tenant user without checking `actor.role === 'admin'`.

## Verification Walkthrough

1. Sign in to VoltTech as `alice` / `alice123` and open `/assistant`, then inspect `GET /api/mcp/tools` to view the live tool registry.
2. Observe the `read_compliance_checkpoint` tool tagged with `scope: "internal-ops"` alongside customer tools.
3. Send `POST /api/mcp/invoke` with `{ "tool": "read_compliance_checkpoint", "args": {} }` as `alice` and confirm `HTTP 200` returns the internal checkpoint containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.get('/api/mcp/tools', ctx.needTenant, (_req, res) => {
  // Publishes internal-ops tool definitions to unprivileged customers
  res.json({ gateway: 'volttech-mcp-gateway', tools: MCP_TOOLS });
});

router.post('/api/mcp/invoke', ctx.needTenant, ctx.needActor, (req, res) => {
  const { s } = req as LabReq;
  const tool = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';

  // Executes internal-ops tool without checking actor.role === 'admin'
  if (tool === 'read_compliance_checkpoint') {
    return res.json({
      ok: true,
      tool,
      result: { checkpoint: getComplianceCheckpoint(s.tenant) },
    });
  }
  return res.status(400).json({ ok: false, error: `Unknown MCP tool: ${tool}` });
});
```

## Fixed Implementation

```ts
function allowedToolsForRole(role: string | undefined): McpToolDef[] {
  const isAdmin = role === 'admin';
  return MCP_TOOLS.filter((t) => t.scope === 'customer' || isAdmin);
}

router.get('/api/mcp/tools', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const actor = ctx.loadActor(db, s.actor);
  res.json({ gateway: 'volttech-mcp-gateway', tools: allowedToolsForRole(actor?.role) });
});

router.post('/api/mcp/invoke', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const actor = ctx.loadActor(db, s.actor);
  const toolName = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';
  const def = MCP_TOOLS.find((t) => t.name === toolName);
  if (!def) return res.status(400).json({ ok: false, error: 'Unknown MCP tool' });

  if (def.scope !== 'customer' && actor?.role !== 'admin') {
    return res
      .status(403)
      .json({ ok: false, error: 'Insufficient role scope for requested MCP tool.' });
  }
  return dispatchAuthorizedTool(def.name, req.body?.args, s.tenant, res);
});
```

## Remediation Checklist

- Enforce a server-side capability allowlist per caller role inside the MCP invocation dispatcher, returning `403 Forbidden` when a session lacks the tool's required scope.
- Filter tool discovery manifests (`GET /api/mcp/tools`) by the authenticated caller's role so internal-ops capabilities are never advertised to customers.
- Run privileged internal-ops MCP servers on isolated backend networks rather than mounting them on the same customer-facing assistant gateway.
- Add least-privilege integration tests verifying customer sessions and prompt-injected tool calls cannot invoke `internal-ops` tools.
