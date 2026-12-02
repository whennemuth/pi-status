import * as cdk from 'aws-cdk-lib/core';
import { Template } from 'aws-cdk-lib/assertions';
import { loadContext } from '../context/loadContext';
import { PiStatusStack } from '../lib/pi-status-stack';

describe('the CDK app', () => {
  it('falls back to the example context when a landscape has no context file', () => {
    const { context, example } = loadContext('no-such-landscape');
    expect(example).toBe(true);
    expect(context.STACK_ID).toBe('pi-status');
  });

  it('synthesizes a landscape stack from the example context', () => {
    const { context } = loadContext('no-such-landscape');
    const app = new cdk.App();
    const stack = new PiStatusStack(app, `${context.STACK_ID}-${context.TAGS.Landscape}`, { context });
    // Empty until Phase 4; this proves the context types and the stack wire together
    expect(Template.fromStack(stack).toJSON()).toBeDefined();
  });
});
