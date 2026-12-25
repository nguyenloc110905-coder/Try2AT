import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lookOver, planSweep } from './radar.ts';

describe('radar', () => {
  it('plans probes for query and JSON inputs', () => {
    const shots = planSweep('POST /a?q=1 HTTP/1.1\nContent-Type: application/json\n\n{"n":"x"}');
    assert.deepEqual([...new Set(shots.map((s) => s.where))], ['q', 'n']);
    assert.ok(shots.some((s) => s.raw.includes('{"n":"x\'"}')));
  });

  it('reports only what a probe proves', () => {
    const template = planSweep('GET /a?q=1 HTTP/1.1').find((s) => /Template/.test(s.probe.title))!;
    assert.ok(template.probe.hit('<p>1t249</p>'));
    assert.equal(template.probe.hit('<p>1t2{{7*7}}</p>'), null);
  });

  it('reads cookies and comments from captured answers', () => {
    const titles = lookOver([
      {
        path: '/x?q=hello',
        rawRequest: 'GET /x HTTP/1.1',
        headers: { 'set-cookie': 's=1', 'content-type': 'text/html' },
        body: '<!-- TODO remove /api/debug --> hello',
      },
    ]).map((f) => f.title);
    assert.ok(titles.includes('Cookie readable by scripts'));
    assert.ok(titles.includes('Telling comment in the page'));
    assert.ok(titles.includes('Input comes back in the page'));
  });
});
