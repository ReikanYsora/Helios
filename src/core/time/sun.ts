//Solar position and irradiance math: pure functions, no DOM/map. The position follows the low-precision almanac formulas of
//the US Naval Observatory, a hundredth of a degree through this century. Helios Forecast runs the same ones.

import { DAY_MS } from '../config/constants';

const J2000_MS = Date.UTC(2000, 0, 1, 12);

//Sun altitude/azimuth (degrees, azimuth clockwise from north) at a UTC instant for a lat/lon point.
//Single-entry cache: many render passes in one cycle (atmosphere, shadows, PV legend) ask for the same (time, home)
//tuple in succession. Key includes 6-decimal lat/lon so two distinct homes don't poison each other.
let _sunCacheKey: string | null = null;
let _sunCacheValue: { altitude: number; azimuth: number } | null = null;

export function getSunPosition(date: Date, lat: number, lon: number):
    { altitude: number; azimuth: number }
{
    const key = `${date.getTime()}|${lat.toFixed(6)}|${lon.toFixed(6)}`;
    if (key === _sunCacheKey && _sunCacheValue !== null)
    {
        return _sunCacheValue;
    }

    const D    = Math.PI / 180;
    const H    = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

    //Days since J2000.0, then the sun along the ecliptic: mean longitude, mean anomaly, true longitude.
    const n         = (date.getTime() - J2000_MS) / DAY_MS;
    const meanLon   = (280.460 + 0.9856474 * n) % 360;
    const anomaly   = D * (357.528 + 0.9856003 * n);
    const ecliptic  = D * (meanLon + 1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly));
    const obliquity = D * (23.439 - 0.0000004 * n);
    const decl      = Math.asin(Math.sin(obliquity) * Math.sin(ecliptic)) / D;
    const ascension = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic)) / D;
    //Equation of time, minutes. The double modulo keeps the difference in [-180, 180] for dates before 2000 too.
    const eot       = 4 * ((((meanLon - ascension + 180) % 360) + 360) % 360 - 180);

    //Normalise hour angle to [-180°, 180°] so sign(ha) reliably gives AM/PM; without it, longitudes far from Greenwich
    //(NYC, Tokyo, Sydney) push ha out of range and flip the azimuth by up to 180°.
    let ha = 15 * (H + lon / 15 + eot / 60 - 12);
    ha = ((ha + 180) % 360 + 360) % 360 - 180;

    const sinA = Math.sin(D * lat) * Math.sin(D * decl)
               + Math.cos(D * lat) * Math.cos(D * decl) * Math.cos(D * ha);
    const alt  = Math.asin(Math.max(-1, Math.min(1, sinA))) / D;
    const cAlt = Math.cos(alt * D);
    const cAz  = cAlt > 1e-4
        ? (Math.sin(D * decl) - Math.sin(D * lat) * sinA) / (Math.cos(D * lat) * cAlt)
        : 0;
    let az = Math.acos(Math.max(-1, Math.min(1, cAz))) / D;
    if (ha > 0)
    {
        az = 360 - az;
    }
    const result = { altitude: alt, azimuth: az };
    _sunCacheKey   = key;
    _sunCacheValue = result;
    return result;
}


//Ground-horizontal irradiance as a percentage of STC (1000 W/m²), clamped [0, 100]; 0 below the horizon.
//This is the simple analytical indicator (Haurwitz GHI x Kasten-Czeplak cloud, via computeIrradianceWm2) that
//drives the scene arc and the timeline irradiance fallback, not a tilted per-panel PV model; the name is
//deliberately distinct.
export function computePvPercent(
    date:          Date,
    lat:           number,
    lon:           number,
    cloudCoverPct: number,
): number
{
    return Math.min(100, computeIrradianceWm2(date, lat, lon, cloudCoverPct) / 10);
}


//Same physics as computePvPercent but returns effective ground-horizontal irradiance in W/m² instead of the clamped 0-100%
//figure. Drives the solar-arc W/m² label and line-flow speed; returns 0 below the horizon as a "night" sentinel.
export function computeIrradianceWm2(date: Date, lat: number, lon: number, cloudCoverPct: number): number
{
    const sun = getSunPosition(date, lat, lon);
    const alt = sun.altitude;
    if (alt <= 0)
    {
        return 0;
    }

    const D    = Math.PI / 180;
    const cosZ = Math.sin(alt * D);
    const ghiClear = 1098 * cosZ * Math.exp(-0.059 / cosZ);

    const cc     = Math.max(0, Math.min(100, cloudCoverPct)) / 100;
    const kCloud = 1 - 0.75 * cc**3.4;

    return Math.max(0, ghiClear * kCloud);
}
