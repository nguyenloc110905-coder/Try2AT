'use client';
import type { AdminPlan } from '../../lib/admin-control-types';
import Modal from '../Modal';
import Notice from './Notice';
import PlanForm from './PlanForm';
import type { useAdminAction } from './use-admin-action';

/** Change a plan straight from a list. It closes once the change is saved. */
export default function PlanModal({
  target,
  action,
  onClose,
}: {
  target: { name: string; plan: AdminPlan } | null;
  action: ReturnType<typeof useAdminAction>;
  onClose: () => void;
}) {
  return (
    <Modal
      open={Boolean(target)}
      title={`Đổi gói của ${target?.name ?? ''}`}
      onClose={() => !action.busy && onClose()}
    >
      {action.notice?.tone === 'err' && <Notice notice={action.notice} />}
      {target && (
        <PlanForm
          plan={target.plan}
          busy={action.busy}
          run={async (change, done) => {
            const saved = await action.run(change, done);
            if (saved) onClose();
            return saved;
          }}
        />
      )}
    </Modal>
  );
}
