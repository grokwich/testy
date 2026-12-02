# Checkout example

A small checkout flow that uses Testy contract checks, compiled with the Testy CLI.

```bash
pnpm demo                        # from the repository root: build, compile, run
pnpm demo --steps                # numbered step-list report instead of the tree
TESTY_ENV=production pnpm demo   # testy() checks erased at build time, assert() logs and continues
```

- `src/checkout.js`: the code under contract (`applyCoupon`, `placeOrder`)
- `src/main.js`: runs four scenarios and prints each failure report

The `demo` script runs `testy-cli transform 'src/**/*.js' --output dist --overwrite` and then `node dist/main.js`. The compiled files keep the source line numbers, so report locations match `src/`.
