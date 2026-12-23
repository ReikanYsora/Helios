import { describe, expect, it, vi } from 'vitest';
import { SceneRenderer } from '../src/scene/renderer';

//The two paths a repaint can take, exercised on the method alone: building a renderer needs a real DOM and canvas.
function repaintOn(mode: 'normal' | 'transform' | 'projected')
{
    const self = {
        _groundMode:       mode,
        _groundRepaint:    vi.fn(),
        _gradedGroundStyle: () => ({ palette: {}, hidden: new Set() }),
        _groundAltitude:   12,
        _projectedPose:    '400x300|1|180.00|45.00|12.0|1|1',
    };
    (SceneRenderer.prototype as unknown as { _repaintGroundFromCache: () => void })._repaintGroundFromCache.call(self);
    return self;
}

describe('ground repaint (#455)', () =>
{
    it('never lays the plan view on a projected canvas, and has the next draw paint it again', () =>
    {
        const self = repaintOn('projected');
        expect(self._groundRepaint).not.toHaveBeenCalled();
        expect(self._projectedPose).toBe('');
    });

    it('repaints the plan where a transform tilts it', () =>
    {
        expect(repaintOn('normal')._groundRepaint).toHaveBeenCalledOnce();
        expect(repaintOn('transform')._groundRepaint).toHaveBeenCalledOnce();
    });
});
