//Where the chips sit around the home once the user's size, mirroring and nudges are applied. Pure: the engine projects
//the cluster as it always did, and this moves the anchors before the controller draws a chip or a leader to them.

import type { LabelLayout } from './hud';
import { chipLayoutMode, chipOffset, chipScale } from '../core/config/chip-options';
import type { HeliosConfig } from '../core/config/helios-config';

interface XY { x: number; y: number }

export interface ArrangedLayout extends LabelLayout
{
    //Chip magnification, for everything drawn in chip-sized px (docking outline, leader stand-offs).
    scale:  number;
    //The two side columns the groups align on, before anyone nudges the grid or battery chip.
    leftX:  number;
    rightX: number;
}

//The cluster spreads with the chips, so bigger ones keep the same gaps in proportion.
export function arrangeChips(layout: LabelLayout, config: HeliosConfig | undefined): ArrangedLayout
{
    const scale = chipScale(config);
    const mode  = chipLayoutMode(config);
    const kx    = scale * (mode === 'mirror-horizontal' || mode === 'mirror-both' ? -1 : 1);
    const ky    = scale * (mode === 'mirror-vertical'   || mode === 'mirror-both' ? -1 : 1);
    const { home } = layout;
    const place = (p: XY): XY => ({ x: home.x + (p.x - home.x) * kx, y: home.y + (p.y - home.y) * ky });
    const nudge = (p: XY, d: XY): XY => ({ x: p.x + d.x, y: p.y + d.y });

    const grid    = place(layout.gridLabel);
    const battery = place(layout.batteryLabel);
    return {
        home,
        scale,
        leftX:        grid.x,
        rightX:       battery.x,
        pvLabel:      nudge(place(layout.pvLabel), chipOffset(config, 'production')),
        gridLabel:    nudge(grid,                  chipOffset(config, 'grid')),
        batteryLabel: nudge(battery,               chipOffset(config, 'battery')),
        groupLabels:  layout.groupLabels.map(place),
    };
}
