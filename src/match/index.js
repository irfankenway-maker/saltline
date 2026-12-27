// The match with the real combat and the real bots. The rules are in match.js, the numbers in rules.js.
import { MatchCore } from './match.js'
import { Combat } from '../combat/index.js'
import { GUNS, makeGun, gunStats } from '../combat/guns.js'
import { Bots } from '../bots/index.js'
const parts = { Combat, Bots, GUNS, makeGun, gunStats }
export class Match extends MatchCore {
  constructor(o) { super({ ...o, parts }) }
  static load(world, data, events) { return new Match({ world, data, events }) }
}
