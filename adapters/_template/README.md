# __ID__ adapter

What data this adapter reads and what village it makes. Replace this text.

Public entry: `adapters/__ID__/index.js`, default export `{ id, version, toSnapshot(input, opts) }`.

## Input

Describe the input shape.

## Mapping

| Your data | Village |
| --- | --- |
| item | agent |
| group | project (island) |
| busy | bucket `building`, else `resting` |

## Test

`node --test adapters/__ID__`
