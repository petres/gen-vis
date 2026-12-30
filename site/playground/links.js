// the definition in an old link of the playground, `#z=`: its text packed
// (deflate-raw, base64url)
export { unpack };

const unpack = text => {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
};
