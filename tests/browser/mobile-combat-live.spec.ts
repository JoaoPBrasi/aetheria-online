import { test, expect } from '@playwright/test';

test.describe('Gameplay Mobile no Mundo de Brumavale', () => {
  test('fluxo completo de gameplay mobile: entrada, movimentação, D-Pad, menu, combate real e layouts', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('response', (res) => {
      if (res.status() === 404) {
        errors.push(`404 Not Found: ${res.url()}`);
      }
    });

    // 1. Configurar viewport paisagem mobile (iPhone 13 / 14 landscape)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/');

    // Aguardar banco pronto
    await expect(page.getByTestId('database-status')).toContainText('Disponível', {
      timeout: 15_000,
    });

    // 2. Fluxo de autenticação / entrada no mundo
    const guestBtn = page.getByRole('button', { name: /Entrar como Visitante/i });
    if (await guestBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await guestBtn.click();
    }

    const createBtn = page.getByRole('button', { name: /Criar personagem/i });
    if (await createBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      const rogueRadio = page.getByRole('radio', { name: /Ladino/i });
      if (await rogueRadio.isVisible().catch(() => false)) {
        await rogueRadio.click();
      }
      const nameInput = page.getByLabel(/Nome do personagem/i);
      if (await nameInput.isVisible().catch(() => false)) {
        await nameInput.fill('Tester ' + Date.now().toString().slice(-4));
      }
      await createBtn.click();
    }

    const enterBtn = page.getByRole('button', { name: /Entrar na vila/i });
    await enterBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await enterBtn.click();

    // 3. Validação do HUD no Mundo
    await expect(page.getByTestId('connection-status')).toContainText('Conectado', {
      timeout: 15_000,
    });

    // Garantir que os controles mobile estão presentes e ativos
    await expect(page.locator('.player-unit-frame')).toBeVisible();
    await expect(page.locator('.minimap-shell')).toBeVisible();
    await expect(page.locator('.mobile-dpad-container')).toBeVisible();
    const attackBtn = page.locator('.mobile-action-btn.btn-attack');
    const targetBtn = page.locator('.mobile-action-btn.btn-target');
    const interactBtn = page.locator('.mobile-action-btn.btn-interact');
    await expect(attackBtn).toBeVisible();
    await expect(targetBtn).toBeVisible();
    await expect(interactBtn).toBeVisible();

    // Validar que o dock desktop está colapsado no mobile
    const dock = page.locator('.hud-dock');
    await expect(dock).toHaveClass(/mobile-collapsed/);

    // 4. Testar botão Menu Rápido 🎒
    const menuBtn = page.locator('.mobile-utility-btn[title*="Menu Rápido"]');
    await expect(menuBtn).toBeVisible();
    await menuBtn.dispatchEvent('pointerdown');
    await expect(dock).toHaveClass(/mobile-open/);

    // Fechar menu clicando novamente no botão de alternância
    await menuBtn.dispatchEvent('pointerdown');
    await expect(dock).toHaveClass(/mobile-collapsed/);

    // 5. Testar golpe no ar (deve desferir animação e feedback)
    await attackBtn.dispatchEvent('pointerdown');
    await page.waitForTimeout(300);

    // 6. Caminhar pela estrada central ao Sul e depois a Leste até o Prado dos Slimes
    // Estrada central (livre de árvores): descendo ao sul
    await page.keyboard.down('s');
    await page.waitForTimeout(5500);
    await page.keyboard.up('s');

    // Virando a leste em direção ao habitat dos slimes
    await page.keyboard.down('d');
    await page.waitForTimeout(4500);
    await page.keyboard.up('d');

    // 7. Focar o Slime mais próximo via botão 🎯 Alvo
    await targetBtn.dispatchEvent('pointerdown');
    await page.waitForTimeout(400);

    // 8. Desferir série de ataques no Slime
    for (let i = 0; i < 6; i++) {
      await attackBtn.dispatchEvent('pointerdown');
      await page.waitForTimeout(450);
    }

    // Capturar screenshot no modo Paisagem
    await page.screenshot({
      path: 'work/mobile-landscape-verified.png',
      fullPage: true,
    });

    // 9. Alternar para modo Retrato (Portrait: 390 x 844) e capturar screenshot
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);

    // Testar ataque em modo retrato
    await attackBtn.dispatchEvent('pointerdown');
    await page.waitForTimeout(300);

    await page.screenshot({
      path: 'work/mobile-portrait-verified.png',
      fullPage: true,
    });

    // 10. Garantir ausência de exceções críticas no console
    const criticalErrors = errors.filter(
      (e) => !e.includes('favicon') && !e.includes('AudioContext'),
    );
    expect(criticalErrors).toEqual([]);
  });
});
