import type { Page } from '@playwright/test';
import { getGetApplicationsForCruisePlanningMockHandler } from '@/api/generated/mocks/applications/applications.msw.gen';
import { readFile } from 'node:fs/promises';
import {
  getAutoPlanCruisesMockHandler,
  getCompleteCruiseMockHandler,
  getConfirmCruiseMockHandler,
  getCreateCruiseMockHandler,
  getDeleteCruiseMockHandler,
  getExportCruisesMockHandler,
  getGetCruiseMockHandler,
  getGetCruisesMockHandler,
  getRemoveCruiseConfirmationMockHandler,
  getUpdateCruiseMockHandler,
} from '@/api/generated/mocks/cruises/cruises.msw.gen';
import {
  getGetAvailableCruiseManagersMockHandler,
  getGetCurrentUserCruiseEffectsMockHandler,
} from '@/api/generated/mocks/users/users.msw.gen';
import type { CruiseEffectResponse, CruiseResponse } from '@/api/generated/schemas';
import { applicationForms, test, expect, fail } from './fixtures';
import { admin, deputy, manager, managerAccount, outsider } from '../data/accounts';
import { cruise } from '../data/cruises';
import { applicationId } from '../data/forms';

test.use({ account: admin });
test.beforeEach(({ network }) =>
  network.use(
    getGetApplicationsForCruisePlanningMockHandler([]),
    getGetAvailableCruiseManagersMockHandler([admin, deputy]),
    getGetCruisesMockHandler([])
  )
);

const confirmed = (): CruiseResponse => ({ ...cruise(), status: 'confirmed' });

test('cruise deletion requires confirmation and removes the row after saving', async ({ page, network, requests }) => {
  const item = confirmed();
  const ended: CruiseResponse = { ...cruise(), status: 'ended', title: 'Zakończony rejs' };
  network.use(
    getGetCruisesMockHandler([item, ended]),
    getDeleteCruiseMockHandler(() => network.use(getGetCruisesMockHandler([ended])))
  );
  await page.goto('/cruises');
  const row = page.getByRole('row').filter({ hasText: item.title! });
  const dialog = page.getByRole('dialog');

  await expect(
    page.getByRole('row').filter({ hasText: ended.title! }).getByRole('button', { name: 'Usuń', exact: true })
  ).toHaveCount(0);
  await row.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(dialog).toContainText(item.number);
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeVisible();
  expect(requests.bodies(`DELETE /cruises/${item.id}`)).toHaveLength(0);

  await row.getByRole('button', { name: 'Usuń', exact: true }).click();
  await dialog.getByRole('button', { name: `Usuń rejs nr. ${item.number}` }).click();
  await expect(row).toHaveCount(0);
  expect(requests.bodies(`DELETE /cruises/${item.id}`)).toHaveLength(1);
});

test('deleting a cruise changed meanwhile closes the pop-up and reloads the list', async ({
  page,
  network,
  requests,
}) => {
  const item = confirmed();
  const changed = { ...item, revision: 'AAAAAAAAB+A=' };
  network.use(
    getGetCruisesMockHandler([item]),
    getDeleteCruiseMockHandler(
      () => {
        network.use(getGetCruisesMockHandler([changed]));
        return fail(409, { detail: 'Dane zostały w międzyczasie zmienione.' })();
      },
      { once: true }
    )
  );
  await page.goto('/cruises');
  // The error toast is a dialog too, so find the modal by its title.
  const dialog = page.getByRole('dialog', { name: `Czy na pewno chcesz usunąć rejs nr. ${item.number}?` });
  const remove = async () => {
    await page.getByRole('button', { name: 'Usuń', exact: true }).click();
    await dialog.getByRole('button', { name: /^Usuń/ }).click();
    await expect(dialog).toBeHidden();
  };
  await remove();
  await expect(page.getByText('Rejs został w międzyczasie usunięty lub zmieniony.')).toBeVisible();
  network.use(getDeleteCruiseMockHandler());
  await remove();
  expect(requests.queries(`DELETE /cruises/${item.id}`)).toEqual([
    { revision: item.revision },
    { revision: changed.revision },
  ]);
});

test('hovering the cruises link loads the list once for the navigation that follows', async ({ page, requests }) => {
  await page.clock.install();
  await page.goto('/');
  const link = page.getByRole('link', { name: /Harmonogram rejsów/ });
  await link.hover();
  await expect.poll(() => requests.bodies('GET /cruises')).toHaveLength(1);
  // Past the 1 s minimum stale time that suspense queries get anyway.
  await page.clock.fastForward(2_000);
  await link.click();
  await expect(page.getByRole('tab', { name: 'Kalendarz' })).toBeVisible();
  expect(requests.bodies('GET /cruises')).toHaveLength(1);
});

async function fillNewCruise(page: Page) {
  await page.goto('/cruises/new');
  await page.getByText('Wybierz datę rozpoczęcia rejsu').click();
  await page.getByText('17', { exact: true }).click();
  await page.getByText('Wybierz datę zakończenia rejsu').click();
  await page.getByText('18', { exact: true }).last().click();
  await page.getByRole('combobox', { name: 'Kierownik główny' }).click();
  await page.getByRole('option', { name: `${manager.firstName} ${manager.lastName}` }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Zastępca kierownika głównego' }).click();
  await page.getByRole('option', { name: `${deputy.firstName} ${deputy.lastName}` }).click();
}

test('the cruise form time fields sit beside the dates, work by keyboard and save in Warsaw time', async ({
  page,
  network,
  requests,
}) => {
  await page.clock.setFixedTime(new Date('2026-05-16T12:00:00Z'));
  network.use(
    getGetApplicationsForCruisePlanningMockHandler([]),
    getGetAvailableCruiseManagersMockHandler([manager, deputy]),
    getGetCruisesMockHandler([]),
    getCreateCruiseMockHandler()
  );
  await page.goto('/cruises/new');
  const startTime = page.getByRole('group', { name: 'Godzina rozpoczęcia rejsu' });
  const startClock = startTime.getByRole('button', { name: 'Wybierz godzinę z listy' });
  await expect(startTime.getByRole('spinbutton')).toHaveCount(0);
  await expect(startClock).toBeDisabled();
  await fillNewCruise(page);

  const startHour = startTime.getByRole('spinbutton', { name: 'godzina' });
  const startMinutes = startTime.getByRole('spinbutton', { name: 'minuty' });
  await startHour.click();
  await page.keyboard.type('8');
  await page.keyboard.press('Enter');
  await expect(startHour).toHaveAttribute('aria-valuenow', '8');

  await startClock.press('Enter');
  const list = page.getByRole('dialog', { name: 'Wybierz godzinę' });
  await expect(list.getByRole('button', { name: '08', exact: true })).toBeFocused();
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(startHour).toHaveAttribute('aria-valuenow', '15');
  await startClock.press('Enter');
  await expect(list.getByRole('button', { name: '15', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(startMinutes).toHaveAttribute('aria-valuenow', '30');

  await startMinutes.focus();
  await page.keyboard.type('14');
  await page.keyboard.press('Enter');
  await expect(startMinutes).toHaveAttribute('aria-valuenow', '0');

  const endTime = page.getByRole('group', { name: 'Godzina zakończenia rejsu' });
  const endClock = endTime.getByRole('button', { name: 'Wybierz godzinę z listy' });
  await endClock.click();
  await list.getByRole('button', { name: '12:00' }).click();
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(endClock).toBeFocused();
  await expect(endTime.getByRole('spinbutton', { name: 'godzina' })).toHaveAttribute('aria-valuenow', '12');

  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect
    .poll(() => requests.bodies('POST /cruises'))
    .toEqual([expect.objectContaining({ startDate: '2026-05-17T13:00:00.000Z', endDate: '2026-05-18T10:00:00.000Z' })]);
});

test('a new cruise is saved once with Warsaw-midnight dates and the chosen managers, then leaves without asking', async ({
  page,
  network,
  requests,
}) => {
  // Fix only the date; faked timers would also stall the comboboxes' transitions.
  await page.clock.setFixedTime(new Date('2026-05-16T12:00:00Z'));
  const refetch = Promise.withResolvers<void>();
  let created = false;
  network.use(
    getGetCruisesMockHandler([]),
    getGetAvailableCruiseManagersMockHandler([manager, deputy]),
    getGetApplicationsForCruisePlanningMockHandler(async () => {
      if (created) await refetch.promise;
      return [];
    }),
    getCreateCruiseMockHandler(() => {
      created = true;
      return undefined as never;
    })
  );
  await fillNewCruise(page);
  await page.getByRole('button', { name: 'Zapisz' }).click();

  await expect
    .poll(() => requests.bodies('POST /cruises'))
    .toEqual([
      {
        startDate: '2026-05-16T22:00:00.000Z',
        endDate: '2026-05-17T22:00:00.000Z',
        mainManagerId: manager.id,
        deputyManagerId: deputy.id,
        cruiseApplicationIds: [],
        title: null,
        shipUnavailable: false,
      },
    ]);

  // Creating a cruise leaves immediately once accepted without blocking on background planning refetches.
  await expect(page).toHaveURL('/cruises');
  await expect(page.getByRole('dialog', { name: 'Niezapisane zmiany' })).toBeHidden();
  refetch.resolve();
  expect(requests.bodies('POST /cruises')).toHaveLength(1);
});

test('an edit made during a new cruise POST asks before leaving and never repeats the POST', async ({
  page,
  network,
  requests,
}) => {
  await page.clock.setFixedTime(new Date('2026-05-16T12:00:00Z'));
  const response = Promise.withResolvers<void>();
  network.use(
    getGetCruisesMockHandler([]),
    getGetAvailableCruiseManagersMockHandler([manager, deputy]),
    getCreateCruiseMockHandler(async () => {
      await response.promise;
      return undefined as never;
    })
  );
  await fillNewCruise(page);
  const save = page.getByRole('button', { name: 'Zapisz' });
  const title = page.locator('input[name="title"]');
  const dialog = page.getByRole('dialog', { name: 'Niezapisane zmiany' });
  await save.dblclick();
  await expect.poll(() => requests.bodies('POST /cruises').length).toBe(1);
  await title.fill('Poprawka');
  response.resolve();

  await dialog.getByRole('button', { name: 'Zostań na stronie' }).click();
  await expect(title).toHaveValue('Poprawka');
  await expect(page).toHaveURL('/cruises/new');

  await save.click();
  await dialog.getByRole('button', { name: 'Opuść bez zapisywania' }).click();
  await expect(page).toHaveURL('/cruises');
  expect(requests.bodies('POST /cruises')).toEqual([expect.objectContaining({ title: null })]);
});

test('a cruise manager who is no longer available keeps their name, without an empty email', async ({
  page,
  network,
}) => {
  const item = cruise();
  network.use(getGetCruiseMockHandler(item), getGetAvailableCruiseManagersMockHandler([admin]));
  await page.goto(`/cruises/${item.id}`);
  const deputyManager = page.getByRole('combobox', { name: 'Zastępca kierownika głównego' });

  await expect(deputyManager).toHaveText('Grace Hopper');
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await expect(deputyManager).toHaveText('Grace Hopper');
});

test('a cruise without assigned managers offers no blank manager choice', async ({ page, network }) => {
  const unassigned = { id: '00000000-0000-0000-0000-000000000000', firstName: '', lastName: '' };
  const item = { ...cruise(), mainManager: unassigned, deputyManager: unassigned };
  network.use(getGetCruiseMockHandler(item));
  await page.goto(`/cruises/${item.id}`);
  const main = page.getByRole('combobox', { name: 'Kierownik główny' });

  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await expect(main).toHaveText('Wybierz kierownika głównego');
  await main.click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('option', { name: 'Nieznany użytkownik' })).toHaveCount(0);
});

test('a saved manager change is labelled by the new id before the cruise is refetched', async ({
  page,
  network,
  requests,
}) => {
  const item = cruise();
  // The cruise response stays stale after the save, still naming the old deputy.
  network.use(
    getGetCruiseMockHandler(item),
    getUpdateCruiseMockHandler(),
    getGetAvailableCruiseManagersMockHandler([admin, deputy, outsider])
  );
  await page.goto(`/cruises/${item.id}`);
  const deputyManager = page.getByRole('combobox', { name: 'Zastępca kierownika głównego' });
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await deputyManager.click();
  await page.getByRole('option', { name: `${outsider.firstName} ${outsider.lastName}` }).click();
  await page.getByRole('button', { name: 'Zapisz rejs' }).click();

  await expect(page.getByRole('button', { name: 'Edytuj', exact: true })).toBeVisible();
  expect(requests.bodies(`PATCH /cruises/${item.id}`)).toEqual([
    expect.objectContaining({ mainManagerId: manager.id, deputyManagerId: outsider.id }),
  ]);
  await expect(deputyManager).toHaveText('Alan Turing (alan@example.com)');
});

test('rejected cruise edits show field and general errors, keep the edits and can be resaved', async ({
  page,
  network,
  requests,
}) => {
  const item = confirmed();
  const problem = {
    errors: {
      deputyManagerId: ['Zastępca jest niedostępny w tym terminie'],
      '': ['Stan rejsu zmienił się. Spróbuj ponownie.'],
    },
  };
  network.use(
    getGetCruiseMockHandler(item),
    getUpdateCruiseMockHandler(fail(400, problem), { once: true }),
    getUpdateCruiseMockHandler()
  );
  await page.goto(`/cruises/${item.id}`);
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await page.locator('input[name="title"]').fill('Nowy tytuł');
  await page.getByRole('button', { name: 'Zapisz rejs' }).click();
  await expect(page.getByRole('combobox', { name: 'Zastępca kierownika głównego' })).toHaveAccessibleDescription(
    'Zastępca jest niedostępny w tym terminie'
  );
  await expect(page.getByText('Stan rejsu zmienił się. Spróbuj ponownie.').first()).toBeVisible();
  await expect(page.locator('input[name="title"]')).toHaveValue('Nowy tytuł');

  await page.getByRole('button', { name: 'Zapisz rejs' }).click();
  await expect(page.getByRole('button', { name: 'Edytuj', exact: true })).toBeVisible();
  expect(requests.bodies(`PATCH /cruises/${item.id}`).at(-1)).toEqual({
    startDate: item.startDate,
    endDate: item.endDate,
    mainManagerId: manager.id,
    deputyManagerId: deputy.id,
    cruiseApplicationIds: [],
    title: 'Nowy tytuł',
    shipUnavailable: false,
    revision: item.revision,
  });
});

test('cruise edits ask before leaving until they are saved', async ({ page, network }) => {
  const item = cruise();
  network.use(getGetCruiseMockHandler(item), getUpdateCruiseMockHandler());
  await page.goto(`/cruises/${item.id}`);
  const title = page.locator('input[name="title"]');
  const dialog = page.getByRole('dialog', { name: 'Niezapisane zmiany' });
  const goHome = () => page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();

  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await title.fill('Nowy tytuł');
  await goHome();
  await dialog.getByRole('button', { name: 'Zostań na stronie' }).click();
  await expect(title).toHaveValue('Nowy tytuł');

  await page.getByRole('button', { name: 'Zapisz rejs' }).click();
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await title.fill('Inny tytuł');
  await page.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await page.getByRole('dialog', { name: 'Odrzucić zmiany?' }).getByRole('button', { name: 'Odrzuć zmiany' }).click();
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await expect(title).toHaveValue('Nowy tytuł');
  await goHome();
  await expect(page).toHaveURL('/');
  await expect(dialog).toHaveCount(0);
});

test('the page behind an open modal cannot be clicked or focused', async ({ page, network, requests }) => {
  const item = cruise();
  network.use(getGetCruiseMockHandler(item), getUpdateCruiseMockHandler());
  await page.goto(`/cruises/${item.id}`);
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await page.locator('input[name="title"]').fill('Nowy tytuł');
  const save = page.getByRole('button', { name: 'Zapisz rejs' });
  const box = (await save.boundingBox())!;
  await page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();
  const dialog = page.getByRole('dialog', { name: 'Niezapisane zmiany' });
  await expect(dialog).toBeVisible();
  for (const key of [...Array(8).fill('Tab'), ...Array(8).fill('Shift+Tab')]) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => document.getElementById('root')!.contains(document.activeElement))).toBe(false);
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('input[name="title"]')).toHaveValue('Nowy tytuł');
  expect(requests.bodies(`PATCH /cruises/${item.id}`)).toHaveLength(0);
});

test('discarding cruise edits asks only when the form has changes and lands on the server version after a conflict', async ({
  page,
  network,
  requests,
}) => {
  const item = cruise();
  let server = item;
  network.use(
    getGetCruiseMockHandler(() => server),
    getUpdateCruiseMockHandler(
      () => {
        server = { ...item, title: 'Cudzy', revision: 'AAAAAAAAB+A=' };
        return fail(409, { detail: 'Dane zostały w międzyczasie zmienione.' })();
      },
      { once: true }
    ),
    getUpdateCruiseMockHandler()
  );
  await page.goto(`/cruises/${item.id}`);
  const title = page.locator('input[name="title"]');
  const dialog = page.getByRole('dialog', { name: 'Odrzucić zmiany?' });

  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  await page.getByRole('button', { name: 'Cofnij zmiany' }).click();
  await expect(dialog).toHaveCount(0);
  await title.fill('Nowy tytuł');
  await page.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await dialog.getByRole('button', { name: 'Wróć do edycji' }).click();
  await expect(title).toHaveValue('Nowy tytuł');
  await page.getByRole('button', { name: 'Cofnij zmiany' }).click();
  await dialog.getByRole('button', { name: 'Odrzuć zmiany' }).click();
  await expect(title).toHaveValue(item.title ?? '');
  await expect(page.getByRole('button', { name: 'Zapisz rejs' })).toBeVisible();

  await title.fill('Mój');
  await page.getByRole('button', { name: 'Zapisz rejs' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Dane zostały w międzyczasie zmienione.' })).toBeVisible();
  await expect(title).toHaveValue('Mój');
  await page.getByRole('button', { name: 'Cofnij zmiany' }).click();
  await dialog.getByRole('button', { name: 'Odrzuć zmiany' }).click();
  await expect(title).toHaveValue('Cudzy');
  await page.getByRole('button', { name: 'Zapisz rejs' }).click();
  await expect(page.getByRole('button', { name: 'Edytuj', exact: true })).toBeVisible();
  expect(requests.bodies(`PATCH /cruises/${item.id}`).at(-1)).toMatchObject({ revision: 'AAAAAAAAB+A=' });

  await page.goto('/cruises/new');
  await page.locator('input[name="title"]').fill('Szkic');
  await page.getByRole('button', { name: 'Wyczyść formularz' }).click();
  await dialog.getByRole('button', { name: 'Odrzuć zmiany' }).click();
  await expect(page.locator('input[name="title"]')).toHaveValue('');
});

test('a cruise save waits for the previous one and starts from its accepted revision, also after a remount', async ({
  page,
  network,
  requests,
}) => {
  const item = cruise();
  const olderResponse = Promise.withResolvers<void>();
  const refetch = Promise.withResolvers<void>();
  let server = item;
  let gets = 0;
  let holdRefetch = false;
  network.use(
    getGetAvailableCruiseManagersMockHandler([admin, deputy, outsider]),
    getGetCruiseMockHandler(async () => {
      gets++;
      if (holdRefetch) await refetch.promise;
      return server;
    }),
    getUpdateCruiseMockHandler(async ({ request }) => {
      const title = (await request.json()).title?.trim() ?? null;
      if (title === 'Starszy') await olderResponse.promise;
      server = { ...server, title, revision: server.title === title ? `${server.revision}+` : `after-${title}` };
      return { revision: server.revision };
    })
  );
  await page.goto(`/cruises/${item.id}`);
  const title = page.locator('input[name="title"]');
  const edit = page.getByRole('button', { name: 'Edytuj', exact: true });
  const save = page.getByRole('button', { name: 'Zapisz rejs' });
  const patches = () => requests.bodies(`PATCH /cruises/${item.id}`);

  try {
    await edit.click();
    await title.fill('Starszy');
    await save.dblclick();
    await expect.poll(() => patches().length).toBe(1);
    await page.getByRole('button', { name: 'Cofnij zmiany' }).click();
    await page.getByRole('dialog', { name: 'Odrzucić zmiany?' }).getByRole('button', { name: 'Odrzuć zmiany' }).click();
    await title.fill('Nowszy ');
    await save.click();
    expect(patches()).toHaveLength(1);
    olderResponse.resolve();
    await expect(edit).toBeVisible();
    expect(patches()[1]).toEqual(expect.objectContaining({ revision: 'after-Starszy' }));
    await expect.poll(() => gets).toBe(3);
    // The refetched server version replaces the submitted values.
    await expect(title).toHaveValue('Nowszy');

    // A save without edits gets a new revision from the refetch and still closes the form.
    await edit.click();
    await save.click();
    await expect(edit).toBeVisible();
    await expect.poll(() => patches().length).toBe(3);

    await edit.click();
    await page.getByRole('combobox', { name: 'Zastępca kierownika głównego' }).click();
    await page.getByRole('option', { name: `${outsider.firstName} ${outsider.lastName}` }).click();
    holdRefetch = true;
    await save.click();
    await expect.poll(() => patches().length).toBe(4);
    expect(patches().at(-1)).toEqual(
      expect.objectContaining({ title: 'Nowszy', deputyManagerId: outsider.id, revision: 'after-Nowszy+' })
    );

    // The save is accepted and only its refetch is pending, so leaving doesn't warn.
    await page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();
    await expect(page.getByRole('link', { name: /Harmonogram rejsów/ })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Niezapisane zmiany' })).toBeHidden();
    await page.goBack();
    // The cached cruise predates the saves, so editing waits for the refetch.
    await expect(edit).toBeDisabled();
    refetch.resolve();
    await edit.click();
    await expect(title).toHaveValue('Nowszy');
  } finally {
    olderResponse.resolve();
    refetch.resolve();
  }
});

test('cruise saves finish without waiting for the slow overlap check', async ({ page, network, requests }) => {
  const item = cruise();
  const otherCruises = Promise.withResolvers<CruiseResponse[]>();
  network.use(
    getGetCruiseMockHandler(item),
    getUpdateCruiseMockHandler(),
    getGetCruisesMockHandler(() => otherCruises.promise)
  );
  await page.goto(`/cruises/${item.id}`);
  const edit = page.getByRole('button', { name: 'Edytuj', exact: true });

  try {
    for (const title of ['Pierwszy', 'Drugi']) {
      await edit.click();
      await page.locator('input[name="title"]').fill(title);
      await page.getByRole('button', { name: 'Zapisz rejs' }).click();
      await expect(edit).toBeVisible();
    }
    expect(requests.bodies(`PATCH /cruises/${item.id}`)).toEqual([
      expect.objectContaining({ title: 'Pierwszy' }),
      expect.objectContaining({ title: 'Drugi' }),
    ]);
  } finally {
    otherCruises.resolve([]);
  }
});

test('a cruise is confirmed, completed and reverted step by step, offering the actions of each status', async ({
  page,
  network,
  requests,
}) => {
  const item = cruise();
  const showStatus = (status: CruiseResponse['status']) => network.use(getGetCruiseMockHandler({ ...item, status }));
  let status: CruiseResponse['status'] = 'new';
  network.use(
    getGetCruiseMockHandler(item),
    getConfirmCruiseMockHandler(() => showStatus((status = 'confirmed'))),
    getCompleteCruiseMockHandler(() => showStatus((status = 'ended'))),
    getRemoveCruiseConfirmationMockHandler(() => showStatus((status = status === 'ended' ? 'confirmed' : 'new'))),
    getDeleteCruiseMockHandler()
  );
  await page.goto(`/cruises/${item.id}`);
  const dialog = page.getByRole('dialog');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const expectStatus = async (label: string, actions: string[], absent: string[]) => {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    for (const action of actions) await expect(button(action)).toBeVisible();
    for (const action of absent) await expect(button(action)).toHaveCount(0);
  };

  await expectStatus('Nowy', ['Edytuj', 'Zatwierdź rejs', 'Usuń rejs'], ['Zakończ rejs', 'Cofnij status']);
  await button('Zatwierdź rejs').click();
  await dialog.getByRole('button', { name: `Potwierdź rejs nr. ${item.number}` }).click();
  await expectStatus('Potwierdzony', ['Edytuj', 'Zakończ rejs', 'Cofnij status', 'Usuń rejs'], ['Zatwierdź rejs']);

  await button('Zakończ rejs').click();
  await dialog.getByRole('button', { name: `Oznacz rejs nr. ${item.number} jako zakończony` }).click();
  await expectStatus('Zakończony', ['Cofnij status'], ['Edytuj', 'Zakończ rejs', 'Usuń rejs']);

  await button('Cofnij status').click();
  await expect(dialog).toContainText('z "Zakończony" na "Potwierdzony"');
  await dialog.getByRole('button', { name: `Cofnij status rejsu nr. ${item.number}` }).click();
  await expectStatus('Potwierdzony', ['Zakończ rejs'], []);

  await button('Cofnij status').click();
  await expect(dialog).toContainText('z "Potwierdzony" na "Nowy"');
  await dialog.getByRole('button', { name: `Cofnij status rejsu nr. ${item.number}` }).click();
  await expectStatus('Nowy', ['Zatwierdź rejs'], ['Cofnij status']);

  const sent = (route: string) => requests.bodies(route.replace('{id}', item.id)).length;
  expect([
    sent('PUT /cruises/{id}/confirmation'),
    sent('PUT /cruises/{id}/completion'),
    sent('DELETE /cruises/{id}/confirmation'),
  ]).toEqual([1, 1, 2]);

  const fetches = requests.queries(`GET /cruises/${item.id}`).length;
  await button('Usuń rejs').click();
  await dialog.getByRole('button', { name: `Usuń rejs nr. ${item.number}` }).click();
  await expect(page.getByRole('heading', { name: 'Rejsy' })).toBeVisible();
  await expect(page.getByText('Rejs został usunięty.')).toBeVisible();
  expect(requests.queries(`DELETE /cruises/${item.id}`)).toHaveLength(1);
  expect(requests.queries(`GET /cruises/${item.id}`)).toHaveLength(fetches);
});

test('a status change stays pending until the refreshed cruise arrives', async ({ page, network }) => {
  const item = cruise();
  const refreshed = Promise.withResolvers<void>();
  let confirmed = false;
  network.use(
    getGetCruiseMockHandler(async () => {
      if (!confirmed) return item;
      await refreshed.promise;
      return { ...item, status: 'confirmed' as const };
    }),
    getConfirmCruiseMockHandler(() => {
      confirmed = true;
    })
  );
  await page.goto(`/cruises/${item.id}`);
  await page.getByRole('button', { name: 'Zatwierdź rejs', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const refetch = page.waitForRequest((request) => request.method() === 'GET' && request.url().endsWith(item.id));
  await dialog.getByRole('button', { name: `Potwierdź rejs nr. ${item.number}` }).click();
  await refetch;
  await expect(dialog.getByRole('button', { name: `Potwierdź rejs nr. ${item.number}` })).toBeDisabled();
  refreshed.resolve();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Potwierdzony', { exact: true })).toBeVisible();
});

test('a rejected status undo shows the server reason and keeps the cruise status', async ({ page, network }) => {
  const item: CruiseResponse = { ...cruise(), status: 'ended' };
  const reason = 'Nie można cofnąć statusu rejsu, ponieważ co najmniej jedno zgłoszenie ma już złożony Formularz C.';
  network.use(
    getGetCruiseMockHandler(item),
    getRemoveCruiseConfirmationMockHandler(fail(400, { status: 400, detail: reason }))
  );
  await page.goto(`/cruises/${item.id}`);
  // The error toast is a dialog too, so find the modal by its title.
  const dialog = page.getByRole('dialog', { name: `Czy na pewno chcesz cofnąć status rejsu nr. ${item.number}?` });

  await page.getByRole('button', { name: 'Cofnij status', exact: true }).click();
  await dialog.getByRole('button', { name: `Cofnij status rejsu nr. ${item.number}` }).click();

  await expect(page.getByText(reason)).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Zakończony', { exact: true })).toBeVisible();
});

test('a stale status undo refetches the cruise so the retry sends the current revision', async ({
  page,
  network,
  requests,
}) => {
  let server: CruiseResponse = { ...cruise(), status: 'ended' };
  network.use(
    // A slow refetch must not let the retry go out with the stale revision.
    getGetCruiseMockHandler(async () => {
      if (server.revision === 'AAAAAAAAB+A=') await new Promise((resolve) => setTimeout(resolve, 1500));
      return server;
    }),
    getRemoveCruiseConfirmationMockHandler(() => {
      server = { ...server, revision: 'AAAAAAAAB+A=' };
      return fail(409, { detail: 'Dane zostały w międzyczasie zmienione.' })();
    })
  );
  await page.goto(`/cruises/${server.id}`);
  const stale = server.revision;
  const dialog = page.getByRole('dialog', { name: `Czy na pewno chcesz cofnąć status rejsu nr. ${server.number}?` });

  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole('button', { name: 'Cofnij status', exact: true }).click();
    await dialog.getByRole('button', { name: `Cofnij status rejsu nr. ${server.number}` }).click();
    await expect(dialog).toBeHidden();
  }

  expect(requests.queries(`DELETE /cruises/${server.id}/confirmation`)).toEqual([
    { revision: stale },
    { revision: 'AAAAAAAAB+A=' },
  ]);
});

for (const lastName of ['Ly', 'Brzęczyszczykiewicz']) {
  test(`manager cells share one layout with aligned avatars when one name is ${lastName}`, async ({
    page,
    network,
  }) => {
    await page.setViewportSize({ width: 1380, height: 900 });
    const names = [
      ['Jan', 'Kowalski'],
      ['Ewa', 'Nowak'],
      ['Bartosz', lastName],
    ];
    network.use(
      getGetCruisesMockHandler(
        names.map(([firstName, last], i) => ({
          ...cruise(),
          id: `00000000-0000-4000-8000-00000000000${i}`,
          mainManager: { ...manager, id: `00000000-0000-4000-9000-00000000000${i}`, firstName, lastName: last },
        }))
      )
    );
    await page.goto('/cruises');
    const cells = await Promise.all(
      names.map(async ([firstName, last]) => {
        const row = page.getByRole('row').filter({ hasText: `${firstName} ${last}` });
        const avatar = (await row.getByText(`${firstName[0]}${last[0]}`, { exact: true }).locator('..').boundingBox())!;
        const name = (await row.getByText(`${firstName} ${last}`, { exact: true }).boundingBox())!;
        return { x: avatar.x, inline: name.y < avatar.y + avatar.height };
      })
    );
    expect(cells.map((cell) => cell.inline)).toEqual(names.map(() => lastName === 'Ly'));
    for (const cell of cells) expect(Math.abs(cell.x - cells[0].x)).toBeLessThanOrEqual(1);
  });
}

test('a held press at the edge of a button still clicks it', async ({ page, network, requests }) => {
  network.use(getGetCruisesMockHandler([cruise()]), getAutoPlanCruisesMockHandler({ plannedCount: 0, skipped: [] }));
  await page.goto('/cruises');
  await expect(page.getByRole('row').filter({ hasText: cruise().title! })).toBeVisible();
  const button = page.getByRole('button', { name: 'Dodaj rejsy automatycznie' });
  const box = (await button.boundingBox())!;
  const point = { x: box.x + 1, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.waitForTimeout(180);
  // The pressed button shrinks; its click area must not.
  await expect.poll(() => button.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(box.width);
  expect(await button.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), point)).toBe(
    true
  );
  await page.mouse.up();
  await expect.poll(() => requests.bodies('POST /cruises/auto-plan')).toHaveLength(1);
});

test('auto-planning lists the skipped applications', async ({ page, network, requests }) => {
  const planned = { ...cruise(), id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', number: '2026/2', title: 'Zaplanowany' };
  const skipped = {
    applicationId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    applicationNumber: '2026/7',
    reason: 'Termin koliduje z blokadą statku.',
  };
  const conflict = 'Dane zostały w międzyczasie zmienione przez inną operację.';
  const pageErrors: Error[] = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  network.use(
    getGetCruisesMockHandler([cruise()]),
    getAutoPlanCruisesMockHandler(fail(409, { status: 409, detail: conflict }))
  );
  await page.goto('/cruises');
  await page.getByRole('button', { name: 'Dodaj rejsy automatycznie' }).click();
  await expect(page.getByText(conflict)).toBeVisible();

  network.use(
    getAutoPlanCruisesMockHandler(() => {
      network.use(getGetCruisesMockHandler([cruise(), planned]));
      return { plannedCount: 1, skipped: [skipped] };
    })
  );
  await page.getByRole('button', { name: 'Dodaj rejsy automatycznie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Wynik automatycznego planowania' });
  await expect(dialog.getByText(`Nr ${skipped.applicationNumber}: ${skipped.reason}`)).toBeVisible();
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  await expect(page.getByRole('row').filter({ hasText: planned.title })).toBeVisible();
  expect(requests.bodies('POST /cruises/auto-plan')).toHaveLength(2);
  expect(pageErrors).toEqual([]);
});

test('the export downloads the CSV file of the chosen year', async ({ page, network, requests }) => {
  const csv = 'Numer;Tytuł\n2025/4;Zatoka';
  network.use(
    getGetCruisesMockHandler([
      cruise(),
      { ...cruise(), id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', startDate: '2025-06-01T08:00:00Z' },
    ]),
    getExportCruisesMockHandler({
      name: 'rejsy-2025.csv',
      content: `data:text/csv;base64,${Buffer.from(csv).toString('base64')}`,
    })
  );
  await page.goto('/cruises');
  await page.getByRole('button', { name: 'Eksport' }).click();
  await page.getByRole('dialog').getByText('2026', { exact: true }).click();
  await page.getByRole('option', { name: '2025' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksportuj rejsy z roku 2025 do pliku CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('rejsy-2025.csv');
  expect((await readFile(await file.path())).toString()).toBe(csv);
  expect(requests.queries('GET /cruises/export')).toEqual([{ year: '2025' }]);
});

test('the calendar opens after a release has replaced its file', async ({ page, network }) => {
  network.use(getGetCruisesMockHandler([]));
  await page.route('**/CruiseCalendar-*.js', (route) => route.fulfill({ status: 404 }), { times: 1 });
  await page.goto('/cruises');
  const reloaded = page.waitForEvent('load');
  await page.getByRole('tab', { name: 'Kalendarz' }).click();
  await reloaded;
  await page.getByRole('tab', { name: 'Kalendarz' }).click();
  await expect(page.locator('[data-calendar-day-tile]').first()).toBeVisible();
});

test('a dragged cruise stays under the pointer when the page is scrolled', async ({ page, network }) => {
  network.use(getGetCruisesMockHandler([{ ...confirmed(), startDate: '2026-06-10', endDate: '2026-06-11' }]));
  await page.setViewportSize({ width: 1380, height: 900 });
  await page.clock.setFixedTime('2026-06-10T12:00:00Z');
  await page.goto('/cruises');
  await page.getByRole('tab', { name: 'Kalendarz' }).click();
  await page.getByRole('button', { name: 'Włącz tryb edycji kalendarza' }).click();
  await page
    .getByRole('button', { name: `Rejs ${confirmed().title}` })
    .first()
    .hover();
  await page.mouse.down();
  await page.mouse.move(700, 600, { steps: 8 });
  const preview = page.locator('[data-calendar-drag-preview]');
  const distance = async () => {
    const box = (await preview.boundingBox())!;
    return Math.abs(box.y + box.height / 2 - 600);
  };
  await expect.poll(distance).toBeLessThan(10);
  await page.evaluate(() => window.scrollTo(0, 120));
  await expect.poll(distance).toBeLessThan(10);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(180);
  await expect.poll(distance).toBeLessThan(10);
});

test('calendar edit mode lets a confirmed cruise be dragged, but not an ended one, and opens them only on double click', async ({
  page,
  network,
  requests,
}) => {
  const ended: CruiseResponse = {
    ...cruise(),
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    title: 'Zakończony',
    status: 'ended',
  };
  network.use(getGetCruisesMockHandler([confirmed(), ended]));
  await page.clock.setFixedTime('2026-06-10T12:00:00Z');
  await page.goto('/cruises');
  await page.getByRole('tab', { name: 'Kalendarz' }).click();
  await page.getByRole('button', { name: 'Włącz tryb edycji kalendarza' }).click();

  await expect(page.getByRole('button', { name: `Rejs ${confirmed().title}` }).first()).toHaveAttribute(
    'aria-roledescription',
    'draggable'
  );
  await expect(page.locator('[data-calendar-day-tile] a')).toHaveCount(0);
  const locked = page.getByRole('button', { name: /^Rejs Zakończony.+/ });
  await expect(locked).toHaveCount(1);
  await expect(locked).toHaveAttribute('aria-disabled', 'true');
  expect(
    await locked.evaluate(
      (button) => !button.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true }))
    )
  ).toBe(true);

  network.use(getUpdateCruiseMockHandler());
  const bar = (await page
    .getByRole('button', { name: `Rejs ${confirmed().title}` })
    .first()
    .boundingBox())!;
  const june4 = (await page.locator('[data-calendar-day-tile]').nth(3).boundingBox())!;
  await page.mouse.move(bar.x + 20, bar.y + bar.height / 2);
  await page.mouse.down();
  // Half a pixel before June 4's border: the gap is nearer June 4 than June 3.
  await page.mouse.move(june4.x - 0.5, bar.y + bar.height / 2, { steps: 20 });
  await page.mouse.up();
  await expect.poll(() => requests.bodies(`PATCH /cruises/${confirmed().id}`)).toHaveLength(1);
  expect(requests.bodies(`PATCH /cruises/${confirmed().id}`)[0]).toMatchObject({
    startDate: '2026-06-04T08:00:00.000Z',
  });

  // dnd-kit swallows clicks until its 50 ms post-drop timer runs; a later page timer fires after it.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  await page.getByRole('button', { name: 'Wyłącz tryb edycji kalendarza' }).click();
  await expect(page.getByRole('link', { name: 'Rejs Zakończony' })).toHaveAttribute('href', `/cruises/${ended.id}`);

  await page.getByRole('button', { name: 'Włącz tryb edycji kalendarza' }).click();
  await locked.click({ force: true });
  await expect(page.getByRole('button', { name: 'Wyłącz tryb edycji kalendarza' })).toBeVisible();
  network.use(getGetCruiseMockHandler(ended), getGetAvailableCruiseManagersMockHandler([admin]));
  await locked.dblclick({ force: true });
  await expect(page).toHaveURL(`/cruises/${ended.id}`);
  await expect(page.getByRole('heading', { name: /Szczegóły rejsu/ })).toBeVisible();
});

test.describe(() => {
  test.use({ account: managerAccount });

  test('a cruise manager sees the cruises without the planning actions', async ({ page, network }) => {
    network.use(getGetCruisesMockHandler([cruise()]));
    await page.goto('/cruises');
    await expect(page.getByRole('row').filter({ hasText: cruise().title! })).toBeVisible();
    for (const action of ['Dodaj rejsy automatycznie', 'Nowy rejs', 'Nowa blokada', 'Eksport']) {
      await expect(page.getByRole('button', { name: action }).or(page.getByRole('link', { name: action }))).toHaveCount(
        0
      );
    }
  });
});

test.describe(() => {
  test.use({ account: { ...admin, roles: ['Guest'] } });

  test('a guest can view cruises without planner-only actions or requests', async ({ page, network, requests }) => {
    network.use(getGetCruisesMockHandler([cruise()]), getGetCruiseMockHandler(confirmed()));
    await page.goto('/cruises');
    await expect(page.getByRole('cell', { name: cruise().number, exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Zgłoszenia' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Kalendarz' }).click();
    await expect(page.getByRole('button', { name: 'Wróć do obecnego miesiąca' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Włącz tryb edycji kalendarza' })).toHaveCount(0);

    await page.goto('/cruises/new?blockade=true');
    await expect(page).toHaveURL('/');

    await page.goto(`/cruises/${cruise().id}`);
    await expect(page.getByText(`${manager.firstName} ${manager.lastName}`)).toBeVisible();
    await expect(page.getByText('Zgłoszenia przypisane do rejsu')).toHaveCount(0);
    expect(requests.bodies('GET /users/available-cruise-managers')).toHaveLength(0);

    await page.goto('/applications');
    await expect(page).toHaveURL('/');
  });
});

test('cruise table filters by part of the number and by Polish month or year', async ({ page, network }) => {
  const may = { ...cruise(), id: 'bbbbbbbb-0000-4000-8000-000000000001', number: '2026/104', title: 'Maj' };
  // 31 May 22:30 UTC is already June in Poland.
  const june = { ...may, id: 'bbbbbbbb-0000-4000-8000-000000000002', number: '2027/2', title: 'Czerwiec' };
  const earlier = Array.from({ length: 6 }, (_, i) => ({
    ...may,
    id: `bbbbbbbb-0000-4000-8000-00000000001${i}`,
    number: `2025/${i + 1}`,
    startDate: `2025-0${i + 1}-10T08:00:00Z`,
  }));
  network.use(
    getGetCruisesMockHandler([
      { ...may, startDate: '2026-05-10T08:00:00Z' },
      { ...june, startDate: '2026-05-31T22:30:00Z' },
      ...earlier,
    ])
  );
  await page.goto('/cruises');
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(8);
  await page.getByRole('tab', { name: 'Lista rejsów' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Dodaj rejsy automatycznie' })).toBeFocused();

  await page.getByRole('button', { name: 'Sortuj i filtruj: Numer' }).click();
  await expect(page.getByRole('textbox', { name: 'Numer' })).toBeFocused();
  // Typing before existing text must not move the caret to the end.
  await page.keyboard.type('4');
  await page.keyboard.press('Home');
  await page.keyboard.type('10');
  await expect(page.getByRole('textbox', { name: 'Numer' })).toHaveValue('104');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('2026/104');
  await page.getByRole('button', { name: 'Wyczyść filtr', exact: true }).click();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Sortuj i filtruj: Data rozpoczęcia' }).click();
  await page.getByRole('option', { name: 'czerwiec 2026' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('2027/2');
  const year = page.getByRole('option', { name: '2025', exact: true });
  await year.click();
  await expect(rows).toHaveCount(7);
  await page.getByRole('option', { name: 'styczeń 2025' }).click();
  await expect(rows).toHaveCount(6);
  await expect(year).toHaveAttribute('aria-selected', 'false');
  await year.click();
  await expect(rows).toHaveCount(7);
  await year.click();
  await expect(rows).toHaveCount(1);
  // Enter picks the found month, not the year above it.
  await page.getByRole('combobox').fill('luty 2025');
  await page.getByRole('combobox').press('Enter');
  await expect(rows).toHaveCount(2);
});

test('going back from a cruise restores the filters, sorting and tab, and a broken address opens the default list', async ({
  page,
  network,
}) => {
  const cruises = [1, 2, 3].map((n): CruiseResponse => ({
    ...cruise(),
    id: `bbbbbbbb-0000-4000-8000-00000000000${n}`,
    number: `2026/${n}`,
    mainManager: n === 3 ? { ...manager, id: outsider.id } : manager,
  }));
  network.use(getGetCruisesMockHandler(cruises), getGetCruiseMockHandler(cruises[0]));
  const numbers = page.locator('tbody tr td:first-child');
  await page.clock.setFixedTime('2026-06-10T12:00:00Z');
  await page.goto(
    '/cruises?tab=map&sortBy=nope&descending=7&status=%5B%22old%22%5D&startDate=%5B%222026-13%22%5D&title=5'
  );
  await expect(numbers).toHaveText(['2026/3', '2026/2', '2026/1']);

  await page.getByRole('button', { name: 'Sortuj i filtruj: Numer' }).click();
  await page.getByRole('button', { name: 'Sortuj rosnąco' }).click();
  await page.getByRole('button', { name: 'Sortuj i filtruj: Kierownik główny' }).click();
  await page.getByRole('dialog').locator('label').filter({ hasText: /2$/ }).click();
  await page.keyboard.press('Escape');
  await expect(numbers).toHaveText(['2026/1', '2026/2']);
  expect(page.url()).not.toContain(manager.lastName);

  await page.getByRole('link', { name: 'Szczegóły' }).first().click();
  await expect(page.getByRole('heading', { name: /Szczegóły rejsu/ })).toBeVisible();
  await page.goBack();
  await expect(numbers).toHaveText(['2026/1', '2026/2']);

  await page.getByRole('tab', { name: 'Kalendarz' }).click();
  await expect(page.locator('[data-calendar-day-tile]').first()).toBeVisible();
  await page
    .getByRole('link', { name: `Rejs ${cruises[0].title}` })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /Szczegóły rejsu/ })).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-calendar-day-tile]').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Lista rejsów' }).click();
  await expect(numbers).toHaveText(['2026/1', '2026/2']);
});

test('cruise effects keep their filters and sorting after opening Form C', async ({ page, network }) => {
  const effect = (type: string, author: string, points: string): CruiseEffectResponse => ({
    id: crypto.randomUUID(),
    userId: admin.id,
    cruiseApplicationId: applicationId,
    points,
    effect: {
      type,
      author,
      title: 'Praca',
      magazine: null,
      institution: null,
      date: null,
      startDate: null,
      endDate: null,
      financingAmount: null,
      financingApproved: null,
      description: null,
      securedAmount: null,
      ministerialPoints: null,
      done: 'true',
      publicationMinisterialPoints: null,
      managerConditionMet: 'true',
      deputyConditionMet: 'false',
    },
  });
  network.use(
    getGetCurrentUserCruiseEffectsMockHandler({
      skippedCount: 0,
      items: [effect('0', 'Ewa', '100'), effect('1', 'Jan', '15'), effect('0', 'Ola', '20')],
    }),
    ...applicationForms()
  );
  const points = page.locator('tbody tr td:nth-child(4)');
  await page.goto('/cruise-effects?task=%5B%2299%22%5D&points=many&sortBy=nope&descending=true');
  await expect(points).toHaveText(['100 pkt.', '15 pkt.', '20 pkt.']);

  await page.getByRole('button', { name: 'Sortuj i filtruj: Punkty' }).click();
  await page.getByRole('button', { name: 'Sortuj rosnąco' }).click();
  await page.getByRole('button', { name: 'Sortuj i filtruj: Zadanie' }).click();
  await page.getByRole('checkbox', { name: 'Praca licencjacka' }).click();
  await page.keyboard.press('Escape');
  await expect(points).toHaveText(['20 pkt.', '100 pkt.']);

  await page.getByRole('link', { name: 'Formularz C' }).first().click();
  await expect(page).toHaveURL(/formC/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goBack();
  await expect(points).toHaveText(['20 pkt.', '100 pkt.']);
});
