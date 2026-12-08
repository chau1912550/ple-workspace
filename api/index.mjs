// The one Vercel function: every /api/<path> comes here (vercel.json rewrites it with the path in __path) and runs the
// same handler as `node server.mjs`. Data in Upstash Redis, login per person: see server.mjs and docs/DEPLOY.md.
import { handle } from '../server.mjs';

export default function handler(req, res) {
  return handle(req, res);
}
