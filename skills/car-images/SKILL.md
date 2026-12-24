---
name: car-images
description: Finds images of a specific car by brand, model, year, paint color and camera view with the Vehicle Imagery tools. Use it when the user wants a picture of a car model for a listing, website, leasing offer or presentation, or asks which cars, views or paint colors are available.
---

# Car images

Use the tools of the `vehicle-imagery` server that comes with this plugin. If they are not available, tell the user that the plugin needs an API key, which they get at https://vehicleimagery.com/contact. Do not make up image links.

## Get an image

1. Find the exact names with `search_cars`. Search for brand and model only.
2. If a close match is enough, call `get_car_image` with brand, model and, if known, the year, view and color.
3. If the car has to match exactly, go through `browse_catalog` to the trim and call `get_car`. Then call `get_car_image` with the returned `id`.

One call returns one view. For several views, call `get_car_image` once per view and only for the views the user needs.

## Check the result

- Read `differences` in the answer. If the view, the color or the generation is not what the user asked for, say so in one sentence.
- The catalog lists a car under the first year of its generation. A request for 2021 can return 2017, and that is the right car.
- If a color is not found, call `get_car` with `color_search` and offer the names that come back. Do not guess paint names.
- If several models match, such as a sedan and an estate, ask which one the user means.

## Use the link

- Show the image with its link exactly as returned. Changing the link breaks its signature.
- The link stops working after about seven days. In code, request a new link at runtime with the API instead of saving it for good. The documentation is at https://vehicleimagery.com/documentation.
- The license allows caching for up to seven days. It does not allow editing the images or using them to train AI models. Mention this if the user plans one of these. The full text is at https://vehicleimagery.com/license.
- Keep the API key on the server. Never write it into website code that runs in the browser.
