import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { installEnvFile } from '../src/infrastructure/index.js';

// El banner inyecta un `require` (como el build real) porque winston y sus
// dependencias son CJS: sin él, esbuild falla al generar el bundle ESM.
const BUNDLE_BANNER = "import{createRequire}from'module';const require=createRequire(import.meta.url);";

function runCli(args: string[]) { return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => { const child = spawn(process.execPath, [join(process.cwd(), 'node_modules/esbuild/bin/esbuild'), 'src/cli/index.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=/tmp/ig-gateway-cli-test.mjs', `--banner:js=${BUNDLE_BANNER}`], { cwd: process.cwd() }); let output = ''; let error = ''; child.stdout.on('data', (chunk) => { output += chunk; }); child.stderr.on('data', (chunk) => { error += chunk; }); child.on('close', () => { const command = spawn(process.execPath, ['/tmp/ig-gateway-cli-test.mjs', ...args], { cwd: process.cwd() }); let stdout = ''; let stderr = ''; command.stdout.on('data', (chunk) => { stdout += chunk; }); command.stderr.on('data', (chunk) => { stderr += chunk; }); command.on('close', (code) => resolve({ code, stdout, stderr })); }); }); }

describe('CLI', () => {
  it('returns JSON usage errors with exit code 2', async () => { const result = await runCli(['unknown', '--json']); expect(result.code).toBe(2); expect(JSON.parse(result.stderr)).toMatchObject({ code: 'INVALID_REQUEST' }); });
  it('requires media and project safely', async () => { const result = await runCli(['publish', '--json']); expect(result.code).toBe(2); expect(result.stderr).toContain('media'); });

  it('requires the id of the piece to delete and of the comment to read', async () => {
    const deleting = await runCli(['delete-media', '--project', '/tmp', '--json']);
    expect(deleting.code).toBe(2);
    expect(deleting.stderr).toContain('media');
    const replies = await runCli(['replies', '--project', '/tmp', '--json']);
    expect(replies.code).toBe(2);
    expect(replies.stderr).toContain('comment');
  });

  it('validates mentions and hashtags before resolving the account', async () => {
    const mentions = await runCli(['mentions', '--project', '/tmp', '--json']);
    expect(mentions.code).toBe(2);
    expect(mentions.stderr).toContain('media');
    const comment = await runCli(['mentions', '--project', '/tmp', '--comment', '  ', '--json']);
    expect(comment.code).toBe(1);
    expect(JSON.parse(comment.stderr)).toMatchObject({ error: 'comment_id is required', code: 'INVALID_REQUEST' });
    const search = await runCli(['hashtag', '--project', '/tmp', '--search', ' # ', '--json']);
    expect(search.code).toBe(1);
    expect(JSON.parse(search.stderr)).toMatchObject({ code: 'INVALID_REQUEST' });
    const feed = await runCli(['hashtag', '--project', '/tmp', '--id', '1784', '--feed', 'mid', '--json']);
    expect(feed.code).toBe(1);
    expect(JSON.parse(feed.stderr)).toMatchObject({ error: 'feed must be top or recent', code: 'INVALID_REQUEST' });
  });

  it('exits with code 1 and the real message on validation INVALID_REQUEST', async () => {
    // `discover` valida el username antes de resolver la cuenta: ni red ni .env.
    const result = await runCli(['discover', '--project', '/tmp', '--username', 'no vale!', '--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject({ error: 'Invalid Instagram username', code: 'INVALID_REQUEST' });
  });

  it('active-hours validates the time zone before resolving the account', async () => {
    const result = await runCli(['active-hours', '--project', '/tmp', '--timezone', 'Marte/Olympus', '--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject({ error: 'Unknown time zone: Marte/Olympus', code: 'INVALID_REQUEST' });
  });

  it('collaboration needs one of its flags and like needs a target', async () => {
    const collaboration = await runCli(['collaboration', '--project', '/tmp', '--json']);
    expect(collaboration.code).toBe(2);
    expect(collaboration.stderr).toContain('--invites');
    const like = await runCli(['like', '--project', '/tmp', '--json']);
    expect(like.code).toBe(1);
    expect(JSON.parse(like.stderr)).toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('insights rejects an unknown metric-type before resolving the account', async () => {
    const result = await runCli(['insights', '--project', '/tmp', '--metric-type', 'daily', '--json']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('time_series');
  });

  it('loads the install .env, not an absolute path', () => {
    // dist/cli/index.js y src/cli/index.ts suben dos niveles hasta la raíz.
    expect(installEnvFile('file:///opt/ig-gateway/dist/cli/index.js')).toBe('/opt/ig-gateway/.env');
    expect(installEnvFile('file:///opt/app/ig-gateway/src/cli/index.ts')).toBe('/opt/app/ig-gateway/.env');
  });
});
