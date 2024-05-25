# Bug Simulation Scenarios

This directory will contain simulated real-world bug scenarios to demonstrate how Testy catches bugs early with rich debugging context.

## Planned Scenarios (Phase 5)

- **data-corruption.js** - Malformed data injection and detection
- **race-conditions.js** - Concurrent operation conflicts  
- **api-violations.js** - External API contract breaks
- **business-rule-breaks.js** - Business logic violations

## Bug Categories

1. **Data Corruption**: Invalid orders, negative pricing, corrupted inventory
2. **Race Conditions**: Concurrent updates, timing conflicts
3. **API Contract Violations**: External service format changes
4. **Business Rule Violations**: Discount limits, payment restrictions
5. **State Inconsistencies**: Order/inventory mismatches

Each scenario will show:
- How the bug manifests
- How Testy catches it early
- Rich debugging information provided
- Comparison with traditional error handling

Implementation coming in **Phase 5: Bug Simulation**.
