export const MAX_BYTES = 5 * 1024 * 1024;
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const ignoredHeaders = new Set(['accept', 'content-type', 'authorization']);

function finiteJson(text) {
  return JSON.parse(text, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Numbers must be finite.');
    return value;
  });
}

function validatePath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || /[\s\\?#\x00-\x1f\x7f]/u.test(path)) throw new Error('Paths must start with / and contain no whitespace, backslash, query, fragment, or control characters.');
  if (/%(?![0-9a-f]{2})/i.test(path)) throw new Error('A path contains invalid percent encoding.');
  if (path.split('/').some(part => ['.', '..'].includes(part.replace(/%2e/ig, '.')))) throw new Error('Dot-only path segments are not supported.');
  if (/[{}]/.test(path.replace(/\{[^{}]+\}/g, ''))) throw new Error('A path contains an invalid placeholder.');
}

export function parseSpec(text) {
  if (new TextEncoder().encode(text).byteLength > MAX_BYTES) throw new Error('The specification must be 5 MiB or smaller.');
  let spec;
  try { spec = finiteJson(text); } catch { throw new Error('Choose a valid OpenAPI JSON file with finite numbers. YAML must be converted to JSON first.'); }
  if (!record(spec) || !/^3\.(0|1)\.\d+$/.test(spec.openapi || '')) throw new Error('This release supports OpenAPI 3.0.x and 3.1.x JSON.');
  if (!record(spec.paths)) throw new Error('The document must contain a paths object.');
  return spec;
}

export function resolve(spec, value, seen = new Set()) {
  if (!record(value) || !own(value, '$ref')) return value;
  const ref = value.$ref;
  if (typeof ref !== 'string' || !ref.startsWith('#/')) throw new Error('Only local #/ references are supported. External references are never fetched.');
  if (seen.has(ref) || seen.size >= 24) throw new Error('A circular or excessively deep reference cannot be expanded.');
  let decoded;
  try { decoded = decodeURIComponent(ref.slice(2)); } catch { throw new Error('Invalid reference encoding.'); }
  let target = spec;
  for (const key of decoded.split('/').map(part => part.replace(/~1/g, '/').replace(/~0/g, '~'))) {
    if (!record(target) && !Array.isArray(target)) throw new Error('A local reference could not be resolved.');
    if (!own(target, key)) throw new Error('A local reference could not be resolved.');
    target = target[key];
  }
  return resolve(spec, target, new Set([...seen, ref]));
}

export function serverUrl(server) {
  if (!record(server) || typeof server.url !== 'string') return '';
  return server.url.replace(/\{([^}]+)\}/g, (_, name) => {
    const variable = server.variables?.[name];
    if (!record(variable) || typeof variable.default !== 'string') throw new Error(`Server variable ${name} must have a string default.`);
    return variable.default;
  });
}

export function operations(spec) {
  const items = [];
  for (const [path, rawItem] of Object.entries(spec.paths)) {
    validatePath(path);
    const item = resolve(spec, rawItem);
    if (!record(item)) continue;
    for (const method of METHODS) {
      if (!record(item[method])) continue;
      const op = item[method];
      const params = new Map();
      for (const raw of [...(Array.isArray(item.parameters) ? item.parameters : []), ...(Array.isArray(op.parameters) ? op.parameters : [])]) {
        const p = resolve(spec, raw);
        if (!record(p) || typeof p.name !== 'string' || !p.name || !['path', 'query', 'header', 'cookie'].includes(p.in)) throw new Error('Invalid parameter definition.');
        // OpenAPI reserves these headers for content negotiation and security schemes.
        if (p.in === 'header' && ignoredHeaders.has(p.name.toLowerCase())) continue;
        params.set(`${p.in}:${p.name}`, p);
      }
      const servers = op.servers ?? item.servers ?? spec.servers ?? [];
      items.push({ key: `${method.toUpperCase()} ${path}`, method: method.toUpperCase(), path,
        summary: typeof op.summary === 'string' ? op.summary : typeof op.operationId === 'string' ? op.operationId : path,
        description: typeof op.description === 'string' ? op.description : '',
        tags: Array.isArray(op.tags) ? op.tags.filter(t => typeof t === 'string') : [],
        deprecated: Boolean(op.deprecated), parameters: [...params.values()],
        server: serverUrl(servers[0]), requestBody: op.requestBody ? resolve(spec, op.requestBody) : null,
        responses: record(op.responses) ? op.responses : {}, security: op.security ?? spec.security ?? [] });
      if (items.length > 2000) throw new Error('This release supports up to 2,000 operations per document.');
    }
  }
  return items;
}

export function exampleFor(spec, raw, depth = 0) {
  if (depth > 5) return null;
  const schema = resolve(spec, raw);
  if (!record(schema)) return null;
  if (own(schema, 'example')) return schema.example;
  if (Array.isArray(schema.examples) && schema.examples.length) return schema.examples[0];
  if (own(schema, 'default')) return schema.default;
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  const variant = schema.oneOf?.[0] ?? schema.anyOf?.[0];
  if (variant) return exampleFor(spec, variant, depth + 1);
  const type = Array.isArray(schema.type) ? schema.type.find(t => t !== 'null') : schema.type;
  if (type === 'object' || record(schema.properties)) {
    return Object.fromEntries(Object.entries(schema.properties || {}).filter(([, child]) => !resolve(spec, child)?.readOnly).slice(0, 100).map(([key, child]) => [key, exampleFor(spec, child, depth + 1)]));
  }
  if (type === 'array') return [exampleFor(spec, schema.items, depth + 1)];
  if (type === 'integer' || type === 'number') return schema.minimum ?? 1;
  if (type === 'boolean') return true;
  if (type === 'null') return null;
  if (schema.format === 'date') return '2026-01-01';
  if (schema.format === 'date-time') return '2026-01-01T00:00:00Z';
  return 'example';
}

export function parameterExample(spec, parameter) {
  if (own(parameter, 'example')) return parameter.example;
  if (record(parameter.examples)) {
    const entry = resolve(spec, Object.values(parameter.examples)[0]);
    if (record(entry) && own(entry, 'value')) return entry.value;
  }
  const schema = resolve(spec, parameter.schema);
  if (!record(schema)) return '';
  if (own(schema, 'default')) return schema.default;
  if (own(schema, 'example')) return schema.example;
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  return '';
}

export function bodyExample(spec, operation) {
  const media = operation.requestBody?.content?.['application/json'];
  if (!media) return '';
  if (own(media, 'example')) return JSON.stringify(media.example, null, 2);
  if (record(media.examples)) {
    const example = resolve(spec, Object.values(media.examples)[0]);
    if (record(example) && own(example, 'value')) return JSON.stringify(example.value, null, 2);
  }
  return JSON.stringify(exampleFor(spec, media.schema), null, 2);
}

function scalar(value) { return ['string', 'number', 'boolean'].includes(typeof value); }
function primitive(spec, p, raw) {
  const schema = resolve(spec, p.schema) ?? {};
  if (schema === false) throw new Error(`${p.name}: a false schema does not allow a value.`);
  if (own(p, 'content')) throw new Error(`${p.name}: content-based parameters require manual implementation.`);
  if (schema.oneOf || schema.anyOf || schema.allOf) throw new Error(`${p.name}: composed parameter schemas require manual implementation.`);
  const types = Array.isArray(schema.type) ? schema.type.filter(type => type !== 'null') : [schema.type];
  const type = types[0];
  if (types.length !== 1 || ![undefined, 'string', 'integer', 'number', 'boolean'].includes(type) || record(schema.properties) || schema.items || record(raw) || Array.isArray(raw)) throw new Error(`${p.name}: this release generates scalar parameter values only.`);
  if (!scalar(raw)) throw new Error(`${p.name}: enter a text, number, or boolean value.`);
  if (typeof raw === 'number' && !Number.isFinite(raw)) throw new Error(`${p.name}: enter a finite number.`);
  const value = String(raw);
  if (/[\r\n\x00]/.test(value)) throw new Error(`${p.name}: line breaks and NUL characters are not allowed.`);
  if (type === 'integer' && !/^-?\d+$/.test(value)) throw new Error(`${p.name}: enter an integer.`);
  if (type === 'number' && (!value.trim() || !Number.isFinite(Number(value)))) throw new Error(`${p.name}: enter a number.`);
  if (type === 'boolean' && !['true', 'false'].includes(value)) throw new Error(`${p.name}: use true or false.`);
  return value;
}

export function buildRequest(spec, operation, { baseUrl, values = {}, body = '' } = {}) {
  let root;
  const server = baseUrl ?? operation.server;
  if (typeof server !== 'string' || /[\x00-\x20\x7f\\]/.test(server)) throw new Error('Enter an absolute HTTP(S) server URL without whitespace, controls, or backslashes.');
  try { root = new URL(server); } catch { throw new Error('Enter an absolute http:// or https:// server URL.'); }
  if (!['http:', 'https:'].includes(root.protocol) || root.username || root.password || /[?#]/.test(root.href)) throw new Error('Use an HTTP(S) server URL without credentials, query, or fragment.');
  const query = new URLSearchParams();
  const headers = Object.assign(Object.create(null), { Accept: 'application/json' });
  let path = operation.path;
  validatePath(path);
  for (const p of operation.parameters) {
    if (p.in === 'header' && ignoredHeaders.has(p.name.toLowerCase())) continue;
    const key = `${p.in}:${p.name}`;
    const raw = own(values, key) ? values[key] : parameterExample(spec, p);
    if (raw === '' || raw === undefined || raw === null) {
      if (p.required || p.in === 'path') throw new Error(`Provide the required ${p.in} parameter: ${p.name}.`);
      continue;
    }
    const value = primitive(spec, p, raw);
    if (p.in === 'cookie') throw new Error('Cookie parameters require manual implementation; no partial request is generated.');
    if (p.in === 'path') {
      if (p.style && p.style !== 'simple') throw new Error(`${p.name}: only simple path serialization is supported.`);
      if (value === '.' || value === '..') throw new Error(`${p.name}: dot-only path segments are not supported.`);
      if (!path.includes(`{${p.name}}`)) throw new Error(`${p.name}: path parameter has no matching placeholder.`);
      path = path.split(`{${p.name}}`).join(encodeURIComponent(value));
    }
    if (p.in === 'query') {
      if (p.style && p.style !== 'form') throw new Error(`${p.name}: only form query serialization is supported.`);
      if (p.allowReserved) throw new Error(`${p.name}: allowReserved query serialization requires manual implementation.`);
      query.append(p.name, value);
    }
    if (p.in === 'header') {
      if (p.style && p.style !== 'simple') throw new Error(`${p.name}: only simple header serialization is supported.`);
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(p.name)) throw new Error('Invalid HTTP header name.');
      if (['host', 'content-length', 'cookie'].includes(p.name.toLowerCase())) throw new Error('Host, Content-Length and Cookie headers require manual implementation.');
      if (/[^\x20-\x7e]/.test(value)) throw new Error(`${p.name}: generated headers support printable ASCII values only.`);
      if (Object.keys(headers).some(name => name.toLowerCase() === p.name.toLowerCase())) throw new Error(`${p.name}: duplicate HTTP header names require manual implementation.`);
      headers[p.name] = value;
    }
  }
  if (/\{[^}]*\}/.test(path)) throw new Error('A path placeholder has no corresponding parameter definition.');
  if (operation.requestBody?.required && !body.trim()) throw new Error('A request body is required.');
  let parsedBody;
  if (body.trim()) {
    if (new TextEncoder().encode(body).byteLength > MAX_BYTES) throw new Error('The request body must be 5 MiB or smaller.');
    if (!operation.requestBody?.content?.['application/json']) throw new Error('Only application/json request bodies are generated in this release.');
    try { parsedBody = finiteJson(body); } catch { throw new Error('The request body must be valid JSON with finite numbers.'); }
    if (['GET', 'HEAD'].includes(operation.method)) throw new Error('GET and HEAD request bodies require manual implementation.');
    headers['Content-Type'] = 'application/json';
  }
  const url = new URL(`${root.href.replace(/\/$/, '')}${path}${query.size ? `?${query}` : ''}`).href;
  return { method: operation.method, url, headers, ...(parsedBody !== undefined ? { body: parsedBody } : {}) };
}

const quote = value => `'${String(value).replace(/'/g, `'"'"'`)}'`;
export function snippets(request) {
  const args = ['curl', '--globoff', '--request', request.method, '--url', quote(request.url)];
  for (const [key, value] of Object.entries(request.headers)) args.push('--header', quote(`${key}: ${value}`));
  if (own(request, 'body')) args.push('--data-raw', quote(JSON.stringify(request.body)));
  const options = { method: request.method, headers: request.headers };
  if (own(request, 'body')) options.body = JSON.stringify(request.body);
  return {
    curl: args.join(' '),
    javascript: `const options = JSON.parse(${JSON.stringify(JSON.stringify(options))});\nconst response = await fetch(${JSON.stringify(request.url)}, options);\nif (!response.ok) throw new Error(\`HTTP \${response.status}\`);\nconsole.log(await response.text());`,
    python: `import json\nfrom urllib.request import Request, urlopen\n\nconfig = json.loads(${JSON.stringify(JSON.stringify(request))})\ndata = json.dumps(config["body"]).encode("utf-8") if "body" in config else None\nrequest = Request(config["url"], data=data, headers=config["headers"], method=config["method"])\nwith urlopen(request, timeout=30) as response:\n    print(response.read().decode("utf-8"))`
  };
}
