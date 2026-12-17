# Adapters

An adapter turns the data of one product into a village snapshot. It is a pure function: same input, same output.

## Interface

Each `adapters/<id>/index.js` default-exports:

```js
export default { id, version, toSnapshot(input, opts) }
```

- `id`: the folder name.
- `version`: the adapter's own version string.
- `toSnapshot(input, opts)`: returns a `SnapshotView`. Build it with `toSnapshotView(source, { now: opts.now })` from `../../contract/index.js`, so the contract validator checks the result and a mistake gives an error that says what to fix.

## Rules

- Import only `../../contract/index.js` and files of your own folder. Never import `engine/`, `render/`, `host/`, or another adapter or overlay.
- No `Math.random`. No `Date.now` in a pure function: take `now` as an argument.
- Do not pass private text (messages, transcripts) into agent fields.

## Add one

`npm run new-adapter <id>` copies `adapters/_template`, then updates the generated `adapters/index.js`. Test only your area with `node --test adapters/<id>`.
