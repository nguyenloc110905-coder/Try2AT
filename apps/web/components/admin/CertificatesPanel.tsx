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
          title="Chưa có chứng chỉ"
          description="Chứng chỉ hiện ở đây khi học viên hoàn thành lộ trình hoặc bài thi."
        />
      ) : (
        <CertificateTable certificates={data.certificates} busy={busy} run={run} />
      )}
      {pathId && (
        <section className="panel" aria-labelledby="ce-issue">
          <h2 id="ce-issue" className="h-panel">
            Cấp chứng chỉ lộ trình
          </h2>
          <p className="muted small">
            Cấp được cả khi chưa học xong lộ trình. Nhật ký sẽ ghi số lab đã giải.
          </p>
          <div className="stack">
            <Select
              id="ce-path"
              label="Lộ trình"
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
                    'Đã cấp chứng chỉ.',
                  )
                }
              >
                Cấp chứng chỉ
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
