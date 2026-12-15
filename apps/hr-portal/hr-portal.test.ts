import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HrError,
  HrStore,
  createHrApp,
  issueSsoAssertion,
  renderAttendancePdf,
  verifySsoAssertion,
} from './index.ts';

describe('HRP-008/013/024/027/029/030/031/039: ứng dụng nội bộ HR Portal', () => {
  it('importEmployees, checkIn/checkOut và xuất báo cáo PDF hợp lệ', () => {
    const store = new HrStore();
    assert.deepEqual(
      store.importEmployees([
        { id: 'e1', name: 'Lan', department: 'IT', role: 'hr_admin' },
        { id: 'e2', name: 'Minh', department: 'Ops', role: 'employee' },
      ]),
      { imported: 2 },
    );
    assert.throws(() => store.importEmployees([{ id: '', name: 'Bad' }]), HrError);

    const rec = store.checkIn('e2', 1_000);
    assert.equal(rec.employeeId, 'e2');
    assert.throws(() => store.checkIn('e2', 2_000), HrError);
    const out = store.checkOut('e2', 5_000);
    assert.equal(out.checkOutAt, 5_000);

    const pdf = renderAttendancePdf(store.listAttendance());
    assert.ok(pdf.toString('utf8').startsWith('%PDF-1.4'));
  });

  it('SSO IdP giả lập phát hành và xác minh assertion đúng secret', () => {
    const secret = 'hr-sso-test-secret-0123456789abcd';
    const token = issueSsoAssertion(secret, {
      sub: 'e1',
      email: 'lan@corp.test',
      role: 'hr_admin',
    });
    const claims = verifySsoAssertion(secret, token);
    assert.equal(claims?.sub, 'e1');
    assert.equal(claims?.role, 'hr_admin');
    assert.equal(verifySsoAssertion('wrong-secret', token), null);
    assert.ok(createHrApp());
  });
});
