/** Builds small Postman 2.1 collections, as Postman itself exports them. */
const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

/** A collection with these requests. */
export function collection(name: string, item: readonly object[]): object {
  return { info: { name, description: 'ShowTape mock SMS', schema: SCHEMA }, item };
}

/** A POST request with a JSON body. */
export function post(name: string, path: string, body: object): object {
  return {
    name,
    request: {
      method: 'POST',
      header: [{ key: 'Content-Type', value: 'application/json' }],
      body: { mode: 'raw', raw: JSON.stringify(body), options: { raw: { language: 'json' } } },
      url: url(path),
      description: name,
    },
    response: [],
  };
}

/** A GET request with a path variable and a query. */
export function get(name: string, path: string, query: Readonly<Record<string, string>>): object {
  const pairs = Object.entries(query).map(([key, value]) => ({ key, value }));
  return {
    name,
    request: { method: 'GET', header: [], url: { ...url(path), query: pairs }, description: name },
    response: [],
  };
}

function url(path: string): object {
  const raw = `https://example.com/${path}`;
  return { raw, protocol: 'https', host: ['example', 'com'], path: path.split('/') };
}
