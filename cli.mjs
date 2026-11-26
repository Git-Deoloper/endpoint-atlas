#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseSpec, operations, buildRequest, bodyExample, snippets } from './src/core.mjs';
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node cli.mjs spec.json [--endpoint "GET /path"] [--base-url URL] [--values JSON] [--body-file FILE] [--format curl|javascript|python|json]\nWithout --endpoint, lists operations. Nothing is executed or sent.');
  process.exit(0);
}
try {
  const file = args.shift(); const flags = new Map();
  while (args.length) { const flag = args.shift(); if (!['--endpoint','--base-url','--values','--body-file','--format'].includes(flag) || !args.length) throw new Error('Unknown option or missing value. Use --help.'); flags.set(flag, args.shift()); }
  const spec = parseSpec(await readFile(file, 'utf8')), items = operations(spec);
  if (!flags.has('--endpoint')) console.log(items.map(item => `${item.key}\t${item.summary}`).join('\n'));
  else {
    const item = items.find(item => item.key === flags.get('--endpoint')); if (!item) throw new Error('Endpoint not found.');
    const format = flags.get('--format') || 'curl'; if (!['curl','javascript','python','json'].includes(format)) throw new Error('Unsupported output format.');
    const values = JSON.parse(flags.get('--values') || '{}'); if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('--values must contain a JSON object.');
    const request = buildRequest(spec, item, { baseUrl: flags.get('--base-url'), values, body: flags.has('--body-file') ? await readFile(flags.get('--body-file'), 'utf8') : bodyExample(spec, item) });
    console.log(format === 'json' ? JSON.stringify(request, null, 2) : snippets(request)[format]);
    if (item.security.length) console.error('Authentication is declared by this operation; credentials are not added automatically.');
  }
} catch (error) { console.error(`Endpoint Atlas: ${error.message}`); process.exitCode = 1; }
