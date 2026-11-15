window.buildRogueAtlas = async function (sources, moves) {
  const size = 64;
  const directions = ['down', 'right', 'up', 'left'];
  const cols = 16;
  const total = moves.reduce((sum, move) => sum + move.frames.length * 4, 0);
  const atlas = document.createElement('canvas');
  atlas.width = cols * size;
  atlas.height = Math.ceil(total / cols) * size;
  const output = atlas.getContext('2d');
  const images = {};
  for (const [name, url] of Object.entries(sources)) {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.height !== size || image.width % size)
      throw new Error('Folha-fonte inválida: ' + name);
    images[name] = image;
  }
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = frameCanvas.height = size;
  const ctx = frameCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  output.imageSmoothingEnabled = false;
  const outline = '#211e27';
  const hood = '#243a32';
  const hoodLight = '#42604b';
  const hoodEdge = '#52847a';
  const leather = ['#38313a', '#5b5054', '#746263'];
  const pants = ['#363530', '#53503a', '#6e6647'];
  const skin = ['#996345', '#ce9161', '#f3c492'];
  const sash = ['#652c46', '#943e58'];
  const rect = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const polygon = (color, points) => {
    ctx.fillStyle = color;
    const min = Math.floor(Math.min(...points.map((p) => p[1])));
    const max = Math.ceil(Math.max(...points.map((p) => p[1])));
    for (let y = min; y < max; y++) {
      const crosses = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if (y1 <= y + 0.5 === y2 <= y + 0.5) continue;
        crosses.push(x1 + ((y + 0.5 - y1) * (x2 - x1)) / (y2 - y1));
      }
      crosses.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crosses.length; i += 2) {
        const left = Math.ceil(crosses[i] - 0.5);
        const right = Math.ceil(crosses[i + 1] - 0.5);
        ctx.fillRect(left, y, right - left, 1);
      }
    }
  };
  function readPose(image, frame) {
    if (frame >= image.width / size) throw new Error('Quadro fora da folha');
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(image, frame * size, 0, size, size, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size).data;
  }
  const tone = (data, x, y) => {
    const i = (y * size + x) * 4;
    if (!data[i + 3]) return -1;
    if (data[i] === 162) return 0;
    if (data[i] === 217) return 1;
    if (data[i] === 250) return 2;
    return -1;
  };
  function headOf(data) {
    for (let y = 11; y < 51; y++) {
      let run = 0;
      for (let x = 15; x < 51; x++) {
        run = tone(data, x, y) >= 0 ? run + 1 : 0;
        if (run === 6) return { cx: x - 2, top: y - 1 };
      }
    }
  }
  function hoodFor(head, direction) {
    const x = head.cx;
    const y = head.top;
    polygon(outline, [
      [x - 8, y + 12],
      [x - 8, y + 2],
      [x - 6, y - 1],
      [x - 3, y - 3],
      [x + 3, y - 3],
      [x + 7, y],
      [x + 8, y + 4],
      [x + 8, y + 12],
      [x + 5, y + 14],
      [x - 5, y + 14],
    ]);
    polygon(hood, [
      [x - 7, y + 10],
      [x - 7, y + 2],
      [x - 5, y],
      [x - 2, y - 2],
      [x + 3, y - 2],
      [x + 6, y + 1],
      [x + 7, y + 6],
      [x + 7, y + 11],
      [x + 4, y + 13],
      [x - 4, y + 13],
    ]);
    polygon(hoodLight, [
      [x - 6, y + 2],
      [x - 4, y],
      [x - 2, y - 1],
      [x + 3, y - 1],
      [x + 5, y + 1],
      [x + 6, y + 3],
      [x - 6, y + 4],
    ]);
    if (direction === 'up') {
      polygon(hoodEdge, [
        [x - 6, y + 9],
        [x - 3, y + 11],
        [x + 3, y + 11],
        [x + 6, y + 9],
        [x + 5, y + 12],
        [x + 3, y + 13],
        [x - 3, y + 13],
        [x - 5, y + 12],
      ]);
    } else if (direction === 'side') {
      polygon(outline, [
        [x + 1, y + 7],
        [x + 5, y + 4],
        [x + 8, y + 5],
        [x + 8, y + 11],
        [x + 5, y + 13],
        [x + 2, y + 12],
      ]);
      polygon(skin[1], [
        [x + 3, y + 8],
        [x + 6, y + 6],
        [x + 7, y + 7],
        [x + 7, y + 11],
        [x + 5, y + 12],
        [x + 3, y + 11],
      ]);
      rect(hoodEdge, x + 2, y + 6, 3, 1);
      rect(hoodEdge, x + 5, y + 4, 2, 1);
      rect(skin[2], x + 6, y + 9, 1, 2);
      rect(outline, x + 6, y + 8, 1, 1);
      rect('#38313a', x + 3, y + 10, 5, 3);
    } else {
      polygon(outline, [
        [x - 6, y + 8],
        [x - 3, y + 4],
        [x + 3, y + 4],
        [x + 6, y + 8],
        [x + 5, y + 12],
        [x + 2, y + 13],
        [x - 3, y + 13],
        [x - 5, y + 11],
      ]);
      polygon(skin[1], [
        [x - 4, y + 8],
        [x - 2, y + 6],
        [x + 3, y + 6],
        [x + 5, y + 8],
        [x + 4, y + 11],
        [x + 2, y + 12],
        [x - 2, y + 12],
        [x - 4, y + 10],
      ]);
      rect(hoodEdge, x - 4, y + 5, 2, 1);
      rect(hoodEdge, x - 2, y + 4, 5, 1);
      rect(hoodEdge, x + 3, y + 5, 2, 1);
      rect(skin[2], x - 1, y + 9, 3, 1);
      rect(outline, x - 3, y + 8, 2, 1);
      rect(outline, x + 2, y + 8, 2, 1);
      rect('#38313a', x - 4, y + 10, 9, 3);
    }
  }
  const holds = {
    slash: {
      down: [
        [26, 18, 0],
        [27, 17, 0],
        [28, 16, 0],
        [31, 40, 162],
        [33, 44, 172],
        [33, 44, 180],
        [24, 32, 195],
        [25, 23, -15],
      ],
      side: [
        [16, 29, -22],
        [15, 28, -25],
        [15, 27, -27],
        [47, 35, 97],
        [46, 36, 100],
        [44, 37, 97],
        [41, 40, 119],
        [37, 40, 117],
      ],
      up: [
        [33, 42, 165],
        [33, 42, 170],
        [33, 42, 175],
        [31, 35, 63],
        [30, 23, -11],
        [34, 27, -16],
        [37, 32, 13],
        [38, 34, 13],
      ],
    },
    pierce: {
      down: [
        [22, 31, 160],
        [22, 30, 170],
        [22, 29, 173],
        [29, 42, 180],
        [28, 40, 180],
        [27, 37, 188],
        [23, 35, 192],
        [22, 32, 185],
      ],
      side: [
        [34, 34, 104],
        [34, 34, 99],
        [33, 34, 96],
        [47, 39, 90],
        [44, 38, 90],
        [39, 38, 95],
        [36, 37, 112],
        [33, 37, 120],
      ],
      up: [
        [36, 36, 15],
        [35, 37, 10],
        [35, 38, 4],
        [32, 24, 0],
        [32, 25, 0],
        [32, 26, 4],
        [35, 30, 12],
        [37, 35, 16],
      ],
    },
    idle: {
      down: [
        [26, 40, -141],
        [26, 40, -141],
        [26, 41, -141],
        [26, 40, -141],
      ],
      side: [
        [27, 40, -153],
        [27, 40, -153],
        [27, 41, -153],
        [27, 40, -153],
      ],
      up: [
        [38, 40, 133],
        [38, 40, 133],
        [38, 41, 133],
        [38, 40, 133],
      ],
    },
    walk: {
      down: [
        [27, 39, -145],
        [26, 40, -140],
        [26, 39, -134],
        [27, 40, -140],
        [26, 40, -145],
        [26, 39, -142],
      ],
      side: [
        [27, 40, -146],
        [29, 40, -150],
        [30, 38, -156],
        [29, 40, -160],
        [27, 40, -155],
        [26, 39, -149],
      ],
      up: [
        [38, 41, 133],
        [37, 40, 136],
        [38, 39, 140],
        [37, 38, 133],
        [38, 40, 129],
        [38, 40, 130],
      ],
    },
    hit: {
      down: [
        [26, 40, -141],
        [31, 35, -125],
        [28, 34, -127],
        [27, 37, -141],
      ],
      side: [
        [27, 40, -153],
        [22, 39, -140],
        [23, 39, -145],
        [27, 40, -153],
      ],
      up: [
        [38, 40, 133],
        [39, 36, 116],
        [39, 37, 120],
        [38, 38, 130],
      ],
    },
  };
  function dagger(x, y, angle) {
    const rad = (angle * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const blade = (color, points) =>
      polygon(
        color,
        points.map(([dx, dy]) => [
          x + dx * c - dy * s + 0.5,
          y + dx * s + dy * c + 0.5,
        ]),
      );
    blade(outline, [
      [-2, 3],
      [-2, -8],
      [1, -12],
      [2, -7],
      [2, 3],
    ]);
    blade('#718a91', [
      [-1, -3],
      [-1, -8],
      [1, -11],
      [1, -3],
    ]);
    blade('#d3eaeb', [
      [0, -4],
      [0, -8],
      [1, -10],
      [1, -4],
    ]);
    blade('#af7d53', [
      [-3, -3],
      [3, -3],
      [3, -1],
      [-3, -1],
    ]);
    blade('#66483e', [
      [-1, -1],
      [1, -1],
      [1, 3],
      [-1, 3],
    ]);
  }
  function dress(data, direction, source, frame) {
    const head = headOf(data);
    ctx.clearRect(0, 0, size, size);
    if (!head || (source === 'death' && frame >= 4)) {
      // A capota caída usa o contorno já animado no quadro de morte.
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          if (data[i + 3]) {
            const shade = tone(data, x, y);
            rect(
              shade >= 0 ? [hood, hoodLight, hoodEdge][shade] : outline,
              x,
              y,
              1,
              1,
            );
          }
        }
      return;
    }
    const { cx, top } = head;
    const waist = Math.min(top + 19, 41);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (!data[i + 3]) continue;
        const shade = tone(data, x, y);
        if (shade < 0) {
          if (data[i] < 18 && data[i + 1] < 18 && data[i + 2] < 18)
            rect(outline, x, y, 1, 1);
          continue;
        }
        const core = Math.abs(x - cx) <= 4;
        const color =
          y < top + 12
            ? skin[shade]
            : y >= 45
              ? leather[0]
              : y > waist + 1 && core
                ? pants[shade]
                : y >= waist && core
                  ? sash[shade === 0 ? 0 : 1]
                  : core
                    ? leather[shade]
                    : y >= waist - 2
                      ? leather[shade]
                      : hoodLight;
        rect(color, x, y, 1, 1);
      }
    hoodFor(head, direction);
    // Bolsas e fivela mantêm a silhueta na grade original.
    rect('#af7d53', cx - 1, waist, 2, 2);
    rect('#513b30', cx - 6, waist, 3, 4);
    rect('#513b30', cx + 4, waist, 3, 4);
    rect('#af7d53', cx - 5, waist + 1, 1, 1);
    rect('#af7d53', cx + 5, waist + 1, 1, 1);
  }
  function effects(move, n, direction, grip) {
    const side = direction === 'side';
    const faceX = side ? 1 : 0;
    const faceY = side ? 0 : direction === 'up' ? -1 : 1;
    if (move.id.startsWith('attack') || move.id === 'shadow_strike' || move.id === 'backstab') {
      if (n === 2 || n === 3) for (let j = -7; j <= 7; j++) {
        const x = Math.round(32 + faceX * (12 + n) + faceY * j);
        const y = Math.round(35 + faceY * (12 + n) + faceX * j);
        rect(j % 3 ? '#718a91' : '#d3eaeb', x, y, 2, 1);
        if (move.id === 'shadow_strike') rect('#38313a', x - faceX * 4, y - faceY * 4, 2, 2);
      }
    }
    if (move.id === 'shadow_step' || move.id.startsWith('stealth')) {
      for (let j = 0; j < 6; j++) rect(j % 2 ? '#38313a' : '#652c46', 21 + (j * 7 + n * 3) % 24, 42 - (j * 3 + n) % 19, 1, 2);
    }
    if (move.id === 'poisoned_blades' && n >= 2) {
      for (let j = 0; j < 6; j++) rect(j % 2 ? '#91c95c' : '#42604b', 22 + j * 4, 36 - (n + j) % 8, 1, 2);
    }
    if ((move.id === 'heal' || move.id === 'potion') && n >= 2) {
      rect('#91c95c', 32, 21 - n, 2, 6); rect('#91c95c', 30, 23 - n, 6, 2);
    }
    if (move.id === 'stunned') {
      rect('#cfb271', 26 + n * 3, 13, 2, 2); rect('#cfb271', 38 - n * 3, 16, 2, 2);
    }
    if (
      (move.id === 'quick_slash' || move.id === 'attack') &&
      (n === 2 || n === 3)
    ) {
      const [x, y] = grip;
      polygon('#8cc4bc', [
        [x - 9 * faceX - 6 * faceY, y - 9 * faceY - 5 * faceX],
        [x + 5 * faceX + 9 * faceY, y + 5 * faceY + 4 * faceX],
        [x + 10 * faceX + 4 * faceY, y + 10 * faceY - 4 * faceX],
        [x + 2 * faceX - 5 * faceY, y + 2 * faceY - 7 * faceX],
      ]);
    }
    if (move.id === 'precise_thrust' && (n === 3 || n === 4)) {
      const [x, y] = grip;
      for (let j = 5; j < 13; j += 3)
        rect(
          j === 8 ? '#f7e6ac' : '#93c6c9',
          x + faceX * j + faceY * 2,
          y + faceY * j + faceX * 3,
          2,
          1,
        );
    }
    if (move.id === 'sidestep' && n > 0 && n < 5) {
      for (let j = 0; j < 4; j++)
        rect(
          j % 2 ? '#72726d' : '#a5a18a',
          29 - faceX * (n + j * 3) + j * faceY,
          46 - faceY * (n + j * 3) - j * faceX,
          2,
          1,
        );
    }
    if (move.id === 'smoke_bomb' && n >= 3) {
      const age = n - 3;
      for (const [dx, dy] of [
        [-9, 0],
        [8, 0],
        [-13, -6],
        [13, -7],
        [-8, -13],
        [8, -13],
      ]) {
        const x = 32 + dx + (dx < 0 ? -age : age);
        const y = 46 + dy - age;
        polygon('#55576c', [
          [x - 4, y],
          [x - 2, y - 3],
          [x + 3, y - 3],
          [x + 5, y],
          [x + 3, y + 3],
          [x - 3, y + 3],
        ]);
        rect('#8f899e', x - 2, y - 2, 4, 2);
      }
    }
    if (move.id === 'respawn' && n < 5) {
      const d = n * 2;
      rect('#b0ceadc0', 22 - d, 46, 3, 1);
      rect('#b0ceadc0', 39 + d, 46, 3, 1);
      rect('#f1e5a8', 27, 40 - d, 1, 3);
      rect('#f1e5a8', 38, 33 + d, 1, 2);
    }
  }
  const frames = {};
  const animations = {};
  let index = 0;
  for (const move of moves)
    for (const facing of directions) {
      const direction =
        facing === 'left' || facing === 'right' ? 'side' : facing;
      const keys = [];
      for (const [n, frame] of move.frames.entries()) {
        const pose = readPose(images[move.source + '-' + direction], frame);
        dress(pose, direction, move.source, frame);
        const grip = holds[move.source]?.[direction][frame] ?? holds.walk[direction][frame % 6];
        if (move.weapon && grip) {
          const [x, y, angle] = grip;
          const pixel = ctx.getImageData(x, y, 1, 1).data;
          dagger(x, y, angle);
          if (pixel[3])
            rect(`rgb(${pixel[0]},${pixel[1]},${pixel[2]})`, x, y, 1, 1);
          // A segunda adaga acompanha a mão oposta; nas costas inverte a leitura.
          if (!(move.source === 'death' && frame >= 4)) {
            const secondX = direction === 'side' ? x + 5 : 64 - x;
            const secondY = direction === 'side' ? y - 3 : y;
            dagger(secondX, secondY, -angle);
            rect(leather[0], secondX - 1, secondY, 2, 2);
          }
        }
        effects(move, n, direction, grip);
        if (move.source === 'death' && frame >= 4 && direction === 'down') {
          const fallen = ctx.getImageData(0, 0, size, size);
          ctx.clearRect(0, 0, size, size);
          ctx.putImageData(fallen, 0, -Math.ceil((frame - 3) / 2));
        }
        const x = (index % cols) * size;
        const y = Math.floor(index / cols) * size;
        output.save();
        output.translate(x + (facing === 'left' ? size : 0), y);
        if (facing === 'left') output.scale(-1, 1);
        output.drawImage(frameCanvas, 0, 0);
        output.restore();
        const key = `rogue-${move.id}-${facing}-${n}`;
        frames[key] = {
          frame: { x, y, w: size, h: size },
          rotated: false,
          trimmed: false,
          spriteSourceSize: { x: 0, y: 0, w: size, h: size },
          sourceSize: { w: size, h: size },
          pivot: { x: 0.5, y: 0.75 },
        };
        keys.push(key);
        index++;
      }
      animations[`${move.id}-${facing}`] = {
        name: move.id, direction: facing, frameCount: keys.length,
        durationMs: Math.round(keys.length * 1000 / move.fps),
        loop: !!move.loop, dimensions: [64, 64], footPivot: [32, 48],
        source: 'rogue-atlas-v2.png',
        frames: keys,
        frameRate: move.fps,
        repeat: move.loop ? -1 : 0,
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
      },
    },
  };
};
