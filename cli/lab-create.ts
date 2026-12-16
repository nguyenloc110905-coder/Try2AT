import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { LABS_DIR, loadLab } from '../core/spec.ts';

export interface ScaffoldOptions {
  id: string;
  chapter: number;
  labClass: 'A' | 'B';
  template: string;
  theme: string;
  mode: 'guided' | 'capstone';
  title: string;
  tags?: string[];
  labsDir?: string;
}

/** Sinh thư mục lab mới với đầy đủ file hợp lệ để qua được `cli/lab.ts lint`. */
export function scaffoldLab(opts: ScaffoldOptions): string {
  const id = opts.id.trim();
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    throw new Error(`id lab không hợp lệ (${id}): chỉ dùng chữ thường, số và dấu gạch ngang`);
  }
  const baseDir = opts.labsDir ?? LABS_DIR;
  const dir = join(baseDir, id);
  if (existsSync(dir)) {
    throw new Error(`thư mục lab đã tồn tại: ${dir}`);
  }
  mkdirSync(dir, { recursive: true });

  const tags = opts.mode === 'capstone' ? [] : (opts.tags ?? []);
  const yaml = [
    `id: ${id}`,
    `chapter: ${opts.chapter}`,
    `class: ${opts.labClass}`,
    `template: ${opts.template}`,
    `theme: ${opts.theme}`,
    `mode: ${opts.mode}`,
    `title: ${opts.title}`,
    ...(tags.length ? [`tags: [${tags.join(', ')}]`] : ['tags: []']),
    'modules: []',
    'seed: seed.ts',
    `flag: ${opts.labClass === 'B' ? 'container-env' : 'hmac'}`,
    'hints: hints.md',
    'brief: brief.md',
    'verify:',
    '  intended: verify.intended.ts',
    '  negative: verify.negative.ts',
    '',
  ].join('\n');

  writeFileSync(join(dir, 'lab.yaml'), yaml, 'utf8');
  writeFileSync(
    join(dir, 'seed.ts'),
    `export default function seed() {\n  // TODO: khởi tạo dữ liệu mẫu cho ${id}\n}\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'brief.md'),
    `# ${opts.title}\n\nMô tả mục tiêu và bối cảnh bài thực hành \`${id}\`.\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'hints.md'),
    [
      '## L0',
      'Đọc kỹ mô tả bài thực hành và quan sát các yêu cầu HTTP.',
      '',
      '## L1',
      'Xác định điểm nhập liệu hoặc tham số điều khiển quyền truy cập.',
      '',
      '## L2',
      'Kiểm tra xem server có đối chiếu quyền sở hữu tài nguyên theo phiên đăng nhập không.',
      '',
      '## L3',
      'Thử thay đổi định danh đối tượng khi gửi yêu cầu bằng phiên người dùng hợp lệ.',
      '',
      '## L4',
      'Ghi lại đường đi khai thác và cách vá kiểm tra quyền sở hữu ở tầng server.',
      '',
    ].join('\n'),
    'utf8',
  );
  const verifyStub = `export default async function verify() {\n  // TODO: bổ sung kịch bản kiểm tra cho ${id}\n}\n`;
  writeFileSync(join(dir, 'verify.intended.ts'), verifyStub, 'utf8');
  writeFileSync(join(dir, 'verify.negative.ts'), verifyStub, 'utf8');

  return dir;
}

function getFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const next = args[i + 1];
  return next !== undefined && !next.startsWith('--') ? next : undefined;
}

/** Chạy CLI tạo khung lab: hỏi tương tác các trường còn thiếu rồi kiểm tra bằng `loadLab`. */
export async function runCreateCli(args: string[]): Promise<void> {
  const positionalId = args.find((a) => !a.startsWith('--'));
  const nonInteractive = args.includes('--yes');
  const rl = nonInteractive
    ? null
    : createInterface({ input: process.stdin, output: process.stdout });

  const ask = async (label: string, fallback: string) => {
    if (!rl) return fallback;
    const ans = (await rl.question(`${label} [${fallback}]: `)).trim();
    return ans || fallback;
  };

  try {
    const id = positionalId ?? (await ask('Mã lab (vd ch02-xss-stored)', 'ch02-new-lab'));
    const chapter = Number(getFlag(args, 'chapter') ?? (await ask('Chương (số)', '1')));
    const rawClass = (getFlag(args, 'class') ?? (await ask('Class (A|B)', 'A'))).toUpperCase();
    const labClass: 'A' | 'B' = rawClass === 'B' ? 'B' : 'A';
    const template = getFlag(args, 'template') ?? (await ask('Template', 'shop'));
    const theme = getFlag(args, 'theme') ?? (await ask('Theme', 'minimart'));
    const rawMode = getFlag(args, 'mode') ?? (await ask('Mode (guided|capstone)', 'guided'));
    const mode: 'guided' | 'capstone' = rawMode === 'capstone' ? 'capstone' : 'guided';
    const title = getFlag(args, 'title') ?? (await ask('Tiêu đề bài lab', id));
    const rawTags =
      getFlag(args, 'tags') ??
      (mode === 'guided' ? await ask('Tags (phân tách dấu phẩy)', '') : '');
    const tags = rawTags
      ? rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const dir = scaffoldLab({ id, chapter, labClass, template, theme, mode, title, tags });
    loadLab(id);
    console.log(`Đã tạo khung lab hợp lệ tại ${dir}`);
  } finally {
    rl?.close();
  }
}
