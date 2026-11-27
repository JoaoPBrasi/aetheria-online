import { describe, expect, it } from 'vitest';
import {
  canStand,
  moveInWorld,
  terrainAt,
  WORLD_SPAWN,
  MAP_SIZE,
  landmarks,
  worldTiles,
  BRIDGES,
  QUARRY,
  QUARRY_MINE,
  CAMPFIRE,
  CAMPFIRE_REST_RANGE,
  PLAZA_CAMPFIRE,
  isNearRestCampfire,
  SIGNPOSTS,
  WORLD_REGIONS,
} from './world.js';
import {
  MONSTERS,
  RESOURCES,
  QUARRY_RESOURCES,
  CRAFTING_STATIONS,
} from './gameplay.js';
import { FARM_PLOTS } from './index.js';
import { CEMETERY, CEMETERY_ANCHOR, cemeteryPosition } from './cemetery.js';
import { TREASURE_CHESTS } from './chests.js';
describe('world movement', () => {
  it('permite descansar na praça e no bosque, com alcance limitado e circulação livre', () => {
    for (const fire of [PLAZA_CAMPFIRE, CAMPFIRE]) {
      expect(canStand(fire.x, fire.y)).toBe(true);
      expect(
        isNearRestCampfire({ x: fire.x + CAMPFIRE_REST_RANGE, y: fire.y }),
      ).toBe(true);
      expect(
        isNearRestCampfire({ x: fire.x + CAMPFIRE_REST_RANGE + 1, y: fire.y }),
      ).toBe(false);
    }
    expect(isNearRestCampfire({ x: 1552, y: 784 })).toBe(false);
  });
  it('has a walkable spawn and blocks water, buildings and boundaries', () => {
    expect(canStand(WORLD_SPAWN.x, WORLD_SPAWN.y)).toBe(true);
    expect(canStand(45 * 32, 12 * 32)).toBe(false);
    expect(canStand(24 * 32, 25 * 32)).toBe(false);
    expect(canStand(-10, 1040)).toBe(false);
    expect(terrainAt(MAP_SIZE, 20)).toBe(4);
    expect(canStand(Number.NaN, 1040)).toBe(false);
  });
  it('connects the village, every mob spawn, farms and all house fronts in the expanded world', () => {
    const queue: [number, number][] = [[32, 32]],
      reached = new Set<string>();
    while (queue.length) {
      const [x, y] = queue.pop()!,
        key = `${x},${y}`;
      if (reached.has(key) || !canStand(x * 32 + 16, y * 32 + 16)) continue;
      reached.add(key);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        queue.push([x + dx!, y + dy!]);
    }
    expect(MAP_SIZE).toBe(96);
    expect(worldTiles).toHaveLength(96);
    for (const mob of MONSTERS) {
      expect(canStand(mob.spawnX, mob.spawnY), mob.id).toBe(true);
      expect(
        reached.has(
          `${Math.floor(mob.spawnX / 32)},${Math.floor(mob.spawnY / 32)}`,
        ),
        mob.id,
      ).toBe(true);
      expect(
        Math.hypot(mob.spawnX - WORLD_SPAWN.x, mob.spawnY - WORLD_SPAWN.y),
      ).toBeGreaterThan(mob.aggroRange + mob.returnRange);
    }
    for (const b of landmarks)
      expect(
        reached.has(`${b.x + Math.floor(b.w / 2)},${b.y + b.h}`),
        b.name,
      ).toBe(true);
    for (const p of FARM_PLOTS)
      expect(reached.has(`${p.tileX},${p.tileY}`), p.id).toBe(true);
    for (const p of [...RESOURCES, ...CRAFTING_STATIONS]) {
      expect(canStand(p.x, p.y), p.id).toBe(true);
      expect(
        reached.has(`${Math.floor(p.x / 32)},${Math.floor(p.y / 32)}`),
        p.id,
      ).toBe(true);
    }
    expect(reached.has('80,44')).toBe(true);
    expect(reached.has('40,80')).toBe(true);
    for (const b of BRIDGES)
      expect(reached.has(`${b.x + 2},${b.y + 1}`)).toBe(true);
    const cemeteryChest = TREASURE_CHESTS.find((chest) => chest.id === 'chest-cemetery')!;
    for (const point of [CEMETERY_ANCHOR, cemeteryPosition(8, 16), cemeteryChest]) {
      expect(canStand(point.x, point.y)).toBe(true);
      expect(reached.has(`${Math.floor(point.x / 32)},${Math.floor(point.y / 32)}`)).toBe(true);
    }
    const mineEntrance = QUARRY_MINE.x + 1;
    expect(terrainAt(mineEntrance, QUARRY_MINE.y + QUARRY_MINE.h - 1)).toBe(4);
    expect(reached.has(`${mineEntrance},${QUARRY_MINE.y + QUARRY_MINE.h}`)).toBe(true);
    const westOfCemetery = CEMETERY.x - 1;
    const eastOfCemetery = CEMETERY.x + CEMETERY.rows[0].length;
    const northOfCemetery = CEMETERY.y - 1;
    const southOfCemetery = CEMETERY.y + CEMETERY.rows.length;
    for (let y = northOfCemetery; y <= southOfCemetery; y++) {
      expect(reached.has(`${westOfCemetery},${y}`), `lado oeste em y=${y}`).toBe(true);
      expect(reached.has(`${eastOfCemetery},${y}`), `lado leste em y=${y}`).toBe(true);
    }
    for (let x = westOfCemetery; x <= eastOfCemetery; x++) {
      expect(reached.has(`${x},${northOfCemetery}`), `lado norte em x=${x}`).toBe(true);
      expect(reached.has(`${x},${southOfCemetery}`), `lado sul em x=${x}`).toBe(true);
    }
    expect(terrainAt(CEMETERY.x, CEMETERY.y + 7)).toBe(4);
  });
  it('keeps quarry nodes apart on reachable terrain and clear of the main routes', () => {
    expect(new Set(QUARRY_RESOURCES.map((node) => node.kind))).toEqual(
      new Set(['ore', 'rock']),
    );
    for (const [i, node] of QUARRY_RESOURCES.entries()) {
      const x = Math.floor(node.x / 32);
      const y = Math.floor(node.y / 32);
      expect(x).toBeGreaterThanOrEqual(QUARRY.x);
      expect(x).toBeLessThan(QUARRY.x + QUARRY.w);
      expect(y).toBeGreaterThanOrEqual(QUARRY.y);
      expect(y).toBeLessThan(QUARRY.y + QUARRY.h);
      expect(terrainAt(x, y)).toBe(0);
      for (const other of QUARRY_RESOURCES.slice(i + 1))
        expect(
          Math.hypot(node.x - other.x, node.y - other.y),
        ).toBeGreaterThanOrEqual(64);
    }
    expect(
      RESOURCES.some(
        ({ x, y }) => x >= 600 && x <= 1120 && y >= 960 && y <= 1120,
      ),
    ).toBe(false);
  });
  it('normalizes diagonals and caps a stalled frame', () => {
    const { x, y } = WORLD_SPAWN;
    const straight = moveInWorld(x, y, 1, 0, 0.05);
    const diagonal = moveInWorld(x, y, 1, 1, 0.05);
    expect(Math.hypot(diagonal.x - x, diagonal.y - y)).toBeCloseTo(
      straight.x - x,
    );
    expect(moveInWorld(x, y, 1, 0, 10).x - x).toBeCloseTo(8);
  });
  it('slides along walls and never tunnels through a building', () => {
    let p = { x: 23 * 32 - 10, y: 25 * 32 };
    for (let i = 0; i < 100; i++) p = moveInWorld(p.x, p.y, 1, 0, 0.05);
    expect(p.x).toBeLessThan(23 * 32);
    expect(canStand(p.x, p.y)).toBe(true);
  });

  it('possui placas de sinalização com direções claras e terreno acessível ao redor', () => {
    expect(SIGNPOSTS).toHaveLength(1);
    expect(SIGNPOSTS[0]).toMatchObject({ x: 112, y: 1183 });
    for (const post of SIGNPOSTS) {
      expect(post.id).toBeTruthy();
      expect(post.name).toBeTruthy();
      expect(post.directions.length).toBeGreaterThanOrEqual(3);
      for (const dir of post.directions) {
        expect(dir.label).toBeTruthy();
        expect(dir.destination).toBeTruthy();
        expect(dir.distance).toBeTruthy();
      }
      expect(canStand(post.x, post.y)).toBe(true);
    }

    expect(WORLD_REGIONS.length).toBe(9);
    for (const reg of WORLD_REGIONS) {
      expect(reg.name).toBeTruthy();
      expect(reg.subtitle).toBeTruthy();
      expect(reg.icon).toBeTruthy();
      expect(['safe', 'low', 'medium']).toContain(reg.danger);
    }
  });
});
