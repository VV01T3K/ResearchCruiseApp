import {
  getGetApplicationFormAContextMockHandler,
  getUpdateApplicationFormAMockHandler,
} from '@/api/generated/mocks/applications/applications.msw.gen';
import {
  getDeleteCurrentUserPublicationsMockHandler,
  getGetCurrentUserPublicationsMockHandler,
  getImportCurrentUserPublicationsMockHandler,
} from '@/api/generated/mocks/users/users.msw.gen';
import type { Page } from '@playwright/test';
import { test, expect, applicationForms, fail } from './fixtures';
import { admin, publication } from '../data/accounts';
import { applicationId, formOptions } from '../data/forms';

test.use({ account: admin });

const deleteRoute = 'DELETE /users/me/publications';
const deleteSelected = (page: Page) => page.getByRole('button', { name: /^Usuń zaznaczone/ });

test('a Windows-1250 CSV upload submits the parsed publications and refreshes the table', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetCurrentUserPublicationsMockHandler([]),
    getImportCurrentUserPublicationsMockHandler(() => {
      network.use(getGetCurrentUserPublicationsMockHandler([publication()]));
      return { imported: 1, alreadyExisting: 0 };
    })
  );
  await page.goto('/my-publications');
  // The native file input is visually hidden behind the upload button. 0xb3 is "ł" in Windows-1250.
  await page.locator('input[type="file"]').setInputFiles({
    name: 'publications.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Numer DOI;Autorzy;Tytu\xb3 publikacji;Nazwa czasopisma;Rok;Punkty\n10.1000/example;Ada Lovelace;Salinity;Journal;2026;100',
      'binary'
    ),
  });
  await expect(page.getByRole('cell', { name: 'Salinity', exact: true })).toBeVisible();
  const { id: _, ...imported } = publication();
  expect(requests.bodies('POST /users/me/publications/import')).toEqual([[imported]]);
});

test('a publication added by saving form A shows up on return to the list', async ({ page, network }) => {
  network.use(
    ...applicationForms(),
    getGetCurrentUserPublicationsMockHandler([]),
    getUpdateApplicationFormAMockHandler(() => {
      network.use(getGetCurrentUserPublicationsMockHandler([publication()]));
      return { revision: 'AAAAAAAAB9I=' };
    })
  );
  await page.goto(`/applications/${applicationId}/formA?mode=edit`);
  await page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();
  await page.locator('a[href="/my-publications"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moje publikacje');
  await page.goBack();
  await page.goBack();
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.locator('a[href="/my-publications"]').click();
  await expect(page.getByRole('cell', { name: 'Salinity', exact: true })).toBeVisible();
});

test('form A no longer offers publications deleted from the list', async ({ page, network }) => {
  network.use(...applicationForms());
  network.use(
    getGetApplicationFormAContextMockHandler({ ...formOptions(), historicalPublications: [publication()] }),
    getGetCurrentUserPublicationsMockHandler([publication()]),
    getDeleteCurrentUserPublicationsMockHandler(() =>
      network.use(
        getGetApplicationFormAContextMockHandler({ ...formOptions(), historicalPublications: [] }),
        getGetCurrentUserPublicationsMockHandler([])
      )
    )
  );
  await page.goto(`/applications/${applicationId}/formA?mode=edit`);
  const option = page.getByRole('option', { name: /Salinity/ });
  await page.getByRole('combobox', { name: 'Dodaj historyczną publikację' }).click();
  await expect(option).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();
  await page.locator('a[href="/my-publications"]').click();
  await page.locator('thead').getByRole('checkbox', { disabled: false }).check();
  await deleteSelected(page).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Usuń/ }).click();
  await expect(page.getByRole('cell', { name: 'Salinity', exact: true })).toHaveCount(0);
  await page.goBack();
  await page.goBack();
  await page.getByRole('combobox', { name: 'Dodaj historyczną publikację' }).click();
  await expect(page.getByLabel('Szukaj na liście')).toBeVisible();
  await expect(option).toHaveCount(0);
});

test('publications can be deleted one at a time or all ticked in one request after confirmation', async ({
  page,
  network,
  requests,
}) => {
  const [first, ...others] = ['Salinity', 'Temperature', 'Currents'].map((title, i) => ({
    ...publication(),
    id: `${i}8888888-8888-4888-8888-888888888888`,
    title,
  }));
  network.use(
    getGetCurrentUserPublicationsMockHandler([first, ...others]),
    getDeleteCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler(others)))
  );
  await page.goto('/my-publications');
  await expect(deleteSelected(page)).toBeDisabled();
  await page
    .getByRole('row')
    .filter({ hasText: first.title })
    .getByRole('button', { name: 'Usuń', exact: true })
    .click();
  const confirmation = page.getByRole('dialog');
  await expect(confirmation).toContainText(first.title);
  expect(requests.bodies(deleteRoute)).toEqual([]);
  await confirmation.getByRole('button', { name: /^Usuń/ }).click();
  await expect(page.getByRole('cell', { name: first.title, exact: true })).toHaveCount(0);
  expect(requests.bodies(deleteRoute)).toEqual([[first.id]]);

  network.use(
    getDeleteCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([])))
  );
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie publikacje' }).check();
  await expect(deleteSelected(page)).toContainText('2');
  await deleteSelected(page).click();
  await expect(confirmation.getByRole('heading')).toContainText('2');
  await confirmation.getByRole('button', { name: /^Usuń/ }).click();
  await expect(page.getByRole('cell', { name: others[0].title, exact: true })).toHaveCount(0);
  await expect(confirmation).toBeHidden();
  expect(requests.bodies(deleteRoute)).toEqual([[first.id], others.map(({ id }) => id)]);
});

test('a failed delete keeps the pop-up and the ticked publications so it can be repeated', async ({
  page,
  network,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  network.use(
    getGetCurrentUserPublicationsMockHandler([publication()]),
    getDeleteCurrentUserPublicationsMockHandler(async () => {
      await held;
      fail(500)();
    })
  );
  await page.goto('/my-publications');
  const row = page.getByRole('row').filter({ hasText: publication().title! });
  await row.getByRole('checkbox').check();
  await deleteSelected(page).click();
  const confirmation = page.getByRole('dialog', { name: 'Czy na pewno chcesz usunąć publikację?' });
  const confirm = confirmation.getByRole('button', { name: /^Usuń/ });
  await confirm.click();

  await expect(confirm).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeVisible();
  release();
  await expect(page.getByText('Nie udało się usunąć publikacji')).toBeVisible();

  network.use(
    getDeleteCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([])))
  );
  await confirm.click();
  await expect(confirmation).toBeHidden();
  await expect(row).toHaveCount(0);
});

test('deleting selected publications leaves selected rows hidden by a filter alone', async ({
  page,
  network,
  requests,
}) => {
  const first = publication();
  const second = { ...publication(), id: '88888888-8888-4888-8888-888888888888', title: 'Temperature' };
  network.use(
    getGetCurrentUserPublicationsMockHandler([first, second]),
    getDeleteCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([first])))
  );
  await page.goto('/my-publications');
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie publikacje' }).check();
  await page.getByRole('button', { name: 'Sortuj i filtruj: Tytuł' }).click();
  await page.getByRole('checkbox', { name: second.title, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('cell', { name: first.title!, exact: true })).toHaveCount(0);

  await deleteSelected(page).click();
  const confirmation = page.getByRole('dialog', { name: 'Czy na pewno chcesz usunąć publikację?' });
  await expect(confirmation).toContainText(second.title);
  await confirmation.getByRole('button', { name: /^Usuń/ }).click();
  await expect(confirmation).toBeHidden();
  await page.getByRole('button', { name: 'Wyczyść filtry' }).click();
  await expect(page.getByRole('cell', { name: first.title!, exact: true })).toBeVisible();
  expect(requests.bodies(deleteRoute)).toEqual([[second.id]]);
});

test('a missing journal is called "Brak" in the filter list and in the active filter', async ({ page, network }) => {
  network.use(
    getGetCurrentUserPublicationsMockHandler([
      publication(),
      { ...publication(), id: '88888888-8888-4888-8888-888888888888', magazine: null },
    ])
  );
  await page.goto('/my-publications');
  await page.getByRole('button', { name: 'Sortuj i filtruj: Czasopismo' }).click();
  await page.getByRole('checkbox', { name: 'Brak', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Aktywne filtry' })).toContainText('Brak');
});

test('a publication deleted and imported again is not selected', async ({ page, network }) => {
  network.use(
    getGetCurrentUserPublicationsMockHandler([publication()]),
    getDeleteCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([]))),
    getImportCurrentUserPublicationsMockHandler(() => {
      network.use(getGetCurrentUserPublicationsMockHandler([publication()]));
      return { imported: 1, alreadyExisting: 0 };
    })
  );
  await page.goto('/my-publications');
  const row = page.getByRole('row').filter({ hasText: publication().title! });
  await row.getByRole('checkbox').check();
  await deleteSelected(page).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Usuń/ }).click();
  await expect(row).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'publications.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Numer DOI;Autorzy;Tytuł publikacji;Nazwa czasopisma;Rok;Punkty\n10.1000/example;Ada Lovelace;Salinity;Journal;2026;100'
    ),
  });
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  await expect(deleteSelected(page)).toBeDisabled();
});
