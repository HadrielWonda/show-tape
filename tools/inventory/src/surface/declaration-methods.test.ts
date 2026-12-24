import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readDeclarationMethods } from './declaration-methods.js';
import { readTypeScriptSurface } from './typescript-surface-reader.js';

const declarations = `
export declare class FeaturesService {
  private readonly secret;
  protected guarded(): void;
  execute(input: { tag: string }): Promise<unknown>;
  resume: (id: string) => Promise<void>;
  readonly name: string;
}
export interface IContext {
  step<T>(tag: string, handler: () => Promise<T>): Promise<T>;
  'quoted-name'(): void;
}
declare class NotExported { hidden(): void; }
`;

describe('readDeclarationMethods', () => {
  const methods = readDeclarationMethods('index.d.ts', declarations, 'features');

  it('reads public methods and function-typed properties of exported types only', () => {
    expect(methods.map((method) => `${method.typeName}.${method.methodName}`)).toEqual([
      'FeaturesService.execute',
      'FeaturesService.resume',
      'IContext.step',
      'IContext.quoted-name',
    ]);
  });

  it('records the namespace and a compact signature', () => {
    expect(methods[0]).toEqual({
      namespace: 'features',
      typeName: 'FeaturesService',
      methodName: 'execute',
      signature: 'execute(input: { tag: string }): Promise<unknown>',
    });
  });
});

describe('readDeclarationMethods on the client entry point', () => {
  const client = `
export default class Ductape {
  product: {
    create: (data: unknown) => Promise<unknown>;
    environments: { list: (product: string) => Promise<unknown[]>; };
  };
  private internal: { hidden: () => void; };
}`;

  it('walks object-literal namespaces and names them after the property', () => {
    const methods = readDeclarationMethods('index.d.ts', client, '(root)');
    expect(methods.map((method) => `${method.namespace}:${method.typeName}.${method.methodName}`)).toEqual([
      'product:Ductape.product.create',
      'product:Ductape.product.environments.list',
    ]);
  });
});

describe('readTypeScriptSurface', () => {
  it('reads every declaration file under dist, with folder namespaces', () => {
    const packageRoot = mkdtempSync(join(tmpdir(), 'showtape-surface-'));
    mkdirSync(join(packageRoot, 'dist', 'cache'), { recursive: true });
    writeFileSync(
      join(packageRoot, 'package.json'),
      JSON.stringify({ name: '@ductape/sdk', version: '9.9.9' }),
    );
    writeFileSync(
      join(packageRoot, 'dist', 'index.d.ts'),
      'export declare class Ductape { close(): Promise<void>; }',
    );
    writeFileSync(
      join(packageRoot, 'dist', 'cache', 'cache.d.ts'),
      'export interface ICache { get(key: string): unknown; }',
    );
    writeFileSync(join(packageRoot, 'dist', 'cache', 'cache.js'), 'ignored');

    const surface = readTypeScriptSurface(packageRoot);

    expect(surface.version).toBe('9.9.9');
    expect(surface.methods.map((method) => `${method.namespace}:${method.methodName}`)).toEqual([
      'cache:get',
      '(root):close',
    ]);
  });
});
