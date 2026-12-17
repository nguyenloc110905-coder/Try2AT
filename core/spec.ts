import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  LAB_SPEC_VERSION,
  type LabClass,
  type LabDifficulty,
  type LabSpec,
  type LabTemplate,
} from '@try2at/lab-contract';

// Hợp đồng kiểu `lab.yaml` nằm ở @try2at/lab-contract; re-export để các nơi
// đang import LabSpec từ core/spec vẫn chạy.
export {
  LAB_SPEC_VERSION,
  type LabClass,
  type LabDifficulty,
  type LabSpec,
  type LabTemplate,
} from '@try2at/lab-contract';

export const LAB_CLASSES = ['A', 'B', 'C', 'D'] as const satisfies readonly LabClass[];
export const LAB_TEMPLATES = ['shop', 'blog', 'hr'] as const satisfies readonly LabTemplate[];
export const LAB_DIFFICULTIES = [
  'apprentice',
  'practitioner',
  'expert',
] as const satisfies readonly LabDifficulty[];

export const LabClassSchema = z.enum(LAB_CLASSES);
export const LabTemplateSchema = z.enum(LAB_TEMPLATES);
export const LabDifficultySchema = z.enum(LAB_DIFFICULTIES);

export const AVAILABLE_MODULES = ['wallet', 'shop'] as const;
export type LabModuleName = (typeof AVAILABLE_MODULES)[number];
export const LabModulesSchema = z.array(z.enum(AVAILABLE_MODULES)).default([]);

export const LABS_DIR = resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));

function getLabsDir(): string {
  return resolve(process.env.LABS_DIR ?? join(import.meta.dirname, '..', 'labs'));
}

export function loadLab(id: string): LabSpec {
  const dir = join(getLabsDir(), id);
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
  if (!LabClassSchema.safeParse(raw.class).success)
    errs.push(`class phải thuộc ${LAB_CLASSES.join(', ')}`);
  if (!LabTemplateSchema.safeParse(raw.template).success)
    errs.push(`template phải thuộc ${LAB_TEMPLATES.join(', ')}`);
  if (raw.difficulty !== undefined && !LabDifficultySchema.safeParse(raw.difficulty).success)
    errs.push(`difficulty phải thuộc ${LAB_DIFFICULTIES.join(', ')}`);
  if (raw.topic !== undefined && (typeof raw.topic !== 'string' || !raw.topic.trim()))
    errs.push('topic phải là chuỗi không rỗng');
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
  const templateThemesDir = join(
    import.meta.dirname,
    '..',
    'apps',
    `lab-${raw.template}`,
    'themes',
  );
  const sharedThemesDir = join(import.meta.dirname, '..', 'apps', 'lab-shop', 'themes');
  const themesDir = existsSync(templateThemesDir) ? templateThemesDir : sharedThemesDir;
  if (existsSync(themesDir) && !existsSync(join(themesDir, `${raw.theme}.json`))) {
    errs.push(`không thấy theme ${raw.theme} trong ${themesDir}`);
  }
  if (errs.length) throw new Error(`lab ${id}: ${errs.join('; ')}`);
  const modules = [...new Set(modRes.data)];
  return { version: LAB_SPEC_VERSION, tags: [], ...raw, modules, dir } as LabSpec;
}

export function listLabIds(): string[] {
  const labsDir = getLabsDir();
  return readdirSync(labsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(labsDir, d.name, 'lab.yaml')))
    .map((d) => d.name)
    .sort();
}
