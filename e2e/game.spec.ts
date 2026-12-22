import { test, expect, type Page } from '@playwright/test';

// 1x1 transparent PNG to keep tests deterministic and independent of external tile CDNs
const TRANSPARENT_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
);

async function mockExternalRequests(page: Page) {
    await page.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) =>
        route.fulfill({ status: 200, contentType: 'image/png', body: TRANSPARENT_PNG }),
    );
    await page.route(/goatcounter\.com|zgo\.at/, (route) =>
        route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
    );
}

test.describe('GeoCopter E2E', () => {
    test('renders start screen, switches languages, and toggles Arabic RTL', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await mockExternalRequests(page);
        await page.goto('/');

        await expect(page.getByRole('heading', { name: /GeoCopter/ })).toBeVisible();
        await expect(page.getByLabel('Select Region:')).toBeVisible();
        await expect(page.getByRole('button', { name: /START FLIGHT/i })).toBeVisible();

        const langSelect = page.getByLabel('Select Language');
        await langSelect.selectOption('nl');
        await expect(page.getByRole('button', { name: /START VLUCHT/i })).toBeVisible();
        await expect(page.getByLabel('Kies Regio:')).toBeVisible();

        await page.getByLabel('Kies Taal').selectOption('ar');
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

        await page.getByLabel('اختر اللغة').selectOption('en');
        await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
        expect(errors).toEqual([]);
    });

    test('enforces at-least-one category and persists settings across reload', async ({ page }) => {
        await mockExternalRequests(page);
        await page.goto('/');

        await page.getByRole('button', { name: /Settings/i }).click();

        const citiesCheckbox = page.getByLabel(/Cities/i);
        const riversCheckbox = page.getByLabel(/Rivers/i);
        const hardcoreCheckbox = page.getByLabel(/Hardcore Mode/i);

        await expect(citiesCheckbox).toBeChecked();
        await expect(citiesCheckbox).toBeDisabled();

        await riversCheckbox.check();
        await expect(citiesCheckbox).toBeEnabled();
        await hardcoreCheckbox.check();

        await page.getByRole('button', { name: /Back to Menu/i }).click();
        await page.reload();

        await page.getByRole('button', { name: /Settings/i }).click();
        await expect(page.getByLabel(/Rivers/i)).toBeChecked();
        await expect(page.getByLabel(/Hardcore Mode/i)).toBeChecked();
    });

    test('plays a round with movement, skip penalty, Escape pause, mute toggle, and quit', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await mockExternalRequests(page);
        await page.goto('/');

        await page.getByLabel('Select Region:').selectOption('netherlands');
        await page.getByRole('button', { name: /START FLIGHT/i }).click();

        await expect(page.getByText(/Target:/)).toBeVisible();
        await expect(page.getByText(/Signal:/)).toBeVisible();
        await expect(page.getByText('Score')).toBeVisible();

        // Hold ArrowRight briefly to exercise the rAF flight loop
        await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(250);
        await page.keyboard.up('ArrowRight');

        // Skip target (-10s penalty)
        await page.getByRole('button', { name: /Skip \(-10s\)/i }).click();
        await expect(page.getByRole('status')).toContainText(/Skipped .* \(-10s\)/);

        const timeText = await page
            .getByText(/^01:\d{2}$/)
            .first()
            .textContent();
        expect(timeText).toBeTruthy();
        const seconds = Number(timeText!.split(':')[1]);
        expect(seconds).toBeLessThan(55);

        // Escape opens Pause dialog; toggle mute and resume
        await page.keyboard.press('Escape');
        const pauseDialog = page.getByRole('dialog', { name: 'PAUSED' });
        await expect(pauseDialog).toBeVisible();

        await pauseDialog.getByRole('button', { name: /Mute/i }).click();
        await expect(pauseDialog.getByRole('button', { name: /Unmute/i })).toBeVisible();

        await pauseDialog.getByRole('button', { name: /Resume/i }).click();
        await expect(pauseDialog).toHaveCount(0);

        await page.getByRole('button', { name: /Quit to Menu/i }).click();
        await expect(page.getByRole('button', { name: /START FLIGHT/i })).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('serves a valid PWA web app manifest', async ({ request }) => {
        const res = await request.get('/manifest.webmanifest');
        expect(res.status()).toBe(200);
        const manifest = (await res.json()) as { name?: string; display?: string };
        expect(manifest.name).toBe('GeoCopter');
        expect(manifest.display).toBe('standalone');
    });
});
