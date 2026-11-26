import { MAX_BYTES, parseSpec, operations, parameterExample, bodyExample, resolve, buildRequest, snippets } from './core.mjs';
const $ = id => document.getElementById(id);
let spec, list = [], current, language = 'curl', request, output;
const el = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = String(text); if (className) node.className = className; return node; };
function notice(message = '') { $('notice').textContent = message; }
function load(text) {
  const next = parseSpec(text), nextList = operations(next);
  if (!nextList.length) throw new Error('This document contains no supported HTTP operations.');
  spec = next; list = nextList; current = list[0];
  $('spec-title').textContent = String(spec.info?.title || 'Untitled API');
  $('version').textContent = `v${spec.info?.version || '—'}`;
  $('count').textContent = `${list.length} endpoints`;
  $('search').value = ''; $('method').value = ''; notice(); renderList(); select(current);
}
async function sample() {
  try { const response = await fetch('examples/research-api.json'); if (!response.ok) throw new Error('The bundled example could not be loaded.'); load(await response.text()); }
  catch (error) { notice(error.message); }
}
function renderList() {
  const term = $('search').value.trim().toLowerCase(), method = $('method').value;
  const filtered = list.filter(item => (!method || item.method === method) && `${item.path} ${item.summary} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(term));
  const nodes = filtered.map(item => {
    const button = el('button', undefined, 'endpoint'); button.type = 'button'; button.setAttribute('aria-current', String(current?.key === item.key));
    button.append(el('span', item.method, `method ${item.method.toLowerCase()}`), el('span', item.path, 'ep-path'), el('small', item.summary));
    button.addEventListener('click', () => { current = item; renderList(); select(item); }); return button;
  });
  $('endpoints').replaceChildren(...(nodes.length ? nodes : [el('p', 'No endpoints match. Try another search.', 'output-note')]));
}
function select(item) {
  $('verb').textContent = item.method; $('path').textContent = item.path; $('summary').textContent = item.summary;
  $('description').textContent = item.description;
  $('tags').replaceChildren(...[...item.tags, ...(item.deprecated ? ['Deprecated'] : [])].map(tag => el('span', tag, 'tag')));
  $('server').value = item.server;
  $('parameters').replaceChildren();
  for (const [index, p] of item.parameters.entries()) {
    const id = `param-${index}`, label = el('label', `${p.name}${p.required || p.in === 'path' ? ' *' : ''}`);
    label.htmlFor = id;
    if (p.description) label.append(el('small', p.description));
    const input = el('input'); input.id = id; input.type = 'text'; input.spellcheck = false; input.dataset.key = `${p.in}:${p.name}`;
    try { const value = parameterExample(spec, p); input.value = typeof value === 'object' ? JSON.stringify(value) : String(value ?? ''); }
    catch (error) { input.value = ''; notice(error.message); }
    input.placeholder = p.required || p.in === 'path' ? 'Required value' : 'Optional'; input.addEventListener('input', update);
    const hint = el('p', `${p.in} parameter`, 'param-hint');
    $('parameters').append(label, input, hint);
  }
  $('body-wrap').hidden = !item.requestBody;
  try { $('body').value = bodyExample(spec, item); } catch (error) { $('body').value = ''; notice(error.message); }
  $('auth-note').hidden = !item.security?.length;
  $('responses').replaceChildren(...Object.entries(item.responses).map(([status, raw]) => {
    const row = el('div', undefined, 'response'); let description;
    try { description = resolve(spec, raw)?.description || 'No description'; } catch (error) { description = error.message; }
    row.append(el('code', status), el('span', description)); return row;
  }));
  update();
}
function update() {
  if (!current) return;
  try {
    const values = Object.fromEntries([...$('parameters').querySelectorAll('input')].map(input => [input.dataset.key, input.value]));
    request = buildRequest(spec, current, { baseUrl: $('server').value, values, body: $('body').value });
    output = snippets(request); $('request-error').textContent = ''; $('code').textContent = output[language];
    $('copy').disabled = false; $('download').disabled = false;
  } catch (error) {
    request = null; output = null; $('request-error').textContent = error.message; $('code').textContent = 'Complete the supported request fields to generate an example.';
    $('copy').disabled = true; $('download').disabled = true;
  }
}
$('sample').addEventListener('click', sample);
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  try { if (file.size > MAX_BYTES) throw new Error('Choose a JSON file smaller than 5 MiB.'); load(await file.text()); }
  catch (error) { notice(error.message); } finally { event.target.value = ''; }
});
$('search').addEventListener('input', renderList); $('method').addEventListener('change', renderList);
$('server').addEventListener('input', update); $('body').addEventListener('input', update);
for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => {
  language = button.dataset.language; for (const tab of document.querySelectorAll('[data-language]')) tab.setAttribute('aria-pressed', String(tab === button)); update();
});
$('copy').addEventListener('click', async () => {
  if (!output) return;
  try { await navigator.clipboard.writeText(output[language]); notice('Request example copied.'); } catch { notice('Clipboard access is unavailable. Select and copy the code directly.'); }
});
$('download').addEventListener('click', () => {
  if (!request) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(request, null, 2) + '\n'], { type: 'application/json' }));
  const link = el('a'); link.href = url; link.download = 'endpoint-atlas-request.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
await sample();
