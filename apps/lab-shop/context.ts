import type express from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import type { ThemeTokens } from './themes/tokens.ts';
import type { Db, Tenants } from './tenant.ts';

export type Sess = {
  tenant: string;
  actor?: number;
  mfaPending?: number;
  checkoutStep?: number;
  oauthState?: string;
};

export interface LabReq extends express.Request {
  s: Sess;
  db: Db;
}

export interface LabContext {
  spec: LabSpec;
  secret: string;
  basePath: string;
  cookieName: string;
  theme: ThemeTokens;
  tenants: Tenants;
  topicLabel: string;
  extraNav: { href: string; label: string; key: string }[];
  getSess: (req: express.Request) => Sess | null;
  setSess: (res: express.Response, s: Sess) => void;
  clearSess: (res: express.Response) => void;
  needTenant: express.RequestHandler;
  needActor: express.RequestHandler;
  loadActor: (
    db: Db,
    actorId?: number,
  ) => {
    id: number;
    username: string;
    display: string;
    role: string;
    email: string;
    balance: number;
    api_key: string;
  } | null;
}

export function flagBannerHtml(flag: string, reason: string): string {
  return `<div class="alert alert-ok"><strong>Lab objective achieved!</strong> ${reason}<div style="margin-top:0.5rem"><span class="badge-flag">${flag}</span></div></div>`;
}
