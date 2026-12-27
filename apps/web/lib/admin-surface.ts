/**
 * Which build this is. `local` is the operator's own console (`npm run admin`), `hosted` shows the
 * admin pages next to the learner app during development, `off` hides them (default in production,
 * where the API does not serve them either).
 */
export type AdminSurface = 'off' | 'hosted' | 'local';

const configured = process.env.NEXT_PUBLIC_ADMIN_SURFACE;

export const ADMIN_SURFACE: AdminSurface =
  configured === 'local' || configured === 'hosted' || configured === 'off'
    ? configured
    : process.env.NODE_ENV === 'production'
      ? 'off'
      : 'hosted';

export const IS_LOCAL_ADMIN = ADMIN_SURFACE === 'local';
