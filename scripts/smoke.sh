#!/usr/bin/env bash
# Install smoke test: pack the library, install the tarball into a clean consumer project,
# then type-check and run it from both ESM and CommonJS.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
npm run build >/dev/null
TARBALL="$(npm pack --silent --pack-destination "$WORK" | tail -n 1)"
echo "packed $TARBALL"

mkdir "$WORK/consumer" && cd "$WORK/consumer"
cat > package.json <<'JSON'
{ "name": "consumer", "private": true, "type": "module" }
JSON
npm install --silent --no-audit --no-fund "$WORK/$TARBALL" zod react @types/react typescript@5 >/dev/null

cat > index.ts <<'TS'
import { z } from 'zod';
import { createUrlState, memoryHistoryAdapter, createUrlStateController } from 'url-filter-state';
import { useUrlState } from 'url-filter-state/react';

const list = createUrlState(
  { q: z.string().default(''), page: z.coerce.number().int().min(1).default(1) },
  { pageKey: 'page' },
);
const state = list.parse('?q=oak&page=abc');
const page: number = state.page; // typed
const ctl = createUrlStateController(list, memoryHistoryAdapter());
ctl.set({ q: 'pine' });
if (page !== 1 || state.q !== 'oak' || ctl.getSearch() !== '?q=pine') throw new Error('smoke failed');
if (typeof useUrlState !== 'function') throw new Error('react entry missing');
console.log('esm ok', list.toSearch(state));
TS
cat > tsconfig.json <<'JSON'
{ "compilerOptions": { "strict": true, "module": "NodeNext", "moduleResolution": "NodeNext", "target": "ES2022", "noEmit": true, "skipLibCheck": false, "types": [] }, "include": ["index.ts"] }
JSON
npx tsc -p .
echo "types ok"

# Runtime: ESM and CJS
sed -e 's/: number//' index.ts > index.mjs
node index.mjs
cat > index.cjs <<'JS'
const { z } = require('zod');
const { createUrlState } = require('url-filter-state');
const { useUrlState } = require('url-filter-state/react');
const list = createUrlState({ page: z.coerce.number().int().min(1).default(1) });
if (list.parse('?page=2').page !== 2 || typeof useUrlState !== 'function') throw new Error('cjs failed');
console.log('cjs ok');
JS
node index.cjs
echo "smoke test passed"
