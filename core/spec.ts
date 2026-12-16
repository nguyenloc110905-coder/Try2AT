import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

export interface LabSpec {
  id: string; chapter: number; class: 'A' | 'B'; template: string; theme: string;
  mode: 'guided' | 'capstone'; title: string; tags: string[];
  seed: string; flag: 'hmac' | 'container-env'; hints: string;
  verify: { intended: string; negative: string };
  modules: string[];
  brief?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  minutes?: number;
  objectives: string[];
  prerequisites: string[];
  dir: string;
}

/** Đọc môi trường mỗi lần gọi để test trỏ sang thư mục lab giả được. */
export const labsDir = () => resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));

export function loadLab(id: string): LabSpec {
  const dir = join(labsDir(), id);
  const raw = parse(readFileSync(join(dir, 'lab.yaml'), 'utf8'));
  const errs: string[] = [];
  for (const k of ['id', 'chapter', 'class', 'template', 'theme', 'mode', 'title', 'seed', 'flag', 'hints'])
    if (raw[k] === undefined) errs.push(`thiếu ${k}`);
  if (!raw.verify?.intended || !raw.verify?.negative) errs.push('thiếu verify.intended / verify.negative');
  if (!/^[a-z0-9-]+$/.test(String(raw.id))) errs.push('id chỉ gồm chữ thường, số và dấu gạch ngang');
  if (raw.id !== id) errs.push(`id (${raw.id}) phải trùng tên thư mục (${id})`);
  if (!['A', 'B'].includes(raw.class)) errs.push('class phải là A hoặc B');
  if (raw.difficulty !== undefined && !['easy', 'medium', 'hard'].includes(raw.difficulty)) errs.push('difficulty phải là easy | medium | hard');
  if (raw.minutes !== undefined && !(Number.isInteger(raw.minutes) && raw.minutes > 0)) errs.push('minutes phải là số nguyên dương');
  if (raw.mode === 'capstone' && raw.tags?.length) errs.push('capstone không được có tags');
  if (errs.length) throw new Error(`lab.yaml của ${id} không hợp lệ: ${errs.join('; ')}`);
  for (const f of [raw.seed, raw.hints, raw.verify.intended, raw.verify.negative, ...(raw.brief ? [raw.brief] : [])])
    if (!existsSync(join(dir, f))) errs.push(`không thấy file ${f}`);
  if (errs.length) throw new Error(`lab ${id}: ${errs.join('; ')}`);
  return { tags: [], modules: [], objectives: [], prerequisites: [], ...raw, dir } as LabSpec;
}

export function listLabIds(): string[] {
  return readdirSync(labsDir(), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(labsDir(), d.name, 'lab.yaml')))
    .map((d) => d.name).sort();
}
