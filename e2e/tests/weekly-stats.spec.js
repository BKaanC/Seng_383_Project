// M7 – Weekly statistics (FR-M7-01, FR-M7-02, FR-M7-04).
// M4 is covered by critical flow 1 in critical-flows.spec.js.
const { test, expect } = require('@playwright/test');

const PASSWORD = 'Test1234';

async function logIn(page, email, heading) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

async function logOut(page) {
  await page.getByRole('button', { name: 'Çıkış yap' }).click();
  await expect(page.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
}

// Reads "Bu hafta tamamlanan görevler: %50 (1/2)" and returns { done, total }.
async function readTotal(stats) {
  const line = stats.getByText(/Bu hafta tamamlanan görevler: %\d+ \(\d+\/\d+\)/);
  await expect(line).toBeVisible();
  const [, done, total] = (await line.textContent()).match(/\((\d+)\/(\d+)\)/);
  return { done: Number(done), total: Number(total) };
}

function rateText(done, total) {
  return `%${Math.round((done / total) * 100)} (${done}/${total})`;
}

// The seed puts three tasks in the current week; "Read for 20 minutes" (language) is pending.
test('M7: the weekly statistics change when the child completes a task', async ({ page }) => {
  const stats = () => page.getByRole('region', { name: 'Haftalık istatistik' });

  // The parent sees the completion rate in total and for each area (FR-M7-01, FR-M7-02).
  await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
  const before = await readTotal(stats());
  expect(before.total).toBeGreaterThan(before.done);
  await expect(stats().getByRole('list', { name: 'Alanlara göre tamamlama' }).getByRole('listitem')).toHaveCount(5);
  await expect(stats().getByRole('meter', { name: 'Dil' })).toBeVisible();
  await logOut(page);

  // The child does not see the statistics (FR-M7-04) and completes a task (FR-M4-03).
  await logIn(page, 'ali@test.com', 'Çocuk ekranı');
  await expect(stats()).toHaveCount(0);
  const task = page.getByRole('listitem').filter({ hasText: 'Read for 20 minutes' });
  await task.getByRole('button', { name: 'Tamamladım' }).click();
  await expect(task.getByText('Tamamlandı')).toBeVisible();
  await logOut(page);

  // The parent sees one more task done in total.
  await logIn(page, 'ayse@test.com', 'Ebeveyn ekranı');
  await expect(stats().getByText(`Bu hafta tamamlanan görevler: ${rateText(before.done + 1, before.total)}`)).toBeVisible();
});
