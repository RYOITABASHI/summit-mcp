import { guardStoreLinks, installXattrTestTransport } from './store-test-platform.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, test, vi } from 'vitest';
import { createConfiguredMcpServer } from '../src/mcp/server.js';

installXattrTestTransport();
guardStoreLinks();
vi.setConfig({ testTimeout: 60_000 });

const principal = 'operator';

// The chair (gate / synthesis) is executed through the injected runCli,
// exactly as a configured codex/claude CLI would be on a real host. Any
// other prompt reaching runCli means a seat leaked onto the CLI path.
const chairRunCli = async (_config: unknown, prompt: string) => {
  if (prompt.startsWith('Chair gate.')) return '{"result":"pass"}';
  if (prompt.startsWith('Chair synthesis.')) return JSON.stringify({
    agreements: [], minority_opinions: [], reversal_conditions: [], recommendation: null,
    cited_materials: [], unverified_items: [], missing_records: [],
  });
  throw new Error('runCli must not be called for api/local seats');
};

async function withServer(server: ReturnType<typeof createConfiguredMcpServer>,
  run: (client: Client) => Promise<void>) {
  const client = new Client({ name: 'summit-mcp-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

const seat = (seat_id: string, connection: 'api' | 'local') => ({
  seat_id, principal: `agent:${seat_id}`, connection, driver_principals: [principal],
});

async function createMeeting(client: Client) {
  const created = await client.callTool({
    name: 'council.create_meeting',
    arguments: {
      topic: 'Which endpoint should the pilot use?',
      chair: { principal },
      seats: [seat('api-seat', 'api'), seat('local-seat', 'local')],
    },
  });
  expect(created.isError).not.toBe(true);
  return (created.structuredContent as { meeting_id: string }).meeting_id;
}

test('runs api and local seats end to end through MCP with a mocked endpoint', async () => {
  const home = await mkdtemp(join(tmpdir(), 'summit-mcp-http-seats-'));
  const requests: { url: string; model: string; authorization?: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as { model: string };
    const headers = init.headers as Record<string, string>;
    requests.push({ url, model: body.model, authorization: headers.authorization });
    const content = url.startsWith('https://api.example.test')
      ? 'Answer from the api seat.' : 'Answer from the local seat.';
    return new Response(JSON.stringify({
      choices: [{ message: { role: 'assistant', content } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  const server = createConfiguredMcpServer({
    COUNCIL_HOME: home,
    COUNCIL_PRINCIPAL: principal,
    COUNCIL_HUMAN_PRINCIPALS: principal,
    COUNCIL_API_BASE_URL: 'https://api.example.test/v1',
    COUNCIL_API_MODEL: 'api-model',
    COUNCIL_API_KEY: 'test-api-key',
    COUNCIL_LOCAL_BASE_URL: 'http://127.0.0.1:11434/v1',
    COUNCIL_LOCAL_MODEL: 'local-model',
  }, { runCli: chairRunCli });
  try {
    await withServer(server, async client => {
      const meeting_id = await createMeeting(client);
      const run = await client.callTool({ name: 'council.run_meeting', arguments: { meeting_id } });
      expect(run.structuredContent).toMatchObject({ runner: { phase: 'running' } });
      await vi.waitFor(async () => {
        const state = await client.callTool({ name: 'council.get_state', arguments: { meeting_id } });
        expect(state.structuredContent).toMatchObject({
          meeting_state: 'AWAITING_APPROVAL',
          runner: { phase: 'awaiting_approval' },
        });
        const received = (state.structuredContent as {
          reception_table: { seat_id: string; round: string; state: string }[];
        }).reception_table.filter(row => row.state === 'received');
        expect(received.map(row => `${row.seat_id}:${row.round}`).sort()).toEqual([
          'api-seat:R0', 'api-seat:R1', 'local-seat:R0', 'local-seat:R1',
        ]);
      }, { timeout: 30_000 });
    });
    // Both seats answered R0 and R1 over HTTP: the api seat with its key,
    // the local seat without one. No request touched the real network.
    expect(requests).toHaveLength(4);
    const apiRequests = requests.filter(request => request.url === 'https://api.example.test/v1/chat/completions');
    expect(apiRequests).toHaveLength(2);
    expect(apiRequests.every(request => request.model === 'api-model'
      && request.authorization === 'Bearer test-api-key')).toBe(true);
    const localRequests = requests.filter(request => request.url === 'http://127.0.0.1:11434/v1/chat/completions');
    expect(localRequests).toHaveLength(2);
    expect(localRequests.every(request => request.model === 'local-model'
      && request.authorization === undefined)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
    await rm(home, { recursive: true, force: true });
  }
});

test('refuses to run an api seat through MCP when the kind is not configured', async () => {
  const home = await mkdtemp(join(tmpdir(), 'summit-mcp-http-seats-unconfigured-'));
  const server = createConfiguredMcpServer({
    COUNCIL_HOME: home,
    COUNCIL_PRINCIPAL: principal,
    COUNCIL_HUMAN_PRINCIPALS: principal,
  }, { runCli: chairRunCli });
  try {
    await withServer(server, async client => {
      const meeting_id = await createMeeting(client);
      const run = await client.callTool({ name: 'council.run_meeting', arguments: { meeting_id } });
      expect(run).toMatchObject({
        isError: true,
        structuredContent: { code: 'invalid_state', detail: { reason: 'seat_kind_unavailable' } },
      });
    });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
