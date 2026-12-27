'use client';
import { useState } from 'react';
import type { AdminUserControl } from '../../lib/admin-control-types';
import { api } from '../../lib/api';
import Button from '../Button';
import EmptyState from '../EmptyState';
import Select from '../Select';
import CertificateTable from './CertificateTable';
import Notice from './Notice';
import { useAdminAction } from './use-admin-action';

export default function CertificatesPanel({
  data,
  reload,
}: {
  data: AdminUserControl;
  reload: () => unknown;
}) {
  const { busy, notice, run } = useAdminAction(reload);
  const [picked, setPicked] = useState('');
  const pathId = data.issuablePaths.some((p) => p.id === picked)
    ? picked
    : (data.issuablePaths[0]?.id ?? '');

  return (
    <div className="stack">
      <Notice notice={notice} />
      {data.certificates.length === 0 ? (
        <EmptyState
          title="No certificates"
          description="Certificates appear here when a learning path or exam is completed."
        />
      ) : (
        <CertificateTable certificates={data.certificates} busy={busy} run={run} />
      )}
      {pathId && (
        <section className="panel" aria-labelledby="ce-issue">
          <h2 id="ce-issue" className="h-panel">
            Issue a path certificate
          </h2>
          <p className="muted small">
            Works even if the path is not finished. The audit trail records how many labs were
            solved.
          </p>
          <div className="stack">
            <Select
              id="ce-path"
              label="Learning path"
              required
              value={pathId}
              onChange={(e) => setPicked(e.target.value)}
              options={data.issuablePaths.map((p) => ({ value: p.id, label: p.title }))}
            />
            <div>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      api(`/admin/users/${encodeURIComponent(data.profile.id)}/certificates`, {
                        method: 'POST',
                        body: { pathId },
                      }),
                    'Certificate issued.',
                  )
                }
              >
                Issue certificate
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
