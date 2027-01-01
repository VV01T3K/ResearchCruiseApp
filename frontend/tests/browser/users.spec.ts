import type { Page } from '@playwright/test';
import {
  getAcceptUserMockHandler,
  getCreateUserMockHandler,
  getDeactivateUserMockHandler,
  getDeleteUserMockHandler,
  getGetUserAssignmentsMockHandler,
  getGetUsersMockHandler,
  getReplaceUserRoleMockHandler,
  getUpdateUserMockHandler,
} from '@/api/generated/mocks/users/users.msw.gen';
import type { UserResponse } from '@/api/generated/schemas';
import { test, expect, fail } from './fixtures';
import { admin, deputy, outsider } from '../data/accounts';
import { applicationId } from '../data/forms';

test.use({ account: admin });

// The select-all checkbox is the header row's only editable checkbox.
const selectAll = (page: Page) => page.locator('thead').getByRole('checkbox', { disabled: false }).check();

// Shorter than an error toast stays up, so one cannot expire unnoticed.
const expectNoToast = (page: Page) =>
  expect(page.getByRole('region', { name: 'Powiadomienia' }).getByRole('dialog')).toHaveCount(0, { timeout: 2000 });

const cruiseManager = (changes: Partial<UserResponse> = {}): UserResponse => ({
  ...deputy,
  roles: ['CruiseManager'],
  accepted: true,
  emailConfirmed: true,
  ...changes,
});

const noAssignments = getGetUserAssignmentsMockHandler({ applications: [], cruises: [], closedCount: 0 });

test('an administrator creates a user, then edits them and sees the refreshed record', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetUsersMockHandler([]),
    getCreateUserMockHandler(() => network.use(getGetUsersMockHandler([cruiseManager()]))),
    getUpdateUserMockHandler(() => network.use(getGetUsersMockHandler([cruiseManager({ firstName: 'Updated' })])))
  );
  await page.goto('/user-management');
  await page.getByRole('button', { name: 'Dodaj użytkownika' }).click();
  await page.getByLabel('Imię', { exact: true }).fill(deputy.firstName);
  await page.getByLabel('Nazwisko', { exact: true }).fill(deputy.lastName);
  await page.getByLabel('E-mail', { exact: true }).fill(deputy.email);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Kierownik' }).click();
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();

  const row = page.getByRole('row').filter({ hasText: deputy.email });
  await row.getByRole('button', { name: 'Edytuj' }).click();
  await page.getByLabel('Imię', { exact: true }).fill('Updated');
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(row).toContainText('Updated Hopper');

  expect(requests.bodies('POST /users')).toEqual([
    { email: deputy.email, firstName: deputy.firstName, lastName: deputy.lastName, roles: ['CruiseManager'] },
  ]);
  expect(requests.bodies(`PATCH /users/${deputy.id}`)).toEqual([
    { email: deputy.email, firstName: 'Updated', lastName: deputy.lastName },
  ]);
});

for (const { action, accepted, button, route, handler } of [
  {
    action: 'acceptance',
    accepted: false,
    button: 'Zaakceptuj konto użytkownika',
    route: `PUT /users/${deputy.id}/acceptance`,
    handler: getAcceptUserMockHandler,
  },
  {
    action: 'deactivation',
    accepted: true,
    button: 'Cofnij akceptację konta',
    route: `DELETE /users/${deputy.id}/acceptance`,
    handler: getDeactivateUserMockHandler,
  },
]) {
  test(`a failed account ${action} is explained and can be retried`, async ({ page, network, requests }) => {
    network.use(
      getGetUsersMockHandler([cruiseManager({ accepted })]),
      noAssignments,
      handler(fail(503, { detail: 'Spróbuj ponownie później' }), { once: true }),
      handler()
    );
    await page.goto('/user-management');
    await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
    const toggle = page.getByRole('button', { name: button, exact: true });
    await toggle.click();
    await expect(page.getByRole('alert')).toContainText('Spróbuj ponownie później');
    await expectNoToast(page);
    // A failed action stays blocked until its error is dismissed.
    await expect(toggle).toBeDisabled();
    await page.getByRole('alert').getByRole('button', { name: 'Zamknij' }).click();

    await toggle.click();
    await expect(toggle).toHaveCount(0);
    expect(requests.bodies(route)).toHaveLength(2);
  });
}

test('repeated invalid Add submissions focus the email field, and a failed add can be retried', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetUsersMockHandler([]),
    getCreateUserMockHandler(fail(503, { detail: 'Spróbuj ponownie później' }), { once: true }),
    getCreateUserMockHandler()
  );
  await page.goto('/user-management');
  await page.getByRole('button', { name: 'Dodaj użytkownika' }).click();
  await page.getByLabel('Imię', { exact: true }).fill(deputy.firstName);
  await page.getByLabel('Nazwisko', { exact: true }).fill(deputy.lastName);
  const email = page.getByLabel('E-mail', { exact: true });
  await email.fill('x');
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Kierownik' }).click();

  const add = page.getByRole('button', { name: 'Dodaj', exact: true });
  await add.click();
  await expect(page.getByText('Niepoprawny adres e-mail')).toBeVisible();
  await add.click();
  await expect(email).toBeFocused();
  expect(requests.bodies('POST /users')).toEqual([]);

  await email.fill(deputy.email);
  await add.click();
  await expect(page.getByRole('alert')).toContainText('Spróbuj ponownie później');
  await expectNoToast(page);
  await add.click();
  await expect(add).toHaveCount(0);
  expect(requests.bodies('POST /users')).toHaveLength(2);
});

test('a user is deactivated, then deleted only after the deletion is confirmed', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetUsersMockHandler([cruiseManager()]),
    noAssignments,
    getDeactivateUserMockHandler(() => network.use(getGetUsersMockHandler([cruiseManager({ accepted: false })]))),
    getDeleteUserMockHandler(() => network.use(getGetUsersMockHandler([])))
  );
  await page.goto('/user-management');
  const row = page.getByRole('row').filter({ hasText: deputy.email });
  const dialog = page.getByRole('dialog', { name: 'Edytuj użytkownika' });
  await row.getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('button', { name: 'Cofnij akceptację konta' }).click();
  await expect(dialog).toBeHidden();
  expect(requests.bodies(`DELETE /users/${deputy.id}/acceptance`)).toHaveLength(1);

  await row.getByRole('button', { name: 'Edytuj' }).click();
  await expect(dialog.getByText('Niezaakceptowane', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Usuń', exact: true }).click();
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Czy na pewno?' }).click();
  await expect(row).toHaveCount(0);
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(1);
});

test('demoting, deactivating or deleting a manager of active records warns and needs a second click', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetUsersMockHandler([cruiseManager()]),
    getGetUserAssignmentsMockHandler({
      applications: [{ id: applicationId, number: '12', isDeputy: false, status: 'formBRequired' }],
      cruises: [{ id: applicationId, number: '2030/1', isDeputy: true, status: 'confirmed' }],
      closedCount: 2,
    }),
    getUpdateUserMockHandler(),
    getReplaceUserRoleMockHandler(),
    getDeactivateUserMockHandler(),
    getDeleteUserMockHandler()
  );
  await page.goto('/user-management');
  const row = page.getByRole('row').filter({ hasText: deputy.email });
  const dialog = page.getByRole('dialog', { name: 'Edytuj użytkownika' });
  const warning = dialog.getByRole('alert');
  await row.getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Gość' }).click();
  await dialog.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(warning).toContainText('Zgłoszenie nr 12 (kierownik)');
  await expect(warning).toContainText('Rejs nr 2030/1 (zastępca)');
  await expect(warning).toContainText('Zamknięte zgłoszenia i rejsy (2)');
  expect(requests.bodies(`PATCH /users/${deputy.id}`)).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Zmień rolę mimo to' }).click();
  await expect(dialog).toBeHidden();
  expect(requests.bodies(`PUT /users/${deputy.id}/role`)).toEqual([{ roleName: 'Guest' }]);

  await row.getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('button', { name: 'Cofnij akceptację konta' }).click();
  await expect(warning).toContainText('Zgłoszenie nr 12 (kierownik)');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await row.getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(warning).toContainText('Zgłoszenie nr 12 (kierownik)');
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Czy na pewno?' }).click();
  await expect(dialog).toBeHidden();
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(1);

  network.use(getGetUserAssignmentsMockHandler(fail(503)));
  await row.getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('button', { name: 'Cofnij akceptację konta' }).click();
  await expect(warning).toContainText('Nie udało się sprawdzić');
  expect(requests.bodies(`DELETE /users/${deputy.id}/acceptance`)).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Cofnij akceptację mimo to' }).click();
  await expect(dialog).toBeHidden();
  expect(requests.bodies(`DELETE /users/${deputy.id}/acceptance`)).toHaveLength(1);
});

test('the edit dialog stays below the navbar on a short desktop viewport', async ({ page, network }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  network.use(getGetUsersMockHandler([cruiseManager()]));
  await page.goto('/user-management');
  await page.getByRole('row').filter({ hasText: deputy.email }).getByRole('button', { name: 'Edytuj' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edytuj użytkownika' });
  const navbar = page.locator('#header');
  await expect(navbar).toHaveCSS('transform', 'none');
  const { y, height } = (await navbar.boundingBox())!;
  await expect.poll(async () => (await dialog.boundingBox())?.y ?? 0).toBeGreaterThanOrEqual(y + height + 16);
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  await expect(dialog).toBeHidden();
});

test('the last administrator cannot be deleted alone or in a group', async ({ page, network, requests }) => {
  const onlyAdmin = cruiseManager({ ...outsider });
  network.use(getGetUsersMockHandler([onlyAdmin, cruiseManager()]), noAssignments);
  await page.goto('/user-management');
  const dialog = page.getByRole('dialog');
  await page.getByRole('row').filter({ hasText: onlyAdmin.email }).getByRole('button', { name: 'Edytuj' }).click();
  await dialog.getByRole('button', { name: 'Usuń', exact: true }).click();
  await dialog.getByRole('button', { name: 'Czy na pewno?' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');

  await selectAll(page);
  await page.getByRole('button', { name: 'Akcje grupowe' }).click();
  await dialog.getByRole('button', { name: 'Usuń zaznaczonych użytkowników' }).click();
  await dialog.getByRole('button', { name: 'Na pewno?' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(requests.bodies(`DELETE /users/${onlyAdmin.id}`)).toHaveLength(0);
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(0);
});

test('a profile put back after a failed role change is saved again', async ({ page, network, requests }) => {
  network.use(
    getGetUsersMockHandler([cruiseManager({ roles: ['Guest'] })]),
    getUpdateUserMockHandler(),
    getReplaceUserRoleMockHandler(fail(503))
  );
  await page.goto('/user-management');
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edytuj użytkownika' });
  const save = dialog.getByRole('button', { name: 'Zapisz', exact: true });
  await dialog.getByLabel('Imię', { exact: true }).fill('Mistake');
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Kierownik' }).click();
  await save.click();
  await dialog.getByRole('alert').getByRole('button', { name: 'Zamknij' }).click();

  await dialog.getByLabel('Imię', { exact: true }).fill(deputy.firstName);
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Gość' }).click();
  await save.click();
  await expect(dialog).toBeHidden();
  const profile = { email: deputy.email, lastName: deputy.lastName };
  expect(requests.bodies(`PATCH /users/${deputy.id}`)).toEqual([
    { ...profile, firstName: 'Mistake' },
    { ...profile, firstName: deputy.firstName },
  ]);
});

test('a group deletion warns first, skips users hidden by a filter and keeps the reason in the window', async ({
  page,
  network,
  requests,
}) => {
  const hidden = cruiseManager({ id: admin.id, email: 'hidden@example.com', accepted: false });
  const users = [cruiseManager(), cruiseManager({ ...outsider, roles: ['Guest'] }), hidden];
  network.use(
    getGetUsersMockHandler(users),
    getGetUserAssignmentsMockHandler({
      applications: [{ id: applicationId, number: '12', isDeputy: false, status: 'formBRequired' }],
      cruises: [],
      closedCount: 0,
    }),
    getDeleteUserMockHandler(({ params }) => {
      if (params.userId === outsider.id) fail(409, { detail: 'Spróbuj ponownie później' })();
      network.use(getGetUsersMockHandler(users.slice(1)));
    })
  );
  await page.goto('/user-management');
  await selectAll(page);
  await page.getByRole('button', { name: 'Sortuj i filtruj: Stan konta' }).click();
  await page.getByRole('checkbox', { name: 'Zaakceptowane', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('row').filter({ hasText: hidden.email })).toHaveCount(0);
  await page.getByRole('button', { name: 'Akcje grupowe' }).click();
  const dialog = page.getByRole('dialog', { name: 'Akcje grupowe' });
  await dialog.getByRole('button', { name: 'Usuń zaznaczonych użytkowników' }).click();
  await expect(dialog.getByRole('alert')).toContainText(`${deputy.firstName} ${deputy.lastName}`);
  await expect(dialog.getByRole('alert')).toContainText('Zgłoszenie nr 12 (kierownik)');
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Na pewno?' }).click();
  await expect(dialog.getByRole('alert')).toContainText(/1 użytkownika:\s*Spróbuj ponownie później/);
  await expectNoToast(page);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(requests.bodies(`DELETE /users/${deputy.id}`)).toHaveLength(1);
  expect(requests.bodies(`DELETE /users/${outsider.id}`)).toHaveLength(1);
  expect(requests.bodies(`DELETE /users/${hidden.id}`)).toHaveLength(0);
});

test('a group acceptance cannot be repeated until every request and the user list refresh finish', async ({
  page,
  network,
  requests,
}) => {
  const users = [cruiseManager({ accepted: false }), cruiseManager({ ...outsider, accepted: false })];
  const accepted = Promise.withResolvers<void>();
  const refreshed = Promise.withResolvers<void>();
  network.use(
    getGetUsersMockHandler(users),
    getAcceptUserMockHandler(async ({ params }) => {
      if (params.userId === deputy.id) await accepted.promise;
      network.use(
        getGetUsersMockHandler(() => refreshed.promise.then(() => users.map((user) => ({ ...user, accepted: true }))))
      );
    })
  );
  await page.goto('/user-management');
  await selectAll(page);
  await page.getByRole('button', { name: 'Akcje grupowe' }).click();
  const dialog = page.getByRole('dialog', { name: 'Akcje grupowe' });
  const expectDisabledActions = async () => {
    for (const button of await dialog.getByRole('button', { name: /zaznaczonych użytkowników/ }).all())
      await expect(button).toBeDisabled();
  };
  const lastAccepted = page.waitForResponse((response) => response.url().endsWith(`/users/${outsider.id}/acceptance`));
  await dialog.getByRole('button', { name: 'Akceptuj zaznaczonych użytkowników' }).click();
  await (await lastAccepted).finished();
  // The button used to come back right after the last request, so give it time to.
  await page.waitForTimeout(300);
  await expectDisabledActions();
  // Closing the window now would lose the reason of a refusal.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  const refetch = page.waitForRequest((request) => request.method() === 'GET' && request.url().endsWith('/api/users'));
  accepted.resolve();
  await refetch;
  await expectDisabledActions();
  refreshed.resolve();
  await expect(dialog).toBeHidden();
  for (const user of users) expect(requests.bodies(`PUT /users/${user.id}/acceptance`)).toHaveLength(1);
});

test('a group deactivation names the affected user and sends requests only for accepted users', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetUsersMockHandler([cruiseManager(), cruiseManager({ ...outsider, roles: ['Guest'], accepted: false })]),
    getGetUserAssignmentsMockHandler({
      applications: [{ id: applicationId, number: '12', isDeputy: false, status: 'formBRequired' }],
      cruises: [],
      closedCount: 0,
    }),
    getDeactivateUserMockHandler()
  );
  await page.goto('/user-management');
  await selectAll(page);
  await page.getByRole('button', { name: 'Akcje grupowe' }).click();
  await page.getByRole('button', { name: 'Usuń akceptację zaznaczonych użytkowników' }).click();
  await expect(page.getByRole('alert')).toContainText(`${deputy.firstName} ${deputy.lastName}`);
  expect(requests.bodies(`DELETE /users/${deputy.id}/acceptance`)).toHaveLength(0);
  await page.getByRole('button', { name: 'Usuń akceptację mimo to' }).click();
  await expect(page.getByText('Pomyślnie usunięto akceptację wszystkich wybranych użytkowników')).toBeVisible();
  expect(requests.bodies(`DELETE /users/${deputy.id}/acceptance`)).toHaveLength(1);
  expect(requests.bodies(`DELETE /users/${outsider.id}/acceptance`)).toHaveLength(0);
});

test('a long filter list scrolls the keyboard-highlighted option into view', async ({ page, network }) => {
  network.use(
    getGetUsersMockHandler(
      Array.from({ length: 100 }, (_, i) =>
        cruiseManager({ id: `user-${i}`, email: `user${String(i).padStart(3, '0')}@example.com` })
      )
    )
  );
  await page.goto('/user-management');
  const filter = page.getByRole('button', { name: 'Sortuj i filtruj: E-mail' });
  await filter.click();
  const search = page.getByRole('combobox');
  const active = page.locator('[role="option"][data-highlighted]');
  for (let i = 0; i < 61; i++) await search.press('ArrowDown');
  await expect(active).toHaveText(/user060@example.com/);
  await expect(active).toBeInViewport();
  await search.press('ArrowUp');
  await expect(active).toHaveText(/user059@example.com/);
  await expect(active).toBeInViewport();
  await search.press('Enter');
  await expect(page.getByRole('option', { selected: true })).toHaveText(/user059@example.com/);
  await search.press('Escape');
  await expect(filter).toBeFocused();
});

test('select-all under a search changes only the found options', async ({ page, network }) => {
  network.use(
    getGetUsersMockHandler([
      cruiseManager({ id: 'alpha', email: 'alpha@example.com' }),
      cruiseManager({ id: 'beta', email: 'beta@example.com' }),
      ...Array.from({ length: 6 }, (_, i) => cruiseManager({ id: `user-${i}`, email: `user${i}@example.com` })),
    ])
  );
  await page.goto('/user-management');
  await page.getByRole('button', { name: 'Sortuj i filtruj: E-mail' }).click();
  const alpha = page.getByRole('option', { name: 'alpha@example.com' });
  await alpha.click();
  const search = page.getByRole('combobox');
  await search.fill('beta');
  const selectFound = page.getByRole('checkbox', { name: 'Zaznacz znalezione' });
  await selectFound.click();
  await expect(page.getByRole('option', { name: 'beta@example.com' })).toHaveAttribute('aria-selected', 'true');
  await selectFound.click();
  await search.fill('');
  await expect(alpha).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('option', { name: 'beta@example.com' })).toHaveAttribute('aria-selected', 'false');
});

test('table sorting, filtering and selection work', async ({ page, network }) => {
  network.use(
    getGetUsersMockHandler([
      cruiseManager({ id: admin.id, email: 'zebra@example.com' }),
      cruiseManager({ email: 'alpha@example.com' }),
    ])
  );
  await page.goto('/user-management');
  const rows = page.locator('tbody tr');
  const actions = page.getByRole('button', { name: 'Akcje grupowe' });
  await expect(actions).toBeDisabled();
  // The selection checkbox is the row's last editable checkbox.
  const selection = rows.first().getByRole('checkbox', { disabled: false }).last();
  const header = page.locator('thead').getByRole('checkbox');
  // A remounted header renderer would drop this marker.
  await header.evaluate((el) => el.setAttribute('data-probe', ''));
  await selection.check();
  await expect(actions).toBeEnabled();
  await expect(page.locator('thead [data-probe]')).toHaveCount(1);
  await selection.uncheck();
  await expect(actions).toBeDisabled();
  await header.check();
  await expect(selection).toBeChecked();
  await header.uncheck();
  await expect(selection).not.toBeChecked();

  const emailColumn = page.getByRole('columnheader', { name: /^E-mail/ });
  await expect(emailColumn).toHaveAttribute('aria-sort', 'none');
  const emailMenu = page.getByRole('button', { name: 'Sortuj i filtruj: E-mail' });
  await emailMenu.click();
  await page.getByRole('button', { name: 'Sortuj rosnąco' }).click();
  await expect(rows.first()).toContainText('alpha@example.com');
  await expect(emailColumn).toHaveAttribute('aria-sort', 'ascending');
  await expect(emailMenu).toBeFocused();
  await emailMenu.click();
  await expect(page.getByRole('button', { name: 'Sortuj rosnąco' })).toHaveAttribute('aria-pressed', 'true');
  // A second option adds to the first; a stale list would replace it.
  await page.getByRole('checkbox', { name: 'zebra@example.com', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'zebra@example.com' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'alpha@example.com', exact: true }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('checkbox', { name: 'alpha@example.com', exact: true }).click();
  await page.keyboard.press('Escape');
  // Sorting another column replaces the current sort.
  const roleMenu = page.getByRole('dialog', { name: 'Sortuj i filtruj: Rola' });
  await page.getByRole('button', { name: /^Sortuj i filtruj: Rola/ }).click();
  await roleMenu.getByRole('button', { name: 'Sortuj malejąco' }).click();
  const roleColumn = page.getByRole('columnheader', { name: /^Rola/ });
  await expect(roleColumn).toHaveAttribute('aria-sort', 'descending');
  await expect(emailColumn).toHaveAttribute('aria-sort', 'none');
  await page.getByRole('button', { name: /^Sortuj i filtruj: Rola/ }).click();
  await roleMenu.getByRole('button', { name: 'Wyłącz sortowanie' }).click();
  await expect(roleColumn).toHaveAttribute('aria-sort', 'none');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('zebra@example.com');
  await header.check();
  await page.getByRole('button', { name: 'Wyczyść filtry', exact: true }).click();
  await expect(rows).toHaveCount(2);
  // Select-all follows the visible rows, so clearing the filter unchecks it.
  await expect(header).not.toBeChecked();
});
