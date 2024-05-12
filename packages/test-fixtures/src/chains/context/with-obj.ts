/**
 * Verification chains with object contexts
 *
 * These fixtures demonstrate chains with object context variables.
 */

import { createVerify } from '@cmdr-dev/testy-core';

export const objVerify = createVerify({ name: 'verify', enabled: true });

/**
 * Example object for use in tests
 */
export const userObj = {
    name: 'Test User',
    age: 30,
    isActive: true,
    roles: ['user', 'admin'],
    settings: {
        theme: 'dark',
        notifications: true
    }
};

/**
 * Verification with simple object property.
 */
export const simpleObjectProperty = () => {
    objVerify(userObj.age >= 18).with("user", userObj);
};

/**
 * Verification with nested object property.
 */
export const nestedObjectProperty = () => {
    objVerify(userObj.settings.theme === 'dark')
        .with("user", userObj)
        .with("theme", userObj.settings.theme);
};

/**
 * Verification with array property.
 */
export const arrayProperty = () => {
    objVerify(userObj.roles.includes('admin'))
        .with("user", userObj)
        .with("roles", userObj.roles);
};

/**
 * Sample verification chains with object context for use in tests.
 */
export const objectChains = {
    simple: {
        verify: {
            expression: 'user.age >= 18',
            loc: [1, 10]
        },
        with: [
            {
                name: 'user',
                expression: 'userObj',
                loc: [1, 20]
            }
        ]
    },
    nested: {
        verify: {
            expression: 'user.settings.theme === "dark"',
            loc: [1, 10]
        },
        with: [
            {
                name: 'user',
                expression: 'userObj',
                loc: [1, 20]
            },
            {
                name: 'theme',
                expression: 'userObj.settings.theme',
                loc: [1, 30]
            }
        ]
    },
    array: {
        verify: {
            expression: 'user.roles.includes("admin")',
            loc: [1, 10]
        },
        with: [
            {
                name: 'user',
                expression: 'userObj',
                loc: [1, 20]
            },
            {
                name: 'roles',
                expression: 'userObj.roles',
                loc: [1, 30]
            }
        ]
    }
};
