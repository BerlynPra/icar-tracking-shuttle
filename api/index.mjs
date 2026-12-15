import { createAppHandler } from '../server/app.mjs';

let handler;

function getHandler() {
  if (!handler) {
    handler = createAppHandler(process.env.ICAR_DB || '/tmp/icar.sqlite', { serverless: true });
  }
  return handler;
}

export default async function vercelHandler(req, res) {
  const app = getHandler();
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url, `https://${host}`);
  return app.handleApiRequest(req, res, url);
}
