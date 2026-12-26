// @ts-check
const { test, expect } = require('@playwright/test');

// M8 feedback on the AI summary (FR-M8-09). The end-to-end server runs in mock mode.
// Seed users (server/seed.js) all use the password Test1234. Ayşe is Ali's parent,
// Zeynep is the specialist linked to Ali and Murat is not linked to him.
const PASSWORD = 'Test1234';

// Ali's id in the seed data.
const ALI = 1;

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

// Sends feedback for this week from the page with the logged-in user's token, as the
// card does, and returns the HTTP status. The week is the Monday of today in the browser.
async function sendFeedback(page, rating) {
  return page.evaluate(
    async ({ childId, rating }) => {
      const d = new Date();
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const pad = (n) => String(n).padStart(2, '0');
      const week = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const session = JSON.parse(sessionStorage.getItem('synergy.session'));
      const res = await fetch(`/api/children/${childId}/summary/feedback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ week, rating }),
      });
      return res.status;
    },
    { childId: ALI, rating }
  );
}

function card(page) {
  return page.getByRole('region', { name: 'Haftalık AI özeti' });
}

function feedback(page) {
  return card(page).getByRole('group', { name: 'Bu özet faydalı mıydı?' });
}

test('the parent and the linked specialist mark the summary as useful or wrong (FR-M8-09)', async ({ page }) => {
  // The parent makes the summary; the question is under it with nothing chosen.
  await logIn(page, 'ayse@test.com');
  await expect(page.getByRole('heading', { name: 'Ebeveyn ekranı' })).toBeVisible();
  await card(page).getByRole('button', { name: 'Özet oluştur' }).click();
  await expect(card(page).getByText('AI-generated')).toBeVisible();
  const useful = feedback(page).getByRole('button', { name: 'Faydalı' });
  const wrong = feedback(page).getByRole('button', { name: 'Yanlış' });
  await expect(useful).toHaveAttribute('aria-pressed', 'false');
  await expect(wrong).toHaveAttribute('aria-pressed', 'false');

  // The answer is saved and the chosen button is marked.
  await useful.click();
  await expect(feedback(page).getByRole('status')).toHaveText('Geri bildiriminiz kaydedildi.');
  await expect(useful).toHaveAttribute('aria-pressed', 'true');

  // The parent changes their mind.
  await wrong.click();
  await expect(wrong).toHaveAttribute('aria-pressed', 'true');
  await expect(useful).toHaveAttribute('aria-pressed', 'false');

  // A new summary starts with nothing chosen.
  await card(page).getByRole('button', { name: 'Özeti yenile' }).click();
  await expect(feedback(page).getByRole('button', { name: 'Yanlış' })).toHaveAttribute('aria-pressed', 'false');
  await logOut(page);

  // The linked specialist answers for their own summary.
  await logIn(page, 'zeynep@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  await card(page).getByRole('button', { name: 'Özet oluştur' }).click();
  await feedback(page).getByRole('button', { name: 'Yanlış' }).click();
  await expect(feedback(page).getByRole('status')).toHaveText('Geri bildiriminiz kaydedildi.');
});

test('the child and an unlinked specialist cannot send feedback (FR-M8-09)', async ({ page }) => {
  // The child has no summary card, and the API refuses them too.
  await logIn(page, 'ali@test.com');
  await expect(page.getByRole('heading', { name: 'Çocuk ekranı' })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(await sendFeedback(page, 'useful')).toBe(403);
  await logOut(page);

  // Murat is not linked to Ali.
  await logIn(page, 'murat@test.com');
  await expect(page.getByRole('heading', { name: 'Uzman ekranı' })).toBeVisible();
  expect(await sendFeedback(page, 'wrong')).toBe(403);
});
