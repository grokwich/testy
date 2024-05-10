/**
 * Core types for the Testy verification system.
 * This is a minimal implementation for the POC.
 */
/**
 * Error thrown when verification fails.
 */
export class VerificationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'VerificationError';
    }
}
