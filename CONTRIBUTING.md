# Contributing

Keep Endpoint Atlas small, inspectable, and useful without an account or an external API. A focused issue or pull request with a minimal OpenAPI example is easier to review than a broad support claim.

## Local development

Use Node.js 22+ and Python 3 available as `python` for snippet tests.

```sh
npm ci
npm run dev
npm run verify
```

There are no npm dependencies. `src/core.mjs` contains parsing, operation extraction, request building, and snippet generation. `src/app.mjs` owns the browser interface, and `cli.mjs` uses the same core. The build copies static assets to `dist/`; do not commit that output.

## Changes to serialization

Include a small synthetic fixture and a regression test that demonstrates the actual behavior. Cover invalid or unsupported inputs as well as the happy path. Never execute arbitrary schema content, dereference remote URLs automatically, or introduce model/provider calls into tests. Check the applicable OpenAPI section and update `docs/SUPPORTED_OPENAPI.md` when widening support.

Generated examples should preserve user data through shell, JavaScript, and Python quoting. UI text from a specification must remain text, not HTML. Do not silently generate a partial request when a populated parameter cannot be represented.

For interface changes, manually check keyboard navigation, a narrow viewport, loading an invalid file, missing required fields, copying, and exporting. If visual verification is unavailable, state that limitation in the pull request. Keep fixtures fictional and avoid private specifications, credentials, or copied provider branding.

## Reporting issues

Include the Node version, command or UI action, expected behavior, and the smallest sanitized input that reproduces the problem. Mention whether the issue concerns OpenAPI parsing, generated code, or an API's behavior after you ran the code. Security-sensitive reports follow [SECURITY.md](SECURITY.md).
