import { randomUuid } from './random';

/** RFC 4122 version 4 id from the secure random source. */
export function newId(): string {
  return randomUuid();
}

export const nowIso = () => new Date().toISOString();
