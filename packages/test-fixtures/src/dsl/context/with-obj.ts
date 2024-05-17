/**
 * TestyDSL's with object contexts
 *
 * These fixtures demonstrate chains with object context variables.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const objTesty = createTesty({ name: 'testy', enabled: true });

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
 * Validation with simple object property.
 */
export const simpleObjectProperty = () => {
    objTesty(userObj.age >= 18).with("user", userObj);
};

/**
 * Validation with nested object property.
 */
export const nestedObjectProperty = () => {
    objTesty(userObj.settings.theme === 'dark')
        .with("user", userObj)
        .with("theme", userObj.settings.theme);
};

/**
 * Validation with array property.
 */
export const arrayProperty = () => {
    objTesty(userObj.roles.includes('admin'))
        .with("user", userObj)
        .with("roles", userObj.roles);
};

/**
 * Sample testy DSL with object context for use in tests.
 */
export const objectChains = {
    simple: {
        validation: {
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
        validation: {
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
        validation: {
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
