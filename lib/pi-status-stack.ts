import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import { IContext } from '../context/IContext';

export type PiStatusStackProps = cdk.StackProps & { context: IContext };

/**
 * One landscape's stack. Empty until Phase 4 (PLAN.md), which adds the Shibboleth distribution, the Function URL,
 * the tables, the attachment bucket, the scheduler, SES and DNS.
 */
export class PiStatusStack extends cdk.Stack {
  readonly context: IContext;

  constructor(scope: Construct, id: string, props: PiStatusStackProps) {
    super(scope, id, props);
    this.context = props.context;
  }
}
