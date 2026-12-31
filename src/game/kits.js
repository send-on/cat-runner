// The three cats and the five dogs: what each one is like, and the special move that fish charge up.
export const CATS = {
  bowser: { id: 'bowser', name: 'Bowser', act: 'zoom', passive: 'His move charges a third faster', move: 'Zoomies', tip: 'Tears ahead and smashes everything in the way', fill: 1.34, dur: 4.2, jump: 1, color: '#e0913f', top: 0.98 },
  reggie: { id: 'reggie', name: 'Reggie', act: 'flop', passive: 'Starts every run with a life ring', move: 'Belly flop', tip: 'One great flop clears the way ahead', fill: 1, dur: 0.9, jump: 1, ring: true, color: '#c9b8a4', top: 0.94 },
  freya: { id: 'freya', name: 'Freya', act: 'eye', passive: 'Can jump again in midair', move: 'Hunter’s eye', tip: 'Time slows while she picks her line', fill: 1, dur: 4.5, jump: 2, color: '#8fa7bd', top: 1.03 },
  // calm: how much sooner a stumble is forgotten. nose: treats last longer. long: slides go further. quick: changes lanes faster. soft: shrugs off a sideways bump now and then
  monty: { id: 'monty', name: 'Monty', dog: 1, act: 'howl', passive: 'Gets over a stumble twice as fast', move: 'Big howl', tip: 'One long howl blows the whole lane clear', fill: 1.1, dur: 1.5, jump: 1, calm: 2, color: '#a9b4c4', top: 1 },
  toka: { id: 'toka', name: 'Toka', dog: 1, act: 'leap', passive: 'A keen nose: treats last a quarter longer', move: 'Long leap', tip: 'Soars over everything, and fish fly up on the way', fill: 1.4, dur: 1.75, jump: 1, nose: 1.25, color: '#f4efe6', top: 1.02 },
  moomoo: { id: 'moomoo', name: 'MooMoo', dog: 1, act: 'roll', passive: 'Low legs: slides go much further', move: 'Barrel roll', tip: 'Rolls right through crates and carts, and fish spill out', fill: 1, dur: 4, jump: 1, long: 1.5, color: '#8d8a94', top: 0.95 },
  toby: { id: 'toby', name: 'Toby', dog: 1, act: 'herd', passive: 'A herder’s feet: changes lanes faster', move: 'Round up', tip: 'Every fish ahead comes running, and each counts twice', fill: 1, dur: 5.5, jump: 1, quick: 1.4, color: '#e39a5c', top: 0.98 },
  totcho: { id: 'totcho', name: 'Totcho', dog: 1, act: 'twirl', passive: 'So fluffy that a sideways bump often does not count', move: 'Fluff twirl', tip: 'Spins until all that hair takes off, and floats over trouble', fill: 1, dur: 4.4, jump: 1, soft: 22, color: '#e2b67c', top: 0.96 },
};
export const ORDER = Object.keys(CATS);
