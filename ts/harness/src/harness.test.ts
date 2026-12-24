import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CheckBlocked,
  describeError,
  expectClaim,
  expectRefusal,
  Experiment,
  quietly,
  redact,
  withTimeLimit,
} from './index.js';

const IDENTITY = { id: 'T01', title: 'Test', sdk: 'typescript', sdkVersion: '0.0.0' } as const;
let folder = '';

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'showtape-harness-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('Experiment', () => {
  it('records a pass, a fail, a block, an SDK error and a timeout, and carries on after each', async () => {
    const experiment = new Experiment(IDENTITY);
    expect(
      await experiment.check({ name: 'holds', operations: ['a.one'] }, () => Promise.resolve('seen')),
    ).toBe(true);
    await experiment.check({ name: 'contradicted', operations: [] }, () => {
      expectClaim(false, 'saw 2');
      return Promise.resolve('');
    });
    await experiment.check({ name: 'no setup', operations: [] }, () =>
      Promise.reject(new CheckBlocked('no topic')),
    );
    await experiment.check({ name: 'threw', operations: [] }, () => Promise.reject(new Error('boom')));
    await experiment.check({ name: 'hung', operations: [], limit: 5 }, () => new Promise(() => undefined));

    const saved = experiment.save(folder);

    expect(saved.checks.map((check) => check.verdict)).toEqual(['pass', 'fail', 'blocked', 'fail', 'fail']);
    expect(JSON.parse(readFileSync(join(folder, 'T01.typescript.json'), 'utf8'))).toEqual(saved);
  });
});

describe('Experiment, security checks', () => {
  it('keeps a failed one out of the public report and counts it', async () => {
    const experiment = new Experiment(IDENTITY);
    const failing = (): Promise<string> => Promise.reject(new Error('leak'));
    await experiment.check({ name: 'safe', operations: [], security: true }, () => Promise.resolve('ok'));
    await experiment.check({ name: 'unsafe', operations: [], security: true }, failing);

    experiment.save(folder);

    const publicReport = readFileSync(join(folder, 'T01.typescript.json'), 'utf8');
    expect(JSON.parse(publicReport)).toMatchObject({ withheld: 1, checks: [{ name: 'safe' }] });
    expect(publicReport).not.toContain('unsafe');
    expect(readFileSync(join(folder, 'private', 'T01.typescript.json'), 'utf8')).toContain('leak');
  });
});

describe('expectRefusal', () => {
  it('returns the refusal', async () => {
    expect(await expectRefusal(() => Promise.reject(new Error('no')), 'x')).toBeInstanceOf(Error);
  });

  it('fails when the call goes through', async () => {
    await expect(expectRefusal(() => Promise.resolve(undefined), 'write')).rejects.toThrow(
      'write: not refused',
    );
  });
});

describe('describeError', () => {
  it('gives route, status and body for HTTP errors, without the query string', () => {
    const error = {
      config: { method: 'get', url: '/x?key=abc' },
      response: { status: 404, data: { error: 'gone' } },
    };
    expect(describeError(error)).toBe('GET /x -> HTTP 404 {"error":"gone"}');
  });

  it('copes with an HTTP error that has no config, and with values that are not errors', () => {
    expect(describeError({ response: { status: 500, data: 'x' } })).toBe('-> HTTP 500 x');
    expect(describeError('plain')).toBe('"plain"'.slice(1, -1));
    expect(describeError(undefined)).toBe('undefined');
  });
});

describe('redact', () => {
  it.each([
    ['amqps://user:pw@host/vhost', 'amqps://[redacted]'],
    [`${'a'.repeat(32)}:${'B'.repeat(24)}==`, '[ciphertext]'],
    ['token eyJhbGciOi.eyJzdWIi.c2ln', 'token [jwt]'],
    ['x'.repeat(80), '[token]'],
    ['https://api.example.com/path', 'https://api.example.com/path'],
  ])('cleans %s', (dirty, clean) => {
    expect(redact(dirty)).toBe(clean);
  });
});

describe('quietly and withTimeLimit', () => {
  it('restores the console even when the action throws', async () => {
    const before = console.warn;
    await expect(quietly(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(console.warn).toBe(before);
  });

  it('passes a fast result through', async () => {
    expect(await withTimeLimit(Promise.resolve(1), 1000)).toBe(1);
  });
});
