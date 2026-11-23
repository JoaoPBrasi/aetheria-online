// O atlas contém somente pixels das três folhas originais do NPC Rogue.
// As ações sem folha própria reutilizam quadros nativos, sem redesenhar o corpo.
window.buildRogueAtlas = async function (sources, moves) {
  const size = 64,
    columns = 32;
  const directions = ['down', 'right', 'up', 'left'];
  const native = {
    idle: { width: 32, height: 32, count: 4, x: 16, y: 16 },
    run: { width: 64, height: 64, count: 6, x: 0, y: -16 },
    death: { width: 64, height: 32, count: 6, x: 0, y: 16 },
  };
  const images = {};
  for (const [key, layout] of Object.entries(native)) {
    const image = new Image();
    image.src = sources[`native-${key}`];
    await image.decode();
    if (
      image.width !== layout.width * layout.count ||
      image.height !== layout.height
    )
      throw Error(`Folha Rogue inválida: ${key}`);
    images[key] = image;
  }
  const total = moves.reduce((sum, move) => sum + move.frames.length * 4, 0);
  const atlas = document.createElement('canvas');
  atlas.width = columns * size;
  atlas.height = Math.ceil(total / columns) * size;
  const output = atlas.getContext('2d');
  output.imageSmoothingEnabled = false;
  const frames = {},
    animations = {};
  let index = 0;
  function sourceFor(move) {
    if (move.id === 'death' || move.id === 'respawn') return 'death';
    if (
      [
        'walk',
        'run',
        'stealth_walk',
        'shadow_step',
        'dodge',
        'carry_run',
        'carry_walk',
      ].includes(move.id)
    )
      return 'run';
    return 'idle';
  }
  for (const move of moves)
    for (const direction of directions) {
      const source = sourceFor(move),
        layout = native[source],
        keys = [],
        provenance = [],
        grips = [];
      for (let n = 0; n < move.frames.length; n++) {
        // Morte e retorno percorrem os seis quadros nativos, preservando a duração do contrato.
        let sourceFrame =
          source === 'death'
            ? Math.round((n * (layout.count - 1)) / (move.frames.length - 1))
            : n % layout.count;
        if (move.id === 'respawn') sourceFrame = layout.count - 1 - sourceFrame;
        const x = (index % columns) * size,
          y = Math.floor(index / columns) * size,
          mirror = direction === 'left';
        output.save();
        output.translate(x + (mirror ? size : 0), y);
        if (mirror) output.scale(-1, 1);
        output.drawImage(
          images[source],
          sourceFrame * layout.width,
          0,
          layout.width,
          layout.height,
          layout.x,
          layout.y,
          layout.width,
          layout.height,
        );
        output.restore();
        const key = `rogue-${move.id}-${direction}-${n}`;
        frames[key] = {
          frame: { x, y, w: size, h: size },
          rotated: false,
          trimmed: false,
          spriteSourceSize: { x: 0, y: 0, w: size, h: size },
          sourceSize: { w: size, h: size },
          pivot: { x: 0.5, y: 0.75 },
        };
        provenance.push({
          source,
          sourceFrame,
          mirror,
          sourceRect: {
            x: sourceFrame * layout.width,
            y: 0,
            w: layout.width,
            h: layout.height,
          },
          offset: { x: layout.x, y: layout.y },
        });
        const handX =
          source === 'run' ? [40, 37, 37, 39, 37, 37][sourceFrame] : 39;
        const handY =
          source === 'run'
            ? [37, 36, 37, 38, 36, 37][sourceFrame]
            : [37, 38, 38, 37][sourceFrame % 4];
        grips.push({
          x: mirror ? 64 - handX : handX,
          y: handY,
          angle: mirror ? -110 : 110,
          behind: false,
          visible: ![
            'death',
            'respawn',
            'collect',
            'watering',
            'fishing',
            'carry_idle',
            'carry_run',
            'carry_walk',
          ].includes(move.id),
        });
        keys.push(key);
        index++;
      }
      animations[`${move.id}-${direction}`] = {
        name: move.id,
        direction,
        frameCount: keys.length,
        durationMs: Math.round((keys.length * 1000) / move.fps),
        loop: !!move.loop,
        dimensions: [64, 64],
        footPivot: [32, 48],
        source: 'rogue-atlas-v2.png',
        frames: keys,
        frameRate: move.fps,
        repeat: move.loop ? -1 : 0,
        grips,
        provenance,
        nativeAction: source,
        adapted: !['idle', 'run', 'death'].includes(move.id),
        directionalFallback: direction === 'up' || direction === 'down',
        ...(move.contact === undefined ? {} : { contactFrame: move.contact }),
      };
    }
  return {
    url: atlas.toDataURL('image/png'),
    metadata: {
      frames,
      animations,
      meta: {
        image: 'rogue-atlas-v2.png',
        size: { w: atlas.width, h: atlas.height },
        scale: '1',
        artSource: 'original-npc-rogue',
        nativeLayouts: native,
        directionNote:
          'Arte lateral original; esquerda espelhada, frente e costas usam a vista original como fallback.',
      },
    },
  };
};
