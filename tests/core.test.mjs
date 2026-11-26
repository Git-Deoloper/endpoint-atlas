import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parseSpec, operations, resolve, serverUrl, buildRequest, snippets, bodyExample } from '../src/core.mjs';
const fixture = await readFile(new URL('../examples/research-api.json', import.meta.url), 'utf8');
const spec = parseSpec(fixture), items = operations(spec);
test('lists operations and inherits referenced path parameters', () => { assert.equal(items.length, 5); assert.equal(items[2].parameters[0].name, 'modelId'); });
test('validates format, version, and byte limits', () => {
  for (const text of ['nope', '{}', '{"openapi":"2.0","paths":{}}']) assert.throws(() => parseSpec(text));
  assert.throws(() => parseSpec('x'.repeat(5242881)), /5 MiB/);
});
test('local references decode pointer escapes and reject inherited properties', () => {
  assert.equal(resolve({ a: { 'x/y': { okay: true } } }, { $ref: '#/a/x~1y' }).okay, true);
  assert.throws(() => resolve({}, { $ref: '#/constructor' }), /resolved/);
  assert.throws(() => resolve({ a: { $ref: '#/a' } }, { $ref: '#/a' }), /circular/);
  assert.throws(() => resolve({}, { $ref: 'https://example.com/schema' }), /External/);
});
test('operation parameters override path parameters by name and location', () => {
  const s = parseSpec('{"openapi":"3.1.0","paths":{"/x":{"parameters":[{"name":"q","in":"query","example":"old"}],"get":{"parameters":[{"name":"q","in":"query","example":"new"}]}}}}');
  assert.equal(operations(s)[0].parameters.length, 1); assert.equal(operations(s)[0].parameters[0].example, 'new');
});
test('server variables use declared defaults', () => { assert.equal(serverUrl({ url:'https://{region}.example.com', variables:{region:{default:'eu'}} }), 'https://eu.example.com'); assert.throws(() => serverUrl({url:'https://{x}.example.com'})); });
test('encodes path and query data and retains base path', () => {
  const request = buildRequest(spec, items[2], { baseUrl:'https://example.com/v1/', values:{'path:modelId':'a/b ?'} });
  assert.equal(request.url, 'https://example.com/v1/models/a%2Fb%20%3F');
  assert.match(buildRequest(spec,items[3],{values:{'query:q':'a&b'}}).url,/q=a%26b$/);
});
test('requires missing values and rejects invalid numeric input', () => { assert.throws(() => buildRequest(spec,items[2],{values:{'path:modelId':''}}),/required/); assert.throws(() => buildRequest(spec,items[1],{values:{'query:limit':'oops'}}),/integer/); });
test('rejects unsafe base URLs and dot path segments', () => {
  for (const baseUrl of ['', 'javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/?key=secret', 'https://example.com/?', 'https://example.com/#', 'https://exam\nple.com', 'https://example.com\\v1']) assert.throws(() => buildRequest(spec,items[0],{baseUrl}));
  assert.throws(() => buildRequest(spec,items[2],{values:{'path:modelId':'..'}}),/dot-only/);
});
test('explicitly rejects unsupported parameter serialization', () => {
  const op = {...items[0],parameters:[{in:'query',name:'q',schema:{type:'array'},example:['a','b']}]};
  assert.throws(() => buildRequest(spec,op),/scalar/);
  op.parameters=[{in:'query',name:'q',style:'deepObject',example:'a'}]; assert.throws(() => buildRequest(spec,op),/serialization/);
});
test('generates referenced JSON bodies including false defaults', () => {
  const body = bodyExample(spec,items[4]); assert.equal(JSON.parse(body).reviewed,false);
  assert.equal(buildRequest(spec,items[4],{body}).headers['Content-Type'],'application/json');
  assert.throws(() => buildRequest(spec,items[4],{body:'{oops'}),/valid JSON/);
});
test('shell examples safely quote apostrophes and substitution syntax', () => {
  const request = {method:'POST',url:'https://example.com',headers:{'X-Name':"O'Reilly $(whoami)"},body:{text:"it's `literal`"}};
  const code = snippets(request); assert.match(code.curl,/'"'"'/); assert.match(code.javascript,/fetch/);
  execFileSync('python', ['-c','import ast,sys; ast.parse(sys.stdin.read())'], {input:code.python});
});
test('header line breaks are refused', () => {
  const op = {...items[0],parameters:[{in:'header',name:'X-Note',example:'good\r\nX-Bad: bad'}]};
  assert.throws(() => buildRequest(spec,op),/line breaks/);
});
test('CLI lists and builds examples without any network request', () => {
  const cli = new URL('../cli.mjs',import.meta.url), file = new URL('../examples/research-api.json',import.meta.url);
  const text = execFileSync(process.execPath,[cli.pathname,file.pathname,'--endpoint','GET /health','--format','json'],{encoding:'utf8'});
  assert.equal(JSON.parse(text).url,'http://127.0.0.1:4400/health');
});
test('nullable scalar types retain validation and structured parameter schemas fail clearly', () => {
  const op = {...items[0],parameters:[{in:'query',name:'count',schema:{type:['integer','null']}}]};
  assert.match(buildRequest(spec,op,{values:{'query:count':'12'}}).url,/count=12$/);
  assert.throws(() => buildRequest(spec,op,{values:{'query:count':'twelve'}}),/integer/);
  for (const schema of [{type:['array','null']},{type:['string','number']},{properties:{a:{type:'string'}}},{oneOf:[{type:'string'}]}]) {
    op.parameters[0].schema=schema;
    assert.throws(() => buildRequest(spec,op,{values:{'query:count':'12'}}),/scalar|composed/);
  }
  op.parameters[0]={in:'query',name:'count',content:{'application/json':{schema:{type:'integer'}}}};
  assert.throws(() => buildRequest(spec,op,{values:{'query:count':'12'}}),/content-based/);
});
test('nonfinite JSON numbers are rejected instead of becoming null', () => {
  assert.throws(() => parseSpec('{"openapi":"3.1.0","paths":{},"x-value":1e400}'),/finite/);
  assert.throws(() => buildRequest(spec,items[4],{body:'{"value":1e400}'}),/finite/);
  const op={...items[0],parameters:[{in:'query',name:'q'}]};
  assert.throws(() => buildRequest(spec,op,{values:{'query:q':Infinity}}),/finite/);
  assert.throws(() => buildRequest(spec,items[4],{body:JSON.stringify('x'.repeat(5242880))}),/5 MiB/);
});
test('URL paths reject ambiguous syntax and encode Unicode consistently', () => {
  for (const path of ['/a/../b','/a/%2E./b','/a\\b','/a b','/a\t','/a%oops','/a{broken','/a{}']) {
    const s={openapi:'3.1.0',paths:{[path]:{get:{}}}};
    assert.throws(() => operations(s),/path|Path|Dot/);
  }
  assert.equal(buildRequest(spec,{...items[0],path:'/café/[notes]'}).url,'http://127.0.0.1:4400/caf%C3%A9/[notes]');
  const op={...items[0],parameters:[{in:'path',name:'missing',example:'value'}]};
  assert.throws(() => buildRequest(spec,op),/matching placeholder/);
});
test('unsupported styles are refused when the parameter would be sent', () => {
  for (const parameter of [{in:'query',name:'q',allowReserved:true},{in:'header',name:'X-Value',style:'form'},{in:'cookie',name:'session'}]) {
    const op={...items[0],parameters:[parameter]};
    assert.throws(() => buildRequest(spec,op,{values:{[`${parameter.in}:${parameter.name}`]:'example'}}),/manual|serialization/);
    assert.equal(buildRequest(spec,op).url,'http://127.0.0.1:4400/health');
  }
});
test('header dictionaries preserve unusual valid names and reject invalid values or duplicates', () => {
  const op={...items[0],parameters:[{in:'header',name:'__proto__',example:'literal'}]};
  const headers=buildRequest(spec,op).headers;
  assert.equal(Object.getPrototypeOf(headers),null);
  assert.equal(headers.__proto__,'literal');
  assert.equal(JSON.parse(JSON.stringify(headers)).__proto__,'literal');
  for (const example of ['emoji 😀','control\x01','delete\x7f']) {
    op.parameters=[{in:'header',name:'X-Note',example}];
    assert.throws(() => buildRequest(spec,op),/ASCII/);
  }
  op.parameters=[{in:'header',name:'X-Note',example:'one'},{in:'header',name:'x-note',example:'two'}];
  assert.throws(() => buildRequest(spec,op),/duplicate/);
});
test('OpenAPI reserved header parameters are ignored and server defaults must be strings', () => {
  const s={openapi:'3.1.0',paths:{'/x':{get:{parameters:['Accept','Content-Type','Authorization'].map(name=>({name,in:'header',required:true,example:'secret'}))}}}};
  assert.equal(operations(s)[0].parameters.length,0);
  assert.throws(() => serverUrl({url:'https://{region}.example.com',variables:{region:{default:42}}}),/string default/);
});
test('generated Python config round-trips adversarial strings without executing the request', () => {
  const request={method:'POST',url:'https://example.com/[notes]',headers:{'X-Note':'literal'},body:{text:'quotes "\' \\ newline\n unicode 😀 \u2028 $(touch nope)',truth:true,nothing:null,count:0}};
  const code=snippets(request);
  assert.match(code.curl,/^curl --globoff /);
  const decoded=execFileSync('python',['-c',[
    'import ast,json,sys',
    'tree=ast.parse(sys.stdin.read())',
    'assignment=next(n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="config" for t in n.targets))',
    'print(json.dumps(json.loads(ast.literal_eval(assignment.value.args[0]))))'
  ].join('\n')],{input:code.python,encoding:'utf8'});
  assert.deepEqual(JSON.parse(decoded),request);
});
test('JavaScript examples preserve header keys as data with a stubbed fetch', async () => {
  const request={method:'GET',url:'https://example.com/[notes]',headers:JSON.parse('{"__proto__":"literal","X-Note":"quotes \\\" $(touch nope)"}')};
  let received;
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  await new AsyncFunction('fetch','console',snippets(request).javascript)(async (url,options)=>{
    received={url,...options};
    return {ok:true,text:async()=>''};
  },{log(){}});
  assert.equal(received.url,request.url);
  assert.equal(Object.getPrototypeOf(received.headers),Object.prototype);
  assert.equal(Object.getOwnPropertyDescriptor(received.headers,'__proto__').value,'literal');
  assert.deepEqual(received.headers,request.headers);
});
