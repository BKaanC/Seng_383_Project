// @ts-check
const { test, expect } = require('@playwright/test');

// Seed users (server/seed.js) all use the password Test1234.
const PASSWORD = 'Test1234';
/**
 * @param {import('@playwright/test').Page} page
 * @param {string} email
 * @param {string} heading
 */
async function logIn(page, email, heading) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

// A second user in a new browser context, so the sessions do not mix.
/**
 * @param {import('@playwright/test').Browser} browser
 * @param {string} email
 * @param {string} heading
 */
async function asUser(browser, email, heading) {
  const page = await browser.newPage();
  await logIn(page, email, heading);
  return page;
}

test.describe('M1 roles and sessions', () => {
  test('a specialist logs in and sees the specialist screen', async ({ page }) => {
    await logIn(page, 'zeynep@test.com', 'Uzman ekranı');
    await expect(page.getByRole('region', { name: 'Çocuklarım' })).toBeVisible();
  });

  test('a screen cannot be opened without logging in', async ({ page }) => {
    await page.goto('/parent');
    await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible();
  });

  test('logging out returns to the login form and closes the screen', async ({ page }) => {
    await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');

    await page.getByRole('button', { name: /Çıkış/ }).click();
    await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible();

    await page.goto('/parent');
    await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible();
  });
});

test.describe('M2 specialist linking', () => {
  test('a parent links and unlinks a specialist, and the specialist access follows', async ({ page, browser }) => {
    await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
    const specialists = page.getByRole('region', { name: 'Uzmanlar' });

    await specialists.getByLabel('Uzmanın e-postası').fill('murat@test.com');
    await specialists.getByRole('button', { name: 'Uzmanı bağla' }).click();
    await expect(specialists.getByText('Murat Yıldız')).toBeVisible();

    const linked = await asUser(browser, 'murat@test.com', 'Uzman ekranı');
    await expect(linked.getByRole('region', { name: 'Çocuklarım' }).getByText('Ali Demir')).toBeVisible();
    await linked.close();

    await specialists.getByRole('button', { name: 'Murat Yıldız bağlantısını kaldır' }).click();
    await specialists.getByRole('button', { name: 'Evet, kaldır' }).click();
    await expect(specialists.getByText('Murat Yıldız')).toHaveCount(0);

    const unlinked = await asUser(browser, 'murat@test.com', 'Uzman ekranı');
    await expect(
      unlinked.getByRole('region', { name: 'Çocuklarım' }).getByText('Henüz bağlı olduğunuz bir çocuk yok.')
    ).toBeVisible();
    await unlinked.close();
  });

  test('linking an email that is not a specialist shows an error', async ({ page }) => {
    await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
    const specialists = page.getByRole('region', { name: 'Uzmanlar' });

    await specialists.getByLabel('Uzmanın e-postası').fill('nobody@test.com');
    await specialists.getByRole('button', { name: 'Uzmanı bağla' }).click();

    await expect(specialists.getByRole('alert')).toBeVisible();
  });
});

test.describe('M6 documents', () => {
  test('a parent uploads and downloads a PDF, the linked specialist sees it, the child does not', async ({ page, browser }) => {
    const fileName = `rapor-${Date.now()}.pdf`;
    await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
    const documents = page.getByRole('region', { name: 'Dokümanlar' });

    await documents.getByLabel(/Dosya/).setInputFiles({
      name: fileName,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n% e2e test\n'),
    });
    await documents.getByRole('button', { name: 'Yükle' }).click();

    const row = documents.getByRole('listitem').filter({ hasText: fileName });
    await expect(row).toContainText('PDF');
    await expect(row).toContainText('Ayşe Demir');

    const downloadStarted = page.waitForEvent('download');
    await row.getByRole('button', { name: `${fileName} dosyasını indir` }).click();
    expect((await downloadStarted).suggestedFilename()).toBe(fileName);
    const specialist = await asUser(browser, 'zeynep@test.com', 'Uzman ekranı');
    await expect(specialist.getByRole('region', { name: 'Dokümanlar' }).getByText(fileName)).toBeVisible();
    await specialist.close();

    const child = await asUser(browser, 'ali@test.com', 'Çocuk ekranı');
    await expect(child.getByText('Reading time')).toBeVisible();
    await expect(child.getByRole('heading', { name: 'Dokümanlar' })).toHaveCount(0);
    await child.close();
  });

  test('a file of another type is rejected before it is sent', async ({ page }) => {
    await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
    const documents = page.getByRole('region', { name: 'Dokümanlar' });

    await documents.getByLabel(/Dosya/).setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    });

    await expect(documents.getByRole('alert')).toHaveText('Sadece PDF, JPEG ve PNG dosyaları yüklenebilir.');
  });
});