// How the harbor is laid out along the run, without any drawing, so the rules and the picture agree on where everything is.
export const CH = 12; // metres to a piece
export const PLACES = [{ id: 'quay', n: 14, name: 'The Quay' }, { id: 'hall', n: 11, name: 'The Fish Hall', roof: 1 }, { id: 'pier', n: 12, name: 'Long Pier' }, { id: 'yard', n: 12, name: 'The Boatyard' }];
export const TOTAL = PLACES.reduce((a, z) => a + z.n, 0), LAP = TOTAL * CH;
export const placeAt = (i) => { if (i < 0) return { z: 0, i: 1, def: PLACES[0] }; let k = i % TOTAL; for (let z = 0; ; z++) { if (k < PLACES[z].n) return { z, i: k, def: PLACES[z] }; k -= PLACES[z].n; } };
// where a place first begins, in metres
export const startOf = (id, lap = 0) => { let n = 0; for (const p of PLACES) { if (p.id === id) break; n += p.n; } return (n + lap * TOTAL) * CH; };
