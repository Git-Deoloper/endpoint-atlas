# Security and privacy

Endpoint Atlas is a local request-example builder. It does not execute examples or fetch external OpenAPI references. The browser reads chosen files in memory; the CLI reads local files. There is no analytics, telemetry, credential store, or persistence layer. The optional development and fixture servers bind to `127.0.0.1`.

The static app still loads its code and bundled fixture from the host serving it. Its privacy behavior depends on running a version you trust. `_headers` and the development server provide a restrictive Content Security Policy; static hosts that ignore `_headers` need equivalent configuration.

Copied snippets and exported JSON contain the values entered by the user. A header or query parameter can contain sensitive information even though the application does not add credentials automatically. Review artifacts before sharing them. Executing a snippet is a separate action that can send data to its displayed destination.

Uploaded descriptions are untrusted data. The UI uses text nodes, external references are not downloaded, and request construction rejects several ambiguous or unsupported forms. These boundaries do not constitute a complete OpenAPI validator, an audit of a destination API, or a guarantee that arbitrary specifications are safe to execute.

## Reporting

Do not post private specifications, credentials, or sensitive exploit details in a public issue. If GitHub private vulnerability reporting is enabled for this repository, use **Security → Report a vulnerability**. Otherwise open an issue requesting a private reporting channel without including sensitive details. Include a minimal synthetic reproduction once an appropriate channel is available.

Security fixes are developed against the current default branch. No long-term support or response-time commitment is offered for this initial release.
