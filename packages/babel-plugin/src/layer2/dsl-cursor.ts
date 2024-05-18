/**
 * DSL Cursor for Testy.
 *
 * This module implements a cursor pattern for navigating the AST and finding testy() call sites.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { getLogger } from '@cmdr-dev/testy-shared';
import { findTestyCalls } from './ast-finder.js';

// Module logger
const logger = getLogger('babel-plugin:dsl-cursor');

/**
 * A cursor for navigating testy() DSL call sites in a Babel AST.
 *
 * This class provides an iterator-like interface for finding and processing
 * testy() call sites in a Babel AST.
 */
export class TestyDSLCursor {
    private ast: t.File;
    private testyCalls: NodePath<t.CallExpression>[];
    private currentIndex: number = 0;

    /**
     * Create a new TestyDSLCursor.
     *
     * @param ast The Babel AST to navigate
     */
    constructor(ast: t.File) {
        this.ast = ast;
        this.testyCalls = findTestyCalls(ast);
        logger.debug(`Created cursor with ${this.testyCalls.length} testy() calls`);
    }

    /**
     * Get the total number of testy() calls found.
     */
    get count(): number {
        return this.testyCalls.length;
    }

    /**
     * Check if there are more testy() calls to process.
     */
    hasNext(): boolean {
        return this.currentIndex < this.testyCalls.length;
    }

    /**
     * Get the next testy() call site.
     *
     * @returns The next testy() call NodePath, or null if no more calls
     */
    next(): NodePath<t.CallExpression> | null {
        if (!this.hasNext()) {
            return null;
        }

        const path = this.testyCalls[this.currentIndex];
        this.currentIndex++;
        logger.debug(`Returning testy() call ${this.currentIndex} of ${this.testyCalls.length}`);
        return path;
    }

    /**
     * Reset the cursor to the beginning.
     */
    reset(): void {
        this.currentIndex = 0;
        logger.debug('Cursor reset to beginning');
    }

    /**
     * Process all testy() calls with a callback function.
     *
     * @param callback Function to call for each testy() call
     */
    forEach(callback: (path: NodePath<t.CallExpression>) => void): void {
        this.reset();
        while (this.hasNext()) {
            const path = this.next();
            if (path) {
                callback(path);
            }
        }
    }
}
