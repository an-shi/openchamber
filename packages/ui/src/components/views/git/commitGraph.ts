import type { GitLogEntry } from '@/lib/api/types';

export interface GraphRow {
  lane: number;
  incoming: boolean;
  through: number[];
  parents: number[];
}

export function commitGraph(commits: readonly Pick<GitLogEntry, 'hash' | 'parents'>[]) {
  const remaining = new Set(commits.map((entry) => entry.hash));
  const lanes: (string | null)[] = [];
  let width = 1;

  const freeLane = () => {
    const empty = lanes.indexOf(null);
    return empty < 0 ? lanes.length : empty;
  };
  const rows = commits.map(({ hash, parents }): GraphRow => {
    remaining.delete(hash);
    const existing = lanes.indexOf(hash);
    const lane = existing < 0 ? freeLane() : existing;
    lanes[lane] = null;
    const through = lanes.flatMap((target, index) => target ? [index] : []);
    const outgoing = parents.filter((parent) => remaining.has(parent)).map((parent, index) => {
      const joining = lanes.indexOf(parent);
      if (joining >= 0) return joining;
      const next = index === 0 ? lane : freeLane();
      lanes[next] = parent;
      return next;
    });
    width = Math.max(width, lanes.length);
    return { lane, incoming: existing >= 0, through, parents: outgoing };
  });
  return { rows, width };
}
