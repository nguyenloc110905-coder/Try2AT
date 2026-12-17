/**
 * HRP-001 / HRP-037 / HRP-038: Standalone Corporate HR Portal server entrypoint.
 */
import { createHrApp, HrStore, seedCorporateHrTenant } from './index.ts';

const port = Number(process.env.PORT || 4200);
const store = new HrStore();
seedCorporateHrTenant(store, 'default');

const app = createHrApp({
  store,
  ssoSecret: process.env.HR_SSO_SECRET,
  sessionSecret: process.env.HR_SESSION_SECRET,
});

app.listen(port, '0.0.0.0', () => {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      service: 'hr-portal',
      event: 'listening',
      port,
    }),
  );
});
