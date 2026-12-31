/** One agent doing one brief, in a folder of its own. */
export interface Session {
  readonly agent: 'claude' | 'codex';
  readonly brief: 'billing' | 'limits';
}

export const SESSIONS: readonly Session[] = [
  { agent: 'claude', brief: 'billing' },
  { agent: 'claude', brief: 'limits' },
  { agent: 'codex', brief: 'billing' },
  { agent: 'codex', brief: 'limits' },
];

/** Fills in a brief for one agent and the product it works in, whose tag is `workspace:name`. */
export function fillBrief(template: string, agent: Session['agent'], product: string): string {
  const [workspace = ''] = product.split(':');
  return template
    .replaceAll('{{agent}}', agent)
    .replaceAll('{{product}}', product)
    .replaceAll('{{workspace}}', workspace);
}

/** The file that tells an agent how to start the MCP server: its path in the folder, and its text. */
export function serverConfig(agent: Session['agent'], script: string, folder: string): [string, string] {
  if (agent === 'claude') return ['.mcp.json', claudeConfig(script)];
  return ['.codex/config.toml', codexConfig(script, folder)];
}

function claudeConfig(script: string): string {
  return `${JSON.stringify({ mcpServers: { ductape: { command: 'node', args: [script] } } }, null, 2)}\n`;
}

/** A JSON string is also a valid TOML string, so Windows paths and quotes are escaped. */
function codexConfig(script: string, folder: string): string {
  return [
    '[mcp_servers.ductape]',
    'command = "node"',
    `args = [${JSON.stringify(script)}]`,
    `cwd = ${JSON.stringify(folder)}`,
    'startup_timeout_sec = 60',
    'tool_timeout_sec = 180',
    'env_vars = ["APPDATA"]',
    '',
  ].join('\n');
}
