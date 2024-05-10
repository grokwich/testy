# Testy Project Layout

This document describes the physical layout and package structure of the Testy project.

## Package Structure

The project is organized as a TypeScript pnpm monorepo using Turborepo for build orchestration. All packages are scoped under the `@cmdr-dev` namespace.

### Main Package

- `@cmdr-dev/testy` - Main package that users install
  - Exports the public API
  - Re-exports functionality from internal packages
  - Contains integration tests
  - Hosts shared development dependencies

### Internal Packages

These packages are not published independently but are used internally by the main package:

- `@cmdr-dev/testy-core`
  - Core types and interfaces
  - Verification pipeline
  - Runtime verification
  - No dependencies on other internal packages
  - No test dependencies

- `@cmdr-dev/testy-babel-plugin`
  - Babel transformation logic
  - Depends on core for types
  - Transforms verify() calls into runtime structures
  - No test dependencies

- `@cmdr-dev/testy-babel-plugin-test` (private)
  - Test runner for verify() transformations
  - Contains babel-specific test utilities
  - Contains transformation tests
  - Runtime dependencies on core and babel-plugin
  - No packages depend on it

- `@cmdr-dev/testy-test-utils` (private)
  - General test utilities
  - No dependencies on other packages
  - Used as a devDependency by other packages

## Dependency Graph

```mermaid
graph TD
    A[@cmdr-dev/testy] --> B[@cmdr-dev/testy-core]
    A --> D[@cmdr-dev/testy-babel-plugin]
    
    D --> B
    
    subgraph test [Test Dependencies]
        G[@cmdr-dev/testy-babel-plugin-test] --> B
        G --> D
    end
```

## Package Dependencies

To avoid circular dependencies:

1. Core package (`@cmdr-dev/testy-core`):
   - Contains shared types and interfaces
   - Contains runtime verification logic
   - No dependencies on other internal packages
   - No test dependencies

2. Babel plugin (`@cmdr-dev/testy-babel-plugin`):
   - Depends on core for types
   - No test dependencies

3. Babel plugin test (`@cmdr-dev/testy-babel-plugin-test`):
   - Private package, not published
   - Runtime dependencies on core and babel-plugin
   - Contains test runner for verify() transformations
   - Contains transformation tests
   - No packages depend on it

4. Test utils (`@cmdr-dev/testy-test-utils`):
   - Private package, not published
   - No dependencies on other packages
   - Contains general test utilities
   - Used as a devDependency by other packages

## Directory Structure

```
/
├── docs/                    # Documentation
├── packages/                # Package source code
│   ├── core/               # @cmdr-dev/testy-core
│   ├── babel-plugin/       # @cmdr-dev/testy-babel-plugin
│   ├── babel-plugin-test/  # @cmdr-dev/testy-babel-plugin-test
│   └── test-utils/         # @cmdr-dev/testy-test-utils
├── examples/               # Example projects
├── .editorconfig          # Editor configuration
├── .gitignore             # Git ignore rules
├── package.json           # Root package.json with shared dev deps
├── pnpm-workspace.yaml    # PNPM workspace config
├── tsconfig.base.json     # Base TypeScript config
└── turbo.json             # Turborepo config
```

## Build System

The project uses Turborepo for build orchestration:

1. Each package defines its own build pipeline in package.json:
   - `build`: Compile TypeScript
   - `test`: Run tests
   - `clean`: Clean build artifacts

2. Root turbo.json defines the task dependencies:
   ```json
   {
     "pipeline": {
       "build": {
         "dependsOn": ["^build"],
         "outputs": ["dist/**"]
       },
       "test": {
         "dependsOn": ["build"],
         "outputs": ["coverage/**"]
       },
       "clean": {
         "cache": false
       }
     }
   }
   ```

3. PNPM workspace manages package dependencies:
   ```yaml
   packages:
     - 'packages/*'
   ```

## Best Practices

1. Keep core package lean and dependency-free
2. Maintain clear package boundaries
3. Keep test code in dedicated test packages
4. Never create circular dependencies between packages
5. Share types through the core package
6. Keep test utilities in appropriate packages
7. Document public APIs in the main package

## Package Responsibilities

### Core Package
- Define core types and interfaces
- Implement runtime verification
- Export verification pipeline
- No dependencies on other packages
- No test dependencies

### Babel Plugin
- Transform verify() calls
- Generate runtime structures
- Depends only on core types at runtime
- No test dependencies

### Babel Plugin Test
- Private package, not published
- Implement verify() test runner
- Provide babel-specific test helpers
- Contains transformation tests
- Runtime dependencies on core and babel-plugin
- No packages depend on it

### Test Utils
- Private package, not published
- Provide general test helpers
- No dependencies on other packages
- Used as devDependency where needed

## Development Dependencies

Development dependencies are centralized in the root package.json to ensure consistent tooling across all packages:

- TypeScript and related tools
- Testing frameworks (Vitest)
- Build tools (Turborepo)
- Type definitions (@types/*)
- Babel development dependencies

Individual packages only maintain:
- Runtime dependencies specific to that package
- Peer dependencies that define compatibility
- Workspace dependencies on other internal packages
