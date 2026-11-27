window.paintTerrainTransitions = ({ ground, draw, size, tile, water, bridgeAt, stoneAt, dirt, hash }) => {
  // Cada máscara descreve os quadrantes NO, NE, SO e SE ao redor de um vértice.
  const shore = {
    1: [3, 4], 2: [1, 4], 3: [2, 4], 4: [3, 0], 5: [4, 2],
    7: [3, 3], 8: [1, 0], 10: [0, 2], 11: [1, 3], 12: [2, 0],
    13: [3, 1], 14: [1, 1],
  };
  const trail = {
    1: [1, 1], 2: [3, 1], 3: [2, 0], 4: [1, 3], 5: [0, 2],
    7: [1, 0], 8: [3, 3], 10: [4, 2], 11: [3, 0], 12: [2, 4],
    13: [1, 4], 14: [3, 4],
  };
  const quadrants = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
  const mask = (test, x, y) =>
    quadrants.reduce((value, [dx, dy], bit) =>
      value | (test(x + dx, y + dy) ? 1 << bit : 0), 0);

  const half = tile / 2;
  const fineSize = size * 2;
  const fineBridge = (x, y) => bridgeAt(x >> 1, y >> 1);
  const fineWater = (x, y) => {
    const tx = x >> 1;
    const ty = y >> 1;
    const current = water(tx, ty);
    if (bridgeAt(tx, ty) || stoneAt(tx, ty)) return false;
    // Arredonda somente os cantos em meia célula, sem alterar a grade jogável.
    const dx = x % 2 ? 1 : -1;
    const dy = y % 2 ? 1 : -1;
    if (water(tx + dx, ty) !== current && water(tx, ty + dy) !== current)
      return !current;
    return current;
  };
  for (let y = 0; y < fineSize; y++) {
    for (let x = 0; x < fineSize; x++) {
      const wet = fineWater(x, y);
      if (wet === water(x >> 1, y >> 1)) continue;
      const variant = hash(x >> 1, y >> 1) % 3;
      draw(ground, wet ? 'water' : 'floors', 16 + variant * tile,
        wet ? 176 : 160, tile, tile, x * half, y * half, half, half);
    }
  }

  const quarter = half / 2;
  for (let y = 1; y < fineSize; y++) {
    for (let x = 1; x < fineSize; x++) {
      const landMask = 15 ^ mask(fineWater, x, y);
      if (landMask === 0 || landMask === 15) continue;
      const left = x * half - quarter;
      const top = y * half - quarter;
      ground.save();
      ground.beginPath();
      for (const [dx, dy] of quadrants)
        if (!fineBridge(x + dx, y + dy))
          ground.rect(x * half + dx * quarter, y * half + dy * quarter, quarter, quarter);
      ground.clip();
      if (landMask === 6 || landMask === 9) {
        // Num encontro em diagonal, cada metade recebe a sua própria curva.
        const [west, east] = landMask === 6 ? [4, 2] : [1, 8];
        for (const [part, offset] of [[west, 0], [east, half]]) {
          const [column, row] = shore[part];
          draw(ground, 'water', column * tile + offset, row * tile,
            half, tile, left + offset / 2, top, quarter, half);
        }
      } else {
        const [column, row] = shore[landMask];
        draw(ground, 'water', column * tile, row * tile, tile, tile, left, top, half, half);
      }
      ground.restore();
    }
  }

  for (let y = 1; y < size; y++) {
    for (let x = 1; x < size; x++) {
      const left = x * tile - half;
      const top = y * tile - half;
      const dirtMask = mask(dirt, x, y);
      if (dirtMask === 0) continue;
      if (dirtMask === 15) {
        draw(ground, 'floors', 176 + (hash(x, y) % 3) * tile, 160, tile, tile, left, top);
      } else {
        ground.save();
        ground.beginPath();
        for (const [dx, dy] of quadrants)
          if (!water(x + dx, y + dy) && !bridgeAt(x + dx, y + dy) && !stoneAt(x + dx, y + dy))
            ground.rect(x * tile + dx * half, y * tile + dy * half, half, half);
        ground.clip();
        const parts = dirtMask === 6 ? [2, 4] : dirtMask === 9 ? [1, 8] : [dirtMask];
        for (const part of parts) {
          const [column, row] = trail[part];
          draw(ground, 'floors', 160 + column * tile, row * tile + (hash(x, y) % 2) * 80, tile, tile, left, top);
        }
        ground.restore();
      }
    }
  }
};
