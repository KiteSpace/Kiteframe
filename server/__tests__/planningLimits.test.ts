import { describe, expect, it } from 'vitest';
import {
  defaultPageSelection, interfacePlanSchema, planningRefineLimitError, planningWorkflowLimitError, rankPages,
  type InterfacePlan,
} from '../../shared/interfacePlan';
import { interfacePlanningFixtures } from '../../shared/__tests__/fixtures/interfacePlanningFixtures';

const workflow = (nodes: number, description = '', edges = 0) => ({
  name: 'Big', description: '', context: '',
  nodes: Array.from({ length: nodes }, (_, i) => ({ id: `n${i}`, label: `Step ${i}`, description, type: 'process', actor: '' })),
  edges: Array.from({ length: edges }, (_, i) => ({ id: `e${i}`, source: 'n0', target: 'n1', label: '' })),
});

describe('planner limits name the limit that was hit', () => {
  it('names step, connection, field and serialized-size limits', () => {
    expect(planningWorkflowLimitError(workflow(230))).toBe('This workflow has 230 steps; the maximum is 200. Split it into smaller workflows.');
    expect(planningWorkflowLimitError(workflow(3, '', 401))).toBe('This workflow has 401 connections; the maximum is 400. Split it into smaller workflows.');
    expect(planningWorkflowLimitError(workflow(3, 'x'.repeat(1300)))).toBe('The description of step "Step 0" is 1,300 characters; the maximum is 1,200.');
    expect(planningWorkflowLimitError({ ...workflow(3), context: 'c'.repeat(12001) })).toBe('The Specs context is 12,001 characters; the maximum is 12,000.');
    expect(planningWorkflowLimitError(workflow(0))).toMatch(/no steps/);
    expect(planningWorkflowLimitError(workflow(40, 'x'.repeat(1100))))
      .toMatch(/^The workflow plus Specs is [\d,]+ characters; the maximum is 40,000\. Shorten step descriptions or Specs, or split the workflow\.$/);
    expect(planningWorkflowLimitError(interfacePlanningFixtures.short.workflow)).toBeNull();
  });

  it('names refine message and plan-size limits', () => {
    const plan = interfacePlanningFixtures.short.plan;
    expect(planningRefineLimitError(plan, 'm'.repeat(4001))).toBe('Your message is 4,001 characters; the maximum is 4,000.');
    expect(planningRefineLimitError({ ...plan, workflow: workflow(40, 'x'.repeat(1190)) }, 'Add a page'))
      .toMatch(/^The plan plus your message is [\d,]+ characters; the maximum is 48,000\./);
    expect(planningRefineLimitError(plan, 'Add a page')).toBeNull();
  });
});

describe('page ranking', () => {
  const page = (id: string, priority?: string, selected = true) => ({
    id, name: id, kind: 'page', actor: 'User', goal: 'g', description: 'd', rationale: 'r', nodeIds: [], selected,
    ...(priority ? { priority, priorityReason: `${priority} reason` } : {}),
  });
  const plan = (screens: object[]): InterfacePlan => interfacePlanSchema.parse({
    ...interfacePlanningFixtures.short.plan, screens,
  });

  it('preselects core pages first, then supporting, then edge, up to six, in planner order within each', () => {
    const p = plan([page('e1', 'edge'), page('s1', 'supporting'), page('c1', 'core'), page('s2', 'supporting'),
      page('c2', 'core'), page('e2', 'edge'), page('c3', 'core'), page('u1')]);
    expect(defaultPageSelection(p)).toEqual(['c1', 'c2', 'c3', 's1', 's2', 'u1']);
    expect(rankPages(p.screens).map(s => s.id)).toEqual(['c1', 'c2', 'c3', 's1', 's2', 'u1', 'e1', 'e2']);
  });

  it('keeps pages the planner left unselected out, and falls back to the first page', () => {
    expect(defaultPageSelection(plan([page('a', 'core', false), page('b', 'edge')]))).toEqual(['b']);
    expect(defaultPageSelection(plan([page('a', 'core', false), page('b', 'edge', false)]))).toEqual(['a']);
  });

  it('drops an unknown priority instead of rejecting the plan', () => {
    const p = plan([{ ...page('a'), priority: 'high', priorityReason: '' }]);
    expect(p.screens[0].priority).toBeUndefined();
    expect(p.screens[0].priorityReason).toBeUndefined();
  });
});
