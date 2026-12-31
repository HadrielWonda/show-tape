import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillBrief, serverConfig, SESSIONS } from './session-files.js';

const SCRIPT = 'C:\\tests\\mcp\\start-mcp.cjs';

describe('fillBrief', () => {
  it.each(SESSIONS)('leaves nothing to fill in for $agent, $brief', ({ agent, brief }) => {
    const template = readFileSync(new URL(`../files/briefs/${brief}.md`, import.meta.url), 'utf8');

    const text = fillBrief(template, agent, 'acme:shop');

    expect(text).toContain('`acme:shop`');
    expect(text).toContain(`showtape_${agent}_`);
    expect(text).not.toMatch(/\{\{|goose_tape/);
  });

  it('names the app by its workspace', () => {
    expect(fillBrief('{{workspace}}:app:{{workspace}}', 'codex', 'acme:shop')).toBe('acme:app:acme');
  });
});

describe('serverConfig', () => {
  it('gives Claude Code a JSON file', () => {
    const [file, text] = serverConfig('claude', SCRIPT, 'C:\\tests');

    expect(file).toBe('.mcp.json');
    expect(JSON.parse(text)).toEqual({ mcpServers: { ductape: { command: 'node', args: [SCRIPT] } } });
  });

  it('gives Codex a TOML file with escaped Windows paths', () => {
    const [file, text] = serverConfig('codex', SCRIPT, 'C:\\tests');

    expect(file).toBe('.codex/config.toml');
    expect(text).toContain('args = ["C:\\\\tests\\\\mcp\\\\start-mcp.cjs"]');
  });
});
