import { VerifyConfig } from './types.js';

export class VerificationError extends Error {
  constructor(public options: {
    config: VerifyConfig;
    value: unknown;
    message?: string;
    context?: string;
    withValues?: Record<string, unknown>;
    evaluationSteps?: string;
  }) {
    super(options.message || 'Verification failed');
    this.name = 'VerificationError';
  }
}
