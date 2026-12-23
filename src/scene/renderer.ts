//SceneRenderer: the card-agnostic 2.5D renderer. It owns sibling elements inside the host container: a
//ground holder (the tilted basemap tile canvas + edge fade, driven by a CSS 3D transform), an optional
//ground overlay, and a screen-space scene <svg> repainted each frame with the occluding geometry
//(cast shadows, extruded buildings). The host drives data (location, buildings, sun, palette) and pose
//(bearing/pitch), then calls redraw(); per-frame work is rAF-coalesced.
//
//It does not own the HUD (chips, leaders, sun arc, timeline): the host owns those in its own SVG layer
//above this one, projected through `camera`.

import { SceneCamera } from './projection';
import { pxPerMetreFor, type Ground } from './tiles';
import { buildVectorGround, GROUND_LAYER_KEYS, type GroundStyle, type GroundPalette, type VectorGround } from './ground-render';
import { groundPoolKey, offerGround, takeGround } from './ground-pool';
import { renderBuildings, renderShadows, type Building, type ScenePalette, type HomeAppearance } from './buildings';
import { SceneSvgLayers, type SceneDocument, type SceneNode } from './scene-dom';
import { gradeColor } from '../core/render-kit/colors';
import {
    SVG_NS,
    GROWTH_RISE_MS,
    HOME_SQUASH_MS,
    HOME_GROW_MS,
    GROUND_LOD_FLAT,
    GROUND_LOD_LEVELS,
} from '../core/config/constants';
import { groundLevelGeometry } from './ground-render';

//Edge of the largest basemap canvas the normal path may allocate (px). On that path every level is CSS
//3D-transformed, so the compositor backs each as one layer of its own size, and a GPU whose texture cap is below
//the largest one cannot back it. Sized at 70° of latitude, where a metre spans the most pixels short of the
//Arctic, so the check errs toward the cheaper path only beyond it.
const GROUND_CANVAS_EDGE_PX = Math.max(...GROUND_LOD_LEVELS.map((l) => groundLevelGeometry(70, l).size));

//Weather-grade change threshold below which setWeatherGrade() is a no-op. sat spans ~[0.50, 1.10], bright
//~[0.72, 1.05]; this is a few percent of either range, well under what a repaint would make visible.
const WX_GRADE_EPS = 0.02;

//The GPU's max texture edge (px) and its renderer string, from a throwaway WebGL context. Both 0 / '' when they
//can't be read. The renderer is the GPU's own identity: the standard RENDERER when the browser fills it (Firefox),
//else the unmasked WEBGL_debug_renderer_info extension (Chrome masks RENDERER); '' when both are masked for privacy.
interface GpuProbe { maxTex: number; renderer: string; }

function probeGpu(): GpuProbe
{
    if (typeof document === 'undefined')
    {
        return { maxTex: 0, renderer: '' };
    }
    try
    {
        const canvas = document.createElement('canvas');
        const gl = (canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
        if (!gl)
        {
            return { maxTex: 0, renderer: '' };
        }
        const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as unknown;
        //Prefer the standard RENDERER: Firefox exposes the real GPU there and DEPRECATES WEBGL_debug_renderer_info,
        //so touching that extension logs a console warning. Only fall back to the (deprecated) unmasked extension
        //when the standard value names no known GPU family, which is Chrome's case (it masks RENDERER) - so Chrome
        //still identifies the chip while Firefox never hits the deprecated path.
        let renderer = String(gl.getParameter(gl.RENDERER) ?? '');
        if (!/\b(?:Adreno|Mali|PowerVR|VideoCore|V3D|Apple|NVIDIA|GeForce|AMD|Radeon|Intel|Iris|ANGLE)\b/i.test(renderer))
        {
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            if (dbg)
            {
                renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? renderer);
            }
        }
        //No WEBGL_lose_context/loseContext(): it logs a "WebGL context was lost" console warning, and this throwaway
        //context (created once per renderer, never per frame) is reclaimed by the GC.
        return { maxTex: typeof max === 'number' && Number.isFinite(max) ? max : 0, renderer };
    }
    catch
    {
        return { maxTex: 0, renderer: '' };
    }
}

//Entry / mid embedded GPUs that mis-composite the 3D basemap tilt (whole-view flicker, black kiosk screenshots).
//There is no numeric WebGL cap that separates them: the composited-layer behaviour is deliberately not exposed to
//JS (the same opacity that blacks out a kiosk screenshot of the layer), so we key on the GPU string, exactly like
//Chromium's own gpu_driver_bug_list.json (matched against GL_RENDERER). Chromium blocklists whole families for
//severe bugs ("Mali.*", "Adreno.*", "PowerVR .*"); there is no per-model list, and a false positive is cheap (the
//projected path is near-equivalent), so we match by family and only carve out the current flagships:
//  - Imagination PowerVR (all): entry Android / MediaTek.
//  - Broadcom VideoCore / V3D: common on the small single-board computers used as Home Assistant wall displays.
//  - Qualcomm Adreno 2xx-6xx: entry / mid; 7xx flagships stay on the fast path.
//  - ARM Mali (all but the G7xx flagship line): entry/mid parts report an ample texture cap, so only the
//    string separates it.
function isEntryAndroidGpu(renderer: string): boolean
{
    if (/\bPowerVR\b/i.test(renderer))
    {
        return true;
    }
    if (/\b(?:VideoCore|V3D)\b/i.test(renderer))
    {
        return true;
    }
    if (/\bAdreno\b/i.test(renderer))
    {
        return /\bAdreno[^0-9]*[2-6]\d\d\b/i.test(renderer);
    }
    if (/\bMali\b/i.test(renderer))
    {
        return !/\bMali-?G7\d\d\b/i.test(renderer);
    }
    return false;
}

//How the basemap is drawn, decided once per device.
//  'normal'    : GPU-rasterized canvas + CSS 3D transform (fast, correct) - capable devices.
//  'transform' : CPU-rasterized canvas (willReadFrequently) STILL under the CSS 3D transform. Entry Android GPUs
//                (Mali/Adreno) corrupt a GPU-rasterized canvas into colored noise, but the CPU raster has correct
//                pixels and a plain texture composites fine on them (the 3D-transformed SVG scene already does). So
//                the rotation stays a cheap GPU transform instead of a per-frame CPU reprojection.
//  'projected' : CPU canvas repainted already-projected when the pose changes, no 3D layer - for devices where the
//                3D transform itself is broken (texture cap too small to back the layer; old iOS half-3D compositor).
//A debug flag (localStorage 'helios-ground' = normal|transform|projected) forces any mode for A/B on a real device.
type GroundMode = 'normal' | 'transform' | 'projected';

function groundMode(degraded = false): GroundMode
{
    if (typeof localStorage !== 'undefined')
    {
        const forced = localStorage.getItem('helios-ground');
        if (forced === 'normal' || forced === 'transform' || forced === 'projected')
        {
            return forced;
        }
    }
    //User opt-in compatibility mode (config `degraded-render`): force the projected path, which drops the CSS 3D
    //transform entirely and is the most compatible render, for a device whose WebView flickers on the 3D layer.
    if (degraded)
    {
        return 'projected';
    }
    const { maxTex, renderer } = probeGpu();
    //Texture cap smaller than the canvas: the 3D-transformed layer can't be backed at all (old 2048-cap GPUs) -> reproject.
    if (maxTex > 0 && maxTex < GROUND_CANVAS_EDGE_PX)
    {
        return 'projected';
    }
    //Entry / mid Android GPU (ample texture cap): corrupts a GPU canvas -> CPU raster, keep the transform.
    if (isEntryAndroidGpu(renderer))
    {
        return 'transform';
    }
    //Renderer masked (Android WebView: the HA app, kiosk apps hide the GPU name): can't tell entry from flagship, so
    //on Android treat it as the corruption class and take the CPU-raster transform path.
    if (renderer === '' && typeof navigator !== 'undefined')
    {
        if (/\bAndroid\b/i.test(navigator.userAgent || ''))
        {
            return 'transform';
        }
        //Non-Android masked + low memory (<= 4 GB, coarse Chrome-only signal): unknown weakness, stay on the safe reproject.
        const mem = (navigator as { deviceMemory?: number }).deviceMemory;
        if (typeof mem === 'number' && mem <= 4)
        {
            return 'projected';
        }
    }

    if (typeof navigator === 'undefined')
    {
        return 'normal';
    }
    const ua = navigator.userAgent || '';
    const appleTouch = /iPad|iPhone|iPod/.test(ua)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!appleTouch)
    {
        return 'normal';
    }
    //Old iOS/iPadOS WebKit (Safari <= 16, or an in-app WKWebView on that hardware) half-composites the 3D layer and
    //clips the scene to its top half, so the transform itself is broken there -> reproject. Read "Version/NN" or the
    //"CPU OS NN" token; a stripped WebView UA with neither errs to the reprojected path.
    const safari = ua.match(/Version\/(\d+)/);
    const os     = ua.match(/(?:CPU|iPhone) OS (\d+)/);
    const major  = (safari ? parseInt(safari[1], 10) : 0) || (os ? parseInt(os[1], 10) : 0);
    if (major > 0)
    {
        return major <= 16 ? 'projected' : 'normal';
    }
    return 'projected';
}

//Honour the OS "reduce motion" setting: the rise + squash/grow animations resolve instantly when set.
const prefersReducedMotion = (): boolean =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export interface SceneRendererOptions
{
    //Shadow colour/opacity for the painted geometry, merged into the palette.
    shadow?:        string;
    shadowOpacity?: number;
    //Force the compatibility ("degraded") ground path (projected, no CSS 3D transform). User opt-in for a device
    //the auto-detection missed. The localStorage debug flag still wins over it.
    degraded?:      boolean;
}

export interface ScenePaletteFull extends ScenePalette
{
    shadow:          string;
    shadowOpacity:   number;
    //0..1 how solid the surrounding (non-home) buildings read.
    neighborOpacity: number;
}

//A canvas the browser emptied under memory pressure while it waited in the pool reads transparent where the
//ground paints an opaque backdrop. One pixel at the home of every level (each is opaque there: a level only
//dissolves toward its rim), read once on adoption.
function groundPurged(built: VectorGround): boolean
{
    try
    {
        for (const { el, homeX, homeY } of built.ground.levels)
        {
            const ctx = el.getContext('2d');
            if (!ctx || el.width === 0)
            {
                return true;
            }
            const x = Math.min(el.width - 1, Math.max(0, Math.round(homeX)));
            const y = Math.min(el.height - 1, Math.max(0, Math.round(homeY)));
            if (ctx.getImageData(x, y, 1, 1).data[3] === 0)
            {
                return true;
            }
        }
        return false;
    }
    catch (_)
    {
        return true;
    }
}

export class SceneRenderer
{
    public readonly camera = new SceneCamera();

    private readonly _container:    HTMLElement;
    private readonly _groundHolder: HTMLDivElement;
    private readonly _sceneSvg:     SVGSVGElement;
    //The scene SVG's persistent nodes (shadows + buildings), updated in place each frame.
    private readonly _sceneLayers:  SceneSvgLayers;

    private _ground?:     Ground;
    //The ground as built (canvas + repaint closures over its cached features), what the pool parks and hands back.
    private _groundBuilt?: VectorGround;
    private _groundKey = '';
    //The canvas's contextrestored handler, removed before the ground leaves this renderer.
    private _groundRestore?: () => void;
    //Repaints the current ground canvas from its cached vector features with a new style + sun altitude (theme
    //flip / colour config / day-night grade), so it never re-fetches tiles.
    private _groundRepaint?: (style: GroundStyle, altitude: number) => void;
    //Compat path: repaint the ground already projected, so its canvas carries no CSS 3D
    //transform. Memoised on the pose so it only repaints when the camera (or size/altitude) actually moved.
    private _groundRepaintProjected?: (
        camera: SceneCamera, w: number, h: number, style: GroundStyle, altitude: number,
    ) => void;
    private _projectedPose = '';
    //Pose signature of the last buildings+shadows repaint, so an unchanged scene skips it (see _draw).
    private _lastScenePose = '';
    //Home latitude of the current ground, so setZoom can rebuild pxPerMetre without a setLocation.
    private _lat = 0;
    //Bumped by setBuildings/setPalette so the pose guard rebuilds when the scene DATA (not just the pose) changes.
    private _sceneRev = 0;
    //Ground render path, decided once per device (see groundMode): 'normal' / 'transform' both use the CSS 3D
    //transform; 'projected' repaints the ground already-projected each frame.
    private _groundMode: GroundMode = groundMode();
    //Current ground style + sun altitude, kept so an altitude step or style change can repaint from the cache.
    private _groundStyleCur?: GroundStyle;
    private _groundAltitude  = 45;
    //Weather grade, baked into the ground + building colours instead of a CSS filter on the whole
    //map layer (which re-flattens the 3D-transformed scene every frame -> flicker on Android WebViews). saturate
    //then brightness, 1/1 = neutral. Only the paint carries it, so rotation stays a pure GPU transform.
    private _wxSat    = 1;
    private _wxBright = 1;
    //Increments per build so a slower in-flight tile fetch can't overwrite a newer one (guards a rapid
    //home-position change landing while the previous tile grid is still fetching).
    private _groundToken = 0;
    private _buildings: Building[] = [];
    private _sun = { azimuth: 0, altitude: 0 };
    private _growth = 1;
    //Home prism appearance (colour, squash multiplier). Empty colour falls back to palette.home.
    private _home: HomeAppearance = { growth: 1 };
    private _homeRaf = 0;
    private _palette: ScenePaletteFull = {
        home:            '#488fc2',
        neighbor:        '#cccccc',
        shadow:          '#000000',
        shadowOpacity:   0.32,
        neighborOpacity: 0.25,
    };

    private _redrawScheduled = false;
    private _rafToken = 0;
    private _growthRaf = 0;
    private _alive = true;
    private _resizeObserver?: ResizeObserver;
    //Last container size the observer acted on, so a no-op resize notification can't loop into a redraw.
    private _obsW = -1;
    private _obsH = -1;
    //Called after each redraw so the host can re-project its HUD on the same frame.
    public onAfterDraw?: () => void;

    public constructor(container: HTMLElement, opts: SceneRendererOptions = {})
    {
        this._container = container;
        if (opts.shadow)
        {
            this._palette.shadow = opts.shadow;
        }
        if (opts.shadowOpacity != null)
        {
            this._palette.shadowOpacity = opts.shadowOpacity;
        }
        //Compatibility mode re-decides the ground path as 'projected' (the localStorage debug flag still wins).
        if (opts.degraded === true)
        {
            this._groundMode = groundMode(true);
        }

        this._groundHolder = document.createElement('div');
        this._groundHolder.className = 'scene-ground-holder';
        this._sceneSvg = document.createElementNS(SVG_NS, 'svg');
        this._sceneSvg.setAttribute('class', 'scene-svg');
        //The layers see a structural subset of the DOM (so a test can drive them with a fake); the DOM's generic
        //appendChild signatures do not unify with it, hence the cast.
        this._sceneLayers = new SceneSvgLayers(document as unknown as SceneDocument, this._sceneSvg as unknown as SceneNode);
        container.appendChild(this._groundHolder);
        container.appendChild(this._sceneSvg);

        //The camera centres on width/2 x height/2, so a draw taken before the container has its final size
        //lands the whole scene in the top-left. The container often starts at 0x0 (the first draw bails) or a
        //transient size (edit-mode relayout, first paint) and settles a frame or two later, with no data/sun
        //change to trigger another draw. Owning resize -> redraw here re-projects the scene at the true size
        //the moment the container reaches it, every layout.
        //
        //Only redraw on a REAL size change: a draw repaints the HUD, which the host re-projects, and that DOM
        //write can fire the observer again. Without this guard the no-op notification re-draws, re-projects,
        //re-fires: an infinite ResizeObserver loop (visible as the scene flickering every frame).
        //Feature-detected like the same API in the weather layer: a device without ResizeObserver just keeps the
        //size it was seeded with instead of throwing out of the constructor.
        if (typeof ResizeObserver !== 'undefined')
        {
            this._resizeObserver = new ResizeObserver((entries) =>
            {
                const cr = entries[entries.length - 1]?.contentRect;
                if (!cr)
                {
                    return;
                }
                const w = Math.round(cr.width);
                const h = Math.round(cr.height);
                if (w === this._obsW && h === this._obsH)
                {
                    return;
                }
                this._obsW = w;
                this._obsH = h;
                this.scheduleRedraw();
            });
            this._resizeObserver.observe(container);
        }

        //Seed the camera from the container's current size. The container is already laid out when the
        //renderer is built, so the camera projects against a real viewport from the first frame instead of
        //the (0,0) seed, which would flash the whole HUD into the top-left corner for a frame.
        const w0 = container.clientWidth;
        const h0 = container.clientHeight;
        if (w0 > 0 && h0 > 0)
        {
            this.camera.setViewport(w0, h0);
        }
    }

    //Scene magnification (`scene-zoom`): scales the camera and re-keys the pose guards so the next frame repaints
    //the buildings/shadows and, on the compat path, the projected ground. The basemap canvas itself is untouched:
    //the normal path scales it in groundTransform, the projected path re-projects through the camera.
    public setZoom(zoom: number): void
    {
        if (zoom === this.camera.zoom)
        {
            return;
        }
        this.camera.zoom       = zoom;
        this.camera.pxPerMetre = pxPerMetreFor(this._lat) * zoom;
        this._projectedPose    = '';
        this._lastScenePose    = '';
        this.scheduleRedraw();
    }

    public async setLocation(lat: number, lon: number, style: GroundStyle): Promise<void>
    {
        this._lat = lat;
        this.camera.pxPerMetre = pxPerMetreFor(lat) * this.camera.zoom;
        const token = ++this._groundToken;
        //Any compat mode ('transform' or 'projected') backs the ground canvases on the CPU (willReadFrequently) to
        //dodge the entry-GPU driver's GPU-canvas corruption; only 'normal' uses the GPU-rasterized canvas. The
        //projected path repaints one card-sized canvas per camera move, so it builds the single flat level.
        const cpuRaster = this._groundMode !== 'normal';
        const flat      = this._groundMode === 'projected';
        const key       = groundPoolKey(lat, lon, cpuRaster, flat);
        //A ground released moments ago by the renderer this one replaces (see parkGround) is adopted as is: no
        //fetch, no decode, no paint, the map is there for the first frame. Repainted from its cached features
        //only when it was painted for another style or grade, or when the browser purged its pixels meanwhile.
        this._releaseGround();
        const styleKey = this._groundStyleKey(style);
        let built: VectorGround;
        const parked = takeGround(key);
        if (parked)
        {
            built = parked.built;
            if (parked.styleKey !== styleKey || groundPurged(built))
            {
                built.repaint(style, this._groundAltitude);
            }
        }
        else
        {
            built = await buildVectorGround(lat, lon, style, this._groundAltitude, undefined, cpuRaster, flat ? GROUND_LOD_FLAT : GROUND_LOD_LEVELS);
            if (!this._alive || token !== this._groundToken)
            {
                //Superseded while the tiles loaded: park the fresh ground rather than drop it.
                offerGround(key, styleKey, built);
                return;
            }
        }
        this._groundStyleCur = style;
        this._ground         = built.ground;
        this._groundBuilt    = built;
        this._groundKey      = key;
        //Layer-promotion hint for the CPU-raster transform path: stabilizes the tilted canvases' compositing layers
        //on the entry GPUs that would otherwise be prone to mis-compositing them.
        if (this._groundMode === 'transform')
        {
            for (const { el } of built.ground.levels)
            {
                el.style.backfaceVisibility = 'hidden';
            }
        }
        this._groundRepaint  = built.repaint;
        this._groundRepaintProjected = built.repaintProjected;
        this._projectedPose = '';
        //buildVectorGround painted the ground ungraded; if a weather grade is already active, repaint it graded.
        if (this._wxSat !== 1 || this._wxBright !== 1)
        {
            this._repaintGroundFromCache();
        }
        //Levels coarsest first, so each finer canvas paints over the one beneath; the fade disc last, on top.
        this._groundHolder.replaceChildren(...built.ground.levels.map((l) => l.el), built.ground.fade);
        //The ground canvases are painted once and thereafter only CSS-transformed, so a backing store the browser
        //drops while the page idles would leave the basemap blank under the DOM buildings. The visibility hook
        //covers a tab going away; this covers the wall-tablet case with no visibility change (the card stays
        //"visible" while the screen sleeps). `contextrestored` announces the fresh surface: repaint from the cached
        //features, no network. One handler on every level, since any of them may be the one purged.
        this._groundRestore = () =>
        {
            if (this._alive && this._groundStyleCur)
            {
                this.setGroundStyle(this._groundStyleCur);
            }
        };
        for (const { el } of built.ground.levels)
        {
            el.addEventListener('contextrestored', this._groundRestore);
        }
        this.scheduleRedraw();
    }

    //Paint identity of the current ground: style, sun altitude step and weather grade, so an adopted ground is
    //repainted only when it would look different.
    private _groundStyleKey(style: GroundStyle): string
    {
        return `${JSON.stringify(style)}|${this._groundAltitude.toFixed(1)}|${this._wxSat}|${this._wxBright}`;
    }

    //Let go of the current ground: its canvas goes to the pool for the next renderer at this home (the pool
    //disposes it if none comes). Nothing here repaints or refetches.
    private _releaseGround(): void
    {
        const built = this._groundBuilt;
        if (!built)
        {
            return;
        }
        if (this._groundRestore)
        {
            for (const { el } of built.ground.levels)
            {
                el.removeEventListener('contextrestored', this._groundRestore);
            }
            this._groundRestore = undefined;
        }
        const styleKey = this._groundStyleCur ? this._groundStyleKey(this._groundStyleCur) : '';
        offerGround(this._groundKey, styleKey, built);
        this._ground                 = undefined;
        this._groundBuilt            = undefined;
        this._groundRepaint          = undefined;
        this._groundRepaintProjected = undefined;
        this._projectedPose          = '';
    }

    //Park the ground without tearing the renderer down (the card lost its place in the document, maybe for a
    //tick, maybe for good): a quick return reclaims it through setLocation, a real removal lets the pool hand it
    //to the next card or dispose it.
    public parkGround(): void
    {
        this._releaseGround();
    }

    //Repaint the ground with a new style (theme flip / colour config) from the cached vector features, no fetch.
    public setGroundStyle(style: GroundStyle): void
    {
        this._groundStyleCur = style;
        this._repaintGroundFromCache();
        this.scheduleRedraw();
    }

    //Repaint the ground for a new sun altitude (the day/night colour grade), from the cached features, no fetch.
    public setGroundAltitude(altitude: number): void
    {
        this._groundAltitude = altitude;
        this._repaintGroundFromCache();
        this.scheduleRedraw();
    }

    //Set the weather grade (saturate/brightness). Baked into the ground + building colours, not a
    //CSS filter, so a static scene rotates as a pure GPU transform. A no-op within WX_GRADE_EPS of the current
    //grade (cloud cover is resolved continuously while scrubbing the timeline, so an exact-equality gate repaints
    //the whole ground canvas on almost every tick; this tolerance is imperceptible but skips that churn, the same
    //spirit as setGroundAltitude's caller-side degree step). A real change repaints the ground from its cache and
    //rebuilds the scene SVG (both pose-guarded on the grade below).
    public setWeatherGrade(sat: number, bright: number): void
    {
        if (Math.abs(sat - this._wxSat) < WX_GRADE_EPS && Math.abs(bright - this._wxBright) < WX_GRADE_EPS)
        {
            return;
        }
        this._wxSat    = sat;
        this._wxBright = bright;
        this._repaintGroundFromCache();
        this.scheduleRedraw();
    }

    //The current ground style with the weather grade baked into its palette (the same style object when neutral, so
    //the common path allocates nothing). Grading the palette before the altitude tint keeps the ground consistent
    //with the buildings, which grade the same way.
    private _gradedGroundStyle(): GroundStyle | undefined
    {
        if (!this._groundStyleCur)
        {
            return undefined;
        }
        if (this._wxSat === 1 && this._wxBright === 1)
        {
            return this._groundStyleCur;
        }
        const src     = this._groundStyleCur.palette;
        const palette = {} as GroundPalette;
        for (const key of GROUND_LAYER_KEYS)
        {
            palette[key] = gradeColor(src[key], this._wxSat, this._wxBright);
        }
        return { palette, hidden: this._groundStyleCur.hidden };
    }

    //Repaint the ground canvas from its cached vector features at the current style + grade + altitude. Every caller
    //schedules a redraw. On the projected path that redraw is the paint: the plan view below, put on a canvas that
    //carries no transform, laid the streets flat and north up under the tilted buildings, and stayed there whenever the
    //sun had moved too little to change the pose (#455).
    private _repaintGroundFromCache(): void
    {
        if (this._groundMode === 'projected')
        {
            this._projectedPose = '';
            return;
        }
        const style = this._gradedGroundStyle();
        if (this._groundRepaint && style)
        {
            this._groundRepaint(style, this._groundAltitude);
        }
    }

    //Current multiplier on the home prism's height (rise animation x squash), so a marker standing on the roof
    //rides it up and down with the prism.
    public get homeHeightScale(): number
    {
        return this._growth * (this._home.growth ?? 1);
    }

    public setBuildings(buildings: Building[]): void
    {
        this._buildings = buildings;
        this._sceneRev++;
        this.scheduleRedraw();
    }

    public setSun(azimuth: number, altitude: number): void
    {
        this._sun = { azimuth, altitude };
        this.scheduleRedraw();
    }

    //Play the one-off building rise: prisms grow from the ground to full height (0 -> 1, cubic-out),
    //matching the HA energy dashboard graph animation. Instant under prefers-reduced-motion. The host
    //replays it whenever buildings (re)arrive, so it stays in step with the graphs.
    public animateGrowth(): void
    {
        if (this._growthRaf)
        {
            cancelAnimationFrame(this._growthRaf); this._growthRaf = 0;
        }
        if (prefersReducedMotion())
        {
            this._growth = 1;
            this.scheduleRedraw();
            return;
        }
        //Drop to the ground synchronously so the buildings never flash at full height for a frame before
        //the first animation tick lands.
        this._growth = 0;
        this.scheduleRedraw();
        const start = performance.now();
        const tick = (now: number): void =>
        {
            if (!this._alive)
            {
                this._growthRaf = 0; return;
            }
            const t = Math.min(1, (now - start) / GROWTH_RISE_MS);
            this._growth = 1 - (1 - t) ** 3;
            this.scheduleRedraw();
            this._growthRaf = t < 1 ? requestAnimationFrame(tick) : 0;
        };
        this._growthRaf = requestAnimationFrame(tick);
    }

    public setPalette(p: Partial<ScenePaletteFull>): void
    {
        this._palette = { ...this._palette, ...p };
        this._sceneRev++;
        this.scheduleRedraw();
    }

    //Set the home prism's colour instantly. Keeps the current squash multiplier so it doesn't interrupt an
    //in-flight animation.
    public setHome(color: string): void
    {
        this._home = { color, growth: this._home.growth ?? 1 };
        this.scheduleRedraw();
    }


    //Animate the home to a new colour: squash to the ground (old colour), swap colour at the bottom, then
    //grow back up (new colour). Instant under reduced motion or on first paint (no prior colour).
    public animateHomeTo(color: string): void
    {
        if (this._homeRaf)
        {
            cancelAnimationFrame(this._homeRaf); this._homeRaf = 0;
        }
        if (!this._home.color || prefersReducedMotion())
        {
            this._home = { color, growth: 1 };
            this.scheduleRedraw();
            return;
        }
        const DOWN = HOME_SQUASH_MS;
        const UP   = HOME_GROW_MS;
        const start = performance.now();
        const tick = (now: number): void =>
        {
            if (!this._alive)
            {
                this._homeRaf = 0; return;
            }
            const t = now - start;
            if (t < DOWN)
            {
                const x = t / DOWN;
                this._home = { ...this._home, growth: 1 - x * x * x }; //ease-in squash 1 -> 0, old colour
            }
            else if (t < DOWN + UP)
            {
                const x = (t - DOWN) / UP;
                this._home = { color, growth: 1 - (1 - x) ** 3 }; //swapped at the bottom, ease-out grow
            }
            else
            {
                this._home = { color, growth: 1 };
                this.scheduleRedraw();
                this._homeRaf = 0;
                return;
            }
            this.scheduleRedraw();
            this._homeRaf = requestAnimationFrame(tick);
        };
        this._homeRaf = requestAnimationFrame(tick);
    }

    public setCameraBearing(deg: number): void
    {
        this.camera.setPose(deg, this.camera.tiltDeg);
        this.scheduleRedraw();
    }

    public setCameraPitch(deg: number): void
    {
        this.camera.setPose(this.camera.bearingDeg, deg);
        this.scheduleRedraw();
    }

    public getCameraBearing(): number
    {
        return this.camera.bearingDeg;
    }
    public getCameraPitch():   number
    {
        return this.camera.tiltDeg;
    }

    //rAF-coalesced redraw: many setters per frame collapse to one paint.
    public scheduleRedraw(): void
    {
        if (this._redrawScheduled || !this._alive)
        {
            return;
        }
        this._redrawScheduled = true;
        this._rafToken = requestAnimationFrame(() =>
        {
            this._redrawScheduled = false;
            this._draw();
        });
    }

    //Compat path: paint the basemap in screen space, sized to the card, with no transform on the element.
    //Skipped unless the pose actually changed, so a static scene costs nothing.
    private _paintProjectedGround(w: number, h: number): void
    {
        if (!this._ground || !this._groundRepaintProjected || !this._groundStyleCur)
        {
            return;
        }
        const pose = `${w}x${h}|${this.camera.zoom}|${this.camera.bearingDeg.toFixed(2)}|${this.camera.tiltDeg.toFixed(2)}|${this._groundAltitude.toFixed(1)}|${this._wxSat}|${this._wxBright}`;
        if (pose === this._projectedPose)
        {
            return;
        }
        this._projectedPose = pose;
        const style = this._gradedGroundStyle() ?? this._groundStyleCur;
        this._groundRepaintProjected(this.camera, w, h, style, this._groundAltitude);
        //Compat path carries no CSS transform; clear any left over from the normal path (matters when toggling).
        for (const { el } of this._ground.levels)
        {
            el.style.transform = '';
            el.style.transformOrigin = '';
        }
        //The edge fade is baked into the projected canvas (in the plane), so the face-on .ground-fade disc that
        //would otherwise sit flat against the camera stays hidden on this path.
        this._ground.fade.style.display = 'none';
    }


    private _draw(): void
    {
        if (!this._alive)
        {
            return;
        }
        //Read the live size at draw time. The draw is rAF-coalesced, so by the time it runs the layout pass
        //has settled: clientWidth is the final size, not the transient the ResizeObserver may have captured
        //mid-relayout (which would centre the scene on ~(0,0) for a frame). Bail while the container has no
        //size yet (hidden tab, pre-layout); the observer re-fires the draw once it gains one.
        const width  = this._container.clientWidth  || 0;
        const height = this._container.clientHeight || 0;
        if (width === 0 || height === 0)
        {
            return;
        }

        this.camera.setViewport(width, height);

        //Tilt + turn the basemap about the home, then translate the home onto the screen-space centre. 'projected'
        //repaints already-projected (no transform); 'normal' and 'transform' both ride the cheap CSS 3D transform.
        if (this._ground)
        {
            if (this._groundMode === 'projected')
            {
                this._paintProjectedGround(width, height);
            }
            else
            {
                //Every level rides the same chain about its own home, magnified by its scale so its pixels land
                //where the finest level's do; the fade disc is a level at scale 1 with the outermost reach. fade's
                //width/height are set once by buildVectorGround() and 'display' is never touched off this path
                //(only the projected compat path hides it), so only what genuinely moves every frame is written.
                for (const level of this._ground.levels)
                {
                    const { transform, transformOrigin } = this.camera.groundTransform(level.homeX, level.homeY, level.scale);
                    level.el.style.transformOrigin = transformOrigin;
                    level.el.style.transform = transform;
                }
                const { reachPx } = this._ground;
                const { transform, transformOrigin } = this.camera.groundTransform(reachPx, reachPx);
                this._ground.fade.style.transformOrigin = transformOrigin;
                this._ground.fade.style.transform = transform;
            }
        }

        this._sceneSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        //The buildings + shadows repaint (project, order, then write the scene SVG's nodes in place) is the heaviest
        //per-frame cost. Skip it when nothing it reads changed since the last draw (camera pose, sun, growth, home,
        //and a revision bumped by setBuildings/setPalette), mirroring the ground compat path's own pose guard above.
        //Anything below the SVG that must run every frame (onAfterDraw) stays outside this gate.
        const scenePose = `${width}x${height}|${this.camera.zoom}|${this.camera.bearingDeg.toFixed(2)}|${this.camera.tiltDeg.toFixed(2)}`
            + `|${this._sun.azimuth.toFixed(2)}|${this._sun.altitude.toFixed(2)}|${this._growth.toFixed(3)}`
            + `|${this._home.color ?? ''}|${(this._home.growth ?? 1).toFixed(3)}|${this._sceneRev}`
            + `|${this._wxSat}|${this._wxBright}`;
        if (scenePose !== this._lastScenePose)
        {
            this._lastScenePose = scenePose;
            const alt = this._sun.altitude;
            const drawn = this._buildings;
            //Bake the weather grade into the building + shadow colours (identity at 1/1). Opacities are untouched:
            //the grade is a colour transform, and carrying it in the paint rather than a CSS filter keeps the
            //3D-transformed layer from re-flattening every frame.
            const s = this._wxSat;
            const br = this._wxBright;
            const gradedPalette: ScenePalette = {
                home:     gradeColor(this._palette.home, s, br),
                neighbor: gradeColor(this._palette.neighbor, s, br),
            };
            const gradedShadow = gradeColor(this._palette.shadow, s, br);
            const gradedHome: HomeAppearance = this._home.color
                ? { ...this._home, color: gradeColor(this._home.color, s, br) }
                : this._home;
            //The day/night atmosphere is the graded ground palette + the altitude-tinted buildings.
            this._sceneLayers.commit(
                renderShadows(this.camera, drawn, this._sun, gradedShadow, this._palette.shadowOpacity),
                renderBuildings(this.camera, drawn, alt, gradedPalette, this._growth, this._palette.neighborOpacity, gradedHome, this._sun.azimuth),
            );
        }

        this.onAfterDraw?.();
    }

    public cleanup(): void
    {
        this._alive = false;
        this._resizeObserver?.disconnect();
        this._resizeObserver = undefined;
        if (this._rafToken)
        {
            cancelAnimationFrame(this._rafToken); this._rafToken = 0;
        }
        if (this._growthRaf)
        {
            cancelAnimationFrame(this._growthRaf); this._growthRaf = 0;
        }
        if (this._homeRaf)
        {
            cancelAnimationFrame(this._homeRaf); this._homeRaf = 0;
        }
        this._releaseGround();
        this._buildings = [];
        this._groundHolder.remove();
        this._sceneSvg.remove();
    }
}
