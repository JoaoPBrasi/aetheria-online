import { Schema, MapSchema, defineTypes } from '@colyseus/schema';
import { BASE_MOVEMENT_SPEED } from '../data/attributes.js';
import type { WeaponId } from '../data/gameplay.js';
export class PlayerPresence extends Schema {
  declare characterId: string;
  declare name: string;
  declare x: number;
  declare y: number;
  declare ack: number;
  declare connected: boolean;
  declare direction: string;
  declare appearance: string;
  declare clothingColor: string;
  declare hairColor: string;
  declare skinColor: string;
  declare eyeColor: string;
  declare hairStyle: string;
  declare health: number;
  declare maxHealth: number;
  declare movementSpeed: number;
  declare weapon: WeaponId | '';
  declare class: string;
  declare energy: number;
  declare stealthUntil: number;
  declare poisonUntil: number;
  declare deadUntil: number;
  declare foodBuff: string;
  declare foodBuffUntil: number;
  declare gender: string;
  declare bulwarkUntil: number;
  declare warriorGuarding: boolean;
  constructor() {
    super();
    this.characterId = '';
    this.name = '';
    this.x = 1040;
    this.y = 1040;
    this.ack = 0;
    this.connected = true;
    this.direction = 'down';
    this.appearance = 'sage';
    this.clothingColor = '#c4d597';
    this.hairColor = '#59422f';
    this.skinColor = '#e1b68c';
    this.eyeColor = '#2b4d59';
    this.hairStyle = 'short';
    this.health = 100;
    this.maxHealth = 100;
    this.movementSpeed = BASE_MOVEMENT_SPEED;
    this.weapon = '';
    this.class = 'warrior'; this.energy = 100; this.stealthUntil = 0; this.poisonUntil = 0; this.deadUntil = 0;
    this.foodBuff = '';
    this.foodBuffUntil = 0;
    this.gender = 'male';
    this.bulwarkUntil = 0;
    this.warriorGuarding = false;
  }
}
defineTypes(PlayerPresence, {
  characterId: 'string',
  name: 'string',
  x: 'float64',
  y: 'float64',
  ack: 'uint32',
  connected: 'boolean',
  direction: 'string',
  appearance: 'string',
  clothingColor: 'string',
  hairColor: 'string',
  skinColor: 'string',
  eyeColor: 'string',
  hairStyle: 'string',
  health: 'int32',
  maxHealth: 'int32',
  movementSpeed: 'float64',
  weapon: 'string',
  class: 'string', energy: 'uint8', stealthUntil: 'float64', poisonUntil: 'float64', deadUntil: 'float64',
  foodBuff: 'string',
  foodBuffUntil: 'float64',
  gender: 'string',
  bulwarkUntil: 'float64',
  warriorGuarding: 'boolean',
});
export class WorldState extends Schema {
  declare mapId: string;
  declare players: MapSchema<PlayerPresence>;
  constructor() {
    super();
    this.mapId = 'brumavale';
    this.players = new MapSchema<PlayerPresence>();
  }
}
defineTypes(WorldState, { mapId: 'string', players: { map: PlayerPresence } });
