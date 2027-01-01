// Stateless, read-only MCP Worker. Accept JSON-RPC on POST /mcp and POST /.

import { SERVER_INSTRUCTIONS } from './instructions.ts';
import { TOOLS, executeMcpTool, toolInputFailurePayload } from './tools.ts';
import { ERROR_DISCLAIMER, MAX_KEY_LENGTH, SITE_ORIGIN, ToolInputError, serviceProvenance, withUtm } from './envelope.ts';

export const SERVER_INFO = {
  name: 'widelkiplacowe-mcp',
  title: 'Widełki Płacowe – Polish salary data and net pay calculator',
  version: '2.0.1',
  icons: [{ src: `${SITE_ORIGIN}/img/widelki-ikona-512.png`, mimeType: 'image/png', sizes: ['512x512'] }],
} as const;

// Clients that look for a favicon on the connector's host get the site's icon.
const FAVICON_PATHS = ['/favicon.ico', '/favicon.svg'];

export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

type SupportedProtocolVersion = (typeof SUPPORTED_PROTOCOL_VERSIONS)[number];

const LATEST_PROTOCOL_VERSION: SupportedProtocolVersion = SUPPORTED_PROTOCOL_VERSIONS[0];
const MAX_BODY_BYTES = 65_536;
const SERVICE = serviceProvenance();
const SERVICE_LINKS = [
  `<${SERVICE.url}>; rel="cite-as"`,
  ...SERVICE.source.sources.map((s) => `<${s.url}>; rel="describedby"`),
].join(', ');

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

class PayloadTooLargeError extends Error {}

// One IPv6 client usually holds a whole /64 network, so its addresses share one limit.
function clientKey(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

async function readBodyLimited(request: Request, maxBytes: number): Promise<string> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }
  if (!request.body) return '';

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new PayloadTooLargeError();
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

function baseHeaders(protocolVersion: string = LATEST_PROTOCOL_VERSION): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
    'Access-Control-Expose-Headers': 'MCP-Protocol-Version, Link, X-Rates-Year, Retry-After, Allow',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'MCP-Protocol-Version': protocolVersion,
  };
}

function rawJsonResponse(body: string, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      ...baseHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return rawJsonResponse(JSON.stringify(body), status, extraHeaders);
}

function serializeToolCallRpc(
  id: JsonRpcResponse['id'],
  payload: Record<string, unknown>,
  isError = false,
): string {
  const payloadJson = JSON.stringify(payload);
  return `{"jsonrpc":"2.0","id":${JSON.stringify(id)},"result":{"content":[{"type":"text","text":${JSON.stringify(payloadJson)}}],"structuredContent":${payloadJson}${isError ? ',"isError":true' : ''}}}`;
}

function rpcError(id: string | number | null, code: number, message: string, details?: Record<string, unknown>): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message, data: { ...SERVICE, disclaimer: ERROR_DISCLAIMER, ...details } },
  };
}

// Bodyless responses carry provenance in HTTP headers.
function emptyResponse(status: number, protocolVersion?: string, headers?: Record<string, string>): Response {
  return new Response(null, { status, headers: {
    ...baseHeaders(protocolVersion), Link: SERVICE_LINKS, 'X-Rates-Year': 'null', ...headers,
  } });
}

function httpError(message: string, status: number, headers?: Record<string, string>): Response {
  return jsonResponse({ error: message, ...SERVICE, disclaimer: ERROR_DISCLAIMER }, status, headers);
}

function serializeRawResultRpc(id: JsonRpcResponse['id'], resultJson: string): string {
  return `{"jsonrpc":"2.0","id":${JSON.stringify(id)},"result":${resultJson}}`;
}

function serializeControlResult(fields: Record<string, unknown>): string {
  return JSON.stringify({ ...fields, _meta: { 'widelkiplacowe.pl/provenance': SERVICE } });
}

const initializeResultJsonByVersion = new Map<SupportedProtocolVersion, string>();
function getInitializeResultJson(negotiated: SupportedProtocolVersion): string {
  let cached = initializeResultJsonByVersion.get(negotiated);
  if (cached === undefined) {
    cached = serializeControlResult({
      protocolVersion: negotiated,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
      instructions: SERVER_INSTRUCTIONS,
    });
    initializeResultJsonByVersion.set(negotiated, cached);
  }
  return cached;
}

let toolsListResultJson: string | undefined;
function getToolsListResultJson(): string {
  return (toolsListResultJson ??= serializeControlResult({ tools: TOOLS }));
}

let resourcesListResultJson: string | undefined;
function getResourcesListResultJson(): string {
  return (resourcesListResultJson ??= serializeControlResult({ resources: [] }));
}

let promptsListResultJson: string | undefined;
function getPromptsListResultJson(): string {
  return (promptsListResultJson ??= serializeControlResult({ prompts: [] }));
}

let metadataResponseJson: string | undefined;
function getMetadataResponseJson(): string {
  return (metadataResponseJson ??= JSON.stringify({
    ...SERVICE,
    name: SERVER_INFO.name,
    title: SERVER_INFO.title,
    version: SERVER_INFO.version,
    transport: 'streamable-http',
    stateless: true,
    readOnly: true,
    auth: 'none',
    mcpEndpoint: '/mcp',
    supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    tools: TOOLS.map((t) => t.name),
    siteUrl: withUtm('/'),
    license: { data: 'CC BY 4.0 (the source page link in url is required)', code: 'MIT' },
    methodologyUrl: withUtm('/metodologia/'),
  }));
}

function emptyPingResponse(msg: unknown): JsonRpcResponse | null {
  if (!isJsonRpcMessage(msg) || msg.method !== 'ping') return null;
  if (!Object.prototype.hasOwnProperty.call(msg, 'id')) return null;
  const params = msg.params;
  if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) return null;
  return { jsonrpc: '2.0', id: msg.id ?? null, result: {} };
}

function isJsonRpcMessage(msg: unknown): msg is JsonRpcRequest {
  if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) return false;
  const m = msg as Record<string, unknown>;
  return m.jsonrpc === '2.0' && typeof m.method === 'string' && m.method.length > 0 &&
    (!Object.prototype.hasOwnProperty.call(m, 'id') || typeof m.id === 'string' || (typeof m.id === 'number' && Number.isFinite(m.id)));
}

function isJsonRpcResponse(msg: unknown): msg is JsonRpcResponse {
  if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) return false;
  const m = msg as Record<string, unknown>;
  if (m.jsonrpc !== '2.0') return false;
  if (Object.prototype.hasOwnProperty.call(m, 'method')) return false;
  if (!Object.prototype.hasOwnProperty.call(m, 'id')) return false;
  const idValid = m.id === null || typeof m.id === 'string' || (typeof m.id === 'number' && Number.isFinite(m.id));
  if (!idValid) return false;
  const hasResult = Object.prototype.hasOwnProperty.call(m, 'result');
  const hasError = Object.prototype.hasOwnProperty.call(m, 'error');
  if (hasResult === hasError) return false;
  if (hasError) {
    const err = m.error;
    if (typeof err !== 'object' || err === null || Array.isArray(err)) return false;
    const e = err as Record<string, unknown>;
    if (typeof e.code !== 'number' || !Number.isInteger(e.code) || typeof e.message !== 'string') return false;
  }
  return true;
}

type SingleMessageResult =
  | { response: JsonRpcResponse | null; rawJson?: undefined; negotiatedVersion?: string }
  | { response?: undefined; rawJson: string; negotiatedVersion?: string };

function handleSingleMessage(msg: unknown): SingleMessageResult {
  if (isJsonRpcResponse(msg)) {
    return { response: null };
  }
  if (!isJsonRpcMessage(msg)) {
    return { response: rpcError(null, -32600, 'Invalid JSON-RPC 2.0 request.') };
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
  const id = hasId ? (msg.id ?? null) : null;

  // Notifications have no id and must not receive a JSON-RPC response.
  if (!hasId) {
    return { response: null };
  }

  const params = msg.params;
  if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) {
    return { response: rpcError(id, -32602, 'The params field must be a JSON object.') };
  }

  switch (msg.method) {
    case 'initialize': {
      const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
      const negotiated: SupportedProtocolVersion = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
        ? (requested as SupportedProtocolVersion)
        : LATEST_PROTOCOL_VERSION;
      return {
        negotiatedVersion: negotiated,
        rawJson: serializeRawResultRpc(id, getInitializeResultJson(negotiated)),
      };
    }

    case 'ping':
      return { response: { jsonrpc: '2.0', id, result: {} } };

    case 'tools/list':
      return { rawJson: serializeRawResultRpc(id, getToolsListResultJson()) };

    case 'tools/call': {
      const rawToolName = params?.name;
      if (rawToolName === undefined || rawToolName === '') {
        return { response: rpcError(id, -32602, 'Missing tool name in params.name.') };
      }
      if (typeof rawToolName !== 'string') {
        return { response: rpcError(id, -32602, 'The params.name field must be a string.') };
      }
      const toolName = rawToolName;
      try {
        const payload = executeMcpTool(toolName, params?.arguments);
        return { rawJson: serializeToolCallRpc(id, payload) };
      } catch (err) {
        if (err instanceof ToolInputError) {
          return {
            rawJson: serializeToolCallRpc(id, toolInputFailurePayload(toolName, params?.arguments, err.message), true),
          };
        }
        const isUnknownTool = (err as { code?: unknown })?.code === -32602;
        return {
          response: isUnknownTool && err instanceof Error
            ? rpcError(id, -32602, err.message)
            : rpcError(id, -32603, 'Internal MCP server error.'),
        };
      }
    }

    case 'resources/list':
      return { rawJson: serializeRawResultRpc(id, getResourcesListResultJson()) };

    case 'prompts/list':
      return { rawJson: serializeRawResultRpc(id, getPromptsListResultJson()) };

    default:
      return { response: rpcError(id, -32601, `Unsupported MCP method: ${msg.method.slice(0, MAX_KEY_LENGTH)}`) };
  }
}

// The production binding applies an approximate per-location, per-IP limit.
// Node tests may omit the binding or supply a fake limiter.
interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface Env {
  LIMITER?: RateLimiter;
  // Worker secret. Not a wrangler var: a deploy must not overwrite it.
  OPENAI_APPS_CHALLENGE?: string;
}
const RATE_LIMIT_PER_MINUTE = 60;
const OPENAI_APPS_CHALLENGE_PATH = '/.well-known/openai-apps-challenge';

// OpenAI fetches this path as plain text to verify the ChatGPT app domain.
// Answer before CORS, routing and the rate limiter.
function openAiAppsChallenge(method: string, env: Env): Response {
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' },
    });
  }
  const token = env.OPENAI_APPS_CHALLENGE?.trim() ?? '';
  if (!token) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(token, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env = {}): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    if (path === OPENAI_APPS_CHALLENGE_PATH) {
      return openAiAppsChallenge(method, env);
    }

    if (method === 'OPTIONS') {
      return emptyResponse(204);
    }

    if (FAVICON_PATHS.includes(path) && (method === 'GET' || method === 'HEAD')) {
      return emptyResponse(302, undefined, { Location: `${SITE_ORIGIN}${path}` });
    }

    const isMetadataPath = path === '/' || path === '/health';
    if (isMetadataPath && (method === 'GET' || method === 'HEAD')) {
      if (method === 'HEAD') {
        return emptyResponse(200, undefined, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      return rawJsonResponse(getMetadataResponseJson());
    }

    if (path === '/health') {
      return httpError('Method not allowed.', 405, { Allow: 'GET, HEAD, OPTIONS' });
    }

    const isEndpoint = path === '/mcp' || path === '/';
    const endpointAllow = path === '/' ? 'GET, HEAD, POST, OPTIONS' : 'POST, OPTIONS';
    if (method === 'HEAD') {
      return isEndpoint ? emptyResponse(405, undefined, { Allow: endpointAllow }) : emptyResponse(404);
    }

    if (!isEndpoint) {
      return httpError('Resource not found. The MCP endpoint is available at /mcp.', 404);
    }

    // Stateless mode does not provide an SSE stream or a session to delete.
    if (method === 'GET' || method === 'DELETE') {
      return httpError(
        'The server is stateless. Send a JSON-RPC 2.0 request using POST /mcp.',
        405,
        { Allow: endpointAllow },
      );
    }

    if (method !== 'POST') {
      return httpError('Method not allowed.', 405, { Allow: endpointAllow });
    }

    const headerProtocol = request.headers.get('mcp-protocol-version');
    if (headerProtocol !== null && !(SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(headerProtocol)) {
      return jsonResponse(
        rpcError(null, -32600, `Unsupported MCP protocol version: ${headerProtocol.slice(0, MAX_KEY_LENGTH)}`, {
          supported: SUPPORTED_PROTOCOL_VERSIONS,
        }),
        400,
      );
    }

    const activeProtocol = headerProtocol ?? LATEST_PROTOCOL_VERSION;
    const protocolHeaders = { 'MCP-Protocol-Version': activeProtocol };

    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return jsonResponse(
        rpcError(null, -32700, 'The Content-Type header must be application/json.'),
        415,
        protocolHeaders,
      );
    }

    let rawBody: string;
    try {
      rawBody = await readBodyLimited(request, MAX_BODY_BYTES);
    } catch (err) {
      if (err instanceof PayloadTooLargeError) {
        return jsonResponse(rpcError(null, -32600, 'The request body exceeds the 64 KiB limit.'), 413, protocolHeaders);
      }
      return jsonResponse(rpcError(null, -32700, 'Could not read the request body.'), 400, protocolHeaders);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return jsonResponse(rpcError(null, -32700, 'Invalid JSON in the request body.'), 400, protocolHeaders);
    }

    // Spec requires an empty ping result. Return it before the rate limit and before any tool or dataset work.
    const ping = Array.isArray(parsed) ? null : emptyPingResponse(parsed);
    if (ping) {
      return jsonResponse(ping, 200, protocolHeaders);
    }

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return jsonResponse(rpcError(null, -32600, 'Empty JSON-RPC batch.'), 400, protocolHeaders);
      }
      if (parsed.length > 20) {
        return jsonResponse(rpcError(null, -32600, 'A batch may contain at most 20 calls.'), 400, protocolHeaders);
      }
    }

    if (env.LIMITER) {
      const ip = clientKey(request.headers.get('cf-connecting-ip') ?? 'unknown');
      // Each message of a batch counts as one request against the limit.
      const units = Array.isArray(parsed) ? parsed.length : 1;
      let success = true;
      try {
        for (let i = 0; i < units && success; i++) {
          ({ success } = await env.LIMITER.limit({ key: ip }));
        }
      } catch {
        return jsonResponse(rpcError(null, -32603, 'Could not check the rate limit.'), 503, protocolHeaders);
      }
      if (!success) {
        return jsonResponse(
          rpcError(null, -32000, `Too many requests: the limit is ${RATE_LIMIT_PER_MINUTE} requests per minute per IP address (per /64 network for IPv6), and each message of a batch counts. Try again in one minute.`),
          429,
          { ...protocolHeaders, 'Retry-After': '60' },
        );
      }
    }

    if (Array.isArray(parsed)) {
      const serializedResponses: string[] = [];
      let negotiated: string = activeProtocol;
      for (const item of parsed) {
        const res = handleSingleMessage(item);
        if (res.negotiatedVersion) negotiated = res.negotiatedVersion;
        if (res.rawJson !== undefined) {
          serializedResponses.push(res.rawJson);
        } else if (res.response !== null) {
          serializedResponses.push(JSON.stringify(res.response));
        }
      }
      if (serializedResponses.length === 0) {
        return emptyResponse(202, negotiated);
      }
      return rawJsonResponse(`[${serializedResponses.join(',')}]`, 200, { 'MCP-Protocol-Version': negotiated });
    }

    const single = handleSingleMessage(parsed);
    const negotiated = single.negotiatedVersion ?? activeProtocol;
    if (single.rawJson !== undefined) {
      return rawJsonResponse(single.rawJson, 200, { 'MCP-Protocol-Version': negotiated });
    }
    if (single.response === null) {
      return emptyResponse(202, negotiated);
    }
    return jsonResponse(single.response, 200, { 'MCP-Protocol-Version': negotiated });
  },
};
