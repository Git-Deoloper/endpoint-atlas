# Endpoint Atlas

**Open an OpenAPI file. Find an endpoint. Prepare a request you can inspect.**

Endpoint Atlas is a small, local workspace for OpenAPI 3.0 and 3.1 JSON. Search an API's operations, fill supported parameters, edit a JSON body, and copy a cURL, JavaScript, or Python example. A command-line interface uses the same request builder.

There is no account, API key, paid service, or runtime dependency. The app does not upload specifications or send the generated requests. Its included Research API is a **fictional local fixture**, useful for learning the workflow without a real AI provider.

## Start in a minute

Requires **Node.js 22 or newer**. Run from a checkout:

```sh
git clone https://github.com/Git-Deoloper/endpoint-atlas.git
cd endpoint-atlas
npm run dev
```

Open **http://127.0.0.1:4173**. The bundled example loads automatically. Choose **Open OpenAPI JSON** to use a file of your own, then select an operation, edit its fields, and switch between the code tabs. **Export request JSON** saves the method, URL, headers, and body for inspection.

The repository has no npm dependencies, so an install step is unnecessary for local use. Use `PORT=5000 npm run dev` to choose another port in a POSIX shell. The development server binds to loopback only.

### Try the fictional API

In a second terminal:

```sh
npm run mock
```

The mock listens on **http://127.0.0.1:4400**. A request you run explicitly can reach it:

```sh
curl --globoff http://127.0.0.1:4400/health
```

It returns `{"status":"ok","mode":"fixture"}`. The other fixtures list one invented model, look up that model, search one fictional research note, and echo a validated note. No model runs, no external research occurs, and nothing is persisted. See [the fixture guide](docs/FIXTURE.md).

## Use the CLI

List operations:

```sh
node cli.mjs examples/research-api.json
```

Prepare a search request:

```sh
node cli.mjs examples/research-api.json \
  --endpoint 'GET /research/search' \
  --values '{"query:q":"agent evaluation"}' \
  --format curl
```

Inspect a request as JSON, preserving a server's base path:

```sh
node cli.mjs examples/research-api.json \
  --endpoint 'GET /models/{modelId}' \
  --base-url https://api.example.com/v1 \
  --values '{"path:modelId":"atlas-small"}' \
  --format json
```

Generate a Python example with the fixture's suggested JSON body:

```sh
node cli.mjs examples/research-api.json \
  --endpoint 'POST /research/notes' \
  --format python
```

These commands **print text only**. They never execute a generated snippet. Formats are `curl` (the default), `javascript`, `python`, and `json`. `--body-file note.json` supplies a body instead of the suggested example. `--values` is an object whose keys are `path:name`, `query:name`, or `header:name`. An explicit empty value omits an optional parameter; required values must be provided. See `node cli.mjs --help` and [the supported subset](docs/SUPPORTED_OPENAPI.md).

The shell examples use POSIX quoting. Python snippets use the Python 3 standard library. JavaScript snippets use `fetch` and top-level `await`, suitable for a Node.js 22+ ES module; browser execution also depends on that browser's HTTP restrictions and the destination's CORS policy. cURL snippets target a POSIX shell, with URL globbing disabled.

## What this release does

| Capability | Scope |
| --- | --- |
| Browse | Search paths, descriptions, summaries, and tags; filter by HTTP method; display response descriptions |
| Read files | OpenAPI **3.0.x / 3.1.x JSON**, up to **5 MiB** and **2,000 operations** |
| Resolve references | Local `#/…` JSON Pointer references only; external references are never fetched |
| Choose a server | First operation, path, or document server, in that precedence order; declared string variable defaults; editable absolute HTTP(S) URL |
| Prepare parameters | Scalar string, integer, number, and boolean values; `simple` path/header and `form` query serialization |
| Prepare bodies | `application/json` only, up to 5 MiB; editable examples and basic schema-derived suggestions |
| Export | Request JSON and cURL, JavaScript, or Python source text |
| Work locally | Static browser app, CLI, loopback development server, and optional fictional mock |

This is an **initial release with a deliberately limited OpenAPI subset**, not a complete specification validator or HTTP client. YAML, Swagger 2.0, OpenAPI 3.2, remote references, array/object parameters, cookie parameters, multipart/form bodies, OAuth flows, and automatic credential insertion are outside this release. Unsupported populated parameters fail explicitly. JSON body suggestions are a starting point, not proof that a body satisfies its schema.

The [support document](docs/SUPPORTED_OPENAPI.md) records additional limits, including number precision, optional empty values, authentication declarations, and ambiguous parameter schemas.

## Privacy and request execution

The browser loads this app's static files and bundled example from the server hosting it. Selected files are read in memory with the File API. There is no analytics, telemetry, local storage, cloud sync, or API request button. The CLI reads local files and writes to stdout/stderr.

Values you enter appear in copied code and exported JSON. Review those artifacts before sharing or executing them. Credentials are not added automatically. If you run an example yourself, the resulting network request is made by your chosen tool; the fixture is the only API server included here. See [SECURITY.md](SECURITY.md) for reporting and scope.

## Build and contribute

```sh
npm ci
npm run verify
```

`verify` runs the Node test suite and copies the static application into `dist/`. The tests also require a `python` executable running Python 3 for Python snippet syntax and round-trip checks. No provider account, external API, or model is needed. The test suite never executes the Python request code; the JavaScript snippet test supplies a stubbed `fetch`.

The build can be served by a static host that supports JavaScript modules. `_headers` supplies a restrictive Content Security Policy for hosts that recognize that format; configure equivalent headers elsewhere. `npm run dev` serves the source checkout, not `dist/`. No deployment is performed by the build or CI.

Contributions should include a small fixture and regression test when changing serialization. Read [CONTRIBUTING.md](CONTRIBUTING.md) before widening support. Source and generated original assets are licensed under [MIT](LICENSE).
