// The six materials Upfall is made of: ids live in the world grid, colours and names live here.
// Pure data, shared by the simulation, the renderer and the HUD hotbar.

export const EMPTY = 0;
export const LOAM = 1;
export const STONE = 2;
export const MOSS = 3;
export const CHALK = 4;
export const AMBER = 5;
export const DRIFT = 6;

/** Every kind the player can put down, in hotbar order. */
export const KINDS = [
  { id: LOAM, name: 'Loam', hex: 0x9a5f3a },
  { id: MOSS, name: 'Moss', hex: 0x63a256 },
  { id: STONE, name: 'Slate', hex: 0x6d7789 },
  { id: CHALK, name: 'Chalk', hex: 0xd9cdb0 },
  { id: DRIFT, name: 'Driftglass', hex: 0x5fc2c4 },
];

/** A look-up from block id to its kind (AMBER is inside the world but is not placeable). */
export const BY_ID = new Map(KINDS.map((k) => [k.id, k]));
BY_ID.set(AMBER, { id: AMBER, name: 'Emberglass', hex: 0xefa52c });

/** Whether a block id stops the player. Every kind does; the empty cell does not. */
export function isSolid(id) {
  return id !== EMPTY;
}

/** The id the player is holding for a hotbar slot, folded into range. */
export function hotbarId(slot) {
  const i = ((slot % KINDS.length) + KINDS.length) % KINDS.length;
  return KINDS[i].id;
}
