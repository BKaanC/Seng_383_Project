// @ts-check
const { test, expect } = require('@playwright/test');

// M5 observations from the SRS (FR-M5-01 … FR-M5-06).
// Seed users (server/seed.js) all use the password Test1234. Zeynep is the specialist
// linked to Ali, Ayşe is Ali's parent.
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

// Calls the API from the page with the logged-in user's token, as the screens do,
// and returns the HTTP status.
async function apiStatus(page, url, method = 'GET', body = undefined) {
  return page.evaluate(
    async ({ path, method, body }) => {
      const session = JSON.parse(sessionStorage.getItem('synergy.session'));
      const res = await fetch(path, {
        method,
        headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return res.status;
    },
    { path: url, method, body }
  );
}

// Ali's id in the seed data.
const ALI = 1;

function observations(page) {
  return page.getByRole('region', { name: 'Gözlemler' });
}

// Today as YYYY-MM-DD in local time, and as the list shows it (dd.mm.yyyy).
function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    shown: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`,
  };
}

// The tests share one database, and an observation added by an earlier run (or a retry)
// stays, so every run uses its own text.
function uniqueText(text) {
  return `${text} (${Date.now()})`;
}

test('a linked specialist adds and edits an observation and the parent sees it as edited', async ({ page }) => {
  const text = uniqueText('Built a tower of six blocks.');
  const newText = uniqueText('Built a tower of eight blocks on his own.');
  const { iso, shown } = today();

  // The linked specialist adds an observation (FR-M5-01).
  await logIn(page, 'zeynep@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  const form = observations(page).getByRole('form', { name: 'Gözlem ekle' });
  await form.getByLabel('Gelişim alanı').selectOption('motor');
  await form.getByLabel('Gözlem tarihi').fill(iso);
  await form.getByRole('textbox', { name: 'Gözlem', exact: true }).fill(text);
  await form.getByRole('button', { name: 'Gözlemi kaydet' }).click();

  // It is in the list with its area, date and author (FR-M5-03). The list is sorted by
  // the observation date, so it is found by its text: on a Monday or Tuesday the seed's
  // Wednesday observation comes before it.
  const added = observations(page).getByRole('listitem').filter({ hasText: text });
  await expect(added).toHaveCount(1);
  await expect(added).toContainText(`Motor · ${shown} · Zeynep`);
  await expect(added.getByText(/Düzenlendi/)).toHaveCount(0);

  // The specialist edits their own observation and it is marked as edited (FR-M5-02).
  await added.getByRole('button', { name: 'Düzenle' }).click();
  const editForm = observations(page).getByRole('form', { name: 'Gözlemi düzenle' });
  await editForm.getByRole('textbox', { name: 'Gözlem', exact: true }).fill(newText);
  await editForm.getByRole('button', { name: 'Değişiklikleri kaydet' }).click();
  await expect(editForm).toHaveCount(0);
  const edited = observations(page).getByRole('listitem').filter({ hasText: newText });
  await expect(edited.getByText(`Düzenlendi (${shown})`)).toBeVisible();
  await expect(observations(page).getByText(text)).toHaveCount(0);
  await logOut(page);

  // The parent sees the edited observation but cannot add or edit (FR-M5-03).
  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  const seen = observations(page).getByRole('listitem').filter({ hasText: newText });
  await expect(seen.getByText(`Düzenlendi (${shown})`)).toBeVisible();
  await expect(observations(page).getByRole('form', { name: 'Gözlem ekle' })).toHaveCount(0);
  await expect(observations(page).getByRole('button', { name: 'Düzenle' })).toHaveCount(0);
});

test('the child and an unlinked specialist cannot see the observations (FR-M5-04)', async ({ page }) => {
  // The child has no observations section, and the API refuses them too.
  await logIn(page, 'ali@test.com');
  await expect(page.getByRole('heading', { name: 'Çocuk ekranı' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gözlemler' })).toHaveCount(0);
  expect(await apiStatus(page, `/api/children/${ALI}/observations`)).toBe(403);
  await logOut(page);

  // Murat is not linked to Ali, so he can neither read nor add observations.
  await logIn(page, 'murat@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  expect(await apiStatus(page, `/api/children/${ALI}/observations`)).toBe(403);
  const observation = { area: 'social', observedOn: today().iso, text: 'Played with a friend.' };
  expect(await apiStatus(page, `/api/children/${ALI}/observations`, 'POST', observation)).toBe(403);
});

test('an observation without text is not saved (FR-M5-06)', async ({ page }) => {
  await logIn(page, 'zeynep@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  const items = observations(page).getByRole('listitem');
  await expect(items.first()).toBeVisible();
  const before = await items.count();

  // The form stops it with a message in Turkish.
  const form = observations(page).getByRole('form', { name: 'Gözlem ekle' });
  await form.getByLabel('Gözlem tarihi').fill(today().iso);
  await form.getByRole('textbox', { name: 'Gözlem', exact: true }).fill('   ');
  await form.getByRole('button', { name: 'Gözlemi kaydet' }).click();
  await expect(form.getByRole('alert')).toHaveText('Gözlem metnini yazın.');
  await expect(items).toHaveCount(before);

  // The server rejects it as well.
  const empty = { area: 'social', observedOn: today().iso, text: '   ' };
  expect(await apiStatus(page, `/api/children/${ALI}/observations`, 'POST', empty)).toBe(400);
});
