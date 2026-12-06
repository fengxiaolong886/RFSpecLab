import { readFile, writeFile } from 'node:fs/promises';
const root = await readFile('index.html', 'utf8');
const hosted = root
  .replaceAll(/http:\/\/127\.0\.0\.1:18080\/specs\/TS%20(37\.\d+)\/sections\/([^"]+)/g, 'standards.html?query=$1%20$2')
  .replaceAll('http://127.0.0.1:18080/', 'standards.html');
if (hosted.includes('127.0.0.1')) throw new Error('Unexpected local link in the public homepage');
await writeFile('_site/index.html', hosted);
