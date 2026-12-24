import { readRequiredVariables } from '../configuration/required-variables.js';

/** The Ductape configuration every ShowTape process needs. A config DTO, so plain fields. */
export interface DuctapeSettings {
  /** SDK access key: secret, server-side only. */
  readonly accessKey: string;
  /** Workspace id: not secret. */
  readonly workspaceId: string;
  /** Publishable key for browsers and MCP: not secret, but scoped (see experiment E13). */
  readonly publishableKey: string;
  /** Product tag as Ductape assigned it, `<workspace-tag>:<name>`. */
  readonly product: string;
  /** Environment slug: `dev`, `stg` or `prd`. */
  readonly env: string;
}

const DUCTAPE_VARIABLES = [
  'DUCTAPE_ACCESS_KEY',
  'DUCTAPE_WORKSPACE',
  'DUCTAPE_PUBLISHABLE_KEY',
  'DUCTAPE_PRODUCT',
  'DUCTAPE_ENV',
] as const;

/**
 * Reads and validates the Ductape settings.
 *
 * @param source - Where to read from; `process.env` by default.
 * @returns The settings.
 * @throws {Error} Naming every missing variable.
 */
export function readDuctapeSettings(source: NodeJS.ProcessEnv = process.env): DuctapeSettings {
  const values = readRequiredVariables(DUCTAPE_VARIABLES, 'Ductape', source);
  return {
    accessKey: values.DUCTAPE_ACCESS_KEY,
    workspaceId: values.DUCTAPE_WORKSPACE,
    publishableKey: values.DUCTAPE_PUBLISHABLE_KEY,
    product: values.DUCTAPE_PRODUCT,
    env: values.DUCTAPE_ENV,
  };
}
