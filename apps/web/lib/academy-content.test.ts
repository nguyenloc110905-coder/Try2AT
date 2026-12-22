import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  ACADEMY_TOPICS,
  ACADEMY_TOPIC_BY_SLUG,
  ACADEMY_TRACKS,
  getAcademyTopic,
  getAdjacentTopics,
  getTopicsByTrack,
  type DiagramType,
} from './academy-content';
import {
  LAB_TOPIC_MAP,
  SECURITY_TOPICS,
  getTopicForLab,
  type Difficulty,
  type RoadmapLabItem,
} from './topics';

const VALID_DIAGRAM_TYPES = new Set<DiagramType>([
  'request-flow',
  'auth-boundary',
  'query-binding',
  'browser-origin',
  'api-gateway',
  'ai-tool-boundary',
]);

const VALID_TRACKS = new Set(ACADEMY_TRACKS.map((t) => t.id));

test('ACADEMY_TOPICS covers all 31 SECURITY_TOPICS slugs with exact 1-to-1 parity', () => {
  assert.equal(SECURITY_TOPICS.length, 31, 'Expected 31 base security topics');
  assert.equal(ACADEMY_TOPICS.length, 31, 'Expected 31 Academy curriculum topics');

  const expectedSlugs = SECURITY_TOPICS.map((t) => t.slug);
  const actualSlugs = ACADEMY_TOPICS.map((t) => t.slug);

  assert.deepEqual(actualSlugs, expectedSlugs, 'Academy slugs must match SECURITY_TOPICS order');
  assert.equal(new Set(actualSlugs).size, 31, 'All 31 slugs must be unique');
  assert.equal(Object.keys(ACADEMY_TOPIC_BY_SLUG).length, 31);
});

test('all 5 commercial Academy tracks are populated and valid', () => {
  assert.equal(ACADEMY_TRACKS.length, 5);
  for (const track of ACADEMY_TRACKS) {
    const items = getTopicsByTrack(track.id);
    assert.ok(items.length >= 3, `Track "${track.id}" should have at least 3 topics`);
  }
  assert.equal(getTopicsByTrack('all').length, 31);
});

test('every topic has complete theory sections, valid diagramType, codeDiff, checklist, and >=2 bounded quiz questions', () => {
  for (const topic of ACADEMY_TOPICS) {
    assert.ok(VALID_TRACKS.has(topic.category), `${topic.slug}: invalid track "${topic.category}"`);
    assert.ok(topic.title.trim().length > 0, `${topic.slug}: empty title`);
    assert.ok(
      topic.estimatedReadMinutes >= 5 && topic.estimatedReadMinutes <= 20,
      `${topic.slug}: read time out of range`,
    );
    assert.ok(topic.cweIds.length >= 1, `${topic.slug}: missing cweIds`);
    for (const cwe of topic.cweIds) {
      assert.match(cwe, /^CWE-\d+$/, `${topic.slug}: invalid CWE format "${cwe}"`);
    }
    assert.ok(topic.owaspRef.trim().length > 0, `${topic.slug}: empty owaspRef`);
    assert.ok(topic.summary.trim().length >= 30, `${topic.slug}: summary too short`);
    assert.ok(topic.keyTakeaways.length >= 3, `${topic.slug}: needs at least 3 keyTakeaways`);

    assert.ok(topic.sections.length >= 3, `${topic.slug}: needs at least 3 theory sections`);
    const sectionIds = new Set<string>();
    for (const sec of topic.sections) {
      assert.ok(sec.id.trim().length > 0, `${topic.slug}: empty section id`);
      assert.ok(!sectionIds.has(sec.id), `${topic.slug}: duplicate section id "${sec.id}"`);
      sectionIds.add(sec.id);
      assert.ok(sec.heading.trim().length > 0, `${topic.slug}/${sec.id}: empty heading`);
      assert.ok(sec.bodyParagraphs.length >= 1, `${topic.slug}/${sec.id}: needs >=1 paragraph`);
      for (const p of sec.bodyParagraphs) {
        assert.ok(p.trim().length >= 40, `${topic.slug}/${sec.id}: paragraph too short`);
      }
    }

    assert.ok(
      VALID_DIAGRAM_TYPES.has(topic.diagramType),
      `${topic.slug}: invalid diagramType "${topic.diagramType}"`,
    );
    assert.ok(topic.diagramCaption.trim().length >= 20, `${topic.slug}: missing diagramCaption`);

    assert.ok(topic.codeDiff.language.trim().length > 0, `${topic.slug}: empty codeDiff.language`);
    assert.ok(topic.codeDiff.title.trim().length > 0, `${topic.slug}: empty codeDiff.title`);
    assert.ok(
      topic.codeDiff.vulnerableLabel.trim().length > 0,
      `${topic.slug}: empty vulnerableLabel`,
    );
    assert.ok(topic.codeDiff.secureLabel.trim().length > 0, `${topic.slug}: empty secureLabel`);
    assert.ok(
      topic.codeDiff.vulnerableCode.trim().length >= 20,
      `${topic.slug}: vulnerableCode too short`,
    );
    assert.ok(topic.codeDiff.secureCode.trim().length >= 20, `${topic.slug}: secureCode too short`);
    assert.notEqual(
      topic.codeDiff.vulnerableCode.trim(),
      topic.codeDiff.secureCode.trim(),
      `${topic.slug}: vulnerableCode and secureCode must differ`,
    );
    assert.ok(
      topic.codeDiff.explanation.trim().length >= 20,
      `${topic.slug}: codeDiff explanation too short`,
    );

    assert.ok(topic.quiz.length >= 2, `${topic.slug}: requires at least 2 quiz questions`);
    const qIds = new Set<string>();
    for (const q of topic.quiz) {
      assert.ok(q.id.trim().length > 0, `${topic.slug}: empty quiz question id`);
      assert.ok(!qIds.has(q.id), `${topic.slug}: duplicate quiz id "${q.id}"`);
      qIds.add(q.id);
      assert.ok(q.question.trim().length >= 15, `${topic.slug}/${q.id}: question too short`);
      assert.ok(q.options.length >= 3, `${topic.slug}/${q.id}: needs at least 3 options`);
      assert.ok(
        Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
        `${topic.slug}/${q.id}: correctIndex ${q.correctIndex} out of bounds [0..${q.options.length - 1}]`,
      );
      assert.ok(q.explanation.trim().length >= 20, `${topic.slug}/${q.id}: explanation too short`);
    }

    assert.ok(
      topic.defenseChecklist.length >= 4 && topic.defenseChecklist.length <= 6,
      `${topic.slug}: defenseChecklist should have 4-6 items (got ${topic.defenseChecklist.length})`,
    );
    for (const item of topic.defenseChecklist) {
      assert.ok(item.trim().length >= 15, `${topic.slug}: checklist item too short`);
    }
  }
});

test('getAcademyTopic and getAdjacentTopics return accurate navigation links', () => {
  const first = ACADEMY_TOPICS[0]!;
  const last = ACADEMY_TOPICS[ACADEMY_TOPICS.length - 1]!;
  const mid = ACADEMY_TOPICS[10]!;

  assert.equal(getAcademyTopic(first.slug)?.slug, first.slug);
  assert.equal(getAcademyTopic('non-existent-slug'), undefined);

  const firstAdj = getAdjacentTopics(first.slug);
  assert.equal(firstAdj.prev, null);
  assert.equal(firstAdj.next?.slug, ACADEMY_TOPICS[1]!.slug);

  const lastAdj = getAdjacentTopics(last.slug);
  assert.equal(lastAdj.prev?.slug, ACADEMY_TOPICS[ACADEMY_TOPICS.length - 2]!.slug);
  assert.equal(lastAdj.next, null);

  const midAdj = getAdjacentTopics(mid.slug);
  assert.equal(midAdj.prev?.slug, ACADEMY_TOPICS[9]!.slug);
  assert.equal(midAdj.next?.slug, ACADEMY_TOPICS[11]!.slug);
});

test('SECURITY_TOPICS contains 248 unique curated scenarios (31 x 8) mapping all 141 live labs', () => {
  const seenIds = new Set<string>();
  let total = 0;

  for (const topic of SECURITY_TOPICS) {
    assert.equal(
      topic.roadmapLabs.length,
      8,
      `Topic "${topic.slug}" must define 8 curated scenarios (got ${topic.roadmapLabs.length})`,
    );
    const difficulties = new Set(topic.roadmapLabs.map((l) => l.difficulty));
    assert.ok(difficulties.has('apprentice'), `${topic.slug}: missing apprentice scenario`);
    assert.ok(difficulties.has('practitioner'), `${topic.slug}: missing practitioner scenario`);
    assert.ok(difficulties.has('expert'), `${topic.slug}: missing expert scenario`);
    for (const item of topic.roadmapLabs) {
      assert.ok(!seenIds.has(item.id), `Duplicate scenario id "${item.id}"`);
      seenIds.add(item.id);
      assert.ok(item.title.trim().length >= 10, `${item.id}: title too short`);
      assert.ok(item.summary.trim().length >= 25, `${item.id}: summary too short`);
      total += 1;
    }
  }

  assert.equal(total, 248, 'Expected 31 topics x 8 scenarios = 248 curated scenarios');

  const liveLabIds = [
    'ch01-orders-idor',
    'ch01-info-errors',
    'ch01-admin-access',
    'ch01-checkout-workflow',
    'ch01-price-trust',
    'ch01-capstone',
    'ch02-mfa-step',
    'ch03-filter-scope',
    'ch03-file-viewer',
    'ch04-cors-config',
    'ch05-api-docs',
    'ch05-graphql-introspection',
    'ch05-graphql-batching',
    'ch05-hr-directory',
    'ch05-mcp-tool-scope',
    'ch05-service-routing',
    'ch05-cache-headers',
    'ch05-rag-scope',
  ];
  for (const id of liveLabIds) {
    assert.ok(seenIds.has(id), `Live lab "${id}" must be mapped into SECURITY_TOPICS`);
  }
});

test('every live labs/*/lab.yaml on disk has exact difficulty parity with apps/web/lib/topics.ts', () => {
  const validDifficulties = new Set<Difficulty>(['apprentice', 'practitioner', 'expert']);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const labsRoot = path.resolve(here, '../../../labs');

  const labDirs = fs
    .readdirSync(labsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((name) => fs.existsSync(path.join(labsRoot, name, 'lab.yaml')))
    .sort();

  assert.ok(
    labDirs.length >= 141,
    `Expected at least 141 live labs on disk, got ${labDirs.length}`,
  );

  const roadmapById = new Map<string, { topicSlug: string; item: RoadmapLabItem }>();
  for (const topic of SECURITY_TOPICS) {
    for (const item of topic.roadmapLabs) {
      roadmapById.set(item.id, { topicSlug: topic.slug, item });
    }
  }

  const diskIds = new Set<string>();
  for (const dirName of labDirs) {
    const yamlPath = path.join(labsRoot, dirName, 'lab.yaml');
    const parsed = parseYaml(fs.readFileSync(yamlPath, 'utf8')) as {
      id?: string;
      difficulty?: string;
      mode?: string;
      examOnly?: boolean;
    };

    assert.equal(parsed.id, dirName, `${yamlPath}: id must match directory name`);
    assert.ok(
      typeof parsed.difficulty === 'string' &&
        validDifficulties.has(parsed.difficulty as Difficulty),
      `${yamlPath}: must declare explicit valid difficulty (apprentice | practitioner | expert), got "${String(parsed.difficulty)}"`,
    );

    if (parsed.examOnly) {
      assert.equal(
        LAB_TOPIC_MAP[dirName],
        undefined,
        `examOnly target "${dirName}" must not be exposed in public LAB_TOPIC_MAP`,
      );
      assert.equal(
        roadmapById.get(dirName),
        undefined,
        `examOnly target "${dirName}" must not be exposed in public SECURITY_TOPICS roadmap`,
      );
      continue;
    }

    const yamlDifficulty = parsed.difficulty as Difficulty;
    diskIds.add(dirName);

    const mapEntry = LAB_TOPIC_MAP[dirName];
    assert.ok(mapEntry, `Live lab "${dirName}" is missing from LAB_TOPIC_MAP in topics.ts`);
    assert.equal(
      mapEntry.difficulty,
      yamlDifficulty,
      `${dirName}: LAB_TOPIC_MAP difficulty ("${mapEntry.difficulty}") must match lab.yaml ("${yamlDifficulty}")`,
    );

    const resolved = getTopicForLab({ id: dirName });
    assert.equal(
      resolved.difficulty,
      yamlDifficulty,
      `${dirName}: getTopicForLab().difficulty ("${resolved.difficulty}") must match lab.yaml ("${yamlDifficulty}")`,
    );

    const roadmapEntry = roadmapById.get(dirName);
    assert.ok(
      roadmapEntry,
      `Live lab "${dirName}" is missing from SECURITY_TOPICS[].roadmapLabs in topics.ts`,
    );
    assert.equal(
      roadmapEntry.item.difficulty,
      yamlDifficulty,
      `${dirName}: SECURITY_TOPICS roadmap difficulty ("${roadmapEntry.item.difficulty}") must match lab.yaml ("${yamlDifficulty}")`,
    );
    assert.equal(
      roadmapEntry.topicSlug,
      mapEntry.topic,
      `${dirName}: LAB_TOPIC_MAP topic ("${mapEntry.topic}") must match SECURITY_TOPICS slug ("${roadmapEntry.topicSlug}")`,
    );
  }

  for (const mappedId of Object.keys(LAB_TOPIC_MAP)) {
    assert.ok(
      diskIds.has(mappedId),
      `LAB_TOPIC_MAP contains "${mappedId}" which does not exist in labs/*/lab.yaml`,
    );
  }
});

test('all 141 public live practice labs ship writeup.md with code diffs, Remediation Checklist, and CWE reference', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const labsRoot = path.resolve(here, '../../../labs');

  const publicLabDirs = fs
    .readdirSync(labsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((name) => {
      const yamlPath = path.join(labsRoot, name, 'lab.yaml');
      if (!fs.existsSync(yamlPath)) return false;
      const parsed = parseYaml(fs.readFileSync(yamlPath, 'utf8')) as { examOnly?: boolean };
      return !parsed.examOnly;
    })
    .sort();

  assert.equal(
    publicLabDirs.length,
    141,
    `Expected exactly 141 public live practice labs, found ${publicLabDirs.length}`,
  );

  for (const labId of publicLabDirs) {
    const writeupPath = path.join(labsRoot, labId, 'writeup.md');
    assert.ok(fs.existsSync(writeupPath), `${labId}: missing writeup.md`);

    const content = fs.readFileSync(writeupPath, 'utf8');
    assert.ok(content.includes('```'), `${labId}/writeup.md: missing fenced code block (\`\`\`)`);
    assert.ok(
      /##\s+Root Cause & Classification\b/.test(content),
      `${labId}/writeup.md: missing "## Root Cause & Classification" section`,
    );
    assert.ok(
      /##\s+Verification Walkthrough\b/.test(content),
      `${labId}/writeup.md: missing "## Verification Walkthrough" section`,
    );
    assert.ok(
      /##\s+Vulnerable Pattern\b/.test(content),
      `${labId}/writeup.md: missing "## Vulnerable Pattern" section`,
    );
    assert.ok(
      /##\s+Fixed Implementation\b/.test(content),
      `${labId}/writeup.md: missing "## Fixed Implementation" section`,
    );
    assert.ok(
      /##\s+Remediation Checklist\b/.test(content),
      `${labId}/writeup.md: missing "## Remediation Checklist" section`,
    );
    assert.match(content, /\bCWE-\d+\b/, `${labId}/writeup.md: missing CWE- reference`);
    assert.equal(
      /FLAG\{[0-9a-fA-F]{6,64}\}/.test(content),
      false,
      `${labId}/writeup.md: must not contain hardcoded FLAG{...} hex literals`,
    );
    assert.equal(
      /\\\$/.test(content),
      false,
      `${labId}/writeup.md: must not contain stray \\$ escapes`,
    );
  }
});
