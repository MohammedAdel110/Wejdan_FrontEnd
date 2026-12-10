import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const generatedDir = resolve(rootDir, 'src/app/core/api/generated');
const snapshotPath = resolve(generatedDir, 'openapi.v1.json');
const outputPath = resolve(generatedDir, 'schema.d.ts');
const openapiCliPath = resolve(rootDir, 'node_modules/openapi-typescript/bin/cli.js');

const candidateUrls = [
  process.env.OPENAPI_URL,
  'https://localhost:5001/openapi/v1.json',
  'http://localhost:5000/openapi/v1.json',
].filter(Boolean);

async function tryFetchLiveSpec() {
  // Allow self-signed local ASP.NET Core dev certificate during local generation
  if (!process.env.NODE_TLS_REJECT_UNAUTHORIZED) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  }

  for (const url of candidateUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (response.ok) {
        const text = await response.text();
        mkdirSync(generatedDir, { recursive: true });
        writeFileSync(snapshotPath, text, 'utf8');
        console.log(`[api:generate] Updated OpenAPI snapshot from ${url} (${text.length} bytes)`);
        return snapshotPath;
      }
    } catch {
      // Try next URL or fall back to committed snapshot
    }
  }

  if (existsSync(snapshotPath)) {
    console.log(`[api:generate] Backend not reachable; using committed snapshot ${snapshotPath}`);
    return snapshotPath;
  }

  throw new Error(
    '[api:generate] Could not fetch /openapi/v1.json from Gallery.Api and no snapshot exists. Start Gallery.Api or set OPENAPI_URL.',
  );
}

async function main() {
  const specPath = await tryFetchLiveSpec();
  execFileSync(process.execPath, [openapiCliPath, specPath, '-o', outputPath], {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
