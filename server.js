/**
 * Kora — Unified Production Entrypoint
 *
 * Previously this file hosted a separate JSON-file persistence backend with
 * unauthenticated product/category routes and silent write failures.
 * Persistence and authentication are now unified in ./server.ts (SQLite +
 * Firebase Admin SDK ID token verification + safe idempotent migration from
 * any legacy JSON store).
 *
 * Delegating directly to ./server.ts guarantees consistent behavior whether
 * started via `npm start`, `npm run dev`, or `node server.js`.
 */
import { register } from 'tsx/esm/api';

register();
await import('./server.ts');
