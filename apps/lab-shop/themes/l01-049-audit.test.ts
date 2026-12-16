import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';
import type { ThemeTokens } from './tokens.ts';

interface ChapterThemeAssignment {
  readonly order: number;
  readonly id: string;
  readonly mode: 'guided' | 'capstone';
  readonly theme: string;
  readonly brand: string;
}

interface ParsedLabYaml {
  id?: unknown;
  chapter?: unknown;
  theme?: unknown;
  mode?: unknown;
}

/**
 * Bảng phân công theme Chương 1 theo thứ tự học (khớp THM-035 + bài thi cuối chương).
 */
const CH01_THEME_ASSIGNMENTS: readonly ChapterThemeAssignment[] = [
  {
    order: 1,
    id: 'ch01-orders-idor',
    mode: 'guided',
    theme: 'minimart',
    brand: 'MiniMart',
  },
  {
    order: 2,
    id: 'ch01-profile-mass-assign',
    mode: 'guided',
    theme: 'fashion',
    brand: 'Linen & Loom',
  },
  {
    order: 3,
    id: 'ch01-admin-access',
    mode: 'guided',
    theme: 'electronics',
    brand: 'VoltTech',
  },
  {
    order: 4,
    id: 'ch01-checkout-workflow',
    mode: 'guided',
    theme: 'bookstore',
    brand: 'Hiệu Sách Phố Cổ',
  },
  {
    order: 5,
    id: 'ch01-capstone',
    mode: 'capstone',
    theme: 'marketplace',
    brand: 'Marketplace',
  },
];

function findAdjacentDuplicateThemes(
  sequence: readonly ChapterThemeAssignment[],
): Array<readonly [ChapterThemeAssignment, ChapterThemeAssignment]> {
  const duplicates: Array<readonly [ChapterThemeAssignment, ChapterThemeAssignment]> = [];
  for (let i = 1; i < sequence.length; i += 1) {
    const prev = sequence[i - 1];
    const curr = sequence[i];
    if (prev.theme === curr.theme) {
      duplicates.push([prev, curr]);
    }
  }
  return duplicates;
}

function readLabYaml(filePath: string): ParsedLabYaml {
  const raw = readFileSync(filePath, 'utf8');
  const parsed: unknown = parseYaml(raw);
  assert.ok(parsed !== null && typeof parsed === 'object', `${filePath} không phải YAML object`);
  return parsed as ParsedLabYaml;
}

describe('L01-049: rà soát phân công theme Chương 1 không trùng liền nhau', () => {
  const repoRoot = resolve(import.meta.dirname, '../../..');

  it('không có hai bài lab liền nhau nào trong Chương 1 dùng cùng theme', () => {
    const duplicates = findAdjacentDuplicateThemes(CH01_THEME_ASSIGNMENTS);
    assert.deepEqual(
      duplicates,
      [],
      `Phát hiện cặp lab liền nhau trùng theme: ${duplicates
        .map(([a, b]) => `${a.id}(${a.theme}) ↔ ${b.id}(${b.theme})`)
        .join(', ')}`,
    );

    const guidedThemes = new Set(
      CH01_THEME_ASSIGNMENTS.filter((item) => item.mode === 'guided').map((item) => item.theme),
    );
    const capstone = CH01_THEME_ASSIGNMENTS.find((item) => item.mode === 'capstone');
    assert.ok(capstone, 'Phải có mục bài thi cuối chương (capstone)');
    assert.equal(guidedThemes.size, 4, '4 bài lab hướng dẫn Chương 1 phải dùng 4 theme khác nhau');
    assert.equal(
      guidedThemes.has(capstone.theme),
      false,
      `Capstone (${capstone.theme}) phải dùng theme riêng chưa dùng trong 4 lab`,
    );
    assert.notEqual(
      capstone.theme,
      CH01_THEME_ASSIGNMENTS[3].theme,
      'Capstone phải khác theme của Lab 4 (bookstore)',
    );
  });

  it('bộ kiểm tra phát hiện đúng khi có hai bài lab liền nhau bị trùng theme', () => {
    const invalidSequence: readonly ChapterThemeAssignment[] = [
      CH01_THEME_ASSIGNMENTS[0],
      { ...CH01_THEME_ASSIGNMENTS[1], theme: CH01_THEME_ASSIGNMENTS[0].theme },
      CH01_THEME_ASSIGNMENTS[2],
    ];
    const duplicates = findAdjacentDuplicateThemes(invalidSequence);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0][0].id, 'ch01-orders-idor');
    assert.equal(duplicates[0][1].id, 'ch01-profile-mass-assign');
  });

  it('labs/ch01-orders-idor/lab.yaml khớp theme minimart và file theme tồn tại', () => {
    const labYamlPath = join(repoRoot, 'labs', 'ch01-orders-idor', 'lab.yaml');
    assert.ok(existsSync(labYamlPath), 'Thiếu labs/ch01-orders-idor/lab.yaml');

    const manifest = readLabYaml(labYamlPath);
    assert.equal(manifest.id, 'ch01-orders-idor');
    assert.equal(manifest.chapter, 1);
    assert.equal(manifest.theme, 'minimart');

    const themeJsonPath = join(import.meta.dirname, 'minimart.json');
    assert.ok(existsSync(themeJsonPath), 'Thiếu apps/lab-shop/themes/minimart.json');
    const themeTokens = JSON.parse(readFileSync(themeJsonPath, 'utf8')) as ThemeTokens;
    assert.equal(themeTokens.brand, 'MiniMart');
  });

  it('mọi labs/*/lab.yaml thuộc Chương 1 hiện có trong repo đều khớp bảng phân công', () => {
    const labsDir = join(repoRoot, 'labs');
    const byId = new Map(CH01_THEME_ASSIGNMENTS.map((entry) => [entry.id, entry]));
    const entries = readdirSync(labsDir, { withFileTypes: true }).filter((d) => d.isDirectory());

    const verifiedExisting: ChapterThemeAssignment[] = [];
    for (const dir of entries) {
      const yamlPath = join(labsDir, dir.name, 'lab.yaml');
      if (!existsSync(yamlPath)) continue;

      const manifest = readLabYaml(yamlPath);
      if (manifest.chapter !== 1) continue;

      assert.equal(typeof manifest.id, 'string', `${yamlPath} thiếu trường id dạng chuỗi`);
      assert.equal(typeof manifest.theme, 'string', `${yamlPath} thiếu trường theme dạng chuỗi`);

      const expected = byId.get(manifest.id as string);
      assert.ok(expected, `Lab Chương 1 "${String(manifest.id)}" chưa có trong bảng phân công`);
      assert.equal(
        manifest.theme,
        expected.theme,
        `${yamlPath} có theme "${String(manifest.theme)}", kỳ vọng "${expected.theme}"`,
      );
      verifiedExisting.push(expected);
    }

    assert.ok(
      verifiedExisting.length >= 1,
      'Cần có ít nhất 1 lab Chương 1 trong repo để đối chiếu',
    );
    verifiedExisting.sort((a, b) => a.order - b.order);
    assert.deepEqual(findAdjacentDuplicateThemes(verifiedExisting), []);
  });
});
