// C4 QA: module customization hooks. Node has no WebRTC, Canvas or WebGL, so the
// only substitutions are the PeerJS transport and the view-only classes that
// src/game.js instantiates. Every game, net, session and authority module stays real.
const LIB = new URL('./', import.meta.url).href;
const VIEW_MOCKS = new Map([
  ['./world.js', 'mock-world.mjs'],
  ['./player.js', 'mock-player.mjs'],
  ['./navigation.js', 'mock-navigation.mjs'],
  ['./quest-props.js', 'mock-quest-props.mjs'],
  ['./miquang/gameplay/ui.js', 'mock-ui.mjs'],
]);
export async function resolve(specifier, context, next) {
  if (specifier === 'peerjs') return { url: LIB + 'fake-peerjs.mjs', shortCircuit: true };
  if (context.parentURL?.endsWith('/src/game.js') && VIEW_MOCKS.has(specifier)) {
    return { url: LIB + VIEW_MOCKS.get(specifier), shortCircuit: true };
  }
  return next(specifier, context);
}
// Vite replaces import.meta.env.DEV at build time; Node leaves import.meta.env undefined.
export async function load(url, context, next) {
  const loaded = await next(url, context);
  if (!url.includes('/src/') || !url.endsWith('.js') || loaded.format !== 'module') return loaded;
  const source = String(loaded.source);
  if (!source.includes('import.meta.env.DEV')) return loaded;
  return { ...loaded, source: source.replaceAll('import.meta.env.DEV', 'false') };
}
