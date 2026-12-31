// What the fish buy. Prices are in fish; a fair run brings in one or two hundred.
export const UPS = {
  nip: { name: 'Longer catnip', what: 'Double score', step: (l) => `lasts ${10 + l * 2} seconds`, cost: [80, 180, 340, 580, 900] },
  net: { name: 'Better net', what: 'Pulls in fish', step: (l) => `for ${9 + l * 1.5} seconds, ${(7 + l * 0.8).toFixed(1).replace('.0', '')} m ahead`, cost: [80, 180, 340, 580, 900] },
};
export const HATS = {
  paper: { name: 'Paper boat', cost: 90 }, party: { name: 'Party hat', cost: 130 }, rain: { name: 'Rain hat', cost: 170 }, beanie: { name: 'Bobble hat', cost: 210 }, straw: { name: 'Straw hat', cost: 250 }, flower: { name: 'Flower crown', cost: 320 }, cook: { name: 'Cook’s hat', cost: 380 }, captain: { name: 'Captain’s cap', cost: 460 }, top: { name: 'Top hat', cost: 560 }, fish: { name: 'Mackerel hat', cost: 700 }, crown: { name: 'Golden crown', cost: 1200 },
};
export const TRAILS = {
  bubbles: { name: 'Bubbles', cost: 140 }, petals: { name: 'Petals', cost: 200 }, leaves: { name: 'Leaves', cost: 200 }, snow: { name: 'Snow', cost: 260 }, hearts: { name: 'Hearts', cost: 340 }, paws: { name: 'Little paws', cost: 420 }, stars: { name: 'Stars', cost: 520 }, rainbow: { name: 'Rainbow', cost: 900 },
};
export const SHELF = { up: UPS, hat: HATS, trail: TRAILS };
