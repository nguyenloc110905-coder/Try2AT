import { pathToFileURL } from 'node:url';
import express from 'express';

const port = Number(process.env.ORCHESTRATOR_PORT ?? process.env.PORT ?? 4010);

export const app = express();
app.disable('x-powered-by');

app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true, service: 'orchestrator' });
});

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href; // đúng trên Windows, Linux và macOS

if (isMain) {
  app.listen(port, '127.0.0.1', () => {
    console.log(`orchestrator listening on http://127.0.0.1:${port}`);
  });
}
