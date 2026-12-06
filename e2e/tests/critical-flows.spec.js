// @ts-check
const { test, expect } = require('@playwright/test');

// Critical flows from the SRS (section "Critical flows").
// Seed users (server/seed.js) all use the password Test1234; the specialist
// Zeynep is linked to the child Ali in the seed data.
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
async function apiStatus(page, url) {
  return page.evaluate(async (path) => {
    const session = JSON.parse(sessionStorage.getItem('synergy.session'));
    const res = await fetch(path, { headers: { Authorization: `Bearer ${session.token}` } });
    return res.status;
  }, url);
}

// Today as YYYY-MM-DD in local time, so the task is due in the current week.
function todayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test('Flow 1: a specialist assigns a task, the child completes it and the specialist sees it done', async ({ page }) => {
  const title = 'Read a picture book together';

  // The linked specialist assigns the task (FR-M4-01).
  await logIn(page, 'zeynep@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Görev ata' });
  await form.getByLabel('Görev başlığı').fill(title);
  await form.getByLabel('Gelişim alanı').selectOption('language');
  await form.getByLabel('Son tarih').fill(todayIso());
  await form.getByRole('button', { name: 'Görevi ata' }).click();
  const assigned = page.getByRole('listitem').filter({ hasText: title });
  await expect(assigned.getByText('Bekliyor')).toBeVisible();
  await logOut(page);

  // The child sees the task in their list and marks it done (FR-M4-02, FR-M4-03).
  await logIn(page, 'ali@test.com');
  await expect(page.getByRole('heading', { name: 'Çocuk ekranı' })).toBeVisible();
  const childTask = page.getByRole('listitem').filter({ hasText: title });
  await childTask.getByRole('button', { name: 'Tamamladım' }).click();
  await expect(childTask.getByText('Tamamlandı')).toBeVisible();
  await logOut(page);

  // The specialist sees the task as done (FR-M4-04).
  await logIn(page, 'zeynep@test.com');
  await expect(page.getByRole('listitem').filter({ hasText: title }).getByText('Tamamlandı')).toBeVisible();
});

// Uses the unlinked specialist Murat, so the seed link between Zeynep and Ali stays.
test('Flow 2: a parent unlinks a specialist and the specialist loses access', async ({ page }) => {
  const specialists = () => page.getByRole('region', { name: 'Uzmanlar' });
  const myChildren = () => page.getByRole('region', { name: 'Çocuklarım' });

  // The parent links Murat to Ali (FR-M2-01).
  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  await specialists().getByLabel('Uzmanın e-postası').fill('murat@test.com');
  await specialists().getByRole('button', { name: 'Uzmanı bağla' }).click();
  await expect(specialists().getByText('Murat Yıldız')).toBeVisible();
  await logOut(page);

  // While linked, Murat sees Ali and can read his tasks (FR-M2-05, FR-M2-06).
  await logIn(page, 'murat@test.com');
  await expect(myChildren().getByText('Ali Demir')).toBeVisible();
  expect(await apiStatus(page, '/api/children/1/tasks')).toBe(200);
  await logOut(page);

  // The parent removes the link after confirming (FR-M2-04).
  await logIn(page, 'ayse@test.com');
  await specialists().getByRole('button', { name: 'Murat Yıldız bağlantısını kaldır' }).click();
  await specialists().getByRole('button', { name: 'Evet, kaldır' }).click();
  await expect(specialists().getByText('Murat Yıldız')).toHaveCount(0);
  await logOut(page);

  // Ali is gone from Murat's list and the API refuses his tasks with 403 (FR-M2-05).
  await logIn(page, 'murat@test.com');
  await expect(myChildren().getByText('Henüz bağlı olduğunuz bir çocuk yok.')).toBeVisible();
  expect(await apiStatus(page, '/api/children/1/tasks')).toBe(403);
});

// The server runs in mock mode (start-server.js), so no real AI service is called.
test('Flow 3: the parent views the weekly AI summary', async ({ page }) => {
  const card = () => page.getByRole('region', { name: 'Haftalık AI özeti' });

  // The seed puts events, tasks and observations in the current week.
  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  await card().getByRole('button', { name: 'Özet oluştur' }).click();

  // FR-M8-04, FR-M8-06: the summary carries the "AI-generated" label and the mock note.
  await expect(card().getByText('AI-generated')).toBeVisible();
  await expect(card().getByText('Örnek özet (mock mod)')).toBeVisible();
  await expect(card().getByText(/Bu hafta planlanan etkinliklerin/)).toBeVisible();

  // FR-M8-04: it lists the records it was made from, as links on the same screen.
  const sources = card().getByRole('list').getByRole('link');
  await expect(sources.first()).toBeVisible();
  expect(await sources.count()).toBeGreaterThan(0);
});
