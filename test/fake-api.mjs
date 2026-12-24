// Loaded with --import before the server starts. Replaces fetch, so the tests need no network and no real key.
const CAR = { id: 861168897, brand: 'Tesla', model: 'Model 3', year: 2023, variant: 'Sedan', trim: 'Standard' };
const COLORS = ['default', 'Midnight Silver Metallic', 'Deep Blue Metallic', ...Array.from({ length: 80 }, (_, i) => `Color ${i}`)];

globalThis.fetch = async (url, { headers, redirect }) => {
	const { origin, pathname, searchParams } = new URL(url);
	console.error(`REQUEST ${pathname}${new URL(url).search}`);
	const json = (status, body) => new Response(JSON.stringify(body), { status });
	if (origin !== 'https://api.vehicleimagery.com' || redirect !== 'manual') return json(500, { error: 'wrong request' });
	if (headers['x-api-key'] !== 'test-key') return json(403, { error: 'Invalid API Key' });
	if (process.env.FAKE === 'offline') throw new TypeError('fetch failed');
	if (process.env.FAKE === 'busy') return json(429, { error: 'Too many requests' });
	if (process.env.FAKE === 'html') return new Response('<html>', { status: 200 });

	const image = (view) => [{ ...CAR, view, format: 'webp', settings: { color: searchParams.get('color') === 'Pink' ? 'default' : searchParams.get('color') ?? 'default' }, image_url: 'https://cdn.vehicleimagery.com/x.webp?sig=1', errornotes: [] }];
	switch (decodeURIComponent(pathname)) {
		case '/api/search': return json(200, { results: [{ brand: 'Tesla', model: 'Model 3', score: 0.95, path: '/x' }] });
		case '/api/brands': return json(200, { brands: ['BMW', 'Tesla'] });
		case '/api/Tesla': return json(200, [{ brand: 'Tesla', models: ['Model 3', 'Model Y'] }]);
		case '/api/Tesla/Model 3/2023/Sedan': return json(200, [{ trims: ['Standard'] }]);
		case '/api/Tesla/Model 3/2023/Sedan/Standard/all': return json(200, [{ ...CAR, views: { front: true, rear: false, left: true }, colors: COLORS }]);
		case '/api/Tesla/Model 3/image': return json(200, image('front_left'));
		case '/api/id/861168897/front': return json(200, image('front'));
		case '/api/Tesla/Model 9': return json(404, { error: 'Unknown model.', not_found: 'model', alternatives: { models: ['Model 3', 'Model Y'] } });
		default: return json(404, { error: 'Not found' });
	}
};
