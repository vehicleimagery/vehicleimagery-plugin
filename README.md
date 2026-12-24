# Vehicle Imagery plugin for Claude Code

Find images of a specific car without leaving Claude Code. Ask for a brand, model, year, paint color and camera view, and Claude returns a link to the matching image from the [Vehicle Imagery](https://vehicleimagery.com/) API. It is made for teams that build dealer websites, marketplaces, leasing platforms and automotive software.

The catalog covers 113 brands. You need an API key, which you get by [contacting us](https://vehicleimagery.com/contact).

## Install

```
/plugin marketplace add vehicleimagery/vehicleimagery-plugin
/plugin install vehicle-imagery@vehicleimagery
```

Claude Code asks for your API key and stores it as a sensitive setting. The plugin needs Node.js 18 or newer.

## Examples

- "Show me a 2023 Tesla Model 3 from the front left in Midnight Silver Metallic."
- "Which paint colors with blue in the name are available for the BMW X5 from 2018?"
- "Add car images to this vehicle list page. Use the brand, model and year of each entry."

## What is included

| Part | What it does |
| --- | --- |
| `search_cars` | Finds brands and models by free text |
| `browse_catalog` | Lists brands, models, years, variants and trims |
| `get_car` | Lists the camera views and paint colors of one car |
| `get_car_image` | Returns a signed link to one image, with width, format, transparent background and shadow if you want |
| `car-images` skill | Tells Claude how to pick the right car, check the result and use the link |

All tools only read data.

## What the plugin sends

The plugin starts a small local server, `server/index.mjs`, with Node.js. It has no dependencies and installs nothing. It sends requests only to `https://api.vehicleimagery.com`. A request contains your API key and the car, view and image options you asked for. It does not send your files or your conversation. Our [privacy policy](https://vehicleimagery.com/privacy-policy) explains how we handle requests.

## Image links and license

An image link stops working after about seven days. Request a new one instead of saving it for good. You may cache images for up to seven days. Editing them or using them to train AI models is not allowed. The [license](https://vehicleimagery.com/license) has the full terms.

## Troubleshooting

- **"The API key is missing" or "not valid"**: run `/plugin`, open Vehicle Imagery and enter the key again.
- **"Not found"**: the name differs from the catalog. Ask Claude to search for the car first.
- **The color or year is different**: the wished one does not exist for this car. Claude tells you what it used instead.
- **The tools are missing**: check with `node --version` that Node.js 18 or newer is installed.

Questions and problems: [open an issue](https://github.com/vehicleimagery/vehicleimagery-plugin/issues) or use our [contact form](https://vehicleimagery.com/contact).

## Other ways to connect

For Claude Desktop, Cursor, VS Code and Gemini CLI there is the [Vehicle Imagery MCP server](https://github.com/vehicleimagery/vehicleimagery-mcp).

## Development

```bash
node --test
claude plugin validate .
```

## License

The code of this plugin is under the [MIT license](LICENSE). The images are not part of it.
