import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLI_FOLDER } from './cli-package.js';

/** The CLI's own client for the tracker's API, as far as it is used here. */
export interface Person {
  get(path: string, query?: Record<string, unknown>, withSession?: boolean): Promise<unknown>;
  send(method: string, path: string, body?: object, withSession?: boolean): Promise<unknown>;
}

/**
 * The person signed in to the CLI. The first change only a person may make asks for the code Ductape
 * emails; one client keeps that confirmation for 15 minutes, where separate commands would each ask.
 */
export async function openPerson(): Promise<Person> {
  const file = pathToFileURL(join(CLI_FOLDER, 'dist', 'lib', 'work.js')).href;
  const { WorkClient } = (await import(file)) as { WorkClient: new () => Person };
  return new WorkClient();
}
