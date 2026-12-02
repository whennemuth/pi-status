#!/usr/bin/env node
/**
 * The CDK app: one stack per landscape, from that landscape's context file.
 *
 *   npx cdk synth -c landscape=staging      reads context/staging.context.json (else context/context.json)
 *
 * With neither file, the placeholder context/example.context.json is used so synth still works (with a warning); its
 * placeholder account matches no credentials, so a deploy of it is refused.
 */
import * as cdk from 'aws-cdk-lib/core';
import { loadContext } from '../context/loadContext';
import { PiStatusStack } from '../lib/pi-status-stack';

const app = new cdk.App();
const landscape: string | undefined = app.node.tryGetContext('landscape') ?? process.env.LANDSCAPE;
const { context, file, example } = loadContext(landscape);
if (example) {
  console.warn(`No context file for ${landscape ? `the ${landscape} landscape` : 'a landscape'}: synthesizing from ${file}, ` +
    'which holds placeholder values only and must not be deployed.');
}

const { STACK_ID, ACCOUNT, REGION, TAGS } = context;
const stack = new PiStatusStack(app, `${STACK_ID}-${TAGS.Landscape}`, {
  context,
  env: { account: ACCOUNT, region: REGION },
  description: `PI Status Request App (${TAGS.Landscape})`
});
Object.entries(TAGS).forEach(([key, value]) => {
  if (value) {
    cdk.Tags.of(stack).add(key, value);
  }
});
if (example) {
  // A warning, since an error would fail synth too. A deploy is refused anyway: the example names the placeholder
  // account 123456789012, which no credentials match
  cdk.Annotations.of(stack).addWarningV2('pi-status:example-context',
    'Synthesized from context/example.context.json (placeholder values): create a context file for this landscape before deploying.');
}
