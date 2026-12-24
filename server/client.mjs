const BASE_URL = 'https://api.vehicleimagery.com/api';
const TIMEOUT = 60_000;
const LEVELS = ['brand', 'model', 'year', 'variant', 'trim'];
const LISTS = ['brands', 'models', 'years', 'variants', 'trims'];

/** An error with a message that a user can act on. It never contains the API key. */
export class VehicleImageryError extends Error {}

/** Requests /api/<path> and returns the JSON answer. Empty options are left out. */
async function get(apiKey, path, options = {}) {
	const key = String(apiKey ?? '').trim();
	if (!key) throw new VehicleImageryError('The API key is missing. Set it in the plugin settings: run /plugin and open Vehicle Imagery. You get a key at https://vehicleimagery.com/contact.');
	if (!/^[\x21-\x7e]+$/.test(key)) throw new VehicleImageryError('The API key contains characters that are not allowed. Copy it again.');

	const names = path.map((part) => String(part ?? '').trim());
	if (names.some((name) => ['', '.', '..'].includes(name))) throw new VehicleImageryError('A name is missing or not valid.');

	const url = new URL([BASE_URL, ...names.map(encodeURIComponent)].join('/'));
	for (const [name, value] of Object.entries(options)) {
		const text = String(value ?? '').trim();
		if (text) url.searchParams.set(name, text);
	}

	let response, data;
	try {
		response = await fetch(url, { headers: { 'x-api-key': key }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
	} catch (error) {
		const reason = error.name === 'TimeoutError' ? 'did not answer in time' : 'could not be reached';
		throw new VehicleImageryError(`The Vehicle Imagery API ${reason}. Try again.`);
	}
	try {
		data = await response.json();
	} catch {
		data = undefined;
	}
	if (response.ok && data) return data;
	if (response.ok) throw new VehicleImageryError('The answer of the Vehicle Imagery API could not be read. Try again.');
	throw new VehicleImageryError(explain(response.status, data));
}

function explain(status, data) {
	const reason = typeof data?.error === 'string' ? data.error : '';
	if (status === 401 || /invalid api key/i.test(reason)) return 'The API key is not valid. Check it in the plugin settings.';
	if (status === 429) return 'Too many requests. Wait a moment and try again.';
	if (status === 404) {
		const names = Object.values(data?.alternatives ?? {}).flat().map(nameOf).filter(Boolean).slice(0, 20);
		const hint = names.length ? `Available instead: ${names.join(', ')}.` : 'Use search_cars or browse_catalog to find the exact names.';
		return `${reason.replace(/\.$/, '') || 'Not found'}. ${hint}`;
	}
	return `The Vehicle Imagery API answered with an error (${status}). ${reason}`.trim();
}

const nameOf = (entry) => (typeof entry === 'object' ? entry?.name : entry);
const normal = (value) => String(value ?? '').trim().replaceAll('_', ' ').toLowerCase();

/** Returns the brands and models that fit a text, best match first. */
export async function searchCars(apiKey, { query, limit = 10 }) {
	const { results = [] } = await get(apiKey, ['search'], { q: query, limit });
	return { results: results.map(({ brand, model }) => ({ brand, model })) };
}

/** Returns the names on the catalog level below the given ones. */
export async function browseCatalog(apiKey, args) {
	const given = LEVELS.slice(0, 4).map((level) => args[level] ?? '');
	const depth = given.findIndex((name) => name === '');
	const names = depth === -1 ? given : given.slice(0, depth);
	if (given.slice(names.length).some((name) => name !== '')) {
		throw new VehicleImageryError(`Add the ${LEVELS[names.length]} as well. The order is brand, model, year, variant.`);
	}
	const list = LISTS[names.length];
	const data = await get(apiKey, names.length ? names : ['brands']);
	return { [list]: [...new Set([data].flat().flatMap((part) => part[list] ?? []))] };
}

/** Returns the id, the views and the paint colors of one car. */
export async function getCar(apiKey, { color_search: search, ...car }) {
	const data = await get(apiKey, [...LEVELS.map((level) => car[level]), 'all']);
	const found = [data].flat()[0];
	if (!found) throw new VehicleImageryError('This car is not in the catalog. Use browse_catalog to find the exact names.');
	const { id, brand, model, year, variant, trim, views = {}, colors = [] } = found;
	const all = [...new Set(colors.map(nameOf).filter(Boolean))];
	const fitting = search ? all.filter((name) => normal(name).includes(normal(search))) : all;
	return {
		id,
		brand,
		model,
		year,
		variant,
		trim,
		views: Object.keys(views).filter((view) => views[view]),
		colors: fitting.slice(0, 50),
		colors_found: fitting.length,
		colors_total: all.length,
	};
}

/** Returns one image link. `differences` says in words where the image is not what was asked for. */
export async function getCarImage(apiKey, { id, brand, model, year, variant, view = 'front_left', color, width, format, transparent, shadow }) {
	const options = { color, width, format, transparency: transparent || '', shadow: shadow || '' };
	if (!id && !(brand && model)) throw new VehicleImageryError('Give either the id of a car or its brand and model.');
	const data = id
		? await get(apiKey, ['id', id, view], options)
		: await get(apiKey, [brand, model, 'image'], { year, variant, view, ...options });
	const image = [data].flat()[0];
	if (!image?.image_url) throw new VehicleImageryError('The Vehicle Imagery API returned no image for this car.');

	const result = {
		image_url: image.image_url,
		id: image.id,
		brand: image.brand,
		model: image.model,
		year: image.year,
		variant: image.variant,
		trim: image.trim,
		view: image.view,
		color: image.settings?.color,
		format: image.format,
	};
	// The catalog lists a car under the first year of its generation, so an earlier year fits the wish.
	const wishes = id ? { view, color } : { year: Number(year) < image.year ? year : '', variant, view, color };
	const differences = Object.entries(wishes)
		.filter(([name, wish]) => normal(wish) && normal(wish) !== normal(result[name]))
		.map(([name, wish]) => `${name}: ${result[name]} instead of ${wish}`);
	return { ...result, differences, notes: image.errornotes ?? [] };
}
