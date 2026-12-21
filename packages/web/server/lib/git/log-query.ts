import { isString } from '../shared/guards.js';
import type { Request } from '../shared/http-contracts.js';
import type { LogOptions } from './service-contracts.js';

export function gitLogOptions(query: Request['query']): LogOptions {
  const text = (value: Request['query'][string]) => isString(value) ? value : undefined;
  const maxCount = text(query.maxCount);
  return {
    maxCount: maxCount ? parseInt(maxCount) : undefined,
    from: text(query.from),
    to: text(query.to),
    file: text(query.file),
    search: text(query.search),
    author: text(query.author),
    since: text(query.since),
    all: query.all === 'true',
  };
}
