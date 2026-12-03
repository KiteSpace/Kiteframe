import { beforeEach, describe, expect, it } from 'vitest';
import { collectWorkflowInterfaceContext, workflowToPlanningInput } from '../workflowInterfacePlan';
import { saveProjectPRD, saveWorkflowPRD } from '../kiteframe/utils/prdStorage';
import { MAX_INTERFACE_CONTEXT_CHARS } from '@shared/interfacePlan';

describe('workflow planning context', () => {
  beforeEach(() => localStorage.clear());
  it('includes Specs for disconnected groups stored under the source project identity', () => {
    saveProjectPRD('project', {
      projectId: 'project', projectName: 'Billing', sections: [{ id: 'overview', title: 'Overview', content: 'Membership and invoices.' }],
      manualEditedAt: {}, generatedAt: 1, version: 1,
    });
    saveWorkflowPRD('project', 'invoices-group', {
      workflowId: 'invoices-group', workflowName: 'Invoices',
      sections: [{ id: 'invoice-fields', title: 'Fields', content: 'Invoice number, due date, amount.' }],
      manualEditedAt: {}, generatedAt: 1, version: 1,
    });
    const context = collectWorkflowInterfaceContext({ id: 'browser-tab', name: 'Billing', projectUuid: 'project' });
    expect(context).toContain('Invoice number');
    expect(context).toContain('Membership and invoices');
    expect(context).not.toContain('generatedAt');
  });
  it('condenses oversized Specs per section instead of cutting the JSON', () => {
    saveProjectPRD('project', {
      projectId: 'project', projectName: 'Large Specs', sections: [{ id: 'large', title: 'Large', content: 'x'.repeat(20000) }],
      manualEditedAt: {}, generatedAt: 1, version: 1,
    });
    const context = collectWorkflowInterfaceContext({ id: 'tab', name: 'Workflow', projectUuid: 'project' });
    expect(context.length).toBeLessThanOrEqual(MAX_INTERFACE_CONTEXT_CHARS);
    expect(context).toMatch(/^\[CONTEXT CONDENSED/);
    expect(JSON.parse(context.slice(context.indexOf('\n') + 1)).projectSpec.sections[0]).toMatchObject({ title: 'Large', condensed: true });
  });
  it('names the limit that was hit before any request is made', () => {
    const many = Array.from({ length: 230 }, (_, i) => ({ id: `s${i}`, data: { label: `Step ${i}` } })) as any;
    expect(() => workflowToPlanningInput(many, [])).toThrow('This workflow has 230 steps; the maximum is 200. Split it into smaller workflows.');
    const long = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, data: { label: `Step ${i}`, description: 'x'.repeat(1100) } })) as any;
    expect(() => workflowToPlanningInput(long, [])).toThrow(/^The workflow plus Specs is [\d,]+ characters; the maximum is 40,000\./);
  });

  it('never silently clips a source step description', () => {
    expect(() => workflowToPlanningInput([{
      id: 'node', position: { x: 0, y: 0 },
      data: { label: 'Review', description: 'x'.repeat(2000) },
    }], [], 'Review')).toThrow();
  });
});
