import {
  BASE_MOVEMENT_SPEED,
  WORLD_SPAWN,
  moveInWorld,
} from '@aetheria/shared';
import { expect, it } from 'vitest';
import { presentLocalMovement } from './local-movement-view';

it('distribui um pulso de movimento pelos quadros e para no destino previsto', () => {
  const target = moveInWorld(WORLD_SPAWN.x, WORLD_SPAWN.y, 1, 0, 0.05);
  const first = presentLocalMovement(
    WORLD_SPAWN,
    target,
    16,
    BASE_MOVEMENT_SPEED,
  );
  const second = presentLocalMovement(first, target, 16, BASE_MOVEMENT_SPEED);
  expect(first.x - WORLD_SPAWN.x).toBeCloseTo(2.56);
  expect(second.x - first.x).toBeCloseTo(2.56);
  expect(
    presentLocalMovement(second, target, 18, BASE_MOVEMENT_SPEED).x,
  ).toBeCloseTo(target.x);
  expect(presentLocalMovement(target, target, 16, BASE_MOVEMENT_SPEED)).toEqual(
    target,
  );
});

it('adota a posição prevista ao entrar na sala ou após um teleporte', () => {
  const destination = { x: WORLD_SPAWN.x + 320, y: WORLD_SPAWN.y };
  expect(
    presentLocalMovement(undefined, WORLD_SPAWN, 16, BASE_MOVEMENT_SPEED),
  ).toEqual(WORLD_SPAWN);
  expect(
    presentLocalMovement(WORLD_SPAWN, destination, 16, BASE_MOVEMENT_SPEED),
  ).toEqual(destination);
});
