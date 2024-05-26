/**
 * Simple test to demonstrate template variable highlighting
 */

import { overrideTestyConfig } from '@cmdr-dev/testy-shared';
import { formatMessageWithVariablesColored } from '../layer6/format-utils.js';
import { colors } from '@cmdr-dev/testy-shared';

// Ensure colors are enabled
overrideTestyConfig({
    format: {
        colors: true
    }
});

console.log('='.repeat(60));
console.log('Template Variable Highlighting Test');
console.log('='.repeat(60));

// Test the template formatting function directly
const message = "FAILED: User #{userName} (age #{userAge}) must be at least #{minAge}";
const context = {
    userName: 'Bob',
    userAge: 16,
    minAge: 21
};

console.log('\n📋 Input:');
console.log('Message template:', message);
console.log('Context:', context);

console.log('\n🎨 Formatted Output:');
const result = formatMessageWithVariablesColored(message, context, colors);
console.log(result);

console.log('\n🔍 Analysis:');
console.log('- Template variables should be highlighted in yellow');
console.log('- "FAILED:" should be in red');
console.log('- Values "Bob", "16", "21" should be yellow');

console.log('\n' + '='.repeat(60));
