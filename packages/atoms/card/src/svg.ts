/** Makes a CSS image out of a drawing (200 x 350), once for each card. */
export function image(draw: (face: string) => string) {
    const made = new Map<string, string>();
    return (face: string) => {
        let url = made.get(face);
        if (!url)
        {
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 350" width="400" height="700">${draw(face)}</svg>`;
            made.set(face, url = `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29")}")`);
        }
        return url;
    };
}
