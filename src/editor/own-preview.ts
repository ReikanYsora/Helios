//Which of the Helios cards on the page is the one an editor is editing. The dashboard behind the dialog is in edit mode
//too, so its cards are previews as well, and two of them can carry the same cache-id: only the place in the page tells
//them apart. Home Assistant puts the editor and its preview in the same dialog.

export interface PreviewCard extends HTMLElement
{
    preview?: boolean;
    config?:  Record<string, unknown>;
    //The configuration as written; `config` may have the automatic groups filled in.
    sourceConfig?: Record<string, unknown>;
}

function previewsUnder(root: ParentNode, out: PreviewCard[] = []): PreviewCard[]
{
    for (const el of Array.from(root.children))
    {
        if (el.localName === 'helios-card')
        {
            if ((el as PreviewCard).preview === true)
            {
                out.push(el as PreviewCard);
            }
            continue;
        }
        if (el.shadowRoot)
        {
            previewsUnder(el.shadowRoot, out);
        }
        previewsUnder(el, out);
    }
    return out;
}

//The previews that share the closest ancestor with the editor, shadow roots crossed. One in practice; several when the
//card is edited inside a stack that holds more than one.
export function nearestPreviews(editor: Node): PreviewCard[]
{
    for (let node: Node | null = editor; node;)
    {
        const above: Node | null = node.parentNode ?? (node as ShadowRoot).host ?? null;
        if (above && 'children' in above)
        {
            const found = previewsUnder(above as unknown as ParentNode);
            if (found.length > 0)
            {
                return found;
            }
        }
        node = above;
    }
    return [];
}

//The card to read the view from: the one just turned, when it is among them, else the only one, else the only one that
//carries this very configuration. Null rather than a guess.
export function ownPreview(editor: Node, config: Record<string, unknown>, touched: PreviewCard | null): PreviewCard | null
{
    const near = nearestPreviews(editor);
    if (touched && near.includes(touched))
    {
        return touched;
    }
    if (near.length <= 1)
    {
        return near[0] ?? null;
    }
    const wanted = JSON.stringify(config);
    const same   = near.filter((card) => JSON.stringify(card.sourceConfig ?? card.config) === wanted);
    return same.length === 1 ? same[0] : null;
}
