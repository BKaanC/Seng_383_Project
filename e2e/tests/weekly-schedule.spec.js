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

// The tests share one database, and an event added by an earlier run (or a retry) stays,
// so every run uses its own event titles.
function uniqueTitle(name) {
  return `${name} ${Date.now()}`;
}

test('a parent adds an event, moves between weeks and the child sees it without edit buttons', async ({ page }) => {
  const title = uniqueTitle('Swimming lesson');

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

test('a parent edits their own event and deletes it after confirming (FR-M3-06)', async ({ page }) => {
  const title = uniqueTitle('Music class');
  const newTitle = `${title} with grandma`;

  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Etkinlik ekle' });
  await form.getByLabel('Başlık').fill(title);
  await form.getByLabel('Başlangıç').fill('10:00');
  await form.getByLabel('Bitiş').fill('11:00');
  await form.getByRole('button', { name: 'Ekle' }).click();
  await expect(schedule(page).getByText(title, { exact: true })).toBeVisible();

  // The parent changes the title and the end time of their own event.
  await page.getByRole('button', { name: `${title} etkinliğini düzenle` }).click();
  const editForm = page.getByRole('form', { name: 'Etkinliği düzenle' });
  await editForm.getByLabel('Başlık').fill(newTitle);
  await editForm.getByLabel('Bitiş').fill('11:30');
  await editForm.getByRole('button', { name: 'Kaydet' }).click();
  await expect(editForm).toHaveCount(0);
  await expect(schedule(page).getByText(newTitle, { exact: true })).toBeVisible();
  await expect(schedule(page).getByText('10:00–11:30')).toBeVisible();

  // Deleting asks first; cancelling keeps the event.
  await page.getByRole('button', { name: `${newTitle} etkinliğini sil` }).click();
  const confirm = page.getByRole('group', { name: 'Silme onayı' });
  await expect(confirm.getByText('Bu etkinlik silinsin mi?')).toBeVisible();
  await confirm.getByRole('button', { name: 'Vazgeç' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(schedule(page).getByText(newTitle, { exact: true })).toBeVisible();

  // Confirming deletes it, and it stays deleted after the page is loaded again.
  await page.getByRole('button', { name: `${newTitle} etkinliğini sil` }).click();
  await confirm.getByRole('button', { name: 'Evet, sil' }).click();
  await expect(schedule(page).getByText(newTitle, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(schedule(page).getByText('Reading time')).toBeVisible();
  await expect(schedule(page).getByText(newTitle, { exact: true })).toHaveCount(0);

  // Only the user who added an event gets the buttons: Ayşe added "Reading time",
  // Zeynep added "Speech therapy session".
  await expect(page.getByRole('button', { name: 'Reading time etkinliğini düzenle' })).toBeVisible();
  await expect(schedule(page).getByText('Speech therapy session')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speech therapy session etkinliğini düzenle' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Speech therapy session etkinliğini sil' })).toHaveCount(0);
});
