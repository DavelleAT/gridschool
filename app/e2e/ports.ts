import { createHash } from 'node:crypto';
const pathHash = createHash('sha1')
  .update(import.meta.dirname)
  .digest()
  .readUInt32BE(0);
export const port = Number(process.env.E2E_PORT) || 4300 + (pathHash % 600);

export const devPort = port + 600;
export const devBase = `http://localhost:${devPort}/gridschool/`;
