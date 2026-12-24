import { browseCatalog, getCar, getCarImage, searchCars } from './client.mjs';

const readOnly = (title) => ({ title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
const text = (description) => ({ type: 'string', minLength: 1, maxLength: 200, description });
const input = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

const brand = text('Brand name as returned by search_cars or browse_catalog, for example Tesla');
const model = text('Model name as returned by search_cars or browse_catalog, for example Model 3');
const year = { type: 'integer', minimum: 1900, maximum: 2100, description: 'Model year, for example 2023' };
const variant = text('Variant name as returned by browse_catalog, for example Sedan');
const trim = text('Trim name as returned by browse_catalog, for example Standard');

export const tools = [
	{
		name: 'search_cars',
		title: 'Search cars',
		description: 'Finds brands and models in the Vehicle Imagery catalog by free text. Spelling mistakes are fine. It compares brand and model only, so leave out year, trim and color. Returns the exact names for the other tools.',
		inputSchema: input({ query: text('For example: tesla model 3'), limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Number of results, 10 by default' } }, ['query']),
		annotations: readOnly('Search cars'),
		run: searchCars,
	},
	{
		name: 'browse_catalog',
		title: 'Browse the car catalog',
		description: 'Lists one level of the Vehicle Imagery catalog. Without input it returns all brands. With a brand it returns the models, then years, variants and trims. Give the names in this order without gaps.',
		inputSchema: input({ brand, model, year, variant }),
		annotations: readOnly('Browse the car catalog'),
		run: browseCatalog,
	},
	{
		name: 'get_car',
		title: 'Get views and paint colors of a car',
		description: 'Returns the id, the available camera views and the paint colors of one car. It returns no image. Some cars have hundreds of colors, so at most 50 are listed. Use color_search to narrow them down.',
		inputSchema: input({ brand, model, year, variant, trim, color_search: text('Only list colors whose name contains this text, for example blue') }, ['brand', 'model', 'year', 'variant', 'trim']),
		annotations: readOnly('Get views and paint colors of a car'),
		run: getCar,
	},
	{
		name: 'get_car_image',
		title: 'Get a car image',
		description: 'Returns a signed link to one car image. Give the id from get_car for an exact car, or brand and model for the closest match. If the wished year, view or color does not exist, the answer lists the differences. The link stops working after about seven days.',
		inputSchema: input({
			id: { type: 'integer', minimum: 1, description: 'Id of a car as returned by get_car. Brand, model, year and variant are ignored when it is set' },
			brand,
			model,
			year,
			variant,
			view: text('Camera view, for example front, front_left, left, rear, right. The default is front_left'),
			color: text('Paint color name as returned by get_car. Leave it out for the original paint'),
			width: { type: 'integer', enum: [200, 400, 800, 1200, 1600, 2000], description: 'Width in pixels' },
			format: { type: 'string', enum: ['webp', 'png', 'jpeg', 'avif'], description: 'Image format' },
			transparent: { type: 'boolean', description: 'Transparent background. Needs png, webp or avif' },
			shadow: { type: 'boolean', description: 'Shadow on the ground' },
		}),
		annotations: readOnly('Get a car image'),
		run: getCarImage,
	},
];

/** Returns what is wrong with the arguments of a tool call, or an empty text. */
export function problemWith({ properties, required }, args) {
	const missing = required.find((name) => args[name] === undefined);
	if (missing) return `${missing} is required.`;
	for (const [name, value] of Object.entries(args)) {
		const rule = properties[name];
		if (!rule) return `${name} is not known.`;
		const kind = rule.type === 'integer' ? Number.isInteger(value) : typeof value === rule.type;
		if (!kind) return `${name} must be of type ${rule.type}.`;
		if (rule.enum && !rule.enum.includes(value)) return `${name} must be one of ${rule.enum.join(', ')}.`;
		if (rule.type === 'integer' && (value < (rule.minimum ?? -Infinity) || value > (rule.maximum ?? Infinity))) return `${name} is out of range.`;
		if (rule.type === 'string' && rule.minLength && (!value.trim() || value.length > rule.maxLength)) return `${name} must have 1 to ${rule.maxLength} characters.`;
	}
	return '';
}
