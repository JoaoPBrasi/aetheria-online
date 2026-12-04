export async function renderWarriorAnimationPack(sources) {
  const size = 96;
  const pivot = [48, 72];
  const columns = 16;
  const directions = ['south', 'east', 'north', 'west'];
  const views = {
    south: {
      forward: [0, 1],
      foot: 62,
      stride: 75,
      head: 30,
      torso: [19, 41],
      hip: 50,
      shoulders: [
        [21, 32],
        [39, 32],
      ],
      restingHands: [
        [16, 45],
        [43, 46],
      ],
      near: 0,
    },
    east: {
      forward: [1, 0],
      foot: 62,
      stride: 70,
      head: 30,
      torso: [18, 39],
      hip: 50,
      shoulders: [
        [31, 34],
        [33, 34],
      ],
      restingHands: [
        [30, 47],
        [33, 47],
      ],
      near: 0,
    },
    north: {
      forward: [0, -1],
      foot: 60,
      stride: 70,
      head: 30,
      torso: [20, 43],
      hip: 50,
      shoulders: [
        [41, 32],
        [20, 32],
      ],
      restingHands: [
        [44, 44],
        [17, 43],
      ],
      near: 1,
    },
    west: {
      forward: [-1, 0],
      foot: 62,
      stride: 71,
      head: 30,
      torso: [23, 47],
      hip: 50,
      shoulders: [
        [32, 34],
        [30, 34],
      ],
      restingHands: [
        [31, 47],
        [29, 47],
      ],
      near: 1,
    },
  };
  const canvas = (width, height) => {
    const image = document.createElement('canvas');
    image.width = width;
    image.height = height;
    const context = image.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    return context;
  };
  const image = async (data) => {
    const sprite = new Image();
    sprite.src = 'data:image/png;base64,' + data;
    await sprite.decode();
    return sprite;
  };
  const originals = Object.fromEntries(
    await Promise.all(
      directions.map(async (direction) => [
        direction,
        {
          idle: await image(sources[direction].idle),
          run: await Promise.all(sources[direction].run.map(image)),
        },
      ]),
    ),
  );

  // Mão principal (frente, lateral, altura, direção do item, elevação), mão
  // secundária (frente, lateral, altura), inclinação (frente, lateral, flexão).
  const guard = [
    [4, -9, 21, -38, 40],
    [3, 9, 20],
    [0, 0, 0],
  ];
  const firstEnd = [
    [16, 9, 20, 57, 8],
    [1, 8, 19],
    [3, 1, 2],
  ];
  const secondEnd = [
    [-7, -13, 41, -128, 36],
    [9, 8, 23],
    [-2, 0, 1],
  ];
  const thrustEnd = [
    [2, -9, 31, -45, 31],
    [5, 12, 24],
    [1, -2, 1],
  ];
  const attacks = [
    {
      id: 'attack1',
      name: 'Corte diagonal',
      duration: 236,
      contact: 106,
      advance: 10,
      keys: [
        [0, guard],
        [
          50,
          [
            [-9, -14, 35, -116, 40],
            [8, 9, 22],
            [-2, -1, 1],
          ],
        ],
        [
          106,
          [
            [22, -1, 26, -4, 10],
            [0, 10, 22],
            [4, 0, 2],
          ],
        ],
        [165, firstEnd],
        [236, firstEnd],
      ],
    },
    {
      id: 'attack2',
      name: 'Corte reverso',
      duration: 215,
      contact: 85,
      advance: 8,
      keys: [
        [0, firstEnd],
        [
          34,
          [
            [7, 15, 20, 105, 3],
            [0, 9, 22],
            [-2, 2, 2],
          ],
        ],
        [
          85,
          [
            [21, 0, 32, 2, 23],
            [1, 11, 20],
            [4, 1, 2],
          ],
        ],
        [162, secondEnd],
        [215, secondEnd],
      ],
    },
    {
      id: 'attack3',
      name: 'Estocada',
      duration: 225,
      contact: 108,
      advance: 13,
      keys: [
        [0, secondEnd],
        [
          54,
          [
            [0, -8, 30, -7, 13],
            [7, 7, 24],
            [-3, 0, 2],
          ],
        ],
        [
          108,
          [
            [25, -1, 30, 0, 4],
            [-3, 11, 20],
            [6, -1, 3],
          ],
        ],
        [181, thrustEnd],
        [225, thrustEnd],
      ],
    },
    {
      id: 'attack4',
      name: 'Golpe pesado',
      duration: 403,
      contact: 202,
      advance: 17,
      keys: [
        [0, thrustEnd],
        [
          95,
          [
            [-9, -8, 49, -128, 44],
            [11, 7, 38],
            [-2, 0, 0],
          ],
        ],
        [
          148,
          [
            [-4, -9, 48, -110, 46],
            [11, 7, 37],
            [0, -1, 0],
          ],
        ],
        [
          202,
          [
            [23, 1, 24, 2, -11],
            [15, 6, 26],
            [6, 0, 5],
          ],
        ],
        [
          277,
          [
            [17, 10, 18, 46, -10],
            [7, 11, 19],
            [4, 2, 5],
          ],
        ],
        [403, guard],
      ],
    },
  ];
  const parry = {
    id: 'parry',
    name: 'Aparo',
    duration: 330,
    contact: 95,
    advance: 0,
    keys: [
      [0, guard],
      [
        49,
        [
          [9, -6, 29, 30, 25],
          [14, 4, 29],
          [-2, 0, 3],
        ],
      ],
      [
        95,
        [
          [17, -4, 34, 53, 30],
          [24, 2, 33],
          [1, 1, 2],
        ],
      ],
      [
        161,
        [
          [10, -7, 30, 45, 24],
          [16, 7, 30],
          [-2, -1, 3],
        ],
      ],
      [330, guard],
    ],
  };
  const basics = [
    { id: 'idle', name: 'Repouso', duration: 680, count: 4, loop: true },
    { id: 'walk', name: 'Caminhada', duration: 880, count: 8, loop: true },
    { id: 'run', name: 'Corrida', duration: 570, count: 8, loop: true },
  ];
  const clips = [...basics, ...attacks, parry];
  for (const clip of clips) {
    if (clip.keys) {
      const samples = new Set(clip.keys.map(([time]) => time));
      for (let t = 34; t < clip.duration; t += 34) samples.add(t);
      clip.samples = [...samples].sort((a, b) => a - b);
    } else {
      clip.samples = Array.from({ length: clip.count }, (_, i) =>
        Math.round((i * clip.duration) / clip.count),
      );
    }
  }
  const frameTotal =
    clips.reduce((total, clip) => total + clip.samples.length, 0) *
    directions.length;
  const width = size * columns;
  const height = size * Math.ceil(frameTotal / columns);
  const layers = Object.fromEntries(
    ['corpo', 'espada', 'machado', 'escudo'].map((key) => [
      key,
      canvas(width, height),
    ]),
  );

  function projection(view, forward, side, lift) {
    const [dx, dy] = view.forward;
    return [
      Math.round(pivot[0] + forward * dx + side * dy),
      Math.round(pivot[1] + (forward * dy - side * dx) * 0.54 - lift),
    ];
  }

  function sample(keys, time) {
    const next = keys.findIndex(([at]) => at >= time);
    if (next <= 0) return keys[next === 0 ? 0 : keys.length - 1][1];
    if (keys[next][0] === time) return keys[next][1];
    const [start, from] = keys[next - 1];
    const [end, to] = keys[next];
    const progress = (time - start) / (end - start);
    const t = progress * progress * (3 - 2 * progress);
    return from.map((values, i) =>
      values.map((value, k) => value + (to[i][k] - value) * t),
    );
  }

  function bone(ctx, from, to, width, color) {
    const steps = Math.max(
      1,
      Math.abs(to[0] - from[0]),
      Math.abs(to[1] - from[1]),
    );
    ctx.fillStyle = color;
    for (let n = 0; n <= steps; n++) {
      const x = Math.round(from[0] + ((to[0] - from[0]) * n) / steps);
      const y = Math.round(from[1] + ((to[1] - from[1]) * n) / steps);
      ctx.fillRect(x - (width >> 1), y - (width >> 1), width, width);
    }
  }

  function arm(ctx, shoulder, wrist, side, armor) {
    const elbow = [
      Math.round((shoulder[0] + wrist[0]) / 2 + side * 2),
      Math.round((shoulder[1] + wrist[1]) / 2 + 3),
    ];
    bone(ctx, shoulder, elbow, 7, '#221821');
    bone(ctx, shoulder, elbow, 5, '#282c49');
    bone(ctx, shoulder, [elbow[0], elbow[1] - 1], 3, '#3d5173');
    bone(ctx, elbow, wrist, 6, '#24191a');
    bone(ctx, elbow, wrist, 4, '#684034');
    ctx.fillStyle = '#9a632d';
    ctx.fillRect(elbow[0] - 2, elbow[1] - 1, 4, 2);
    if (armor) {
      ctx.fillStyle = '#24202a';
      ctx.fillRect(shoulder[0] - 4, shoulder[1] - 3, 9, 8);
      ctx.fillStyle = '#666e80';
      ctx.fillRect(shoulder[0] - 3, shoulder[1] - 2, 7, 6);
      ctx.fillStyle = '#a6a8b3';
      ctx.fillRect(shoulder[0] - 2, shoulder[1] - 2, 4, 2);
    }
    ctx.fillStyle = '#291b21';
    ctx.fillRect(wrist[0] - 3, wrist[1] - 2, 6, 5);
    ctx.fillStyle = '#edac7e';
    ctx.fillRect(wrist[0] - 2, wrist[1] - 1, 4, 3);
    ctx.fillStyle = '#ffca9f';
    ctx.fillRect(wrist[0], wrist[1] - 1, 2, 2);
  }

  function combatBody(ctx, original, view, pose) {
    const [main, off, lean] = pose;
    const [bodyX, bodyY] = projection(view, lean[0], lean[1], -lean[2]);
    const originX = pivot[0] - 32;
    const originY = pivot[1] - view.foot;
    const ox = originX + bodyX - pivot[0];
    const oy = originY + bodyY - pivot[1];
    const w = view.torso[1] - view.torso[0];
    const mainHand = projection(view, ...main.slice(0, 3));
    const fromBack = view.forward[1] < 0;
    const offHand = projection(
      view,
      off[0],
      off[1] + (fromBack ? 6 : 0),
      off[2],
    );
    const hands = [mainHand, offHand];
    const drawArm = (i) => {
      const [sx, sy] = view.shoulders[i];
      arm(ctx, [ox + sx, oy + sy], hands[i], i === 0 ? -1 : 1, i === 1);
    };
    // As botas ficam plantadas enquanto quadril e tronco giram sobre o apoio.
    const rows = 64 - view.hip;
    ctx.drawImage(
      original,
      0,
      view.hip,
      64,
      rows,
      originX,
      originY + view.hip,
      64,
      rows,
    );
    drawArm(1 - view.near);
    const torsoStart = view.head - 4;
    const torsoHeight = view.hip - torsoStart + 2;
    ctx.drawImage(
      original,
      view.torso[0],
      torsoStart,
      w,
      torsoHeight,
      ox + view.torso[0],
      oy + torsoStart,
      w,
      torsoHeight,
    );
    if (fromBack) drawArm(view.near);
    ctx.drawImage(original, 0, 0, 64, view.head, ox, oy, 64, view.head);
    if (!fromBack) drawArm(view.near);
    return {
      main: {
        at: mainHand,
        angle: main[3],
        pitch: main[4],
        behind: view.near !== 0,
      },
      off: { at: offHand, behind: fromBack || view.near !== 1 },
      head: [ox + 32, oy + 17],
      chest: [ox + 32, oy + 37],
      shoulders: view.shoulders.map(([x, y]) => [ox + x, oy + y]),
    };
  }

  function basicBody(ctx, sprites, view, clip, index) {
    const idle = clip.id === 'idle';
    const breathing = [0, 0, 1, 0][index] ?? 0;
    const sprite = idle ? sprites.idle : sprites.run[index];
    const x = pivot[0] - Math.floor(sprite.width / 2);
    const foot = idle ? view.foot + breathing : view.stride;
    const y = pivot[1] - foot;
    ctx.drawImage(sprite, x, y);
    const motion = idle ? 0 : Math.sin((index * Math.PI) / 4) * 4;
    const hands = idle
      ? view.restingHands.map(([sx, sy]) => [x + sx, y + sy])
      : [
          projection(view, 4 + motion, -9, 19 + Math.abs(motion)),
          projection(view, 4 - motion, 9, 19 + Math.abs(motion)),
        ];
    return {
      main: {
        at: hands[0],
        angle: -58,
        pitch: 13,
        behind: view.near !== 0,
      },
      off: {
        at: hands[1],
        behind: view.forward[1] < 0 || view.near !== 1,
      },
      head: [pivot[0], pivot[1] - 45],
      chest: [pivot[0], pivot[1] - 27],
      shoulders: view.shoulders.map(([sx, sy]) => [
        pivot[0] + sx - 32,
        y + sy + (idle ? 0 : foot - view.foot),
      ]),
    };
  }

  function weaponTip(view, grip, length) {
    const heading = (grip.angle * Math.PI) / 180;
    const pitch = (grip.pitch * Math.PI) / 180;
    const a = projection(
      view,
      length * Math.cos(heading) * Math.cos(pitch),
      length * Math.sin(heading) * Math.cos(pitch),
      length * Math.sin(pitch),
    );
    const [x, y] = grip.at;
    const dx = a[0] - pivot[0];
    const dy = a[1] - pivot[1];
    const margin = 6;
    const fit = Math.min(
      1,
      dx < 0 ? (x - margin) / -dx : (size - 1 - margin - x) / dx,
      dy < 0 ? (y - margin) / -dy : (size - 1 - margin - y) / dy,
    );
    return [Math.round(x + dx * fit), Math.round(y + dy * fit)];
  }

  function drawEquipment(ctx, key, view, hand) {
    const anchor = key === 'escudo' ? hand.off : hand.main;
    const [x, y] = anchor.at;
    if (key === 'escudo') {
      const w = view.forward[0] ? 10 : 14;
      ctx.fillStyle = '#26202a';
      ctx.fillRect(x - w / 2, y - 8, w, 14);
      ctx.fillRect(x - 3, y + 6, 6, 3);
      ctx.fillStyle = '#b28a54';
      ctx.fillRect(x - w / 2 + 1, y - 7, w - 2, 12);
      ctx.fillStyle = '#445d78';
      ctx.fillRect(x - w / 2 + 2, y - 6, w - 4, 10);
      ctx.fillStyle = '#d0b781';
      ctx.fillRect(x - 1, y - 3, 3, 4);
      return;
    }
    const axe = key === 'machado';
    const tip = weaponTip(view, anchor, axe ? 17 : 20);
    bone(ctx, [x, y], tip, axe ? 3 : 4, '#27252d');
    bone(ctx, [x, y], tip, 2, axe ? '#ac783f' : '#cbd5df');
    if (axe) {
      ctx.fillStyle = '#454f5e';
      ctx.fillRect(tip[0] - 4, tip[1] - 5, 9, 8);
      ctx.fillStyle = '#b5c5d1';
      ctx.fillRect(tip[0] - 3, tip[1] - 5, 3, 8);
    }
    ctx.fillStyle = '#bc9454';
    ctx.fillRect(x - 2, y - 2, 5, 3);
  }

  const manifest = {
    version: 1,
    frameSize: { width: size, height: size },
    pivot: { x: pivot[0], y: pivot[1], originX: 0.5, originY: 0.75 },
    directions,
    layers: Object.keys(layers),
    equipment: { main: ['espada', 'machado'], off: ['escudo'] },
    combo: attacks.map(({ id }) => id),
    frames: [],
    clips: {},
  };

  for (const direction of directions) {
    const view = views[direction];
    const sprites = originals[direction];
    manifest.clips[direction] = {};
    for (const clip of clips) {
      const sequence = {
        name: clip.name,
        duration: clip.duration,
        loop: Boolean(clip.loop),
        contact: clip.contact ?? null,
        advance: clip.advance ?? 0,
        frames: [],
      };
      for (const [index, time] of clip.samples.entries()) {
        const id = manifest.frames.length;
        const x = (id % columns) * size;
        const y = Math.floor(id / columns) * size;
        const ctx = layers.corpo;
        ctx.save();
        ctx.translate(x, y);
        const pose = clip.keys ? sample(clip.keys, time) : undefined;
        const attachments = pose
          ? pose === guard
            ? basicBody(ctx, sprites, view, basics[0], 0)
            : combatBody(ctx, sprites.idle, view, pose)
          : basicBody(ctx, sprites, view, clip, index);
        ctx.restore();
        for (const key of ['espada', 'machado', 'escudo']) {
          const overlay = layers[key];
          overlay.save();
          overlay.translate(x, y);
          drawEquipment(overlay, key, view, attachments);
          overlay.restore();
        }
        manifest.frames.push({ x, y, at: time, attach: attachments });
        sequence.frames.push(id);
      }
      manifest.clips[direction][clip.id] = sequence;
    }
  }

  const preview = canvas(
    size * (clips.length + 1),
    size * directions.length + 22,
  );
  preview.fillStyle = '#302f36';
  preview.fillRect(0, 0, preview.canvas.width, preview.canvas.height);
  preview.fillStyle = '#efdbb6';
  preview.font = '12px system-ui';
  clips.forEach((clip, i) =>
    preview.fillText(clip.name, (i + 1) * size + 8, 16),
  );
  for (const [row, direction] of directions.entries()) {
    preview.fillText(
      { north: 'Norte', south: 'Sul', east: 'Leste', west: 'Oeste' }[direction],
      19,
      65 + row * size,
    );
    for (const [col, clip] of clips.entries()) {
      const ids = manifest.clips[direction][clip.id].frames;
      const id =
        clip.contact === undefined
          ? ids[0]
          : ids.find((frame) => manifest.frames[frame].at === clip.contact);
      const frame = manifest.frames[id];
      const dx = (col + 1) * size;
      const dy = row * size + 22;
      const order = ['espada', 'escudo'];
      for (const key of order.filter(
        (item) => frame.attach[item === 'escudo' ? 'off' : 'main'].behind,
      )) {
        preview.drawImage(
          layers[key].canvas,
          frame.x,
          frame.y,
          size,
          size,
          dx,
          dy,
          size,
          size,
        );
      }
      preview.drawImage(
        layers.corpo.canvas,
        frame.x,
        frame.y,
        size,
        size,
        dx,
        dy,
        size,
        size,
      );
      for (const key of order.filter(
        (item) => !frame.attach[item === 'escudo' ? 'off' : 'main'].behind,
      )) {
        preview.drawImage(
          layers[key].canvas,
          frame.x,
          frame.y,
          size,
          size,
          dx,
          dy,
          size,
          size,
        );
      }
    }
  }
  return {
    manifest,
    sheets: Object.fromEntries(
      Object.entries({ ...layers, contato: preview }).map(([key, context]) => [
        key,
        context.canvas.toDataURL(),
      ]),
    ),
  };
}
