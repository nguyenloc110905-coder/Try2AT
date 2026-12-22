import type { Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import { escHtml } from '../ui.ts';

/** Shared shell for the small interactive consoles (raw HTTP, socket). */
export function consolePage(
  router: Router,
  ctx: LabContext,
  opts: {
    path: string;
    navLabel: string;
    title: string;
    intro: string;
    topic: string;
    html: string;
    script: string;
    data: unknown;
  },
) {
  router.get(opts.path, ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const data = JSON.stringify(opts.data).replace(/</g, '\\u003c');
    const body = `
      <div class="panel">
        <h2 style="margin:0 0 0.3rem">${escHtml(opts.title)}</h2>
        <p style="color:var(--muted)">${escHtml(opts.intro)}</p>
      </div>
      ${opts.html}
      <script>
        (function () {
          var base = ${JSON.stringify(ctx.basePath)};
          var cfg = ${data};
          var $ = function (id) { return document.getElementById(id); };
          ${opts.script}
        })();
      </script>`;
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: opts.path.slice(1),
        actor: ctx.loadActor(db, s.actor),
        db,
        session: s,
        topicLabel: opts.topic,
        body,
      }),
    );
  });
  return {
    extraNav: [{ href: ctx.basePath + opts.path, label: opts.navLabel, key: opts.path.slice(1) }],
    topicLabel: opts.topic,
  };
}
