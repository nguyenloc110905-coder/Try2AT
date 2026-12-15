import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { LAB_SPEC_VERSION, type LabSpec } from '@try2at/lab-contract';

// Hợp đồng kiểu `lab.yaml` nằm ở @try2at/lab-contract; re-export để các nơi
// đang import LabSpec từ core/spec vẫn chạy.
export { LAB_SPEC_VERSION, type LabSpec } from '@try2at/lab-contract';

export const AVAILABLE_MODULES = ['wallet', 'shop', 'marketplace', 'approvals'] as const;
export type LabModuleName = (typeof AVAILABLE_MODULES)[number];
export const LabModulesSchema = z.array(z.enum(AVAILABLE_MODULES)).default([]);

export const LABS_DIR = resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));

export function loadLab(id: string): LabSpec {
  const dir = join(LABS_DIR, id);
  const raw = parse(readFileSync(join(dir, 'lab.yaml'), 'utf8'));
  const errs: string[] = [];
  for (const k of [
    'id',
    'chapter',
    'class',
    'template',
    'theme',
    'mode',
    'title',
    'seed',
    'flag',
    'hints',
  ])
    if (raw[k] === undefined) errs.push(`thiếu ${k}`);
  if (!raw.verify?.intended || !raw.verify?.negative)
    errs.push('thiếu verify.intended / verify.negative');
  if (
    raw.version !== undefined &&
    (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1)
  )
    errs.push('version phải là số nguyên dương');
  if (raw.id !== id) errs.push(`id (${raw.id}) phải trùng tên thư mục (${id})`);
  if (!['A', 'B'].includes(raw.class)) errs.push('class phải là A hoặc B');
  if (raw.class === 'B' && !raw.resources)
    errs.push('lab class B phải khai báo tài nguyên container (resources)');
  if (raw.mode === 'capstone' && raw.tags?.length) errs.push('capstone không được có tags');
  const modRes = LabModulesSchema.safeParse(raw.modules);
  if (!modRes.success)
    errs.push(`modules không hợp lệ: ${modRes.error.issues.map((i) => i.message).join(', ')}`);
  if (errs.length) throw new Error(`lab.yaml của ${id} không hợp lệ: ${errs.join('; ')}`);
  for (const f of [
    raw.seed,
    raw.hints,
    raw.verify.intended,
    raw.verify.negative,
    ...(raw.brief ? [raw.brief] : []),
  ])
    if (!existsSync(join(dir, f))) errs.push(`không thấy file ${f}`);
  const themesDir = join(import.meta.dirname, '..', 'apps', `lab-${raw.template}`, 'themes');
  if (existsSync(themesDir) && !existsSync(join(themesDir, `${raw.theme}.json`))) {
    errs.push(`không thấy theme ${raw.theme} trong ${themesDir}`);
  }
  if (errs.length) throw new Error(`lab ${id}: ${errs.join('; ')}`);
  const modules = [...new Set(modRes.data)];
  return { version: LAB_SPEC_VERSION, tags: [], ...raw, modules, dir } as LabSpec;
}

export function listLabIds(): string[] {
  return readdirSync(LABS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(LABS_DIR, d.name, 'lab.yaml')))
    .map((d) => d.name)
    .sort();
}
