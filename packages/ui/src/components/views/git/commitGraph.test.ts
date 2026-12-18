import { expect, test } from 'bun:test';
import { commitGraph } from './commitGraph';

test('a merge splits into its actual parents, then joins at their common ancestor', () => {
  const graph = commitGraph([
    { hash: 'merge', parents: ['main', 'topic'] },
    { hash: 'topic', parents: ['base'] },
    { hash: 'main', parents: ['base'] },
    { hash: 'base', parents: [] },
  ]);
  expect(graph.width).toBe(2);
  expect(graph.rows).toEqual([
    { lane: 0, incoming: false, through: [], parents: [0, 1] },
    { lane: 1, incoming: true, through: [0], parents: [1] },
    { lane: 0, incoming: true, through: [1], parents: [1] },
    { lane: 1, incoming: true, through: [], parents: [] },
  ]);
});

test('filter gaps and unrelated branch tips leave no imaginary links', () => {
  const graph = commitGraph([
    { hash: 'first', parents: ['not-shown'] },
    { hash: 'second', parents: ['parent'] },
    { hash: 'third', parents: [] },
    { hash: 'parent', parents: ['next-page'] },
  ]);
  expect(graph.rows[0].parents).toEqual([]);
  expect(graph.rows[1].incoming).toBe(false);
  expect(graph.rows[2]).toEqual({ lane: 1, incoming: false, through: [0], parents: [] });
  expect(graph.rows[3].parents).toEqual([]);
});
