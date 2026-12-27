// One shape for everybody. You and the 47 others are the same kind of thing and act only through `cmd`.
export const STATES = ['plane', 'fall', 'chute', 'alive', 'down', 'dead', 'duelwait', 'duel', 'spectate']
export const blankCmd = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, aim: false, jump: false, crouch: false, prone: false, sprint: false, reload: false, use: false, plate: false, melee: false, grenade: false, slot: -1, chute: false, ping: null })
export function makeActor(id, name, squad, bot) {
  return {
    id, name, squad, bot, state: 'plane',
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, eye: 1.65, stance: 'stand', ground: false,
    hp: 100, plates: 0, armor: 0, // armor: points left in worn plates, 50 each, 3 worn at most. plates: spare ones carried
    guns: [null, null], slot: 0, ammo: { rifle: 0, smg: 0, sniper: 0, shotgun: 0, pistol: 0 }, grenades: 0,
    cash: 0, items: {}, vehicle: null, seat: -1,
    aimT: 0, reloadT: 0, plateT: 0, reviveT: 0, bleed: 0, kills: 0, damage: 0, place: 0, duelUsed: false,
    look: 0, cmd: blankCmd(),
  }
}
