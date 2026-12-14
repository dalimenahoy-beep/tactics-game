// Ashbanner Tactics — tuning constants, unit classes, terrain rules.
// Every number the balance depends on lives here so the rest of the code
// reads as rules, not arithmetic.

export const BOARD_COLS = 12;
export const BOARD_ROWS = 9;
export const TILE = 72;
export const BOARD_X = 24;
export const BOARD_Y = 96;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const PANEL_X = 912;

export const TERRAIN = {
  '.': { name: 'Ashen Plain', moveCost: 1, defense: 0, evade: 0, passable: true,
         blurb: 'Open ground. No cover.' },
  'F': { name: 'Cinderwood', moveCost: 2, defense: 1, evade: 20, passable: true,
         blurb: 'Burnt trees. +20 evade, +1 defense, slow to cross.' },
  'H': { name: 'High Ground', moveCost: 2, defense: 1, evade: 10, passable: true,
         blurb: 'Ranged units here gain +1 range and +10 accuracy.' },
  '~': { name: 'Ember River', moveCost: 99, defense: 0, evade: 0, passable: false,
         blurb: 'Molten flow. Impassable — use the bridge.' },
  '=': { name: 'Stone Bridge', moveCost: 1, defense: 0, evade: 0, passable: true,
         blurb: 'A narrow crossing. Hold it or rush it.' },
  '*': { name: 'Ember Field', moveCost: 1, defense: 0, evade: 0, passable: true, burn: 3,
         blurb: 'Smouldering ground. Ending a turn here burns for 3.' },
  'R': { name: 'Old Ruin', moveCost: 2, defense: 2, evade: 15, passable: true, mend: 3,
         blurb: 'Broken walls. +2 defense, +15 evade, mends 3 HP a turn.' },
};

// side: 'banner' (the player) or 'ash' (the enemy).
// range: [min, max] in Manhattan tiles. ability names the special action.
export const CLASSES = {
  knight: { name: 'Knight', side: 'banner', hp: 38, move: 4, damage: 11, defense: 4,
            range: [1, 1], accuracy: 90, evade: 5, crit: 5, glyph: 'K',
            role: 'Armoured anchor. Adjacent allies take 3 less damage (Shieldwall).',
            ability: 'bulwark' },
  archer: { name: 'Archer', side: 'banner', hp: 23, move: 5, damage: 9, defense: 1,
            range: [2, 3], accuracy: 92, evade: 15, crit: 15, glyph: 'A',
            role: 'Longbow. Deadly from high ground, helpless up close.',
            ability: 'piercing' },
  mage:   { name: 'Pyromancer', side: 'banner', hp: 21, move: 4, damage: 12, defense: 0,
            range: [2, 3], accuracy: 88, evade: 10, crit: 10, glyph: 'M',
            role: 'Fire caller. Her Fireball splashes onto every neighbour.',
            ability: 'fireball' },
  cleric: { name: 'Cleric', side: 'banner', hp: 25, move: 5, damage: 6, defense: 2,
            range: [1, 1], accuracy: 90, evade: 10, crit: 5, glyph: 'C',
            role: 'Field medic. Mends an ally for 14 HP at range 2.',
            ability: 'mend' },
  rogue:  { name: 'Rogue', side: 'banner', hp: 25, move: 6, damage: 8, defense: 1,
            range: [1, 1], accuracy: 95, evade: 25, crit: 25, glyph: 'R',
            role: 'Flanker. +4 damage and +20 crit when an ally crowds her target.',
            ability: 'vanish' },

  husk:    { name: 'Ash Husk', side: 'ash', hp: 18, move: 4, damage: 7, defense: 1,
             range: [1, 1], accuracy: 85, evade: 5, crit: 5, glyph: 'h',
             role: 'A shambling cinder in the shape of a soldier.' },
  spitter: { name: 'Cinder Spitter', side: 'ash', hp: 16, move: 4, damage: 6, defense: 0,
             range: [2, 3], accuracy: 88, evade: 10, crit: 5, glyph: 's',
             role: 'Lobs burning bile. Its hits poison for 2 turns.' },
  shade:   { name: 'Gloam Shade', side: 'ash', hp: 18, move: 6, damage: 8, defense: 0,
             range: [1, 1], accuracy: 92, evade: 30, crit: 20, glyph: 'g',
             role: 'Fast and hard to hit. Hunts your wounded.' },
  brute:   { name: 'Slag Brute', side: 'ash', hp: 38, move: 3, damage: 11, defense: 3,
             range: [1, 1], accuracy: 82, evade: 0, crit: 5, glyph: 'B',
             role: 'A walking furnace. Slow, but it hits like a falling wall.' },
  warlord: { name: 'The Ash Warlord', side: 'ash', hp: 52, move: 4, damage: 12, defense: 4,
             range: [1, 2], accuracy: 90, evade: 10, crit: 15, glyph: 'W',
             role: 'He burned the vale. End him and the burning stops.' },
};

export const ABILITIES = {
  bulwark:  { name: 'Bulwark', cooldown: 3,
              blurb: 'Brace: +5 defense and cannot be flanked until your next turn.' },
  piercing: { name: 'Piercing Shot', cooldown: 2,
              blurb: 'A shot that ignores all defense and cover.' },
  fireball: { name: 'Fireball', cooldown: 3,
              blurb: 'Full damage to the target, half to every adjacent enemy.' },
  mend:     { name: 'Mend', cooldown: 0,
              blurb: 'Restore 14 HP to an ally within 2 tiles.' },
  vanish:   { name: 'Smoke Veil', cooldown: 3,
              blurb: '+45 evade until your next turn. Slip away unseen.' },
};

export const SQUAD_ORDER = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
export const ACTIONS_PER_TURN = 2;
export const MEND_AMOUNT = 14;
export const POISON_DAMAGE = 3;
export const BETWEEN_MAPS_HEAL = 0.45;
