window.buildModularSprites = async ({ sources, states, directions, wood }) => {
  const size = 64;
  const assets = [
    'base-masculina',
    'base-feminina',
    'cabelo-curto',
    'rabo-de-cavalo',
    'roupa-viajante',
    'armadura-couro',
    'espada',
    'machado',
    'cajado',
  ];
  const order = Object.keys(directions);
  const make = (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d', { willReadFrequently: true });
  };
  const sheets = Object.fromEntries(
    assets.map((name) => [name, make(8 * size, 12 * size)]),
  );
  const daggerRect = { x: 32, y: 16, width: 16, height: 32 };
  const daggerPivot = { x: 8, y: 24 };
  const woodSheet = new Image();
  woodSheet.src = wood;
  await woodSheet.decode();
  const dagger = make(daggerRect.width, daggerRect.height);
  dagger.drawImage(
    woodSheet,
    daggerRect.x,
    daggerRect.y,
    daggerRect.width,
    daggerRect.height,
    0,
    0,
    daggerRect.width,
    daggerRect.height,
  );
  const pixel = (ctx, x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };
  const index = (x, y) => (y * size + x) * 4;
  const opaque = (data, x, y) =>
    x >= 0 && y >= 0 && x < size && y < size && data[index(x, y) + 3] > 0;
  const skin = (data, x, y) => {
    const i = index(x, y);
    return (
      opaque(data, x, y) &&
      ((data[i] === 217 && data[i + 1] === 160) ||
        (data[i] === 162 && data[i + 1] === 101) ||
        (data[i] === 250 && data[i + 1] === 200))
    );
  };

  const hair = ['#3f2b23', '#69452c', '#925c35', '#ae7646'];
  const cuts = {
    Down: [
      '.0111110.',
      '012333210',
      '122222211',
      '122111221',
      '110...011',
      '0.......0',
    ],
    Side: [
      '.0111110.',
      '012333210',
      '122222211',
      '122222110',
      '.122211..',
      '.1211....',
      '.110.....',
      '..0......',
    ],
    Up: [
      '.0111110.',
      '012333210',
      '122222211',
      '122222221',
      '122222221',
      '122221221',
      '122211121',
      '112111211',
      '.0111110.',
    ],
  };
  const drawPattern = (ctx, pattern, palette, x, y) => {
    pattern.forEach((line, dy) =>
      Array.from(line).forEach((mark, dx) => {
        if (mark !== '.') pixel(ctx, x + dx, y + dy, palette[Number(mark)]);
      }),
    );
  };
  const grips = {
    idle: {
      Down: [
        [37, 37],
        [37, 38],
        [37, 38],
        [37, 37],
      ],
      Side: [
        [35, 37],
        [35, 38],
        [35, 38],
        [35, 37],
      ],
      Up: [
        [37, 37],
        [37, 38],
        [37, 38],
        [37, 37],
      ],
    },
    walk: {
      Down: [
        [37, 37],
        [37, 38],
        [37, 39],
        [37, 37],
        [37, 37],
        [37, 38],
      ],
      Side: [
        [36, 35],
        [34, 38],
        [32, 39],
        [35, 37],
        [36, 36],
        [35, 36],
      ],
      Up: [
        [37, 38],
        [37, 39],
        [37, 37],
        [37, 37],
        [37, 38],
        [37, 39],
      ],
    },
    attack: {
      Down: [
        [27, 17],
        [27, 16],
        [28, 15],
        [44, 30],
        [41, 31],
        [42, 32],
        [22, 35],
        [25, 26],
      ],
      Side: [
        [38, 35],
        [36, 36],
        [35, 36],
        [50, 36],
        [48, 35],
        [42, 38],
        [35, 37],
        [38, 37],
      ],
      Up: [
        [37, 28],
        [36, 33],
        [36, 34],
        [31, 24],
        [32, 29],
        [36, 30],
        [40, 33],
        [40, 36],
      ],
    },
  };
  const attacks = {
    Down: [-130, -95, -65, 0, 28, 62, 115, -110],
    Side: [155, 170, 185, -15, 0, 20, 45, 60],
    Up: [-70, -90, -105, -135, -170, -25, -10, 15],
  };

  function headAnchor(data) {
    for (let y = 16; y < 35; y++) {
      for (let x = 17; x < 53; x++) {
        if (
          Array.from({ length: 7 }, (_, dx) => skin(data, x + dx, y)).every(
            Boolean,
          )
        ) {
          return { x: x + 3, y: y - 1 };
        }
      }
    }
    throw new Error('Quadro sem âncora de cabelo');
  }

  function gripAnchor(data, hint, head) {
    const [hx, hy] = hint;
    let grip;
    let best = Infinity;
    for (let y = hy - 4; y <= hy + 4; y++) {
      for (let x = hx - 4; x <= hx + 4; x++) {
        if (!skin(data, x, y)) continue;
        // Evita a face quando o golpe passa perto da cabeça.
        const headPenalty =
          Math.abs(x - head.x) < 5 && y >= head.y && y < head.y + 12 ? 8 : 0;
        const score = (hx - x) ** 2 + (hy - y) ** 2 + headPenalty;
        if (score < best) {
          best = score;
          grip = { x, y };
        }
      }
    }
    if (!grip) throw new Error(`Empunhadura fora do corpo (${hx}, ${hy})`);
    return grip;
  }

  const weaponPaint = [
    '#342925',
    '#745038',
    '#aa7752',
    '#52646d',
    '#96a7ad',
    '#e2ddc1',
    '#4488a1',
    '#8dd3cf',
    '#b08948',
  ];
  const weapons = {
    espada: [
      '..0..',
      '.030.',
      '.035.',
      '.034.',
      '.034.',
      '.034.',
      '.034.',
      '.034.',
      '.034.',
      '.034.',
      '08880',
      '..1..',
      '..2..',
      '..1..',
      '.080.',
    ],
    machado: [
      '....00.',
      '...0340',
      '..03450',
      '.003450',
      '.20440.',
      '.2000..',
      '.21....',
      '.21....',
      '.21....',
      '.21....',
      '.21....',
      '.21....',
      '.10....',
    ],
    cajado: [
      '..06..',
      '.0670.',
      '067760',
      '.0670.',
      '..88..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..12..',
      '..10..',
      '..0...',
    ],
  };
  const weaponPivots = { espada: [2, 12], machado: [1, 10], cajado: [2, 11] };
  function drawWeapon(ctx, name, grip, angle) {
    const [px, py] = weaponPivots[name];
    const radians = ((angle + 90) * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    for (let y = -16; y <= 16; y++) {
      for (let x = -16; x <= 16; x++) {
        const u = Math.round(x * cos + y * sin) + px;
        const v = Math.round(-x * sin + y * cos) + py;
        const color = weapons[name][v]?.[u];
        // O dedo que toca o cabo permanece visível na composição.
        if (color && color !== '.' && (x || y))
          pixel(ctx, grip.x + x, grip.y + y, weaponPaint[Number(color)]);
      }
    }
  }

  function drawGarment(data, ctx, chest, leather) {
    const shirt = leather
      ? ['#5a3829', '#885537', '#b28153']
      : ['#274646', '#487067', '#6f8e74'];
    const pants = leather
      ? ['#283d40', '#3c5f60', '#537874']
      : ['#342f38', '#4e4b50', '#6c6561'];
    for (let y = chest.y; y < 48; y++) {
      for (let x = 0; x < size; x++) {
        if (!skin(data, x, y)) continue;
        const dy = y - chest.y;
        // As mãos e a cabeça continuam visíveis nas duas roupas.
        if (dy < 8 && Math.abs(x - chest.x) > (leather && dy < 2 ? 4 : 3))
          continue;
        if (dy < 8 && y <= chest.headBottom && Math.abs(x - chest.headX) < 6)
          continue;
        const color = data[index(x, y)];
        const tone = color === 162 ? 0 : color === 250 ? 2 : 1;
        let paint = shirt[tone];
        if (y >= 44) paint = tone === 0 ? '#392e29' : '#694d36';
        else if (dy >= 7) paint = pants[tone];
        else if (dy === 5) paint = x === chest.x ? '#c59a55' : '#654532';
        else if (leather && x === chest.x - 1 && dy < 5) paint = '#c39861';
        pixel(ctx, x, y, paint);
      }
    }
  }

  const preview = make(6 * size * 3, 2 * 150);
  preview.fillStyle = '#252e2c';
  preview.fillRect(0, 0, preview.canvas.width, preview.canvas.height);
  preview.imageSmoothingEnabled = false;
  const manifest = {
    frameWidth: size,
    frameHeight: size,
    origin: { x: 0.5, y: 0.75 },
    directions: order,
    layers: Object.fromEntries(assets.map((name) => [name, `${name}.png`])),
    frames: { total: 72, columns: 8, rows: 12 },
    equipment: {
      'adaga-madeira': {
        itemIds: ['wood_daggers', 'daggers'],
        crop: 'adaga-madeira-recorte.png',
        sourceRect: daggerRect,
        pivot: daggerPivot,
      },
    },
    animations: {},
    layerOrder: ['base', 'roupa', 'cabelo', 'arma'],
    combinations: [
      ['cabelo-curto', 'roupa-viajante', 'espada'],
      ['rabo-de-cavalo', 'armadura-couro', 'machado'],
      ['rabo-de-cavalo', 'roupa-viajante', 'cajado'],
    ],
  };
  for (const [actionIndex, [state, [, , count, fps, loop]]] of Object.entries(
    states,
  ).entries()) {
    for (const [directionIndex, [facing, direction]] of Object.entries(
      directions,
    ).entries()) {
      const source = new Image();
      source.src = sources[state][direction];
      await source.decode();
      if (source.width !== count * size || source.height !== size)
        throw new Error(`Dimensões inválidas: ${state}-${direction}`);
      const row = actionIndex * 4 + directionIndex;
      const mirror = facing === 'left';
      const animation = { row, count, fps, loop, grips: [] };
      manifest.animations[`${state}-${facing}`] = animation;
      for (let frame = 0; frame < count; frame++) {
        const body = make(size, size);
        body.drawImage(source, frame * size, 0, size, size, 0, 0, size, size);
        const bodyPixels = body.getImageData(0, 0, size, size);
        const data = bodyPixels.data;
        const head = headAnchor(data);
        const grip = gripAnchor(data, grips[state][direction][frame], head);
        const angle =
          state === 'attack'
            ? attacks[direction][frame]
            : direction === 'Side'
              ? -28 + (frame % 3) * 9
              : direction === 'Up'
                ? -78
                : 58;
        animation.grips.push({
          x: mirror ? size - 1 - grip.x : grip.x,
          y: grip.y,
          angle: (angle + 90) * (mirror ? -1 : 1),
        });
        const layers = Object.fromEntries(
          assets.map((name) => [name, make(size, size)]),
        );
        layers['base-masculina'].putImageData(bodyPixels, 0, 0);
        layers['base-feminina'].putImageData(bodyPixels, 0, 0);
        // Variante feminina discreta, preservando os pés, as mãos e o volume da cabeça.
        const typ = layers['base-feminina'];
        if (direction !== 'Up') {
          const cheek = head.x + (direction === 'Side' ? 5 : 3);
          const y = head.y + 9;
          if (skin(data, cheek, y)) pixel(typ, cheek, y, '#c58a66');
        }
        const waist = direction === 'Side' ? head.x - 2 : head.x;
        if (skin(data, waist, 39) && skin(data, waist + 1, 39)) {
          pixel(typ, waist, 39, '#c88a60');
        } else if (skin(data, head.x, head.y + 2)) {
          pixel(typ, head.x, head.y + 2, '#e0a671');
        }
        for (const name of ['cabelo-curto', 'rabo-de-cavalo']) {
          const ctx = layers[name];
          if (name === 'rabo-de-cavalo') {
            const x = head.x + { Down: 4, Side: -8, Up: -1 }[direction];
            const sway = state === 'idle' ? 0 : frame % 2;
            drawPattern(
              ctx,
              ['.00.', '0210', '1210', '1210', '120.', '10..'],
              hair,
              x - sway,
              head.y + 8,
            );
            pixel(ctx, x + 2 - sway, head.y + 9, '#638d86');
          }
          drawPattern(ctx, cuts[direction], hair, head.x - 4, head.y);
        }
        const bodyCenter =
          state === 'attack'
            ? Math.round((head.x + 32) / 2)
            : direction === 'Side'
              ? 30
              : 32;
        const chest = {
          x: bodyCenter,
          y: Math.min(head.y + 13, 38),
          headX: head.x,
          headBottom: head.y + 12,
        };
        drawGarment(data, layers['roupa-viajante'], chest, false);
        drawGarment(data, layers['armadura-couro'], chest, true);
        for (const name of Object.keys(weapons)) {
          drawWeapon(layers[name], name, grip, angle);
        }
        for (const [name, ctx] of Object.entries(layers)) {
          const pixels = ctx.getImageData(0, 0, size, size).data;
          let visible = 0;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] !== 0 && pixels[i] !== 255)
              throw new Error(`Pixel suavizado: ${name}`);
            visible += Number(pixels[i] === 255);
          }
          if (!visible)
            throw new Error(
              `Camada vazia: ${name}, ${state}, ${facing}, ${frame}`,
            );
          const sheet = sheets[name];
          sheet.save();
          sheet.translate((frame + Number(mirror)) * size, row * size);
          if (mirror) sheet.scale(-1, 1);
          sheet.drawImage(ctx.canvas, 0, 0);
          sheet.restore();
        }
        if (
          (state === 'idle' && frame === 0 && facing === 'down') ||
          (state === 'attack' && frame === 3 && facing === 'right')
        ) {
          const xOffset = state === 'idle' ? 0 : 3 * size * 3;
          manifest.combinations.forEach((pieces, column) => {
            for (const [gender, name] of assets.slice(0, 2).entries()) {
              for (const layer of [name, pieces[1], pieces[0], pieces[2]]) {
                preview.drawImage(
                  layers[layer].canvas,
                  xOffset + column * size * 3,
                  gender * 150 - 22,
                  size * 3,
                  size * 3,
                );
              }
            }
          });
        }
      }
    }
  }
  return {
    pngs: Object.fromEntries(
      [
        ...Object.entries(sheets),
        ['adaga-madeira-recorte', dagger],
        ['previa-combinacoes', preview],
      ].map(([name, ctx]) => [name, ctx.canvas.toDataURL('image/png')]),
    ),
    manifest,
  };
};
