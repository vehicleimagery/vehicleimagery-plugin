import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const file = (path) => fileURLToPath(new URL(path, root));

/** Starts the server with the replaced API and returns functions to talk to it. */
function start(env = {}) {
	const server = spawn(process.execPath, ['--import', new URL('test/fake-api.mjs', root).href, file('server/index.mjs')], { env: { PATH: process.env.PATH, VI_API_KEY: 'test-key', ...env } });
	const waiting = new Map();
	const requests = [];
	let next = 0;
	createInterface({ input: server.stdout }).on('line', (line) => {
		const message = JSON.parse(line);
		waiting.get(message.id)?.(message);
	});
	createInterface({ input: server.stderr }).on('line', (line) => line.startsWith('REQUEST ') && requests.push(line.slice(8)));
	const wait = (id) => new Promise((resolve) => waiting.set(id, resolve));
	const rpc = (method, params) => {
		const id = ++next;
		server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
		return wait(id);
	};
	const call = async (name, args) => {
		const { result } = await rpc('tools/call', { name, arguments: args });
		return result.isError ? { error: result.content[0].text } : JSON.parse(result.content[0].text);
	};
	return { rpc, call, wait, requests, write: (text) => server.stdin.write(text), stop: () => server.kill() };
}

describe('server', () => {
	let s;
	before(() => { s = start(); });
	after(() => s.stop());

	it('introduces itself and keeps the protocol version of the client', async () => {
		const { result } = await s.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
		assert.equal(result.protocolVersion, '2025-06-18');
		assert.equal(result.serverInfo.version, JSON.parse(readFileSync(file('.claude-plugin/plugin.json'))).version);
		assert.equal((await s.rpc('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
	});
	it('lists four read-only tools', async () => {
		const { tools } = (await s.rpc('tools/list')).result;
		assert.deepEqual(tools.map((tool) => tool.name), ['search_cars', 'browse_catalog', 'get_car', 'get_car_image']);
		for (const tool of tools) {
			assert.equal(tool.annotations.readOnlyHint, true);
			assert.equal(tool.annotations.destructiveHint, false);
			assert.ok(tool.title && tool.annotations.title && !('run' in tool));
		}
	});
	it('answers ping, unknown methods, broken lines and stays silent on notifications', async () => {
		assert.deepEqual((await s.rpc('ping')).result, {});
		assert.equal((await s.rpc('resources/list')).error.code, -32601);
		assert.equal((await s.rpc('constructor')).error.code, -32601);
		const broken = s.wait(null);
		s.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n\nnot json\n');
		assert.equal((await broken).error.code, -32700);
		assert.equal((await s.rpc('tools/call', { name: 'nope' })).error.code, -32602);
	});
	it('searches', async () => {
		assert.deepEqual(await s.call('search_cars', { query: 'tesla model 3' }), { results: [{ brand: 'Tesla', model: 'Model 3' }] });
		assert.equal(s.requests.at(-1), '/api/search?q=tesla+model+3&limit=10');
	});
	it('browses level by level', async () => {
		assert.deepEqual(await s.call('browse_catalog', {}), { brands: ['BMW', 'Tesla'] });
		assert.deepEqual(await s.call('browse_catalog', { brand: 'Tesla' }), { models: ['Model 3', 'Model Y'] });
		assert.deepEqual(await s.call('browse_catalog', { brand: 'Tesla', model: 'Model 3', year: 2023, variant: 'Sedan' }), { trims: ['Standard'] });
		assert.match((await s.call('browse_catalog', { brand: 'Tesla', year: 2023 })).error, /Add the model as well/);
		assert.match((await s.call('browse_catalog', { model: 'Model 3' })).error, /Add the brand as well/);
	});
	it('lists views and at most 50 colors', async () => {
		const car = { brand: 'Tesla', model: 'Model 3', year: 2023, variant: 'Sedan', trim: 'Standard' };
		const all = await s.call('get_car', car);
		assert.deepEqual(all.views, ['front', 'left']);
		assert.deepEqual([all.id, all.colors.length, all.colors_found, all.colors_total], [861168897, 50, 83, 83]);
		assert.deepEqual((await s.call('get_car', { ...car, color_search: 'BLUE' })).colors, ['Deep Blue Metallic']);
	});
	it('returns an image and names the differences', async () => {
		const image = await s.call('get_car_image', { brand: 'Tesla', model: 'Model 3', year: 2021, color: 'Pink', width: 800, transparent: true, shadow: false });
		assert.equal(image.image_url, 'https://cdn.vehicleimagery.com/x.webp?sig=1');
		assert.deepEqual(image.differences, ['year: 2023 instead of 2021', 'color: default instead of Pink']);
		assert.equal(s.requests.at(-1), '/api/Tesla/Model%203/image?year=2021&view=front_left&color=Pink&width=800&transparency=true');
	});
	it('returns an image by id', async () => {
		const image = await s.call('get_car_image', { id: 861168897, view: 'front', color: 'Midnight Silver Metallic' });
		assert.deepEqual(image.differences, []);
		assert.equal(s.requests.at(-1), '/api/id/861168897/front?color=Midnight+Silver+Metallic');
	});
	it('refuses wrong input without a request', async () => {
		const count = s.requests.length;
		assert.match((await s.call('get_car_image', {})).error, /either the id/);
		assert.match((await s.call('get_car_image', { id: 1, width: 801 })).error, /width must be one of/);
		assert.match((await s.call('get_car_image', { brand: 'Tesla', model: '..' })).error, /not valid/);
		assert.match((await s.call('search_cars', {})).error, /query is required/);
		assert.match((await s.call('search_cars', { query: ' ' })).error, /1 to 200/);
		assert.match((await s.call('search_cars', { query: 5 })).error, /type string/);
		assert.match((await s.call('search_cars', { query: 'x', constructor: 1 })).error, /constructor/);
		assert.equal(s.requests.length, count);
	});
	it('names alternatives when a car does not exist', async () => {
		assert.equal((await s.call('browse_catalog', { brand: 'Tesla', model: 'Model 9' })).error, 'Unknown model. Available instead: Model 3, Model Y.');
		assert.match((await s.call('browse_catalog', { brand: 'Nope' })).error, /search_cars or browse_catalog/);
	});
});

for (const [name, env, expected] of [
	['missing key', { VI_API_KEY: '' }, /API key is missing/],
	['wrong key', { VI_API_KEY: 'secret-abc' }, /API key is not valid/],
	['key with a line break', { VI_API_KEY: 'a b' }, /not allowed/],
	['no connection', { FAKE: 'offline' }, /could not be reached/],
	['too many requests', { FAKE: 'busy' }, /Wait a moment/],
	['answer that is not JSON', { FAKE: 'html' }, /could not be read/],
]) {
	it(`explains: ${name}`, async () => {
		const s = start(env);
		const { error } = await s.call('search_cars', { query: 'x' });
		s.stop();
		assert.match(error, expected);
		if (env.VI_API_KEY) assert.ok(!error.includes(env.VI_API_KEY));
	});
}
