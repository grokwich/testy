import { transformSync } from '@babel/core';
import plugin from './index.js';

function prettyPrint(title: string, code: string, result: string) {
    console.log('\n' + '='.repeat(80));
    console.log(`${title}:`);
    console.log('-'.repeat(40));
    console.log('Input:');
    console.log(code);
    console.log('-'.repeat(40));
    console.log('Output:');
    console.log(result);
    console.log('='.repeat(80) + '\n');
}

async function runTests() {
    // Test production mode
    console.log('\nTesting Production Mode:');
    console.log('NODE_ENV:', process.env.NODE_ENV);

    const prodCode = 'verify(x > 5)';
    process.env.NODE_ENV = 'production';
    const prodResult = transformSync(prodCode, {
        plugins: [[plugin]],
        filename: 'test.ts',
        configFile: false,
        babelrc: false
    })?.code || '';

    prettyPrint('Production Mode Transform', prodCode, prodResult);

    // Test custom verify names
    console.log('\nTesting Custom Verify Names:');
    process.env.NODE_ENV = 'development';

    const customCode = 'assert(x > 5)';
    const customResult = transformSync(customCode, {
        plugins: [[plugin, { verifyNames: ['assert'] }]],
        filename: 'test.ts',
        configFile: false,
        babelrc: false
    })?.code || '';

    prettyPrint('Custom Verify Names Transform', customCode, customResult);

    // Test custom runtime name
    console.log('\nTesting Custom Runtime Name:');

    const runtimeCode = 'verify(x > 5)';
    const runtimeResult = transformSync(runtimeCode, {
        plugins: [[plugin, { runtimeName: '_custom_verify' }]],
        filename: 'test.ts',
        configFile: false,
        babelrc: false
    })?.code || '';

    prettyPrint('Custom Runtime Name Transform', runtimeCode, runtimeResult);

    // Test invalid chain
    console.log('\nTesting Invalid Chain:');

    try {
        const invalidCode = 'verify(x).with("x", 1).msg("test")';
        const invalidResult = transformSync(invalidCode, {
            plugins: [[plugin]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        prettyPrint('Invalid Chain Transform', invalidCode, invalidResult);
    } catch (error) {
        console.log('\nError transforming invalid chain:');
        console.log(error);
    }
}

// Run the tests
runTests().catch(console.error);
