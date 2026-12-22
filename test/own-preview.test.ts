import { describe, it, expect, beforeEach } from 'vitest';
import { ownPreview, type PreviewCard } from '../src/editor/own-preview';

//The few members of a DOM tree the search walks: children, shadow roots, and the way back up.
interface Fake { localName: string; children: Fake[]; parentNode: Fake | null; shadowRoot: Fake | null; host?: Fake }

let body: Fake;

function add(parent: Fake, localName = 'div'): Fake
{
    const el: Fake = { localName, children: [], parentNode: parent, shadowRoot: null };
    parent.children.push(el);
    return el;
}

function shadow(host: Fake): Fake
{
    host.shadowRoot = { localName: '', children: [], parentNode: null, shadowRoot: null, host };
    return host.shadowRoot;
}

function card(parent: Fake, config: Record<string, unknown>, preview = true): PreviewCard
{
    return Object.assign(add(parent, 'helios-card'), { preview, config }) as unknown as PreviewCard;
}

const CFG = { type: 'custom:helios-card', 'cache-id': 'same' };

//Home Assistant's shape: a dashboard in edit mode, and over it a dialog whose shadow root holds the editor, itself in a
//shadow root of its own, beside the preview.
function dialog(): { editor: Node; side: Fake }
{
    const content = add(shadow(add(body, 'hui-dialog-edit-card')));
    const editor  = add(shadow(add(content, 'hui-card-element-editor')), 'helios-card-editor');
    return { editor: editor as unknown as Node, side: add(add(content), 'hui-card') };
}

describe('the preview an editor belongs to', () =>
{
    beforeEach(() =>
    {
        body = { localName: 'body', children: [], parentNode: null, shadowRoot: null };
    });

    it('is the one in its dialog, untouched, and not a card of the dashboard with the same cache-id', () =>
    {
        const behind = card(shadow(add(body, 'hui-view')), CFG);
        const { editor, side } = dialog();
        const mine = card(side, CFG);
        expect(ownPreview(editor, CFG, null)).toBe(mine);
        expect(ownPreview(editor, CFG, behind)).toBe(mine);
    });

    it('is the one that was turned when a stack shows two, and none rather than a guess', () =>
    {
        const { editor, side } = dialog();
        const first  = card(side, CFG);
        const second = card(side, CFG);
        expect(ownPreview(editor, CFG, second)).toBe(second);
        expect(ownPreview(editor, CFG, null)).toBeNull();
        second.config = { ...CFG, 'camera-locked': true };
        expect(ownPreview(editor, CFG, null)).toBe(first);
    });

    it('is nobody when the page shows no preview', () =>
    {
        const { editor, side } = dialog();
        card(side, CFG, false);
        expect(ownPreview(editor, CFG, null)).toBeNull();
    });
});
