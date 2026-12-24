/**
 * MCP server for the Vehicle Imagery API. It speaks JSON-RPC over standard input and output,
 * one message per line, and has no dependencies. It only sends GET requests to api.vehicleimagery.com.
 */
import { createInterface } from 'node:readline';
import { VehicleImageryError } from './client.mjs';
import { problemWith, tools } from './tools.mjs';

const VERSION = '1.0.1';
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const UNKNOWN_METHOD = -32601;
const INVALID_PARAMS = -32602;

class RpcError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const content = (text, isError) => ({ content: [{ type: 'text', text }], ...(isError && { isError }) });

async function callTool({ name, arguments: args = {} } = {}) {
	const tool = tools.find((entry) => entry.name === name);
	if (!tool) throw new RpcError(INVALID_PARAMS, `Unknown tool: ${name}`);
	const problem = problemWith(tool.inputSchema, args ?? {});
	if (problem) return content(problem, true);
	try {
		return content(JSON.stringify(await tool.run(process.env.VI_API_KEY, args ?? {})));
	} catch (error) {
		if (error instanceof VehicleImageryError) return content(error.message, true);
		console.error(error);
		return content('The plugin could not read the answer of the Vehicle Imagery API.', true);
	}
}

const methods = {
	initialize: ({ protocolVersion } = {}) => ({
		protocolVersion: PROTOCOLS.includes(protocolVersion) ? protocolVersion : PROTOCOLS[0],
		capabilities: { tools: {} },
		serverInfo: { name: 'vehicle-imagery', title: 'Vehicle Imagery', version: VERSION },
	}),
	ping: () => ({}),
	'tools/list': () => ({ tools: tools.map(({ run, ...tool }) => tool) }),
	'tools/call': callTool,
};

async function answer(line) {
	let message;
	try {
		message = JSON.parse(line);
	} catch {
		return send({ id: null, error: { code: PARSE_ERROR, message: 'Not valid JSON' } });
	}
	if (typeof message?.method !== 'string') {
		const isResponse = message && ('result' in message || 'error' in message);
		return isResponse ? undefined : send({ id: message?.id ?? null, error: { code: INVALID_REQUEST, message: 'Not a request' } });
	}
	if (message.id === undefined) return undefined; // notifications need no answer
	try {
		const method = Object.hasOwn(methods, message.method) ? methods[message.method] : undefined;
		if (!method) throw new RpcError(UNKNOWN_METHOD, `Unknown method: ${message.method}`);
		return send({ id: message.id, result: await method(message.params) });
	} catch (error) {
		return send({ id: message.id, error: { code: error.code ?? INVALID_REQUEST, message: error.message } });
	}
}

createInterface({ input: process.stdin }).on('line', (line) => {
	if (line.trim()) answer(line);
});
