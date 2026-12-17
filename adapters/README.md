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

`npm run new -- adapter <id>` copies `adapters/_template` (with a sample input in `fixtures/sample.json` and a test), then updates the generated `adapters/index.js`. `npm run new-adapter -- <id>` is the same. Put a real input of your product in `fixtures/`, then:

- `npm run plugin -- check adapter <id>`: the interface, each sample passes the contract and gives the same snapshot twice, the boundary lint, your tests.
- `npm run preview -- adapter <id>`: renders each sample into `out/preview/adapter/<id>/`.

See `docs/plugins.md`.
