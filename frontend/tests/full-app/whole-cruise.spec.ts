import { expect, test, type Page } from '@playwright/test';
import { emailLink, signIn, signOut } from './fixtures';

async function choose(page: Page, list: string, option: string) {
  await page.getByRole('combobox', { name: list }).click();
  await page.getByRole('option', { name: option }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

async function pickDate(page: Page, field: string, date: Date) {
  await page.getByRole('button', { name: field }).click();
  const calendar = page.getByRole('dialog', { name: 'Wybierz datę' });
  await expect(calendar).toBeVisible();
  const month = date.toLocaleDateString('pl-PL', { month: '2-digit', year: 'numeric' });
  while (!(await calendar.getByRole('button', { name: month }).isVisible())) {
    await calendar.getByRole('button', { name: 'Następny miesiąc' }).click();
  }
  await calendar.getByRole('button', { name: String(date.getDate()), exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
}

test('A cruise goes from the application to the points for its effects', async ({ page }) => {
  const id = crypto.randomUUID().slice(0, 8);
  const thesis = `Praca o planktonie ${id}`;
  const cruiseTitle = `Rejs ${id}`;
  const supervisor = `przelozony-${id}@test.example`;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth() + 1, 10);
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 12);

  await test.step('The cruise manager sends Form A', async () => {
    await signIn(page, 'cruiseManager');
    await page.goto('/applications/new');

    await choose(page, 'Zastępca kierownika rejsu', 'Zastępca Zastępczy');
    await choose(page, 'Rok', String(start.getFullYear()));
    await choose(page, 'Wybierz sposób określenia terminu rejsu', 'Dokładny termin');
    await pickDate(page, 'Dokładny termin rozpoczęcia rejsu', start);
    await pickDate(page, 'Dokładny termin zakończenia rejsu', end);
    await page.getByRole('textbox', { name: 'Liczba planowanych dób rejsowych' }).fill('2');
    await choose(page, 'Statek na potrzeby badań będzie wykorzystywany', 'całą dobę');
    await choose(page, 'Dodaj rejon', 'Zatoka Gdańska');
    await choose(page, 'Cel rejsu', 'Naukowy');
    await page.getByRole('textbox', { name: /^Opis\b/ }).fill('Pobranie próbek planktonu');
    await choose(page, 'Dodaj nowe zadanie badawcze', 'Praca magisterska');
    await page.getByRole('textbox', { name: 'Autor' }).fill('Anna Testowa');
    await page.getByRole('textbox', { name: 'Tytuł' }).fill(thesis);
    await choose(page, 'Dodaj jednostkę UG', 'Wydział Oceanografii i Geografii');
    await page.getByRole('textbox', { name: 'Liczba pracowników, wiersz 1' }).fill('3');
    await page.getByRole('textbox', { name: 'Adres e-mail przełożonego' }).fill(supervisor);
    await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
    await expect(page).toHaveURL('/');
  });

  const number = await test.step('The supervisor accepts from the link in the e-mail', async () => {
    await signOut(page);
    await page.goto(await emailLink(supervisor));
    await expect(page.getByRole('textbox', { name: 'Tytuł' })).toHaveValue(thesis);
    await page.getByRole('button', { name: 'Zaakceptuj', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Zaakceptuj' }).click();
    const accepted = page.getByText(/^Zgłoszenie nr \S+ zostało zaakceptowane$/);
    await expect(accepted).toBeVisible();
    return (await accepted.innerText()).split(' ')[2];
  });
  const cruise = page.getByRole('row').filter({ hasText: cruiseTitle });
  const application = page.getByRole('row').filter({ has: page.getByRole('cell', { name: number, exact: true }) });

  await test.step('The office accepts the application', async () => {
    await signIn(page, 'shipowner');
    await page.goto('/applications');
    await expect(application.getByText('Zaakceptowane przez przełożonego')).toBeVisible();
    await application.getByRole('link', { name: 'Szczegóły' }).click();
    const accept = page.getByRole('button', { name: 'Zaakceptuj zgłoszenie' });
    await accept.click();
    await expect(accept).toBeHidden();
    await page.goto('/applications');
    await expect(application.getByText('Zaakceptowane', { exact: true })).toBeVisible();
    await expect(application.getByText('50 pkt.', { exact: true })).toBeVisible();
  });

  await test.step('The office plans and confirms the cruise', async () => {
    await page.goto('/cruises/new');
    await page.getByRole('button', { name: 'Dodaj nowe zgłoszenie' }).click();
    await application.getByRole('button', { name: 'Dodaj' }).click();
    await page.getByRole('textbox', { name: 'Tytuł rejsu' }).fill(cruiseTitle);
    await pickDate(page, 'Data rozpoczęcia rejsu', start);
    await pickDate(page, 'Data zakończenia rejsu', end);
    await choose(page, 'Kierownik główny', 'Kierownik Kierowniczy');
    await choose(page, 'Zastępca kierownika głównego', 'Zastępca Zastępczy');
    await page.getByRole('button', { name: 'Zapisz' }).click();
    await cruise.getByRole('link', { name: 'Szczegóły' }).click();
    await page.getByRole('button', { name: 'Potwierdź rejs' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Potwierdź rejs' }).click();
    await expect(page.getByRole('button', { name: 'Zakończ rejs' })).toBeVisible();
  });

  await test.step('The cruise manager sends Form B', async () => {
    await signIn(page, 'cruiseManager');
    await page.goto('/applications');
    await application.getByRole('link', { name: 'Wypełnij' }).click();
    await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
    await expect(application.getByText('Formularz B wypełniony')).toBeVisible();
  });

  await test.step('The office ends the cruise', async () => {
    await signIn(page, 'shipowner');
    await page.goto('/cruises');
    await cruise.getByRole('link', { name: 'Szczegóły' }).click();
    await page.getByRole('button', { name: 'Zakończ rejs' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'jako zakończony' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.goto('/cruises');
    await expect(cruise.getByText('Zakończony')).toBeVisible();
  });

  await test.step('The cruise manager sends Form C with the finished thesis', async () => {
    await signIn(page, 'cruiseManager');
    await page.goto('/applications');
    await application.getByRole('link', { name: 'Wypełnij formularz C' }).click();
    await page.getByRole('checkbox', { name: 'Zrealizowane' }).click();
    await page.getByRole('checkbox', { name: 'Czy naliczyć punkty kierownikowi?' }).click();
    await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
    await expect(application.getByText('Rozliczone')).toBeVisible();
  });

  await test.step('The cruise manager gets the points for the thesis', async () => {
    await page.goto('/cruise-effects');
    await expect(page.getByRole('row', { name: thesis }).getByText('50 pkt.', { exact: true })).toBeVisible();
  });
});
