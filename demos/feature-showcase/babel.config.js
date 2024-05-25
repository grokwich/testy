module.exports = {
    presets: [
        ['@babel/preset-env', {
            targets: { node: '18' },
            modules: false  // Keep ES modules for better tree shaking
        }],
        '@babel/preset-typescript'
    ],
    plugins: [
        ['@cmdr-dev/testy-babel-plugin', {
            // Testy plugin configuration
            environment: 'development',
            enableAssert: true,
            enableTesty: true,
            verboseLogging: true
        }]
    ]
};
