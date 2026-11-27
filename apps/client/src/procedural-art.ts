import Phaser from 'phaser';

// Estudo independente: não conecta ao servidor nem altera o estado do jogo.
type Finish = 'cartoon' | 'paper';
type Point = { x: number; y: number };
type Brush = CanvasRenderingContext2D;
const W = 1100;
const H = 750;
const stage = document.querySelector<HTMLDivElement>('#art-stage')!;
const status = document.querySelector<HTMLElement>('#action-status')!;

function randomFrom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function ellipse(
  c: Brush,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function polygon(c: Brush, points: number[][], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) =>
    i === 0 ? c.moveTo(x!, y!) : c.lineTo(x!, y!),
  );
  c.closePath();
  c.fill();
}

function rounded(
  c: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function line(c: Brush, points: number[][], color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) =>
    i === 0 ? c.moveTo(x!, y!) : c.lineTo(x!, y!),
  );
  c.stroke();
}

class ArtStudy extends Phaser.Scene {
  private finish: Finish = 'cartoon';
  private seed = 2741;
  private outfit = '#427b78';
  private generation = 0;
  private generated: string[] = [];
  private world: Phaser.GameObjects.GameObject[] = [];
  private player!: Phaser.GameObjects.Container;
  private torso!: Phaser.GameObjects.Image;
  private head!: Phaser.GameObjects.Image;
  private feet: Phaser.GameObjects.Image[] = [];
  private hand!: Phaser.GameObjects.Container;
  private shadow!: Phaser.GameObjects.Ellipse;
  private slash!: Phaser.GameObjects.Graphics;
  private slime!: Phaser.GameObjects.Container;
  private slimeBody!: Phaser.GameObjects.Image;
  private slimeShadow!: Phaser.GameObjects.Ellipse;
  private trees: Phaser.GameObjects.Image[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private target?: Point;
  private demoWalk = false;
  private facing = 1;
  private attackAt = -10000;
  private hitAt = -10000;
  private step = 0;
  private cleanup: (() => void)[] = [];
  private obstacles = [
    { x: 258, y: 338, r: 24 },
    { x: 852, y: 349, r: 24 },
    { x: 907, y: 572, r: 24 },
  ];

  constructor() {
    super('procedural-art');
  }

  create() {
    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE',
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    // Captura teclas somente enquanto a cena tem foco; os controles HTML continuam acessíveis.
    this.input.keyboard!.disableGlobalCapture();
    const preventScroll = (event: KeyboardEvent) => {
      if (
        document.activeElement === stage &&
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          event.code,
        )
      )
        event.preventDefault();
    };
    window.addEventListener('keydown', preventScroll);
    this.cleanup.push(() =>
      window.removeEventListener('keydown', preventScroll),
    );
    this.rebuild();
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      stage.focus({ preventScroll: true });
      this.target = { x: pointer.x, y: pointer.y };
      this.demoWalk = false;
      this.updateWalkButton();
    });
    document
      .querySelectorAll<HTMLButtonElement>('[data-style]')
      .forEach((button) =>
        this.bind(button, () => {
          this.finish = button.dataset.style as Finish;
          document
            .querySelectorAll<HTMLButtonElement>('[data-style]')
            .forEach((b) => {
              const selected = b === button;
              b.classList.toggle('selected', selected);
              b.setAttribute('aria-pressed', String(selected));
            });
          document.querySelector('#style-badge')!.textContent =
            this.finish === 'paper' ? 'RECORTE DE PAPEL' : 'CARTOON ORGÂNICO';
          this.rebuild();
        }),
      );
    document
      .querySelectorAll<HTMLButtonElement>('[data-color]')
      .forEach((button) =>
        this.bind(button, () => {
          this.outfit = button.dataset.color!;
          document
            .querySelectorAll<HTMLButtonElement>('[data-color]')
            .forEach((b) => {
              b.classList.toggle('selected', b === button);
              b.setAttribute('aria-pressed', String(b === button));
            });
          this.rebuild();
        }),
      );
    this.bind(document.querySelector('#regenerate')!, () => {
      this.seed += 137;
      document.querySelector('#seed-value')!.textContent = String(this.seed);
      this.rebuild();
    });
    this.bind(document.querySelector('#attack')!, () => this.attack());
    this.bind(document.querySelector('#walk')!, () => {
      this.demoWalk = !this.demoWalk;
      this.target = undefined;
      this.updateWalkButton();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.cleanup.forEach((fn) => fn()),
    );
    stage.dataset.ready = 'true';
  }

  private bind(element: Element, fn: () => void) {
    element.addEventListener('click', fn);
    this.cleanup.push(() => element.removeEventListener('click', fn));
  }

  private updateWalkButton() {
    const button = document.querySelector('#walk')!;
    button.textContent = this.demoWalk ? 'Parar caminhada' : 'Ver caminhada';
    button.setAttribute('aria-pressed', String(this.demoWalk));
  }

  // Texturas geradas uma vez por configuração, em resolução dupla para bordas suaves.
  private texture(
    name: string,
    width: number,
    height: number,
    draw: (c: Brush) => void,
  ) {
    const key = `study-${this.generation}-${name}`;
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    draw(c);
    if (this.finish === 'paper') {
      const rand = randomFrom(this.seed + width * 13 + height);
      c.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < (width * height) / 9; i++) {
        ellipse(
          c,
          rand() * width,
          rand() * height,
          0.35 + rand() * 0.8,
          0.3,
          rand() > 0.5 ? '#fff6df30' : '#34422e16',
        );
      }
      c.globalCompositeOperation = 'source-over';
    }
    this.textures.addCanvas(key, canvas);
    this.generated.push(key);
    return key;
  }

  private image(x: number, y: number, key: string, depth: number) {
    const image = this.add.image(x, y, key).setScale(0.5).setDepth(depth);
    this.world.push(image);
    return image;
  }

  private rebuild() {
    const position = this.player
      ? { x: this.player.x, y: this.player.y }
      : { x: 510, y: 480 };
    this.tweens.killAll();
    this.world.forEach((object) => object.destroy());
    this.world = [];
    this.generated.forEach((key) => this.textures.remove(key));
    this.generated = [];
    this.generation++;
    this.trees = [];
    this.feet = [];
    this.attackAt = -10000;
    this.hitAt = -10000;
    this.target = undefined;
    this.makeGround();
    this.obstacles.forEach((point, i) => this.makeTree(point.x, point.y, i));
    this.makeHouse();
    this.makeSlime();
    this.makePlayer(position.x, position.y);
    this.slash = this.add.graphics().setDepth(1000);
    this.world.push(this.slash);
    stage.dataset.finish = this.finish;
    stage.dataset.seed = String(this.seed);
    stage.dataset.color = this.outfit;
    stage.dataset.textureCount = String(this.generated.length);
  }

  private makeGround() {
    const rand = randomFrom(this.seed);
    const key = this.texture('ground', W, H, (c) => {
      c.fillStyle = '#dbe5bd';
      c.fillRect(0, 0, W, H);
      ellipse(c, 548, 404, 489, 285, '#d2dfad');
      ellipse(c, 500, 414, 413, 235, '#d6e1b2');
      // Caminhos largos e de baixo contraste deixam as silhuetas em destaque.
      c.strokeStyle = '#bdc896';
      c.lineWidth = 92;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(565, 770);
      c.bezierCurveTo(560, 560, 404, 494, 541, 380);
      c.bezierCurveTo(592, 344, 661, 345, 697, 338);
      c.stroke();
      c.strokeStyle = '#e8d9ab';
      c.lineWidth = 81;
      c.stroke();
      c.strokeStyle = '#e4d4a4';
      c.lineWidth = 73;
      c.stroke();
      line(
        c,
        [
          [520, 464],
          [387, 450],
          [209, 478],
          [64, 519],
        ],
        '#e4d4a4',
        56,
      );
      for (let i = 0; i < 1100; i++) {
        const x = 45 + rand() * 1010,
          y = 95 + rand() * 570;
        // Não espalhar tufos em cima dos caminhos.
        const pixel = c.getImageData(
          Math.floor(x * 2),
          Math.floor(y * 2),
          1,
          1,
        ).data;
        if (pixel[0]! > 220) {
          if (i % 8 === 0) ellipse(c, x, y, 1 + rand() * 2, 0.8, '#c6b987');
          continue;
        }
        const color = ['#a9bd87', '#bccd98', '#c3d39b', '#8fa777'][
          Math.floor(rand() * 4)
        ]!;
        if (i % 5 === 0) {
          line(
            c,
            [
              [x - 3, y],
              [x - 4, y - 5],
            ],
            color,
            1.4,
          );
          line(
            c,
            [
              [x, y],
              [x + 1, y - 7],
            ],
            color,
            1.4,
          );
          line(
            c,
            [
              [x + 2, y],
              [x + 5, y - 4],
            ],
            color,
            1.4,
          );
        } else ellipse(c, x, y, 1 + rand() * 2, 0.8, color);
      }
      // Flores e pedras compõem a clareira sem exigir assets externos.
      for (const [x, y] of [
        [184, 551],
        [350, 293],
        [785, 535],
        [337, 575],
        [815, 449],
      ]) {
        for (let i = 0; i < 7; i++) {
          const fx = x! + rand() * 38,
            fy = y! + rand() * 20;
          line(
            c,
            [
              [fx, fy],
              [fx, fy - 7],
            ],
            '#839a65',
            1.5,
          );
          ellipse(c, fx, fy - 8, 3, 2.7, i % 2 ? '#f8f0cc' : '#e5aa80');
          ellipse(c, fx, fy - 8, 1, 1, '#be8d4e');
        }
      }
      for (const [x, y, s] of [
        [174, 397, 18],
        [302, 604, 12],
        [974, 432, 16],
        [776, 262, 12],
      ]) {
        ellipse(c, x!, y! + 3, s! + 3, s! * 0.4, '#8da07850');
        polygon(
          c,
          [
            [x! - s!, y!],
            [x! - s! * 0.6, y! - s!],
            [x! + s! * 0.3, y! - s! * 1.2],
            [x! + s!, y! - 3],
            [x! + s! * 0.6, y! + 4],
          ],
          '#96a592',
        );
        polygon(
          c,
          [
            [x! - s!, y!],
            [x! - s! * 0.6, y! - s!],
            [x! + s! * 0.3, y! - s! * 1.2],
            [x!, y! - 2],
          ],
          '#b7c0a5',
        );
      }
      // Cerca modular.
      for (let i = 0; i < 5; i++) {
        const x = 339 + i * 38,
          y = 228;
        line(
          c,
          [
            [x, y + 6],
            [x + 39, y + 10],
          ],
          '#a48f65',
          6,
        );
        line(
          c,
          [
            [x, y + 20],
            [x + 39, y + 24],
          ],
          '#ad956a',
          5,
        );
        rounded(c, x - 3, y - 4, 8, 36, 2, '#8d7e59');
        rounded(c, x - 3, y - 4, 4, 34, 1, '#c3ad7a');
      }
    });
    this.image(W / 2, H / 2, key, -100);
    const label = this.add
      .text(551, 659, 'C L A R E I R A   D O   V I A J A N T E', {
        fontFamily: 'Georgia',
        fontSize: '11px',
        color: '#8a9872',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.world.push(label);
  }

  private makeTree(x: number, y: number, variant: number) {
    const paper = this.finish === 'paper';
    const rand = randomFrom(this.seed + variant * 501);
    const palettes = [
      ['#668653', '#7c9b5c', '#96b16b', '#b3c880'],
      ['#527c65', '#668f6b', '#84a779', '#a3be8b'],
      ['#9b9c55', '#b0af64', '#c2bf78', '#d2ca8a'],
    ];
    const colors = palettes[variant]!;
    const key = this.texture(`tree-${variant}`, 240, 260, (c) => {
      ellipse(c, 133, 231, 80, 21, '#71865c26');
      polygon(
        c,
        [
          [106, 230],
          [111, 150],
          [129, 142],
          [139, 228],
          [151, 234],
          [123, 239],
          [95, 234],
        ],
        '#796747',
      );
      polygon(
        c,
        [
          [111, 155],
          [120, 157],
          [124, 232],
          [107, 232],
        ],
        '#ab8d5d',
      );
      line(
        c,
        [
          [120, 191],
          [92, 160],
        ],
        '#8b734e',
        9,
      );
      line(
        c,
        [
          [127, 180],
          [151, 151],
        ],
        '#8b734e',
        8,
      );
      if (variant === 1) {
        // Conífera em camadas: silhueta diferente das árvores arredondadas.
        for (let i = 0; i < 4; i++) {
          const cy = 150 - i * 34,
            half = 86 - i * 17;
          polygon(
            c,
            [
              [120, cy - 69],
              [120 - half, cy + 28],
              [117, cy + 41],
              [120 + half, cy + 22],
            ],
            colors[i % 3]!,
          );
          polygon(
            c,
            [
              [120, cy - 69],
              [120 - half, cy + 28],
              [113, cy + 22],
            ],
            colors[(i + 1) % 4]!,
          );
        }
      } else {
        for (let i = 0; i < 10; i++) {
          const angle = (i / 10) * Math.PI * 2;
          const cx = 120 + Math.cos(angle) * (48 + rand() * 15);
          const cy = 110 + Math.sin(angle) * 52;
          const radius = 39 + rand() * 12;
          if (paper) {
            const points = Array.from({ length: 9 }, (_, j) => {
              const a = (j / 9) * Math.PI * 2;
              return [
                cx + Math.cos(a) * radius,
                cy + Math.sin(a) * radius * 0.85,
              ];
            });
            polygon(c, points, colors[i < 5 ? 0 : 1]!);
          } else
            ellipse(c, cx, cy, radius, radius * 0.85, colors[i < 5 ? 0 : 1]!);
        }
        ellipse(c, 107, 94, 61, 51, colors[2]!);
        ellipse(c, 88, 73, 36, 25, colors[3]!);
        ellipse(c, 146, 82, 24, 23, colors[2]!);
        for (let i = 0; i < 16; i++) {
          const lx = 61 + rand() * 114,
            ly = 57 + rand() * 87;
          line(
            c,
            [
              [lx, ly],
              [lx + 5, ly - 2],
            ],
            colors[3]! + '88',
            2,
          );
        }
      }
    });
    const image = this.image(x, y, key, y).setOrigin(0.5, 235 / 260);
    this.trees.push(image);
  }

  private makeHouse() {
    const key = this.texture('house', 290, 290, (c) => {
      ellipse(c, 154, 253, 129, 25, '#6f80572c');
      // Paredes, vigas e telhado são módulos desenhados separadamente.
      polygon(
        c,
        [
          [48, 130],
          [212, 139],
          [212, 247],
          [48, 235],
        ],
        '#f0dfb5',
      );
      polygon(
        c,
        [
          [212, 139],
          [259, 109],
          [259, 218],
          [212, 247],
        ],
        '#cfbe93',
      );
      polygon(
        c,
        [
          [48, 130],
          [132, 62],
          [212, 139],
        ],
        '#e8d5a8',
      );
      rounded(c, 49, 147, 8, 87, 1, '#957c57');
      rounded(c, 203, 144, 8, 98, 1, '#957c57');
      line(
        c,
        [
          [49, 204],
          [207, 215],
        ],
        '#b99a6b',
        5,
      );
      polygon(
        c,
        [
          [26, 135],
          [127, 44],
          [280, 78],
          [217, 157],
        ],
        '#764e3e',
      );
      polygon(
        c,
        [
          [127, 44],
          [280, 78],
          [217, 146],
          [42, 126],
        ],
        '#b96d4c',
      );
      polygon(
        c,
        [
          [127, 44],
          [137, 47],
          [49, 129],
          [33, 134],
        ],
        '#d29464',
      );
      for (let i = 1; i < 5; i++)
        line(
          c,
          [
            [128 - i * 16, 46 + i * 17],
            [279 - i * 13, 79 + i * 14],
          ],
          '#96543e',
          2,
        );
      for (let i = 0; i < 4; i++)
        line(
          c,
          [
            [146 + i * 30, 53 + i * 7],
            [81 + i * 30, 132 + i * 4],
          ],
          '#c58157',
          2,
        );
      rounded(c, 103, 173, 45, 67, 20, '#80684c');
      rounded(c, 109, 181, 33, 59, 14, '#aa8356');
      line(
        c,
        [
          [121, 187],
          [121, 236],
        ],
        '#94734f',
        2,
      );
      ellipse(c, 135, 215, 2.4, 2.4, '#e9c97d');
      rounded(c, 63, 162, 29, 33, 4, '#9d8158');
      rounded(c, 67, 166, 21, 25, 2, '#85a9a0');
      line(
        c,
        [
          [77, 166],
          [77, 191],
        ],
        '#e2c99b',
        3,
      );
      line(
        c,
        [
          [67, 178],
          [88, 178],
        ],
        '#e2c99b',
        3,
      );
      rounded(c, 163, 172, 29, 33, 4, '#9d8158');
      rounded(c, 167, 176, 21, 25, 2, '#edbd71');
      line(
        c,
        [
          [177, 176],
          [177, 201],
        ],
        '#f4dcab',
        3,
      );
      line(
        c,
        [
          [167, 188],
          [188, 188],
        ],
        '#f4dcab',
        3,
      );
      rounded(c, 219, 39, 21, 39, 2, '#aa8e6b');
      rounded(c, 214, 34, 30, 9, 2, '#d0b58c');
      polygon(
        c,
        [
          [96, 243],
          [150, 247],
          [158, 256],
          [90, 251],
        ],
        '#b3aa8a',
      );
      for (const x of [58, 177]) {
        rounded(c, x, 222, 30, 17, 3, '#b17e55');
        for (let i = 0; i < 5; i++)
          ellipse(c, x + 2 + i * 6, 218 - (i % 2) * 3, 7, 7, '#84955c');
        for (let i = 0; i < 3; i++)
          ellipse(c, x + 4 + i * 10, 213, 2.5, 2.5, '#eab181');
      }
    });
    this.image(656, 350, key, 350).setOrigin(0.5, 253 / 290);
  }

  private makePlayer(x: number, y: number) {
    const bodyKey = this.texture('torso', 64, 65, (c) => {
      polygon(
        c,
        [
          [17, 12],
          [46, 12],
          [54, 53],
          [39, 59],
          [10, 54],
        ],
        '#2e5553',
      );
      rounded(c, 15, 10, 35, 40, 11, this.outfit);
      polygon(
        c,
        [
          [16, 16],
          [22, 12],
          [44, 48],
          [37, 49],
        ],
        '#be9769',
      );
      rounded(c, 12, 45, 41, 7, 2, '#755841');
      rounded(c, 29, 44, 9, 9, 2, '#dfbf75');
      rounded(c, 45, 37, 13, 16, 3, '#a67b50');
      line(
        c,
        [
          [21, 22],
          [20, 36],
        ],
        '#ffffff20',
        3,
      );
    });
    const headKey = this.texture('head', 68, 66, (c) => {
      ellipse(c, 34, 38, 22, 21, '#d5a373');
      ellipse(c, 32, 34, 22, 20, '#efc393');
      ellipse(c, 12, 37, 4, 6, '#efc393');
      ellipse(c, 54, 37, 4, 6, '#dbaa7c');
      ellipse(c, 25, 39, 2.1, 3, '#35423b');
      ellipse(c, 42, 39, 2.1, 3, '#35423b');
      line(
        c,
        [
          [30, 49],
          [36, 49],
        ],
        '#b98160',
        1.5,
      );
      polygon(
        c,
        [
          [10, 35],
          [7, 20],
          [14, 11],
          [12, 5],
          [29, 9],
          [38, 3],
          [43, 9],
          [55, 12],
          [60, 25],
          [54, 36],
          [48, 23],
          [38, 27],
          [39, 18],
          [25, 27],
          [18, 24],
        ],
        '#70503d',
      );
      polygon(
        c,
        [
          [11, 21],
          [17, 12],
          [29, 14],
          [38, 8],
          [32, 18],
          [18, 23],
        ],
        '#96704e',
      );
    });
    const backKey = this.texture('head-back', 68, 66, (c) => {
      ellipse(c, 34, 34, 24, 24, '#70503d');
      polygon(
        c,
        [
          [10, 27],
          [9, 13],
          [21, 8],
          [31, 10],
          [40, 4],
          [47, 12],
          [56, 14],
          [58, 31],
        ],
        '#70503d',
      );
      ellipse(c, 28, 26, 16, 14, '#866145');
      line(
        c,
        [
          [16, 45],
          [21, 49],
          [27, 46],
          [34, 50],
          [42, 47],
          [49, 49],
        ],
        '#5d4638',
        3,
      );
    });
    const footKey = this.texture('boot', 21, 27, (c) => {
      rounded(c, 4, 0, 13, 17, 4, '#475c55');
      rounded(c, 2, 11, 18, 15, 5, '#795b43');
      rounded(c, 2, 11, 18, 5, 2, '#a18054');
    });
    const armKey = this.texture('arm', 18, 37, (c) => {
      rounded(c, 1, 0, 16, 21, 7, this.outfit);
      rounded(c, 3, 17, 12, 14, 5, '#edbe8b');
      rounded(c, 2, 19, 14, 7, 2, '#795e44');
    });
    const swordKey = this.texture('sword', 24, 64, (c) => {
      polygon(
        c,
        [
          [9, 43],
          [8, 11],
          [13, 0],
          [18, 11],
          [16, 43],
        ],
        '#d9e7de',
      );
      polygon(
        c,
        [
          [13, 1],
          [18, 11],
          [16, 43],
          [13, 43],
        ],
        '#91aaa5',
      );
      rounded(c, 2, 41, 22, 5, 2, '#d3ae62');
      rounded(c, 10, 46, 6, 15, 2, '#6c5946');
    });
    this.shadow = this.add
      .ellipse(x, y + 3, 58, 18, 0x536e4d, 0.18)
      .setDepth(y - 0.1);
    this.world.push(this.shadow);
    this.player = this.add.container(x, y).setDepth(y);
    this.world.push(this.player);
    for (const fx of [-10, 10]) {
      const foot = this.add.image(fx, -8, footKey).setScale(0.5);
      this.feet.push(foot);
      this.player.add(foot);
    }
    const leftArm = this.add.image(-22, -37, armKey).setScale(0.5).setAngle(9);
    this.player.add(leftArm);
    this.torso = this.add.image(0, -39, bodyKey).setScale(0.5);
    this.player.add(this.torso);
    this.head = this.add
      .image(0, -76, headKey)
      .setScale(0.5)
      .setData({ front: headKey, back: backKey });
    this.player.add(this.head);
    this.hand = this.add.container(22, -47);
    const arm = this.add.image(0, 9, armKey).setScale(0.5);
    const sword = this.add.image(7, -14, swordKey).setScale(0.5).setAngle(16);
    this.hand.add([arm, sword]);
    this.player.add(this.hand);
  }

  private makeSlime() {
    const key = this.texture('slime', 90, 75, (c) => {
      const gradient = c.createLinearGradient(0, 5, 0, 75);
      gradient.addColorStop(0, '#b5d791');
      gradient.addColorStop(0.55, '#89ba75');
      gradient.addColorStop(1, '#5e9866');
      c.fillStyle = gradient;
      c.beginPath();
      c.moveTo(8, 61);
      c.bezierCurveTo(5, 42, 19, 9, 44, 8);
      c.bezierCurveTo(68, 5, 79, 31, 83, 54);
      c.bezierCurveTo(93, 79, 8, 81, 8, 61);
      c.fill();
      ellipse(c, 31, 24, 13, 7, '#e8f3bf85');
      ellipse(c, 24, 39, 4, 4, '#eff8ce60');
      ellipse(c, 34, 47, 3, 5, '#315e4b');
      ellipse(c, 59, 47, 3, 5, '#315e4b');
      line(
        c,
        [
          [42, 57],
          [47, 59],
          [52, 56],
        ],
        '#426d50',
        2,
      );
      ellipse(c, 25, 55, 5, 2.5, '#e3d39e60');
      ellipse(c, 68, 55, 5, 2.5, '#e3d39e60');
    });
    this.slimeShadow = this.add
      .ellipse(710, 500, 64, 18, 0x536e4d, 0.18)
      .setDepth(499);
    this.slime = this.add.container(710, 500).setDepth(500);
    this.slimeBody = this.add.image(0, 0, key).setScale(0.5).setOrigin(0.5, 1);
    this.slime.add(this.slimeBody);
    this.world.push(this.slime, this.slimeShadow);
  }

  private attack() {
    if (this.time.now - this.attackAt < 530) return;
    this.attackAt = this.time.now;
    stage.dataset.attacks = String(Number(stage.dataset.attacks ?? 0) + 1);
    const dx = this.slime.x - this.player.x;
    const dy = this.slime.y - this.player.y;
    if (Math.hypot(dx, dy) < 125 && dx * this.facing > -25) {
      this.hitAt = this.time.now;
      stage.dataset.hits = String(Number(stage.dataset.hits ?? 0) + 1);
      this.tweens.add({
        targets: this.slimeBody,
        alpha: 0.35,
        duration: 80,
        yoyo: true,
        repeat: 2,
      });
      status.textContent = 'Impacto! O slime se recompõe para o próximo teste.';
    } else
      status.textContent =
        'Golpe de espada · aproxime-se do slime para testar o impacto.';
  }

  update(time: number, delta: number) {
    if (!this.player) return;
    const dt = Math.min(delta, 40) / 1000;
    const focused = document.activeElement === stage;
    const down = (key: string) => focused && this.keys[key]!.isDown;
    let dx =
      Number(down('D') || down('RIGHT')) - Number(down('A') || down('LEFT'));
    let dy =
      Number(down('S') || down('DOWN')) - Number(down('W') || down('UP'));
    if (dx || dy) {
      this.target = undefined;
      if (this.demoWalk) {
        this.demoWalk = false;
        this.updateWalkButton();
      }
    }
    if (this.demoWalk) {
      if (!this.target)
        this.target = { x: this.player.x < 510 ? 575 : 440, y: 480 };
    }
    if (this.target && !dx && !dy) {
      dx = this.target.x - this.player.x;
      dy = this.target.y - this.player.y;
      if (Math.hypot(dx, dy) < 5) {
        this.target = undefined;
        dx = 0;
        dy = 0;
      }
    }
    if (focused && Phaser.Input.Keyboard.JustDown(this.keys.SPACE!))
      this.attack();
    const attacking = time - this.attackAt < 440;
    const moving = Math.hypot(dx, dy) > 0.01 && !attacking;
    if (moving) {
      const length = Math.hypot(dx, dy);
      const nx = Phaser.Math.Clamp(
        this.player.x + (dx / length) * dt * 150,
        70,
        W - 70,
      );
      const ny = Phaser.Math.Clamp(
        this.player.y + (dy / length) * dt * 150,
        180,
        H - 85,
      );
      // Bloqueio nos pés dos objetos; copas continuam permitindo oclusão.
      const blocked = (x: number, y: number) =>
        this.obstacles.some((p) => Math.hypot(x - p.x, y - p.y) < p.r + 13) ||
        (x > 546 && x < 777 && y > 235 && y < 366);
      if (!blocked(nx, this.player.y)) this.player.x = nx;
      if (!blocked(this.player.x, ny)) this.player.y = ny;
      if (Math.abs(dx) > 1 || Math.abs(dx) > Math.abs(dy))
        this.facing = dx >= 0 ? 1 : -1;
      this.head.setTexture(
        this.head.getData(
          dy < -0.2 && Math.abs(dy) > Math.abs(dx) ? 'back' : 'front',
        ) as string,
      );
      this.step += dt * 12;
      if (!attacking && time - this.attackAt > 1800)
        status.textContent = 'Caminhada por peças · cabeça, pés, corpo e arma.';
    } else if (time - this.attackAt > 1800)
      status.textContent = 'Respiração suave · o bosque está tranquilo.';
    const bob = moving
      ? Math.abs(Math.sin(this.step)) * 3
      : Math.sin(time / 550) * 1.3;
    this.player.setDepth(this.player.y).setScale(this.facing, 1);
    this.torso.y = -39 - bob;
    this.head.y = -76 - bob;
    this.feet.forEach((foot, i) => {
      foot.y = -8 + (moving ? Math.sin(this.step + i * Math.PI) * 5 : 0);
      foot.rotation = moving ? Math.sin(this.step + i * Math.PI) * 0.13 : 0;
    });
    this.hand.y = -47 - bob;
    this.hand.rotation = attacking
      ? -0.8 + Math.sin(((time - this.attackAt) / 440) * Math.PI) * 2.9
      : moving
        ? Math.sin(this.step) * 0.1
        : -0.12;
    this.shadow
      .setPosition(this.player.x, this.player.y + 3)
      .setDepth(this.player.y - 0.1);
    this.slash.clear();
    if (attacking) {
      const progress = (time - this.attackAt) / 440;
      this.slash.lineStyle(7, 0xfff5ce, Math.sin(progress * Math.PI) * 0.85);
      this.slash.beginPath();
      this.slash.arc(
        this.player.x,
        this.player.y - 36,
        68,
        this.facing > 0 ? -0.9 : Math.PI - 0.9,
        this.facing > 0
          ? -0.9 + progress * 2.3
          : Math.PI - 0.9 + progress * 2.3,
      );
      this.slash.strokePath();
    }
    const hop = Math.max(0, Math.sin(time / 530)) * 15;
    const impact = Math.max(0, 1 - (time - this.hitAt) / 380);
    this.slimeBody.y = -hop;
    this.slimeBody.setScale(
      0.5 + Math.sin(time / 265) * 0.018 + impact * 0.15,
      0.5 - Math.sin(time / 265) * 0.02 - impact * 0.13,
    );
    this.slimeShadow.setScale(1 - hop / 100);
    this.trees.forEach((tree, i) => {
      tree.rotation = Math.sin(time / 1800 + i * 2) * 0.009;
      tree.alpha =
        this.player.y < tree.y &&
        Math.abs(this.player.x - tree.x) < 85 &&
        this.player.y > tree.y - 180
          ? 0.57
          : 1;
    });
    stage.dataset.moving = String(moving);
    stage.dataset.playerX = this.player.x.toFixed(1);
    stage.dataset.playerY = this.player.y.toFixed(1);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'art-stage',
  width: W,
  height: H,
  backgroundColor: '#dbe5bd',
  antialias: true,
  pixelArt: false,
  roundPixels: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: ArtStudy,
});
