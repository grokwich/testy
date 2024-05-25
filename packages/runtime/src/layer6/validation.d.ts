/**
 * Layer 6: Runtime validation system for Testy.
 */
import { TestyScript } from "../../../core/src/index.js";
/**
 * Evaluates a TestyScript and throws an error if validation fails.
 *
 * @param testyScript The TestyScript to evaluate
 * @param context Optional context object with values
 * @returns true if validation succeeds, never returns false (throws instead)
 * @throws ValidationError if validation fails
 */
export declare function __testy_validate(testyScript: TestyScript | undefined, context?: Record<string, any>): boolean;
//# sourceMappingURL=validation.d.ts.map