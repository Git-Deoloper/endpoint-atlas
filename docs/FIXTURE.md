# Fictional Research API

`examples/research-api.json` and `scripts/mock.mjs` form a small teaching fixture. The model name and research results are invented. They do not describe a provider, benchmark, model capability, or live research service.

Run `npm run mock` to listen on `127.0.0.1:4400`. Use `MOCK_PORT=4401 npm run mock` in a POSIX shell for a different port, then set the same base URL in the UI or CLI.

| Request | Behavior |
| --- | --- |
| `GET /health` | Returns `status: "ok"` and `mode: "fixture"` |
| `GET /models?limit=10` | Returns one fictional model; `limit=0` gives an empty list; accepted limits are integers from 0 to 100 |
| `GET /models/atlas-small` | Returns metadata stating that no inference engine runs |
| `GET /research/search?q=example` | Requires a nonblank query; echoes at most 200 characters and returns one fictional note |
| `POST /research/notes` | Accepts a JSON object with a nonblank title of at most 500 characters, echoes it, and sets `persisted: false` |

The POST body is limited to 16 KiB. It is not saved. Unknown paths return a JSON 404. The fixture does not implement authentication, CORS, model inference, web search, storage, or the full validation behavior of a real API. Use a terminal client for the fixture; the Atlas UI itself never sends these requests.

For example, after starting the mock:

```sh
curl --globoff --request POST \
  --url http://127.0.0.1:4400/research/notes \
  --header 'Content-Type: application/json' \
  --data-raw '{"title":"Reproduce the baseline","reviewed":false}'
```

The response includes `"persisted": false`. Stopping the process leaves no created records.
