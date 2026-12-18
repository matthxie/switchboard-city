# Islands

One file per engineer: `islands/<handle>.json`. It says how your island looks when the village draws every engineer
on an island of their own (the Switchboard adapter with `islands: true`).

```json
{ "v": 1, "handle": "ana", "github": "ana-x", "name": "Ana Rock", "world": "agentville.dusk" }
```

| Field | Required | Meaning |
|---|---|---|
| `v` | no (default 1) | The file version. Write `1`. |
| `handle` | yes | Your engineer handle: lower-case letters, digits and `-`, at most 39 characters. The file name is `<handle>.json`. |
| `github` | no | Your GitHub login. CODEOWNERS uses it, so you can change your own file. |
| `name` | no | Your island's name, shown on its sign in place of your handle. One line, at most 40 characters. |
| `world` | no | The look of your island: a registered world id (`npm run plugin -- list world`), for example `agentville.dusk`. |
| `decor` | no | Not used yet. Leave it out, or write `[]`. |

No other keys are allowed. `npm run check` checks every file with `islands/schema.js` (the same rules an app can import)
and that each file has its CODEOWNERS line.

## Add yours

```sh
npm run new -- island <handle> --github <your-login>
```

This writes `islands/<handle>.json` and adds `/islands/<handle>.json @<your-login> @qin2500 @matthxie` to
`.github/CODEOWNERS`. After that you own your file: a change to it needs your review or a maintainer's. Add `name` or
`world` if you like, then run `npm run check`.
