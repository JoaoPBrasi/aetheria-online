// Peças de demonstração desenhadas na mesma grade de pixels do corpo.
export function drawHairDetail(ctx, head, style, tint, direction) {
  if (style === 'short' || style === 'none') return;
  const x = head.x + 2,
    y = head.y,
    w = head.width - 4;
  const rect = (a, b, c, d, color = tint) => {
    ctx.fillStyle = color;
    ctx.fillRect(a, b, c, d);
  };
  if (style === 'spiky')
    for (let i = 0; i < 4; i++) rect(x + 2 + i * 3, y - 4 + (i % 2), 2, 5);
  if (style === 'mohawk') {
    rect(x + Math.floor(w / 2) - 2, y - 6, 4, 7);
    rect(x + Math.floor(w / 2) - 1, y - 7, 2, 2);
  }
  if (style === 'bob') {
    rect(x - 2, y + 3, 3, 15);
    rect(x + w - 1, y + 3, 3, 15);
    if (direction === 'Up') rect(x, y + 7, w, 12);
  }
  if (style === 'long') {
    rect(x - 2, y + 3, 3, 24);
    rect(x + w - 1, y + 3, 3, 24);
    if (direction === 'Up') rect(x, y + 7, w, 21);
  }
  if (style === 'ponytail') {
    const px = direction === 'Side' ? x - 5 : x + Math.floor(w / 2);
    rect(px, y + 6, 4, 17);
    rect(px, y + 7, 4, 2, '#c9a96c');
  }
  if (style === 'braid') {
    const px = direction === 'Side' ? x - 3 : x + w - 1;
    for (let i = 0; i < 7; i++) rect(px + (i % 2), y + 8 + i * 3, 3, 3);
    rect(px, y + 29, 3, 2, '#d4ad66');
  }
  if (style === 'bun') {
    rect(x + Math.floor(w / 2) - 3, y - 5, 6, 6);
    rect(x + Math.floor(w / 2) - 2, y - 6, 4, 1);
  }
  if (style === 'curly') {
    for (let i = 0; i < 5; i++) {
      rect(x - 2 + i * 3, y - 2 - (i % 2), 4, 5);
      rect(x - 3 + i * 3, y + 2, 4, 3);
    }
    rect(x - 3, y + 4, 3, 7);
    rect(x + w, y + 4, 3, 7);
  }
  if (style === 'swept') {
    for (let i = 0; i < 4; i++) rect(x + 2 + i * 2, y + 3 + i, 3, 3);
    rect(x + w - 1, y + 4, 2, 9);
  }
}

export function drawGarment(ctx, chest, outfit, tint, frame) {
  if (outfit !== 'robe') return;
  const center = Math.round(chest.x + chest.width / 2),
    top = chest.bottom - 4;
  ctx.fillStyle = '#282735';
  ctx.beginPath();
  ctx.moveTo(center - 6, top);
  ctx.lineTo(center + 6, top);
  ctx.lineTo(center + 11, top + 23);
  ctx.lineTo(center - 11, top + 23);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = tint;
  ctx.fillRect(center - 6, top, 12, 18);
  ctx.fillRect(center - 8, top + 10, 16, 11);
  ctx.fillStyle = '#c5a76a';
  ctx.fillRect(center - 1, top, 2, 21);
  ctx.fillRect(center - 8, top + 20, 16, 2);
  ctx.fillStyle = '#3a3445';
  ctx.fillRect(center - 5, top + 8 + (frame % 2), 1, 12);
  ctx.fillRect(center + 5, top + 6, 1, 14);
}

export function drawWeapon(ctx, weapon, grip, angle) {
  if (weapon === 'none') return;
  ctx.save();
  ctx.translate(grip.x, grip.y);
  ctx.rotate(angle);
  const r = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  if (weapon === 'greatsword' || weapon === 'dagger') {
    const length = weapon === 'greatsword' ? 29 : 12;
    r('#253139', -2, -length, 5, length - 5);
    r('#91a7ab', -1, -length, 3, length - 5);
    r('#e0e5d7', 0, -length + 1, 1, length - 5);
    r('#b49758', -5, -6, 11, 2);
    r('#553a29', -1, -4, 3, 9);
    r('#c5aa65', -2, 4, 5, 2);
  } else if (weapon === 'staff') {
    r('#322c24', -2, -29, 4, 46);
    r('#997146', -1, -27, 2, 43);
    r('#c5a866', -4, -30, 8, 6);
    r('#3c376b', -3, -36, 6, 7);
    r('#80d6d5', -2, -35, 4, 5);
    r('#def5db', -1, -35, 1, 3);
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#b28a53';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, -20);
    ctx.quadraticCurveTo(17, 0, -3, 20);
    ctx.stroke();
    ctx.strokeStyle = '#dfd4b5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-3, -20);
    ctx.lineTo(-3, 20);
    ctx.stroke();
    r('#493725', 5, -4, 4, 8);
  } else if (weapon === 'book') {
    r('#252536', -8, -8, 18, 15);
    r('#684777', -7, -7, 16, 13);
    r('#d4c29d', -6, -6, 6, 10);
    r('#f1dfb0', 1, -6, 6, 10);
    r('#9b7853', 0, -6, 1, 11);
    r('#537b89', -4, -3, 3, 1);
    r('#537b89', 3, 0, 3, 1);
    r('#d0ad67', -7, 5, 16, 1);
  }
  // A empunhadura fica sob a mão, sem lacuna entre o item e os dedos.
  r('#d5a276', -1, -1, 3, 3);
  ctx.restore();
}

export function findGrip(layer, state, dir, frame) {
  const ctx = layer.c.getContext('2d'),
    data = ctx.getImageData(0, 0, 96, 128).data,
    b = layer.box;
  // Referência do ombro e extremo da mão por pose da folha fornecida.
  const shoulder = { x: (b.x + b.right) / 2, y: b.y + 2 };
  let best = { x: shoulder.x, y: b.bottom },
    distance = -1;
  for (let y = b.y; y <= b.bottom; y++)
    for (let x = b.x; x <= b.right; x++) {
      const i = (y * 96 + x) * 4;
      if (data[i + 3] && data[i] > 100 && data[i] > data[i + 2] * 1.2) {
        const d = (x - shoulder.x) ** 2 + (y - shoulder.y) ** 2;
        if (d > distance) {
          distance = d;
          best = { x, y };
        }
      }
    }
  return { x: best.x, y: best.y - 1 };
}
