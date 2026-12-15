import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

export interface LabSpec {
  id: string; chapter: number; class: 'A' | 'B'; template: string; theme: string;
  mode: 'guided' | 'capstone'; title: string; tags: string[];
  seed: string; flag: 'hmac' | 'container-env'; hints: string;
  verify: { intended: string; negative: string };
  modules: string[];
  /** Tăng khi nghi lộ labSecret của riêng lab này (PLN-003). Mặc định 1. */
  secretVersion: number;
  brief?: string;
  dir: string;
}

export const LABS_DIR = resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));

export function loadLab(id: string): LabSpec {
  const dir = join(LABS_DIR, id);
  const raw = parse(readFileSync(join(dir, 'lab.yaml'), 'utf8'));
  const errs: string[] = [];
  for (const k of ['id', 'chapter', 'class', 'template', 'theme', 'mode', 'title', 'seed', 'flag', 'hints'])
    if (raw[k] === undefined) errs.push(`thiếu ${k}`);
  if (!raw.verify?.intended || !raw.verify?.negative) errs.push('thiếu verify.intended / verify.negative');
  if (raw.id !== id) errs.push(`id (${raw.id}) phải trùng tên thư mục (${id})`);
  if (!['A', 'B'].includes(raw.class)) errs.push('class phải là A hoặc B');
  if (raw.secretVersion !== undefined && (!Number.isInteger(raw.secretVersion) || raw.secretVersion < 1))
    errs.push('secretVersion phải là số nguyên >= 1');
  if (raw.mode === 'capstone' && raw.tags?.length) errs.push('capstone không được có tags');
  if (errs.length) throw new Error(`lab.yaml của ${id} không hợp lệ: ${errs.join('; ')}`);
  for (const f of [raw.seed, raw.hints, raw.verify.intended, raw.verify.negative, ...(raw.brief ? [raw.brief] : [])])
    if (!existsSync(join(dir, f))) errs.push(`không thấy file ${f}`);
  if (errs.length) throw new Error(`lab ${id}: ${errs.join('; ')}`);
  return { tags: [], modules: [], secretVersion: 1, ...raw, dir } as LabSpec;
}

export function listLabIds(): string[] {
  return readdirSync(LABS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(LABS_DIR, d.name, 'lab.yaml')))
    .map((d) => d.name).sort();
}
