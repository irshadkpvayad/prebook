import type { IncomingMessage, ServerResponse } from 'node:http';
import { getApiApp } from '../server/apiApp.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url || '/', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    const cleanSubPath = rewrittenPath.replace(/^\/+/, '');
    req.url = `/api/${cleanSubPath}${qs ? `?${qs}` : ''}`;
  }

  const app = getApiApp();
  return app(req as never, res as never);
}
