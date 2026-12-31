// The three cats: what each is like, and the special move that fish charge up.
export const CATS = {
  bowser: { id: 'bowser', name: 'Bowser', line: 'Orange, sturdy and in a hurry', passive: 'His move charges a third faster', move: 'Zoomies', tip: 'Tears ahead and smashes everything in the way', fill: 1.34, dur: 4.2, jump: 1, color: '#e0913f', top: 0.98 },
  reggie: { id: 'reggie', name: 'Reggie', line: 'Fluffy, calm and hard to rattle', passive: 'Starts every run with a life ring', move: 'Belly flop', tip: 'One great flop clears the way ahead', fill: 1, dur: 0.9, jump: 1, ring: true, color: '#c9b8a4', top: 0.94 },
  freya: { id: 'freya', name: 'Freya', line: 'Light, sharp and quick', passive: 'Can jump again in midair', move: 'Hunter’s eye', tip: 'Time slows while she picks her line', fill: 1, dur: 4.5, jump: 2, color: '#8fa7bd', top: 1.03 },
};
export const ORDER = ['bowser', 'reggie', 'freya'];
