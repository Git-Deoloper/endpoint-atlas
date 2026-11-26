# Supported OpenAPI subset

Endpoint Atlas 0.1.0 prepares examples from a subset of OpenAPI. Its implementation follows the relevant concepts in the official [OpenAPI 3.0.4 specification](https://spec.openapis.org/oas/v3.0.4.html) and [OpenAPI 3.1.1 specification](https://spec.openapis.org/oas/v3.1.1.html). It does not implement every requirement in those documents or validate an entire description against an OpenAPI schema.

## Document and reference handling

- Input is JSON with an `openapi` version matching `3.0.x` or `3.1.x` and a `paths` object. YAML must be converted separately. Specifications over 5 MiB or with more than 2,000 operations are rejected.
- Operations are read for GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, and TRACE. Some execution environments restrict methods such as TRACE; listing an operation does not guarantee that every generated client can execute it.
- Local `#/…` references use percent decoding and JSON Pointer `~0` / `~1` escapes. Inherited JavaScript properties are not reference targets. Cycles and reference chains of more than 24 expansion steps are rejected. A `$ref` resolves to its target; sibling-key merging and JSON Schema `$id` / `$anchor` semantics are not implemented.
- Referenced path items, parameters, request bodies, examples, response descriptions, and basic schemas can be expanded when used. External references are rejected on access, not downloaded. An unused remote reference can therefore remain in a document without affecting unrelated operations.
- Callbacks, links, webhooks, and discriminators are not expanded into operations. Response bodies are not validated or rendered as models.

## Servers and paths

The first server is selected from the operation's `servers`, otherwise the path item's, otherwise the document's. Server variables require string defaults. An empty or missing server list leaves the server field blank; enter an absolute URL manually. Relative server URLs are not resolved against the app's origin.

Only absolute HTTP(S) URLs without credentials, query strings, or fragments are accepted. A base path such as `https://example.com/v1` is retained when `/models` is appended. URL serialization uses the platform `URL` implementation, including percent encoding for Unicode path text.

Paths must begin with `/`. Whitespace, control characters, backslashes, query/fragment delimiters, malformed percent escapes, unbalanced placeholders, and literal or percent-encoded dot-only path segments are rejected. Every path placeholder needs a matching path parameter; a path parameter must have a matching placeholder. A supplied value of `.` or `..` is rejected to avoid path normalization changing its meaning.

## Parameters

Path-level and operation-level parameters are combined by location and name; the operation definition overrides the path definition. Local parameter references are supported.

| Location | Supported serialization | Limits |
| --- | --- | --- |
| Path | `simple`, scalar | Values are percent encoded; always required |
| Query | `form`, scalar | `URLSearchParams` encoding; `allowReserved: true` is rejected when populated |
| Header | `simple`, scalar | Valid HTTP token names and printable ASCII values only; duplicate case-insensitive names are rejected |
| Cookie | None | A populated cookie parameter stops generation |

Supported scalar schema types are `string`, `integer`, `number`, and `boolean`. OpenAPI 3.1 nullable type arrays such as `["integer", "null"]` retain validation of their one non-null type. Optional null/empty inputs mean omission; this tool does not emit a literal null or a deliberately empty parameter value. OpenAPI 3.0 `nullable` does not change that behavior. Integer inputs must contain digits with an optional leading minus sign. Numbers must be finite; boolean inputs must be `true` or `false`.

Array/object parameters, multiple non-null types, `oneOf` / `anyOf` / `allOf` parameter schemas, `content`-based parameters, and nondefault serialization styles require manual implementation. The generator refuses those when a value would be sent. Leaving an unsupported optional parameter blank omits it. `explode` has no effect on supported scalar values.

The builder rejects CR, LF, and NUL in parameter values. `Host`, `Content-Length`, and `Cookie` header parameters require manual implementation. OpenAPI-reserved `Accept`, `Content-Type`, and `Authorization` parameter definitions are ignored, case-insensitively: the builder sets JSON content headers and leaves authentication to the caller. Other client-specific header restrictions may still apply when an example is executed.

Suggested parameter values come from the parameter's `example`, its first `examples` entry, or its schema's `default`, `example`, or first enum value. A false or zero example is preserved. Without a suggestion the field is blank. Schema constraints such as ranges, patterns, enum membership, formats, and string lengths are not fully validated.

## JSON bodies and suggestions

Only the exact `application/json` content key is supported for bodies. Explicit media examples take precedence. Otherwise a small example builder uses schema examples, defaults, enum values, simple object properties, one array item, and primitive placeholders. It chooses the first `oneOf` / `anyOf` branch, omits `readOnly` properties, limits object expansion to 100 properties, and stops expanding after five nested schema levels. `allOf` merging and other JSON Schema composition rules are not implemented.

Suggestions do not enforce required fields, conditional schemas, formats, bounds, or relationships. Check and edit a suggested body before using it. Valid JSON is accepted without schema validation. GET/HEAD bodies, multipart bodies, form encoding, and binary uploads require manual implementation. A required JSON body cannot be blank. Body text is limited to 5 MiB.

JavaScript's JSON parser uses IEEE-754 numbers. Nonfinite results such as `1e400` are rejected, but integers beyond the safe integer range can lose precision and duplicate JSON keys use the last value. Represent exact large identifiers as strings in your own contract and input where appropriate. This tool is not a lossless JSON editor.

## Authentication and outputs

Security declarations are displayed as a reminder. API keys, bearer tokens, OAuth, signing, and environment-variable substitution are not implemented. Optional security alternatives such as an empty object can make authentication optional even when the reminder appears; consult the API's documentation.

Generated cURL commands use POSIX shell quoting and `--globoff`. Generated JavaScript uses `fetch` with top-level `await`; generated Python uses `urllib.request` with a 30-second timeout. Both print response text. They are examples, not an SDK: there are no retries, pagination, streaming helpers, provider adapters, or comprehensive response decoding. JSON export is a request description, not HAR, a Postman collection, or an executable workflow.

No output is executed by Endpoint Atlas. Generating a request does not establish whether a server exists, whether credentials are sufficient, whether an API is free, or whether any current provider offers that endpoint.
