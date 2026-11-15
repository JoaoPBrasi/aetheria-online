import { expect, test } from '@playwright/test';
test('cria Ladino, mostra arte nas quatro direções e executa habilidades autorizadas', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Começar jornada/ }).click();
  await page.getByRole('button', { name: /Ladino/ }).click();
  const portrait = page.getByTestId('character-portrait');
  await expect(portrait).toHaveAttribute('data-ready', 'true');
  for (const [name, direction] of [['frente', 'down'], ['costas', 'up'], ['esquerda', 'left'], ['direita', 'right']]) {
    await page.getByRole('button', { name: `Ver de ${name}`, exact: true }).click();
    await expect(portrait).toHaveAttribute('data-direction', direction!);
  }
  await page.screenshot({ path: 'work/rogue-selection.png', fullPage: true });
  await page.getByLabel('Nome do personagem').fill('Ladino ' + Date.now().toString().slice(-8));
  await page.getByRole('button', { name: /Criar personagem/ }).click();
  await page.getByRole('button', { name: /Entrar na vila/ }).click();
  await expect(page.getByTestId('connection-status')).toContainText('Conectado');
  await expect(page.getByTestId('rogue-energy')).toContainText('100 / 100');
  const canvas = page.locator('canvas[data-player-pose]');
  for (const [key, direction] of [['w', 'up'], ['s', 'down'], ['a', 'left'], ['d', 'right']]) {
    await page.keyboard.down(key!); await expect(canvas).toHaveAttribute('data-player-pose', new RegExp(`walk:${direction}`)); await page.keyboard.up(key!);
  }
  await page.getByRole('button', { name: /Habilidade 3: Lâminas/ }).click();
  await expect(page.getByTestId('rogue-energy')).not.toContainText('100 / 100');
  await expect(page.locator('.rogue-buffs')).toContainText('Veneno');
  await page.getByRole('button', { name: /Habilidade 2: Passo/ }).click();
  await expect(page.getByRole('button', { name: /Habilidade 2: Passo/ })).toBeDisabled();
  // A recuperação global termina antes do próximo comando.
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: /Habilidade 4: Bomba/ }).click();
  await expect(page.locator('.rogue-buffs')).toContainText('Furtivo');
  await page.screenshot({ path: 'work/rogue-smoke-game.png', fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: /Entrar na vila/ }).click();
  await expect(page.getByTestId('connection-status')).toContainText('Conectado');
  await expect(page.getByRole('button', { name: /Habilidade 4: Bomba/ })).toBeDisabled();
  expect(errors).toEqual([]);
});
