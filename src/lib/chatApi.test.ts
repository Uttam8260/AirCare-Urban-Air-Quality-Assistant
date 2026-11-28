import { describe, expect, it } from 'vitest';
import handler from '../../api/chat';

type TestResponse = {
  code: number;
  body: unknown;
  headers: Map<string, string>;
  setHeader(name: string, value: string): TestResponse;
  status(code: number): TestResponse;
  json(body: unknown): TestResponse;
};

function createResponse(): TestResponse {
  return {
    code: 200,
    body: null,
    headers: new Map(),
    setHeader(name, value) { this.headers.set(name, value); return this; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

describe('Gemini serverless route validation', () => {
  it('rejects unsupported methods without invoking Gemini', async () => {
    const response = createResponse();
    await handler({ method: 'GET', headers: { host: 'localhost:3000' } }, response);
    expect(response.code).toBe(405);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('rejects cross-origin calls', async () => {
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: { host: 'aircare.example', origin: 'https://other.example', 'content-type': 'application/json' },
      body: {},
    }, response);
    expect(response.code).toBe(403);
  });

  it('requires JSON content', async () => {
    const response = createResponse();
    await handler({ method: 'POST', headers: { host: 'localhost:3000' }, body: {} }, response);
    expect(response.code).toBe(415);
  });

  it('rejects malformed or oversized assistant payloads', async () => {
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: { host: 'localhost:3000', 'content-type': 'application/json', 'content-length': '100000' },
      body: {},
    }, response);
    expect(response.code).toBe(413);
  });

  it('rejects oversized body even without content-length header', async () => {
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: { host: 'localhost:3000', 'content-type': 'application/json' },
      body: { question: 'a'.repeat(20_000) },
    }, response);
    expect(response.code).toBe(413);
  });
});
