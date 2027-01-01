# Configuration

Every option Helios exposes, in the visual editor and in YAML. For installing the
card and a tour of what it does, see the [README](../README.md). For a live demo
and the guides, see [helios-ha.org](https://helios-ha.org).

---

No API key required. The basemap is rendered in-house from [OpenFreeMap](https://openfreemap.org/) vector tiles (open data, no key) and weather comes from Open-Meteo (also free, no key).

Solar, grid and battery wiring is **not configured per-card**: Helios resolves every entity slot from the **HA Energy dashboard** (`Settings` then `Dashboards` then `Energy`), the same global config the official Energy card reads. Set the slots there once and Helios picks them up automatically. The options below cover only the visual and install-specific bits.

## Where do the numbers come from

Helios follows the energy dashboard at 100% and **never estimates a value**:

* **Live chips** (real-time values in the scene) read the **live power sensors**
  of your energy dashboard sources: the optional "power" field of each source.
  If a source has no live power sensor, its chip is simply not shown, and the
  editor's live-data panel tells you what to add. Nothing is ever derived from
  cumulative meters to fake a "now" value.
* **Curves, scrub and totals** read your **kWh meters** through
  the recorder statistics, the exact data the energy dashboard's bars are made
  of. Where the dashboard has a number, Helios shows the same number. The one
  exception is the power of a tracked device at a past instant: it is read from
  the device's own power sensor when it has one, since a meter that reports once
  an hour cannot say what the device was drawing in between.
* **Home consumption** is the dashboard's own balance (solar + generator +
  import - export - battery), computed live from the live sensors, shown once every configured
  family has one.
* If the grid's live sensor is detected as mis-wired (for example an
  import-only sensor configured as a signed net sensor), Helios hides the grid
  chips and the editor explains what to fix, instead of showing values that
  cannot be trusted.

So: **a visible chip is always a real-time measurement; a curve is always your
official meter data.** If a chip you expect is missing, open the editor: the
live-data panel lists, family by family, what your dashboard provides and what
is missing.

Minimal config:

```yaml
type: custom:helios-card
```

The visual editor exposes every option below. Direct YAML editing also works.

## Home location

| Key | Type | Default | Description |
|---|---|---|---|
| `home-latitude` | number | HA home | Optional override (decimal degrees). Applied only when **both** lat and lon are set and valid; otherwise the card uses `hass.config`. Useful for a holiday home, a shared install, or several cards each centred on a different place. |
| `home-longitude` | number | HA home | Companion to `home-latitude`. Partial or out-of-range values are ignored. |

## Camera

| Key | Type | Default | Description |
|---|---|---|---|
| `auto-rotate-enabled` | boolean | `false` | Idle camera orbit. Off by default; enable for kiosk / always-on dashboards. Any drag pauses it, then it resumes after a short idle. |
| `camera-pitch-deg` | 0-65 | `50` | Optional fixed pitch at boot. Drag still works unless locked. |
| `camera-bearing-deg` | 0-359 | hemisphere | Optional fixed bearing at boot. |
| `camera-locked` | boolean | `false` | Disable drag-rotate and the idle orbit; the camera stays at the configured pose. The editor's lock toggle also captures the preview's current angle into `camera-pitch-deg` / `camera-bearing-deg`. |
| `degraded-render` | boolean | `false` | Compatibility rendering: force the simpler "projected" ground path (no CSS 3D transform, a per-frame redraw instead). Turn on only if the map flickers or tears while rotating on your device and the automatic detection didn't catch it. Slightly heavier, less smooth rotation. |

> The card also remembers the live camera pose, the selected period and the selected chip per home (or per `cache-id`), so reopening the dashboard restores exactly what you left.

## Interface

| Key | Type | Default | Description |
|---|---|---|---|
| `auto-hide-ui` | boolean | `false` | No UI mode: fade the timeline and the on-card controls after a few seconds of inactivity, bringing them back on any tap or move. For kiosks and wall displays. |
| `no-ui-delay` | seconds | `5` | Idle delay before the No UI fade (only when `auto-hide-ui` is on). Clamped to a sensible range. |
| `show-timeline` | boolean | `true` | Show the bottom timeline band and its period selector. |
| `show-detail-panel` | boolean | `true` | Allow a chip's detail panel to open on tap. |
| `show-sun-times` | boolean | `true` | Show the sunrise / sunset markers on the sun arc. |
| `scene-zoom` | `1` / `1.5` / `2` | `1` | Magnifies the basemap, buildings and shadows around the home (a scene-space zoom, not a map zoom): `1` is the default rendering, `1.5` and `2` draw them larger on screen. The sun, its arcs, the moon and the chips keep their card-fitted size. The basemap is CSS-scaled, so at `2` it reads a little softer. |

## Buildings + shadows

| Key | Type | Default | Description |
|---|---|---|---|
| `display-radius` | 0-250 m | `200` | Distance around the home within which buildings and shadows render. The main perf lever on older phones. 250 m is as far as the ground under them reaches; 0 keeps only the home. |
| `building-count` | 10-100 | `50` | How many of the nearest buildings to keep around the home. |
| `building-real-size` | boolean | `true` | Extrude buildings to their real OSM heights (capped). When `false`, every building uses the fixed `building-height` prism. |
| `building-height` | 3-10 m | `6` | Fixed prism height used when `building-real-size` is `false`. |
| `building-cluster-radius` | 0-100 m | `0` | Buildings within this distance of the home (or touching it) join the home group at full opacity. Use it to attach garages / verandas to the house. |
| `home-buildings` | list of `"lat,lon"` | none | Buildings added to the home, each named by a point that falls inside it, however far it stands. In the editor: *Choose the home's buildings*, then tap them in the preview. |
| `home-buildings-excluded` | list of `"lat,lon"` | none | Buildings kept out of the home when `building-cluster-radius` would take them, such as the other half of a semi-detached house. Set the same way. |
| `building-opacity` | 0-1 | `0.5` | Opacity of the surrounding buildings. The home (and its cluster) always stays at full opacity. |
| `building-color` | color | `grey` | Optional base tone for the surrounding buildings (an HA colour token or a hex). |
| `shadows-enabled` | boolean | `true` | Master toggle for the cast ground shadows (projected from the building footprints). |
| `shadow-opacity` | 0-1 | `0.32` | Opacity of the cast shadows. |

## Your own house in 3D

Contributed by [@blacksheepinc](https://github.com/ReikanYsora/Helios/pull/472). Give Helios a small OBJ model and it
stands where your home's building would, lit by the same sun and in the same colour. Put the file in the `www` folder of
your Home Assistant configuration, then:

```yaml
type: custom:helios-card
house-model-url: /local/house.obj
house-model-size-m: 12
```

There is a sample to start from: [examples/low-poly-house.obj](../examples/low-poly-house.obj).

| Key | Default | Description |
|---|---|---|
| `house-model-url` | none | Address of the OBJ file, `/local/...` for one in `www`. Empty = the building from the map. |
| `house-model-size-m` | `12` | Longest side of the house on the ground, in metres. The proportions of the model are kept. 0.1 to 100. |
| `house-model-scale` | `1` | Extra multiplier on that size, 0.01 to 10 (YAML only). |
| `house-model-rotation-deg` | `0` | Clockwise rotation, in degrees. |
| `house-model-up-axis` | `y` | `y` (X east, Y up, Z south) or `z` (X east, Y north, Z up), as your software exported it. |
| `house-model-offset-east-m` | `0` | Shift east of the home's position, -100 to 100 metres. |
| `house-model-offset-north-m` | `0` | Shift north, -100 to 100 metres. |

- Export a **closed, low-poly mesh** with its faces turned outward. 100 to 500 triangles is plenty; past 2,000 triangles,
  10,000 points or 2 MiB the file is refused.
- Materials and textures are ignored: the house takes the colour of the selected chip, like the building it replaces.
- It replaces **every** building of the home, so put the garage in the model if you have one.
- Its shadow is the shadow of its outline at full height, not of its exact shape. Models that cross themselves, or cross a
  neighbour, can show faces in the wrong order.
- While the file loads, or if it cannot be read, the building from the map stays, and the browser console says why.

## Data display

| Key | Type | Default | Description |
|---|---|---|---|
| `display-update-frequency-per-hour` | 1-6 | `4` | Storage + render cadence (buckets per hour) for the data store, every graph and the day curve's own resolution. `4` = 15-minute granularity (built from HA's 5-minute statistics); raise for smoother curves, lower to save memory. Live numeric chips bypass this and stay on the direct `hass.states` path. |
| `value-decimals` | 0-3 | `1` | Decimal places on every kW / kWh / % readout. |
| `power-unit` | `W` \| `kW` \| `adaptive` | `kW` | Unit for every power readout (chips, tooltips). Energy totals follow it by default (`kW` pairs with `kWh`, `W` with `Wh`), unless `energy-unit` below sets one of its own. `adaptive` is a rule rather than a unit: each value is printed in watts below a kilowatt and in kilowatts above, so a device that swings between 2 kW and 80 W reads right at both ends. |
| `energy-unit` | `auto` \| `Wh` \| `kWh` \| `adaptive` | `auto` | Unit for every energy total (the day curve, the detail panel, the timeline's day totals). `auto` follows `power-unit`; set `Wh` or `kWh` to pick one independently of the power unit above, e.g. precise `W` chips alongside `kWh` totals. `adaptive` switches at one kilowatt-hour, and an `adaptive` power unit carries into `auto`. |
| `irradiance-unit` | `W/m²` \| `kW/m²` \| `W/ft²` | `W/m²` | Unit for the solar-constant (irradiance) readout above the sun. |
| `battery-sign` | `default` \| `inverted` \| `hidden` | `default` | Sign shown on the battery chip: `default` (minus charging, plus discharging), `inverted`, or `hidden` (magnitude only). Display-only; flows and history are unchanged. |
| `max-expected-power` | 500-30000 W | `5000` | Reference power at which a flow animates at full speed, so every flow shares one honest pace. Raise it for a large installation, lower it for a small one. |

The rolling window itself is chosen live from the timeline's period selector (**D - D+2** (the letter for "day" is localised), **Yesterday**, **Today**, **Week**, **Month**) and remembered per card; it needs no YAML key.

## Weather

The card paints the real weather over the scene (see the README). Everything here is on by default.

| Key | Type | Default | Description |
|---|---|---|---|
| `weather-enabled` | boolean | `true` | Master toggle for the "Your real sky" overlay (sun glow, cloud grade, rain / snow / thunderstorm). |
| `always-daylight` | boolean | `false` | Light the scene as in full day at any hour. Display only: the sun's place, its times and every value stay true. |
| `show-temperature` | boolean | `true` | Show the outdoor temperature chip. |
| `show-humidity` | boolean | `true` | Show the outdoor humidity chip. |
| `show-cost` | boolean | `true` | Show the cost chip (only ever visible when the Energy dashboard tracks a price). |
| `show-horizon-line` | boolean | `true` | Draw the terrain horizon ridge around the house. The realistic sun dimming behind terrain is always on regardless. |
| `horizon-line-color` | color | theme | Optional colour for the drawn horizon ridge. |
| `moon-display` | `night` / `always` / `hidden` | `night` | Draw the moon on its own arc with a phase-correct crescent, always in front of the sun. `night` shows it only while the sun is below the horizon; `always` keeps it up in daylight too. Cosmetic only: no chip, no value. |

### Local weather sensors (override the model)

Point any weather reading at your own station; it takes over from Open-Meteo for the live and past hours, while the forecast stays on the model.

Readings are normalised from the unit the entity declares, so a `°F` or `K` probe is handled the same as a `°C` one. The temperature readout itself follows your Home Assistant unit system (Settings > System > General), not the sensor's unit.

| Key | Type | Default | Description |
|---|---|---|---|
| `temperature-entity` | entity_id | none | Local outdoor-temperature sensor (`°C`, `°F` or `K`). |
| `humidity-entity` | entity_id | none | Local relative-humidity sensor. |
| `cloud-cover-entity` | entity_id | none | Local cloud-cover sensor (%). |
| `precipitation-entity` | entity_id | none | Local precipitation sensor (mm). |
| `snowfall-entity` | entity_id | none | Local snowfall sensor (cm). |
| `weather-entity` | entity_id | none | A Home Assistant `weather` entity whose condition drives the rain / snow / storm layer. |

## Chips

| Key | Type | Default | Description |
|---|---|---|---|
| `sun-chip-mode` | `irradiance` \| `position` \| `forecast` | `irradiance` | What the sun chip reads out: solar irradiance, the sun's position (azimuth + elevation), or the production your solar forecast expects at that moment. The chip hides when there is no forecast to read. |
| `battery-chip-mode` | `power` \| `soc` \| `both` | `power` | What the battery chip reads out: live power, state of charge (%), or the two side by side in a wider chip. |
| `cost-chip-mode` | `rate` \| `day` | `rate` | What the cost chip reads out: the money flowing **per hour** right now, or what the day has cost since midnight. On the timeline, the day under the cursor. |
| `show-self-sufficiency` | boolean | `false` | Show the share of today's consumption your home did not buy from the grid. Counted like the gauge of the Energy dashboard. |
| `chip-self-sufficiency-color`, `chip-self-sufficiency-icon` | color, icon | `light-green`, `mdi:leaf` | Colour and icon of that chip. |
| `chip-size` | 70-200 % | `100` | Size of the chips, and of the room between them. On a phone or a narrow card, large sizes can overlap. |
| `chip-border`, `chip-shadow` | boolean | `true` | Border and shadow of every chip. The selected chip keeps its halo. |
| `chip-layout` | `default` \| `mirror-vertical` \| `mirror-horizontal` \| `mirror-both` | `default` | Mirrors the chips around the home, to suit the side you look at it from. |
| `chip-offsets` | map | none | Moves one chip, in pixels: `production`, `grid`, `battery`, `generator`, `group-1` to `group-4`, each to `[right, down]`. |
| `custom-chips` | list | none | Your own chips, six at most. See below. |
| `solar-through-battery` | boolean | `false` | For DC-coupled systems: production is drawn into the battery, and the battery feeds the home. Only the drawing changes, not the numbers. |
| `auto-groups` | boolean | `false` | Fills the groups you have not assigned with the devices that used the most energy over the last day, one each. A device without an icon goes by the start of its name. |
| `group-min-power` | W | `0` | Hides a group chip while it draws less than this. |
| `chip-irradiance-visible` | boolean | `true` | Show / hide the irradiance (sun) chip. |
| `chip-production-visible` | boolean | `true` | Show / hide the production chip. |
| `chip-grid-visible` | boolean | `true` | Show / hide the grid chip. |
| `chip-battery-visible` | boolean | `true` | Show / hide the battery chip. |
| `generator-source` | entity_id | none | The grid source of your Energy dashboard that is a generator. See below. |
| `chip-generator-visible` | boolean | `true` | Show / hide the generator chip. |
| `chip-home-visible` | boolean | `true` | Show / hide the home pill. |

Each chip's colour and icon are configurable through a pair of keys, `chip-<slot>-color` and `chip-<slot>-icon` (both default to the theme colour and a sensible MDI icon). These are all exposed in the editor's chip section, so you rarely write them by hand.

### A generator

Home Assistant's Energy dashboard has no generator source. Add yours as a second **grid** source, with its energy meter and
its power sensor, then name it here or pick it in the editor:

```yaml
generator-source: sensor.generator_energy   # the energy meter of that grid source
```

It gets its own chip under the home, with a bead running to the house while it delivers, and its own curve. Its energy leaves
the grid's figures and still counts in the home's consumption. Self-sufficiency counts it like the Energy dashboard does, as
energy that was bought.

### Your own chips

```yaml
custom-chips:
  - entity: sensor.water_tank_level
    name: Tank          # optional, written in the chip
    icon: mdi:water     # optional, the entity's own icon otherwise
    color: blue         # optional
  - entity: sensor.car_battery
```

They sit at the bottom, with the temperature and the humidity, and say what Home Assistant says of the entity. Tap one to
open it. While you move along the timeline they show the value of that moment, from the statistics of the entity; one that
keeps no statistics shows a dash. They are readings only: production, grid and battery always come from the Energy
dashboard.

## Map theming

The in-house vector basemap (OpenFreeMap) follows the Home Assistant theme by default.

| Key | Type | Default | Description |
|---|---|---|---|
| `map-theme-mode` | `auto` \| `dark` \| `light` \| `custom` | `auto` | How the basemap picks its colours: follow the theme, force a polarity, or `custom` to use the per-layer keys below. |
| `map-color-<layer>` | color | theme | Custom colour for one ground layer (used when `map-theme-mode: custom`). |
| `map-show-<layer>` | boolean | `true` | Show / hide one ground layer (used when `map-theme-mode: custom`). |

The `<layer>` names (water, roads, parks, ...) and their colours are all exposed in the editor's map section, so you rarely write these by hand.

## Sensors + colors

| Key | Type | Default | Description |
|---|---|---|---|
| `solar-irradiance-entity` | entity_id | none | Optional physical irradiance sensor (W/m²). When set, its live state + recorder history feed the sun chip number, the irradiance chart and the sun-arc colouring for past + present; forecast hours still come from Open-Meteo. |
| `monitoring-group-names` | map | none | Per-group display name (group number -> name). Set in the editor, where you sort your devices into groups or under the chips, next to the group's icon and colour. |
| `monitoring-group-colors` | map | `--graph-color-N` | Per-group colour (group number -> colour). Falls back to Home Assistant's graph colour for that group. |
| `monitoring-group-icons` | map | none | Per-group icon (group number -> MDI icon). With no icon the group shows its number. |
| `monitoring-groups` | map | none | Device-to-group assignment (which monitoring group each tracked device belongs to). Set by dragging devices into groups in the editor. |
| `monitoring-group-hidden` | map | none | Per-group hidden flag, so a group can be turned off without losing its device assignments. |
| `hidden-devices` | list | none | Device meters hidden from every view. Managed from the editor's device list (the eye toggle). |
| `chip-home-color` | color | `primary` | Optional colour for the home pill and its consumption readout. |

## Per-card cache

| Key | Type | Default | Description |
|---|---|---|---|
| `cache-id` | string | auto | A hidden, auto-generated id that keeps each card's saved view (selected period, selected chip, camera pose) independent, so two cards on the same home do not share state. You normally never touch this. |
