import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const wranglerConfig = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');

const runCommands = [...workflow.matchAll(/^\s*run:\s*(.+)$/gm)].flatMap((match) => {
  const command = match[1];
  return command ? [command.trim()] : [];
});

describe('deploy workflow', () => {
  it('deploys production from main and previews every pull request', () => {
    expect(workflow).toMatch(/^\s{2}push:\s*$/m);
    expect(workflow).toMatch(/^\s{4}branches:\s*\[main\]\s*$/m);
    expect(workflow).toMatch(/^\s{2}pull_request:\s*$/m);
  });

  it('accepts the refresh workflow dispatch and deploys production from main', () => {
    expect(workflow).toMatch(/^\s{2}workflow_dispatch:\s*$/m);
    expect(workflow).toContain("github.event_name == 'workflow_dispatch'");
    expect(workflow).toContain("github.ref == 'refs/heads/main'");
  });

  it('runs the verify gate before any deploy step', () => {
    expect(runCommands).toContain('npm ci --include=dev');
    expect(runCommands).toContain('npm run verify');
    expect(workflow.indexOf('npm run verify')).toBeLessThan(workflow.indexOf('pages deploy'));
    expect(workflow).not.toMatch(/continue-on-error:\s*true/);
  });

  it('uploads the exported out directory to the Pages project', () => {
    expect(workflow).toContain('pages deploy out');
    expect(workflow).toContain('--project-name=${{ env.CLOUDFLARE_PROJECT_NAME }}');
    expect(workflow).toContain('--branch=main');
    expect(workflow).toContain('--branch="${{ github.head_ref }}"');
    expect(wranglerConfig).toMatch(/^name = "free-alternatives"$/m);
    expect(wranglerConfig).toMatch(/^pages_build_output_dir = "out"$/m);
  });

  it('reads Cloudflare credentials from repository secrets', () => {
    expect(workflow).toContain('${{ secrets.CLOUDFLARE_API_TOKEN }}');
    expect(workflow).toContain('${{ secrets.CLOUDFLARE_ACCOUNT_ID }}');
    expect(workflow).not.toMatch(
      /(?:apiToken|CLOUDFLARE_API_TOKEN)\s*[:=]\s*['"]?[A-Za-z0-9_-]{20,}/,
    );
  });

  it('publishes the preview URL back to the pull request', () => {
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).toContain('pages-deployment-alias-url');
    expect(workflow).toContain('github.rest.issues.createComment');
  });
});
