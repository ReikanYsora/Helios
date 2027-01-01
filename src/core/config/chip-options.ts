//Options of the chip rework (#391): how the chips look, where they sit, what they read out, and the chips the user
//adds. Same contract as helios-config.ts, which declares the keys: every resolver tolerates anything and falls back
//to the card as it was before the option existed.

import type { HeliosConfig } from './helios-config';
import { clamp } from '../render-kit/math';

export const MIN_CHIP_SIZE_PCT = 70;
export const MAX_CHIP_SIZE_PCT = 200;
export const DEFAULT_CHIP_SIZE_PCT = 100;
export const MAX_CUSTOM_CHIPS = 6;

function numberOf(raw: unknown): number
{
    return typeof raw === 'number' ? raw : typeof raw === 'string' ? Number.parseFloat(raw) : NaN;
}

function text(raw: unknown): string
{
    return typeof raw === 'string' ? raw.trim() : '';
}

//Chip magnification, as a factor. 1 = the size they always had.
export function chipScale(config: HeliosConfig | undefined): number
{
    const pct = numberOf(config?.['chip-size']);
    return (Number.isFinite(pct) ? clamp(pct, MIN_CHIP_SIZE_PCT, MAX_CHIP_SIZE_PCT) : DEFAULT_CHIP_SIZE_PCT) / 100;
}

export function chipBorder(config: HeliosConfig | undefined): boolean
{
    return config?.['chip-border'] !== false;
}

export function chipShadow(config: HeliosConfig | undefined): boolean
{
    return config?.['chip-shadow'] !== false;
}

export type ChipLayoutMode = 'default' | 'mirror-vertical' | 'mirror-horizontal' | 'mirror-both';
//Which way the cluster is laid around the home. Mirroring it vertically keeps production on the sun's side for a scene
//seen from the north; horizontally swaps the grid and battery columns.
export function chipLayoutMode(config: HeliosConfig | undefined): ChipLayoutMode
{
    const v = config?.['chip-layout'];
    return v === 'mirror-vertical' || v === 'mirror-horizontal' || v === 'mirror-both' ? v : 'default';
}

//The chips a position can be given to: the fixed ones that dock on the home, and the four groups.
export type PlacedChip = 'production' | 'grid' | 'battery' | 'generator' | 'group-1' | 'group-2' | 'group-3' | 'group-4';
//Farther than this a chip leaves any card it could be on.
const MAX_OFFSET_PX = 600;

//Nudge of one chip off its place, in card px (+x right, +y down), from 'chip-offsets': { grid: [-20, 10] } or "-20, 10".
export function chipOffset(config: HeliosConfig | undefined, chip: PlacedChip): { x: number; y: number }
{
    const map = config?.['chip-offsets'];
    const raw = map && typeof map === 'object' && !Array.isArray(map) ? (map as Record<string, unknown>)[chip] : undefined;
    const parts = typeof raw === 'string' ? raw.split(',') : Array.isArray(raw) ? raw : [];
    const [x, y] = [numberOf(parts[0]), numberOf(parts[1])];
    return {
        x: Number.isFinite(x) ? clamp(x, -MAX_OFFSET_PX, MAX_OFFSET_PX) : 0,
        y: Number.isFinite(y) ? clamp(y, -MAX_OFFSET_PX, MAX_OFFSET_PX) : 0,
    };
}

export type CostChipMode = 'rate' | 'day';
//What the cost chip reads out: the money flowing per hour right now (default), or what the day has cost so far.
export function costChipMode(config: HeliosConfig | undefined): CostChipMode
{
    return config?.['cost-chip-mode'] === 'day' ? 'day' : 'rate';
}

//Self-sufficiency chip: opt-in, so a card already set up gains nothing it did not ask for.
export function showSelfSufficiency(config: HeliosConfig | undefined): boolean
{
    return config?.['show-self-sufficiency'] === true;
}

//How the solar flow is drawn. On a DC-coupled system the panels feed the battery's bus, and the house only ever sees
//that bus. The user says so: nothing Home Assistant knows tells one wiring from the other.
export function dcCoupled(config: HeliosConfig | undefined): boolean
{
    return config?.['solar-through-battery'] === true;
}

//Fill the groups nobody assigned with the devices that use the most energy.
export function autoGroups(config: HeliosConfig | undefined): boolean
{
    return config?.['auto-groups'] === true;
}

//Power (W) under which a group chip steps aside. 0 = always shown.
export function groupMinPowerW(config: HeliosConfig | undefined): number
{
    const w = numberOf(config?.['group-min-power']);
    return Number.isFinite(w) && w > 0 ? w : 0;
}

export interface CustomChip
{
    entity: string;
    name:   string;
    icon:   string;
    //ui_color token or literal, '' when unset.
    color:  string;
}

//The user's own chips: any entity, read as it is. An entry without an entity is an editor row being filled in.
export function customChips(config: HeliosConfig | undefined): CustomChip[]
{
    const raw = config?.['custom-chips'];
    return (Array.isArray(raw) ? raw : [])
        .map((v: unknown) => (typeof v === 'string' ? { entity: v } : v && typeof v === 'object' ? v : {}) as Record<string, unknown>)
        .map((v) => ({ entity: text(v.entity), name: text(v.name), icon: text(v.icon), color: text(v.color) }))
        .filter((c) => /^[a-z0-9_]+\.[a-z0-9_]+$/.test(c.entity))
        .slice(0, MAX_CUSTOM_CHIPS);
}
