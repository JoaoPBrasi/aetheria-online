import { expect, test } from '@playwright/test';

test('exibe as duas variantes de aprendiz e permite testar a conjuração', async ({ page }) => {
  await page.goto('/');
  const start = page.getByRole('button', { name: /Começar jornada/ });
  if (await start.isVisible()) await start.click();
  await page.getByRole('radio', { name: /Mago Aprendiz Arcano/ }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const preview = page.getByTestId('character-portrait');
  await expect(preview).toHaveAttribute('data-ready', 'true');
  const pixels = () => preview.evaluate((node) => (node as HTMLCanvasElement).toDataURL());
  const firstBody = await pixels();
  await page.getByLabel('Corpo do personagem').selectOption('female');
  await expect.poll(pixels).not.toBe(firstBody);
  const motion = page.getByLabel('Feitiço de demonstração');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await motion.selectOption('fireball');
  await expect(preview).toHaveAttribute('data-motion', 'fireball');
  await expect(preview).toHaveAttribute('data-ready', 'true');
  const frame = await preview.getAttribute('data-frame');
  await expect(preview).not.toHaveAttribute('data-frame', frame!);
});

test('anima o herói no mundo e personaliza os painéis separados', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const start = page.getByRole('button', { name: /Começar jornada/ });
  if (await start.isVisible()) await start.click();
  await page.getByLabel('Nome do personagem').fill(`Herói ${Date.now().toString().slice(-8)}`);
  await page.getByRole('button', { name: /Criar personagem/ }).click();
  await page.getByRole('button', { name: /Entrar na vila/ }).click();
  await expect(page.getByTestId('connection-status')).toContainText('Conectado');
  const canvas = page.locator('canvas[data-player-pose]');
  await expect(canvas).toHaveAttribute('data-player-pose', /^idle:down:/);
  const position = async () => {
    const label = await page.getByTestId('world-position').innerText();
    const [x, y] = label.match(/\d+/g)?.map(Number) ?? [];
    return { x: x!, y: y! };
  };
  for (const { key, direction, axis, sign } of [
    { key: 's', direction: 'down', axis: 'y', sign: 1 },
    { key: 'w', direction: 'up', axis: 'y', sign: -1 },
    { key: 'd', direction: 'right', axis: 'x', sign: 1 },
    { key: 'a', direction: 'left', axis: 'x', sign: -1 },
  ] as const) {
    const before = (await position())[axis];
    const walkPose = new RegExp(`^walk:${direction}:\\d+$`);
    await page.keyboard.down(key);
    try {
      await expect(canvas).toHaveAttribute('data-player-pose', walkPose);
      const firstFrame = await canvas.getAttribute('data-player-pose');
      await expect.poll(async () => {
        const pose = await canvas.getAttribute('data-player-pose');
        return pose !== firstFrame && walkPose.test(pose ?? '');
      }).toBe(true);
      await expect.poll(async () => sign * ((await position())[axis] - before))
        .toBeGreaterThan(16);
    } finally {
      await page.keyboard.up(key);
    }
    await expect(canvas).toHaveAttribute('data-player-pose', /^idle:/);
  }
  expect(errors).toEqual([]);

  await page.keyboard.press('c');
  const hero = page.getByRole('dialog', { name: 'Equipamentos', exact: true });
  await expect(hero.getByTestId('equipped-tool')).toBeVisible();
  await expect(hero.locator('.inventory-grid')).toHaveCount(0);
  await page.keyboard.press('b');
  const bag = page.getByRole('dialog', { name: 'Mochila', exact: true });
  await expect(hero).toHaveCount(0);
  await expect(bag.locator('.inventory-grid button')).toHaveCount(24);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Menu principal de atalhos (Esc)' }).click();
  await page.getByRole('button', { name: 'Configurar interface' }).click();
  await bag.getByRole('slider', { name: 'Posição horizontal' }).press('Home');
  await bag.getByRole('slider', { name: 'Largura' }).press('End');
  await bag.getByRole('button', { name: 'Concluir' }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('b');
  await expect(bag).toHaveCSS('left', '0px');
  await expect(bag).toHaveCSS('width', '820px');
});

test('previews the actual sprite in every direction and keeps locomotion animated', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('database-status')).toContainText('Disponível');
  await page.getByRole('button', { name: /Começar jornada/ }).click();
  const portrait = page.getByTestId('character-portrait');
  await expect(portrait).toHaveAttribute('data-ready', 'true');
  const pixels = () =>
    portrait.evaluate((node) => (node as HTMLCanvasElement).toDataURL());
  const initial = await pixels();
  await page.getByLabel('Cor da roupa', { exact: true }).fill('#578ba7');
  await expect.poll(pixels).not.toBe(initial);
  await page.getByLabel('Cor do cabelo', { exact: true }).fill('#bf9253');
  await page.getByLabel('Cor da pele', { exact: true }).fill('#754834');
  for (const style of ['none', 'short', 'long', 'bun']) {
    await page.getByLabel('Estilo de cabelo').selectOption(style);
    await expect(portrait).toHaveAttribute('data-ready', 'true');
    for (const [button, direction] of [
      ['frente', 'down'],
      ['esquerda', 'left'],
      ['costas', 'up'],
      ['direita', 'right'],
    ]) {
      await page
        .getByRole('button', { name: `Ver de ${button}`, exact: true })
        .click();
      await expect(portrait).toHaveAttribute('data-direction', direction!);
      await expect(portrait).toHaveAttribute('data-ready', 'true');
    }
  }
  await page
    .getByRole('button', { name: 'Ver de frente', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Testar caminhada', exact: true })
    .click();
  await expect(portrait).toHaveAttribute('data-motion', 'walk');
  await expect(portrait).toHaveAttribute('data-frame', '0'); // reduced motion keeps the preview still
  await page.screenshot({ path: 'work/sprite-creator.png', fullPage: true });
  await page.setViewportSize({ width: 560, height: 820 });
  await expect(portrait).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'work/sprite-creator-compact.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page
    .getByRole('button', { name: 'Parar caminhada', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Testar caminhada', exact: true })
    .click();
  const previewFrame = await portrait.getAttribute('data-frame');
  await expect(portrait).not.toHaveAttribute('data-frame', previewFrame!);
  await page
    .getByLabel('Nome do personagem')
    .fill('Sprite ' + Date.now().toString().slice(-8));
  await page.getByRole('button', { name: /Criar personagem/ }).click();
  await page.getByRole('button', { name: /Entrar na vila/ }).click();
  await expect(page.getByTestId('connection-status')).toContainText(
    'Conectado',
  );
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-player-pose', /^idle:down:/);
  for (const [key, direction] of [
    ['d', 'right'],
    ['s', 'down'],
    ['a', 'left'],
    ['w', 'up'],
  ]) {
    await page.keyboard.down(key!);
    try {
      await expect(canvas).toHaveAttribute(
        'data-player-pose',
        new RegExp(`^walk:${direction}:`),
      );
      const frame = await canvas.getAttribute('data-player-pose');
      await expect(canvas).not.toHaveAttribute('data-player-pose', frame!);
    } finally {
      await page.keyboard.up(key!);
    }
    await expect(canvas).toHaveAttribute(
      'data-player-pose',
      new RegExp(`^idle:${direction}:`),
    );
  }
  await page.screenshot({
    path: 'work/player-sprite-world.png',
    fullPage: true,
  });
  expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Sair da sala', exact: true }).click();
});
