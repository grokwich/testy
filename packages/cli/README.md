# @grokwich/testy-cli

Command-line interface for transforming Testy DSL expressions into runtime validation calls.

## Installation

```bash
npm install -g @grokwich/testy-cli
```

Or use without installing:

```bash
npx @grokwich/testy-cli transform src/**/*.js
```

## Usage

### Transform Command

Transform files containing Testy DSL expressions:

```bash
# Basic usage
testy-cli transform src/**/*.js --output dist/

# Transform TypeScript files with ESM imports
testy-cli transform "src/*.ts" --format esm --verbose

# Dry run to see what would be transformed
testy-cli transform . --dry-run

# Transform without generating imports (useful for custom setups)
testy-cli transform src/ --no-imports --overwrite
```

### Available Commands

- `transform` (alias: `t`) - Transform files containing Testy DSL
- `config init` - Generate a Testy configuration file (`-f, --format <ts|js|json>`, `-o, --output <file>`, `--force`, `--minimal`)
- `info` - Show information about Testy CLI
- `watch` (alias: `w`) - Watch mode (coming soon)

### Transform Options

- `-o, --output <dir>` - Output directory for transformed files
- `--no-preserve-structure` - Flatten output files (don't preserve directory structure)
- `-f, --format <format>` - Module format for imports: `esm`, `cjs`, `auto` (default: `auto`)
- `--no-imports` - Don't include import statements for runtime functions
- `--overwrite` - Overwrite existing output files
- `--dry-run` - Show what would be transformed without writing files
- `-v, --verbose` - Show detailed output
- `-e, --extensions <exts>` - File extensions to process (default: `.js,.jsx,.ts,.tsx,.mjs,.cjs`)

## Examples

### Basic Transformation

Transform all JavaScript files in `src/` and output to `dist/`:

```bash
testy-cli transform src/**/*.js --output dist/
```

### TypeScript with ESM

Transform TypeScript files and force ESM import format:

```bash
testy-cli transform "src/**/*.ts" --format esm --output build/
```

### In-Place Transformation

Transform files in place (overwrites original files):

```bash
testy-cli transform src/ --overwrite
```

### Dry Run

See what would be transformed without modifying files:

```bash
testy-cli transform . --dry-run --verbose
```

### Custom Extensions

Process only specific file extensions:

```bash
testy-cli transform src/ --extensions ".js,.mjs" --output dist/
```

## Input Formats

The CLI processes files containing Testy DSL expressions like:

```javascript
// Before transformation
import { testy } from '@grokwich/testy';

function validateUser(user) {
    testy(user.age >= 18)
        .msg("User must be at least 18 years old")
        .with("age", user.age);
}
```

```javascript
// After transformation
import { __testy_validate } from '@grokwich/testy-runtime';

function validateUser(user) {
    __testy_validate({
        testy: {
            code: "user.age >= 18",
            loc: [3, 10],
            nodes: {
                1: [null, null, (ctx, res) => res[2] >= res[4]],
                2: [1, [0, 8], (ctx, res) => res[3].age],
                3: [2, [0, 4], (ctx, res) => ctx.user],
                4: [1, [12, 2], (ctx, res) => 18]
            }
        },
        with: [{
            name: "age",
            code: "user.age",
            loc: [5, 21],
            nodes: {
                1: [null, null, (ctx, res) => res[2].age],
                2: [1, [0, 4], (ctx, res) => rctx.user]
            }
        }],
        msg: {
            template: "User must be at least 18 years old",
            loc: [4, 13]
        }
    });
}
```

## Programmatic API

You can also use the CLI programmatically:

```javascript
import { transformFiles, TransformConfig } from '@grokwich/testy-cli';

const config: TransformConfig = {
    input: ['src/**/*.js'],
    outputDir: 'dist/',
    moduleFormat: 'esm',
    verbose: true
};

const results = await transformFiles(config);
console.log(`Transformed ${results.length} files`);
```

## Integration with Build Tools

### Package.json Scripts

```json
{
  "scripts": {
    "build": "testy-cli transform src/ --output dist/ --format esm",
    "build:watch": "nodemon --exec \"npm run build\" --ext js,ts",
    "transform": "testy-cli transform",
    "transform:dry": "testy-cli transform . --dry-run"
  }
}
```

### CI/CD Integration

```yaml
# GitHub Actions example
- name: Transform Testy DSL
  run: |
    npm install -g @grokwich/testy-cli
    testy-cli transform src/ --output dist/ --format esm
```

## Error Handling

The CLI provides detailed error reporting:

- Exit code 0: All transformations succeeded
- Exit code 1: One or more transformations failed
- Verbose mode shows detailed error messages and stack traces

## Supported File Types

- JavaScript (`.js`, `.mjs`, `.cjs`)
- TypeScript (`.ts`)
- JSX/TSX (`.jsx`, `.tsx`)

## Module Format Detection

When using `--format auto` (default), the CLI automatically detects the appropriate module format:

1. Checks for existing ES module imports in the file
2. Checks for CommonJS requires in the file
3. Defaults to ESM if detection is inconclusive

## Performance

The CLI is optimized for batch processing:

- Processes files in parallel when possible
- Only transforms files that actually contain Testy DSL
- Provides progress indicators for large file sets
- Minimal memory footprint for large codebases

## License

MIT
