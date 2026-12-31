import {
  getGetApplicationFormAContextMockHandler,
  getUpdateApplicationFormAMockHandler,
} from '@/api/generated/mocks/applications/applications.msw.gen';
import {
  getDeleteAllCurrentUserPublicationsMockHandler,
  getDeleteCurrentUserPublicationMockHandler,
  getGetCurrentUserPublicationsMockHandler,
  getImportCurrentUserPublicationsMockHandler,
} from '@/api/generated/mocks/users/users.msw.gen';
import { test, expect, applicationForms, fail } from './fixtures';
import { admin, publication } from '../data/accounts';
import { applicationId, formOptions } from '../data/forms';

test.use({ account: admin });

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
    getDeleteCurrentUserPublicationMockHandler(() =>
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
  await page.getByRole('button', { name: 'Usuń zaznaczone publikacje' }).click();
  await expect(page.getByRole('cell', { name: 'Salinity', exact: true })).toHaveCount(0);
  await page.goBack();
  await page.goBack();
  await page.getByRole('combobox', { name: 'Dodaj historyczną publikację' }).click();
  await expect(page.getByLabel('Szukaj na liście')).toBeVisible();
  await expect(option).toHaveCount(0);
});

test('publications can be deleted one at a time or all at once after confirmation', async ({
  page,
  network,
  requests,
}) => {
  const first = publication();
  const second = { ...publication(), id: '88888888-8888-4888-8888-888888888888', title: 'Temperature' };
  network.use(
    getGetCurrentUserPublicationsMockHandler([first, second]),
    getDeleteCurrentUserPublicationMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([second]))),
    getDeleteAllCurrentUserPublicationsMockHandler(() => network.use(getGetCurrentUserPublicationsMockHandler([])))
  );
  await page.goto('/my-publications');
  await page
    .getByRole('row')
    .filter({ hasText: first.title! })
    .getByRole('button', { name: 'Usuń', exact: true })
    .click();
  await expect(page.getByRole('cell', { name: first.title!, exact: true })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: second.title, exact: true })).toBeVisible();
  expect(requests.bodies(`DELETE /users/me/publications/${first.id}`)).toHaveLength(1);

  await page.getByRole('button', { name: 'Usuń wszystkie publikacje' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Czy na pewno chcesz usunąć wszystkie publikacje?' });
  await expect(confirmation).toBeVisible();
  expect(requests.bodies('DELETE /users/me/publications')).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Usuń wszystkie publikacje' }).click();
  await expect(page.getByRole('cell', { name: second.title, exact: true })).toHaveCount(0);
  expect(requests.bodies('DELETE /users/me/publications')).toHaveLength(1);
});

test('a partly failed bulk delete reports one error and keeps the failed row selected', async ({
  page,
  network,
  requests,
}) => {
  const first = publication();
  const second = { ...publication(), id: '88888888-8888-4888-8888-888888888888', title: 'Temperature' };
  let releaseFirst!: () => void;
  const firstHeld = new Promise<void>((resolve) => (releaseFirst = resolve));
  network.use(
    getGetCurrentUserPublicationsMockHandler([first, second]),
    getDeleteCurrentUserPublicationMockHandler(async ({ params }) => {
      if (params.publicationId === first.id) {
        await firstHeld;
        fail(500)();
      }
      network.use(getGetCurrentUserPublicationsMockHandler([first]));
    })
  );
  await page.goto('/my-publications');
  for (const title of [first.title!, second.title]) {
    await page.getByRole('row').filter({ hasText: title }).getByRole('checkbox').check();
  }
  const deleteSelected = page.getByRole('button', { name: 'Usuń zaznaczone publikacje' });
  await deleteSelected.click();

  await expect(deleteSelected).toBeDisabled();
  expect(requests.bodies(`DELETE /users/me/publications/${second.id}`)).toHaveLength(0);
  releaseFirst();
  await expect(page.getByRole('cell', { name: second.title, exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Powiadomienia' }).getByText('Nie udało się usunąć 1 z 2 zaznaczonych publikacji')
  ).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: first.title! }).getByRole('checkbox')).toBeChecked();
});
