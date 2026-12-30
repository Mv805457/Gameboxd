import { EventEmitter } from 'node:events';

// Process-local hints only. PostgreSQL notifications remain authoritative.
export const realtimeEvents = new EventEmitter();
