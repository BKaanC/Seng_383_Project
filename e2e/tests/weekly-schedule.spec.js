// @ts-check
const { test, expect } = require('@playwright/test');

// M3 weekly schedule from the SRS (FR-M3-01 … FR-M3-06).
// Seed users (server/seed.js) all use the password Test1234. Ayşe is Ali's parent.
const PASSWORD = 'Test1234';

async function logIn(page, email) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
}

async function logOut(page) {
  await page.getByRole('button', { name: 'Çıkış yap' }).click();
  await expect(page.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
}

// The weekly schedule is the region with the week buttons; its name is the week shown.
function schedule(page) {
  return page.getByRole('region').filter({ has: page.getByRole('button', { name: 'Sonraki hafta →' }) });
}

test('a parent adds an event, moves between weeks and the child sees it without edit buttons', async ({ page }) => {
  const title = 'Swimming lesson';

  // The parent adds an event for today; the form starts with today's date (FR-M3-01).
  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Etkinlik ekle' });
  await form.getByLabel('Başlık').fill(title);
  await form.getByLabel('Başlangıç').fill('16:00');
  await form.getByLabel('Bitiş').fill('17:00');
  await form.getByRole('button', { name: 'Ekle' }).click();
  await expect(form.getByRole('status')).toHaveText(`"${title}" eklendi.`);

  // The event is in this week's schedule (FR-M3-02).
  const thisWeek = await page.locator('#weekly-schedule-title').textContent();
  await expect(schedule(page).getByText(title)).toBeVisible();
  await expect(schedule(page).getByText('16:00–17:00').first()).toBeVisible();

  // The next week does not show it; going back shows it again (FR-M3-03).
  await schedule(page).getByRole('button', { name: 'Sonraki hafta →' }).click();
  await expect(page.locator('#weekly-schedule-title')).not.toHaveText(thisWeek ?? '');
  await expect(schedule(page).getByText(title)).toHaveCount(0);
  await schedule(page).getByRole('button', { name: '← Önceki hafta' }).click();
  await expect(page.locator('#weekly-schedule-title')).toHaveText(thisWeek ?? '');
  await expect(schedule(page).getByText(title)).toBeVisible();
  await logOut(page);

  // The child sees the event but cannot add, edit or delete events (FR-M3-01, FR-M3-06).
  await logIn(page, 'ali@test.com');
  await expect(page.getByRole('heading', { name: 'Çocuk ekranı' })).toBeVisible();
  await expect(schedule(page).getByText(title)).toBeVisible();
  await expect(page.getByRole('form', { name: 'Etkinlik ekle' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: `${title} etkinliğini düzenle` })).toHaveCount(0);
  await expect(page.getByRole('button', { name: `${title} etkinliğini sil` })).toHaveCount(0);
});
