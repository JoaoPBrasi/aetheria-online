window.paintQuarryStudy = ({
  plan,
  quarry,
  ground,
  tile,
  draw,
  place,
  frame,
}) => {
  const area = plan.quarryStudy;
  const layers = Object.fromEntries(
    quarry.layers.map((layer) => [layer.name.split('/').at(-1), layer.data]),
  );
  const tileAt = (name, x, y) => layers[name][y * quarry.width + x];
  const position = (x, y) => ({
    tx: x - area.sourceX + area.x,
    ty: y - area.sourceY + area.y,
  });
  const usable = (x, y) => {
    const { tx, ty } = position(x, y);
    return plan.tiles[ty]?.[tx] !== 3;
  };
  const tiles = (name, excludeWater = true) => {
    const result = [];
    for (let y = area.sourceY; y < area.sourceY + area.h; y++) {
      for (let x = area.sourceX; x < area.sourceX + area.w; x++) {
        const raw = tileAt(name, x, y);
        if (raw && (!excludeWater || usable(x, y))) result.push({ x, y, raw });
      }
    }
    return result;
  };
  const paint = (ctx, raw, x, y) => {
    const gid = raw & 0x0fffffff;
    const set = quarry.tilesets.findLast((entry) => entry.firstgid <= gid);
    const index = gid - set.firstgid;
    ctx.save();
    ctx.translate(x + tile / 2, y + tile / 2);
    ctx.scale(raw & 0x80000000 ? -1 : 1, raw & 0x40000000 ? -1 : 1);
    if (raw & 0x20000000) ctx.transform(0, 1, 1, 0, 0, 0);
    draw(
      ctx,
      `quarry:${set.image}`,
      (index % set.columns) * tile,
      Math.floor(index / set.columns) * tile,
      tile,
      tile,
      -tile / 2,
      -tile / 2,
    );
    ctx.restore();
  };
  for (let y = 0; y < area.h; y++) {
    for (let x = 0; x < area.w; x++) {
      const wall = Boolean(
        tileAt('mina', area.sourceX + x, area.sourceY + y) ||
        tileAt('mount', area.sourceX + x, area.sourceY + y),
      );
      if (wall !== (plan.quarryCliff[y]?.[x] === '#'))
        throw new Error(`A arte e a colisão da mina divergem em ${x},${y}.`);
    }
  }

  const nodeCanvases = new Map(
    plan.quarryNodes.map((node) => {
      const canvas = document.createElement('canvas');
      canvas.width = node.w * tile;
      canvas.height = node.h * tile;
      return [node.id, canvas];
    }),
  );
  for (const name of [
    'ground_mina',
    'borda',
    'mina',
    'mount',
    'rocks',
    'minerios',
    'deco',
    'deco2',
  ]) {
    for (const { x, y, raw } of tiles(name)) {
      if (name === 'rocks' || name === 'minerios') {
        const node = plan.quarryNodes.find(
          (n) => x >= n.x && x < n.x + n.w && y >= n.y && y < n.y + n.h,
        );
        if (node) {
          const ctx = nodeCanvases.get(node.id).getContext('2d');
          paint(ctx, raw, (x - node.x) * tile, (y - node.y) * tile);
          continue;
        }
      }
      const { tx, ty } = position(x, y);
      paint(ground, raw, tx * tile, ty * tile);
    }
  }

  // Grupos de tiles conectados da vegetação mantêm a ordenação pelos pés.
  const key = (x, y) => `${x}:${y}`;
  const trees = new Map(tiles('arvores 1', false).map((t) => [key(t.x, t.y), t]));
  while (trees.size) {
    const first = trees.values().next().value;
    const group = [first];
    trees.delete(key(first.x, first.y));
    for (const { x, y } of group) {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const k = key(x + dx, y + dy);
        if (trees.has(k)) {
          group.push(trees.get(k));
          trees.delete(k);
        }
      }
    }
    const left = Math.min(...group.map((t) => t.x));
    const top = Math.min(...group.map((t) => t.y));
    const bottom = Math.max(...group.map((t) => t.y));
    if (!group.some((t) => t.y === bottom && usable(t.x, t.y))) continue;
    const canvas = document.createElement('canvas');
    canvas.width = (Math.max(...group.map((t) => t.x)) - left + 1) * tile;
    canvas.height = (bottom - top + 1) * tile;
    const ctx = canvas.getContext('2d');
    for (const { x, y, raw } of group)
      paint(ctx, raw, (x - left) * tile, (y - top) * tile);
    const { tx, ty } = position(left, top);
    const id = `tree:quarry:${left}:${top}`;
    place(id, id, canvas, tx * tile, ty * tile, ty * tile + canvas.height);
  }

  for (const [id, canvas] of nodeCanvases) frame(`mine:${id}`, canvas, true);
};
