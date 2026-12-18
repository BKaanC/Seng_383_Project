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

  // It is first in the list, newest first (FR-M5-03).
  const first = observations(page).getByRole('listitem').first();
  await expect(first).toContainText(text);
  await expect(first).toContainText(`Motor · ${shown} · Zeynep`);
  await expect(first.getByText(/Düzenlendi/)).toHaveCount(0);

  // The specialist edits their own observation and it is marked as edited (FR-M5-02).
  await first.getByRole('button', { name: 'Düzenle' }).click();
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
