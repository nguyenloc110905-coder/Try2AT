import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_VOLLEY,
  buildPayloads,
  countShots,
  extract,
  fillVariables,
  parseTemplate,
  planShots,
  processPayload,
  render,
  type Template,
} from './volley.ts';

const template = (text: string) => parseTemplate(text) as Template;

describe('volley', () => {
  it('reads marked spots and rejects broken ones', () => {
    const t = template('GET /o/⟦1⟧?u=⟦bob⟧ HTTP/1.1');
    assert.deepEqual(t.bases, ['1', 'bob']);
    assert.ok('error' in parseTemplate('GET /⟦1 HTTP/1.1'));
    assert.ok('error' in parseTemplate('GET /1⟧ HTTP/1.1'));
  });

  it('plans the four attack modes', () => {
    const bases = ['u', 'p'];
    const sets = [
      ['a', 'b'],
      ['1', '2', '3'],
    ];
    const values = (mode: Parameters<typeof planShots>[0]) =>
      planShots(mode, bases, sets).map((s) => s.values.join(''));
    assert.deepEqual(values('sweep'), ['ap', 'bp', 'ua', 'ub']);
    assert.deepEqual(values('clone'), ['aa', 'bb']);
    assert.deepEqual(values('lockstep'), ['a1', 'b2']);
    assert.deepEqual(values('matrix'), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']);
    assert.equal(countShots('matrix', 2, [2, 3]), 6);
    assert.equal(planShots('matrix', bases, sets, 4).length, 4);
    assert.equal(planShots('matrix', bases, [['a']]).length, 0);
  });

  it('repeats an unmarked request once per payload', () => {
    assert.equal(planShots('sweep', [], [buildPayloads({ kind: 'blank', count: 5 })]).length, 5);
  });

  it('encodes payloads only inside the request line', () => {
    const t = template('GET /s?q=⟦x⟧ HTTP/1.1\nX-Note: ⟦y⟧');
    assert.equal(render(t, ['a b&c', 'a b'], true), 'GET /s?q=a%20b%26c HTTP/1.1\nX-Note: a b');
    assert.equal(render(t, ['a b', 'y'], false), 'GET /s?q=a b HTTP/1.1\nX-Note: y');
  });

  it('builds payload sources with a hard ceiling', () => {
    assert.deepEqual(buildPayloads({ kind: 'numbers', from: 8, to: 10, step: 1, pad: 3 }), [
      '008',
      '009',
      '010',
    ]);
    assert.deepEqual(buildPayloads({ kind: 'numbers', from: 3, to: 1, step: 1, pad: 0 }), [
      '3',
      '2',
      '1',
    ]);
    assert.deepEqual(buildPayloads({ kind: 'letters', alphabet: 'ab', min: 1, max: 2 }), [
      'a',
      'b',
      'aa',
      'ab',
      'ba',
      'bb',
    ]);
    assert.equal(
      buildPayloads({ kind: 'letters', alphabet: 'abcdefghij', min: 6, max: 6 }).length,
      MAX_VOLLEY,
    );
    assert.ok(buildPayloads({ kind: 'variants', word: 'summer' }).includes('Summer2026'));
    assert.deepEqual(buildPayloads({ kind: 'list', text: 'a\r\n\nb' }), ['a', 'b']);
  });

  it('processes payloads in order', async () => {
    assert.equal(
      await processPayload('admin', [
        { kind: 'suffix', a: ':pw', b: '' },
        { kind: 'base64', a: '', b: '' },
      ]),
      'YWRtaW46cHc=',
    );
    assert.equal(
      await processPayload('abc', [{ kind: 'sha256', a: '', b: '' }]),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    assert.equal(await processPayload('abc', [{ kind: 'skip', a: '^a', b: '' }]), null);
  });

  it('extracts values and fills variables', () => {
    assert.equal(extract('name="csrf" value="t0k"', 'value="([^"]+)"'), 't0k');
    assert.equal(extract('nothing', '('), '');
    assert.equal(fillVariables('t={{csrf}}&x={{other}}', { csrf: 'abc' }), 't=abc&x={{other}}');
  });
});
