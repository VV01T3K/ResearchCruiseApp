import type { CruiseApplicationStatus } from '@/api/generated/schemas';
import {
  getCreateApplicationMockHandler,
  getGetApplicationFormAContextMockHandler,
  getGetApplicationFormAMockHandler,
  getGetApplicationFormBMockHandler,
  getGetApplicationFormCMockHandler,
  getGetApplicationMockHandler,
  getGetHistoricalContractScansMockHandler,
  getRefillApplicationFormBMockHandler,
  getUpdateApplicationFormAMockHandler,
  getUpdateApplicationFormBMockHandler,
  getUpdateApplicationFormCMockHandler,
  getUpdateApplicationSupervisorEmailMockHandler,
} from '@/api/generated/mocks/applications/applications.msw.gen';
import { test, expect, applicationForms, dropFile, fail } from './fixtures';
import { admin, deputyAccount, managerAccount, outsider } from '../data/accounts';
import { application } from '../data/cruises';
import { applicationId, formA as formAFields, formB, formC, formOptions } from '../data/forms';

const formA = `/applications/${applicationId}/formA?mode=edit`;
const savedForm = (form: string) => `PUT /applications/${applicationId}/${form}`;

test.use({ account: admin });
test.beforeEach(({ network }) => network.use(...applicationForms()));

test('form A edits, validates and saves the entered value', async ({ page, network, requests }) => {
  network.use(getUpdateApplicationFormAMockHandler());
  await page.goto(formA);
  const email = page.getByLabel('Adres e-mail przełożonego');
  const send = page.getByRole('button', { name: 'Wyślij', exact: true });

  await email.fill('invalid');
  await page.getByRole('button', { name: '11. Dane kontaktowe przełożonego' }).click();
  await send.click();
  await expect(email).toBeFocused();
  await expect(email).toBeInViewport();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  expect(requests.bodies(savedForm('form-a'))).toHaveLength(0);

  await email.fill('new-supervisor@example.com');
  await send.click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies(savedForm('form-a'))).toEqual([
    expect.objectContaining({
      draft: false,
      form: expect.objectContaining({ id: applicationId, supervisorEmail: 'new-supervisor@example.com' }),
    }),
  ]);
});

test('form A lets its manager correct the supervisor email only while it waits for the supervisor', async ({
  page,
  network,
  requests,
}) => {
  let status: CruiseApplicationStatus = 'waitingForSupervisor';
  let supervisorEmail = formAFields().supervisorEmail!;
  let revision = 'AAAAAAAAB9I=';
  network.use(
    getGetApplicationMockHandler(() => ({ ...application(), status })),
    getGetApplicationFormAMockHandler(() => ({ ...formAFields(), supervisorEmail, revision })),
    getUpdateApplicationSupervisorEmailMockHandler(() => {
      supervisorEmail = 'fixed@example.com';
      return { revision: 'AAAAAAAAB+A=' };
    })
  );
  const correct = page.getByRole('button', { name: 'Popraw adres e-mail przełożonego' });

  await page.goto(`/applications/${applicationId}/formA`);
  await expect(correct).toBeVisible();
  await correct.click();
  const dialog = page.getByRole('dialog', { name: 'Popraw adres e-mail przełożonego' });
  const email = dialog.getByLabel('Adres e-mail przełożonego');
  await expect(email).toHaveValue(supervisorEmail);
  await email.fill('invalid');
  await dialog.getByRole('button', { name: 'Zapisz i wyślij' }).click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await email.fill('fixed@example.com');
  await dialog.getByRole('button', { name: 'Zapisz i wyślij' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Adres e-mail przełożonego')).toHaveValue('fixed@example.com');
  expect(requests.bodies(`PUT /applications/${applicationId}/supervisor-review/email`)).toEqual([
    { supervisorEmail: 'fixed@example.com', revision },
  ]);

  await correct.click();
  await email.fill('stale@example.com');
  supervisorEmail = 'other-tab@example.com';
  revision = 'AAAAAAAAB+E=';
  network.use(getUpdateApplicationSupervisorEmailMockHandler(fail(409), { once: true }));
  await dialog.getByRole('button', { name: 'Zapisz i wyślij' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Adres e-mail przełożonego')).toHaveValue(supervisorEmail);

  await page.goto(`/applications/${applicationId}/formA?mode=edit`);
  await expect(page.getByRole('button', { name: 'Wyślij', exact: true })).toBeVisible();
  await expect(correct).toHaveCount(0);
  status = 'acceptedBySupervisor';
  await page.goto(`/applications/${applicationId}/formA`);
  await expect(page.getByRole('button', { name: 'Wydrukuj' })).toBeVisible();
  await expect(correct).toHaveCount(0);
});

test('form A displays server field errors without discarding edits', async ({ page, network }) => {
  network.use(
    getUpdateApplicationFormAMockHandler(
      fail(400, { errors: { 'form.supervisorEmail': ['Przełożony nie jest dostępny'] } })
    )
  );
  await page.goto(formA);
  const email = page.getByLabel('Adres e-mail przełożonego');
  await email.fill('new-supervisor@example.com');
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(email).toHaveValue('new-supervisor@example.com');
  await expect(email).toBeFocused();
  await expect(page.getByText('Przełożony nie jest dostępny', { exact: true })).toBeVisible();
});

test('a failed save preserves edits and allows a successful retry', async ({ page, network, requests }) => {
  network.use(
    getUpdateApplicationFormAMockHandler(fail(503, { detail: 'Kod błędu: ABC123' }), { once: true }),
    getUpdateApplicationFormAMockHandler()
  );
  await page.goto(formA);
  const email = page.getByLabel('Adres e-mail przełożonego');
  await email.fill('retry@example.com');
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page.getByText(/Nie udało się wysłać formularza: Kod błędu: ABC123/)).toBeVisible();
  await expect(email).toHaveValue('retry@example.com');

  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies(savedForm('form-a'))).toHaveLength(2);
  expect(requests.bodies(savedForm('form-a')).at(-1)).toMatchObject({
    draft: false,
    form: { supervisorEmail: 'retry@example.com' },
  });
});

test('a save rejected as stale sends the read revision and keeps the edits', async ({ page, network, requests }) => {
  network.use(
    getGetApplicationFormAMockHandler({ ...formAFields(), revision: 'AAAAAAAAB9E=' }),
    getUpdateApplicationFormAMockHandler(fail(409, { detail: 'Dane zostały w międzyczasie zmienione.' }))
  );
  await page.goto(formA);
  const email = page.getByLabel('Adres e-mail przełożonego');
  await email.fill('stale@example.com');
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page.getByRole('alert').getByText(/Dane zostały w międzyczasie zmienione/)).toBeVisible();
  await expect(email).toHaveValue('stale@example.com');
  expect(requests.bodies(savedForm('form-a'))).toEqual([
    expect.objectContaining({ form: expect.objectContaining({ revision: 'AAAAAAAAB9E=' }) }),
  ]);
});

test('form A research tasks can be removed, added and saved, with errors that follow their rows', async ({
  page,
  network,
  requests,
}) => {
  network.use(getUpdateApplicationFormAMockHandler());
  await page.goto(formA);
  const send = page.getByRole('button', { name: 'Wyślij', exact: true });
  const task = (name: string) => page.getByRole('row').filter({ hasText: name });
  const removeTask = (name: string) => task(name).getByRole('button').click();
  const addTask = async (name: string) => {
    await page.getByRole('combobox', { name: 'Dodaj nowe zadanie badawcze' }).click();
    await page.getByRole('combobox', { name: 'Szukaj na liście' }).fill(name);
    await expect(page.getByRole('option', { name, exact: true })).toHaveAttribute('data-highlighted');
    await page.keyboard.press('Enter');
  };
  const required = page.getByText('Co najmniej jedno zadanie badawcze jest wymagane');
  const emptyDescription = page.getByText('Opis nie może być pusty', { exact: true });

  await removeTask('Praca licencjacka');
  await send.click();
  await expect(required.first()).toBeVisible();

  await addTask('Inne zadanie');
  await addTask('Dydaktyka');
  await expect(required).toHaveCount(0);
  await send.click();
  await expect(emptyDescription).toHaveCount(2);

  await removeTask('Dydaktyka');
  await expect(emptyDescription).toHaveCount(1);
  await task('Inne zadanie').getByLabel('Opis zadania').fill('Pomiary zasolenia');
  await expect(emptyDescription).toHaveCount(0);
  await send.click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies(savedForm('form-a'))).toEqual([
    expect.objectContaining({
      form: expect.objectContaining({
        researchTasks: [expect.objectContaining({ type: '11', description: 'Pomiary zasolenia' })],
      }),
    }),
  ]);
});

for (const { who, account, saves } of [
  { who: 'the deputy', account: deputyAccount, saves: true },
  { who: 'an administrator who is neither manager nor deputy', account: outsider, saves: false },
]) {
  test.describe(() => {
    test.use({ account });

    test(`form A ${saves ? 'is saved' : 'is refused'} for ${who}`, async ({ page, network, requests }) => {
      network.use(getUpdateApplicationFormAMockHandler());
      await page.goto(formA);
      await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
      if (saves) {
        await expect(page).toHaveURL('/');
        expect(requests.bodies(savedForm('form-a'))).toHaveLength(1);
      } else {
        const manager = page.getByLabel('Kierownik rejsu');
        await expect(manager).toBeFocused();
        await expect(manager).toHaveAttribute('aria-invalid', 'true');
        expect(requests.bodies(savedForm('form-a'))).toHaveLength(0);
      }
    });
  });
}

test.describe(() => {
  test.use({ account: managerAccount });

  test('form A points to the assignment until the user is manager or deputy again', async ({ page, network }) => {
    network.use(getUpdateApplicationFormAMockHandler());
    await page.goto(formA);
    const manager = page.getByLabel('Kierownik rejsu');
    const deputy = page.getByLabel('Zastępca kierownika rejsu');
    await manager.click();
    await page.getByRole('option', { name: /Grace Hopper/ }).click();
    await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
    await expect(manager).toBeFocused();
    await expect(manager).toHaveAttribute('aria-invalid', 'true');

    // A closing menu still exposes its options, so wait for the manager's to close.
    const menu = page.getByRole('listbox');
    await expect(menu).toHaveCount(0);
    await deputy.click();
    await menu.getByRole('option', { name: /Ada Lovelace/ }).click();
    await expect(deputy).toHaveText(/Ada Lovelace/);
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  });
});

test('form A saves precise cruise dates on the days chosen in the calendar', async ({ page, network, requests }) => {
  // Fix only the date; faked timers would also stall the dropdowns' transitions.
  await page.clock.setFixedTime(new Date('2026-05-16T12:00:00Z'));
  network.use(getUpdateApplicationFormAMockHandler());
  await page.goto(formA);
  await page.getByText('Okres dopuszczalny/optymalny', { exact: true }).click();
  await page.getByRole('option', { name: 'Dokładny termin' }).click();
  await page.getByRole('button', { name: 'Dokładny termin rozpoczęcia rejsu' }).click();
  await page.getByText('17', { exact: true }).click();
  await page.getByRole('button', { name: 'Dokładny termin zakończenia rejsu' }).click();
  await page.getByText('19', { exact: true }).last().click();
  const startHour = page
    .getByRole('group', { name: 'Godzina rozpoczęcia rejsu' })
    .getByRole('spinbutton', { name: 'godzina' });
  await startHour.click();
  await page.keyboard.type('0800');
  await page.keyboard.press('Enter');
  await startHour.focus();
  await page.keyboard.type('22');
  await page.keyboard.press('Escape');
  await expect(startHour).toHaveAttribute('aria-valuenow', '8');
  // Keyboard keeps the list in view; a click would need the hour column scrolled first.
  const endClock = page
    .getByRole('group', { name: 'Godzina zakończenia rejsu' })
    .getByRole('button', { name: 'Wybierz godzinę z listy' });
  const picker = page.getByRole('dialog', { name: 'Wybierz godzinę' });
  await endClock.press('Enter');
  await expect(picker.getByRole('button', { name: '08', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await endClock.press('Enter');
  await expect(picker.getByRole('button', { name: '09', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies(savedForm('form-a'))).toEqual([
    expect.objectContaining({
      form: expect.objectContaining({
        periodSelectionType: 'precise',
        precisePeriodStart: '2026-05-17T00:00:00Z',
        precisePeriodEnd: '2026-05-19T00:00:00Z',
        precisePeriodStartTime: '08:00',
        precisePeriodEndTime: '09:30',
        acceptablePeriod: null,
        optimalPeriod: null,
      }),
    }),
  ]);
});

test('past fortnights are greyed out up to where the acceptable period is clamped', async ({ page, network }) => {
  await page.clock.setFixedTime(new Date('2026-07-16T12:00:00'));
  network.use(
    getGetApplicationFormAMockHandler({ ...formAFields(), acceptablePeriod: ['13', '24'], optimalPeriod: ['13', '24'] })
  );
  await page.goto(formA);
  const start = page.getByRole('slider').first();
  const pastRange = page.getByTestId('period-unavailable-before').first();
  const pastShare = () => pastRange.evaluate((el: HTMLElement) => el.offsetWidth / el.parentElement!.offsetWidth);
  const pastDatesHelp = page.getByText('Okresy z przeszłości są niedostępne.', { exact: false });

  await start.focus();
  await page.keyboard.press('Home');
  await expect(start).toHaveAttribute('aria-valuenow', '13');
  expect(await pastShare()).toBeCloseTo(13 / 24, 2);
  await expect(pastDatesHelp).toBeVisible();

  await page.getByText('Zezwól na wybór dat z przeszłości', { exact: true }).click();
  await start.focus();
  await page.keyboard.press('Home');
  await expect(start).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByTestId('period-unavailable-before')).toHaveCount(0);
  await expect(pastDatesHelp).toHaveCount(0);
});

test('form A research areas keep only PDF attachments and link them after saving', async ({
  page,
  network,
  requests,
}) => {
  network.use(getUpdateApplicationFormAMockHandler());
  await page.goto(formA);
  const areas = page.getByRole('group', { name: '4. Rejony prowadzenia badań' });
  await dropFile(areas.getByRole('button', { name: 'Załączniki, np. mapy' }), {
    name: 'notatka.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('tekst'),
  });
  await expect(areas.getByText(/notatka\.txt/)).toBeVisible();

  const maps = ['mapa-polnoc.pdf', 'mapa-poludnie.pdf'].map((name) => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(`%PDF-1.4\n${name}\n%%EOF`),
  }));
  await areas.locator('input[type="file"]').setInputFiles(maps);
  for (const map of maps) await expect(areas.getByRole('button', { name: map.name, exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Zapisz wersję roboczą', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz wersję roboczą', exact: true }).click();
  const files = maps.map(({ name, buffer }) => ({
    name,
    content: `data:application/pdf;base64,${buffer.toString('base64')}`,
  }));
  await expect
    .poll(() => requests.bodies(savedForm('form-a')))
    .toEqual([expect.objectContaining({ draft: true, form: expect.objectContaining({ researchAreaFiles: files }) })]);

  network.use(getGetApplicationFormAMockHandler({ ...formAFields(), researchAreaFiles: files }));
  await page.goto(`/applications/${applicationId}/formA`);
  for (const file of files) {
    const link = areas.getByRole('link', { name: `Pobierz plik ${file.name}` });
    await expect(link).toHaveAttribute('href', file.content);
    await expect(link).toHaveAttribute('download', file.name);
  }
  await expect(areas.getByRole('button', { name: /^Usuń plik/ })).toHaveCount(0);
});

test('a form reopened right after saving shows the saved values', async ({ page, network }) => {
  let form = formAFields();
  let reads = 0;
  network.use(
    getGetApplicationFormAMockHandler(async () => {
      reads += 1;
      // The refetch after the save is slow and the one after reopening never arrives.
      if (reads === 2) await new Promise((resolve) => setTimeout(resolve, 500));
      if (reads > 2) await new Promise(() => {});
      return form;
    }),
    getUpdateApplicationFormAMockHandler(() => {
      form = { ...form, revision: 'AAAAAAAAB9I=', supervisorEmail: 'new-supervisor@example.com' };
      return { revision: form.revision! };
    })
  );
  await page.goto(formA);
  const email = page.getByLabel('Adres e-mail przełożonego');
  await email.fill('new-supervisor@example.com');
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(email).toHaveValue('new-supervisor@example.com');
});

test('form A cannot be saved before the scans of a picked contract have loaded', async ({
  page,
  network,
  requests,
}) => {
  const contract = {
    category: 'domestic' as const,
    institutionName: 'Instytut Morski',
    institutionUnit: 'Zakład Oceanografii',
    institutionLocalization: 'Gdynia',
    description: 'Wspólne pomiary',
  };
  const scan = { name: 'umowa.pdf', content: 'JVBERi0=' };
  const { promise: scansSent, resolve: sendScans } = Promise.withResolvers<void>();
  network.use(
    getGetApplicationFormAContextMockHandler({
      ...formOptions(),
      historicalContracts: [{ ...contract, id: applicationId, scans: [] }],
    }),
    getGetHistoricalContractScansMockHandler(() => scansSent.then(() => [scan])),
    getUpdateApplicationFormAMockHandler()
  );
  await page.goto(formA);
  const send = page.getByRole('button', { name: 'Wyślij', exact: true });
  await page.getByRole('combobox', { name: 'Dodaj historyczną umowę' }).click();
  await page.getByRole('option', { name: /Instytut Morski/ }).click();
  await expect(send).toBeDisabled();
  sendScans();
  await send.click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies(savedForm('form-a'))).toEqual([
    expect.objectContaining({ form: expect.objectContaining({ contracts: [{ ...contract, scans: [scan] }] }) }),
  ]);
});

test('leaving form A while a picked contract loads leaves nothing behind for the next form', async ({
  page,
  network,
}) => {
  network.use(
    getGetApplicationFormAContextMockHandler({
      ...formOptions(),
      historicalContracts: [
        {
          id: applicationId,
          category: 'domestic',
          institutionName: 'Instytut Morski',
          institutionUnit: 'Zakład Oceanografii',
          institutionLocalization: 'Gdynia',
          description: 'Wspólne pomiary',
          scans: [],
        },
      ],
    }),
    getGetHistoricalContractScansMockHandler(() => new Promise(() => {}))
  );
  const home = page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' });
  await page.goto(formA);
  await page.getByRole('combobox', { name: 'Dodaj historyczną umowę' }).click();
  await page.getByRole('option', { name: /Instytut Morski/ }).click();
  await home.click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText(/skan/i)).toHaveCount(0);

  await page.goBack();
  await expect(page.getByRole('button', { name: 'Wyślij', exact: true })).toBeEnabled();
  await home.click();
  await expect(page).toHaveURL('/');
});

test('a new application can be created as an incomplete draft with a note', async ({ page, network, requests }) => {
  network.use(getCreateApplicationMockHandler());
  await page.goto('/applications/new');
  await page.getByLabel('Adres e-mail przełożonego').fill('');
  await page.getByRole('button', { name: 'Zapisz wersję roboczą', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Notatka aktualnej wersji roboczej').fill('Czekam na przełożonego');
  await dialog.getByRole('button', { name: 'Zapisz wersję roboczą', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(requests.bodies('POST /applications')).toEqual([
    expect.objectContaining({
      draft: true,
      form: expect.objectContaining({ supervisorEmail: '', note: 'Czekam na przełożonego' }),
    }),
  ]);
});

test('form B adds a permission, accepts only a PDF scan and submits the new row', async ({
  page,
  network,
  requests,
}) => {
  network.use(getUpdateApplicationFormBMockHandler());
  await page.goto(`/applications/${applicationId}/formB?mode=edit`);
  const permissions = page.getByRole('group', { name: '4. Dodatkowe pozwolenia do planowanych podczas rejsu badań' });
  await permissions.getByRole('button', { name: 'Dodaj pozwolenie' }).click();
  await permissions.getByRole('textbox', { name: 'Treść pozwolenia' }).fill('Pobór próbek');
  await permissions.getByRole('textbox', { name: 'Organ wydający' }).fill('Urząd Morski');

  const upload = permissions.getByRole('button', { name: 'Kliknij lub przeciągnij plik' });
  await dropFile(upload, { name: 'skan.txt', mimeType: 'text/plain', buffer: Buffer.from('tekst') });
  await expect(permissions.getByText('Plik musi być w formacie PDF')).toBeVisible();

  const pdf = Buffer.from('%PDF-1.4\n%%EOF');
  await permissions
    .locator('input[type="file"]')
    .setInputFiles({ name: 'permission.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(permissions.getByText('permission.pdf', { exact: true })).toBeVisible();
  await expect(permissions.getByText('Plik musi być w formacie PDF')).toHaveCount(0);
  // File actions sit next to the upload button, not nested inside it.
  await expect(permissions.getByRole('button', { name: /^Usuń plik/ })).toBeVisible();
  await expect(upload.locator('button, a, [role="button"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/applications');
  expect(requests.bodies(savedForm('form-b'))).toEqual([
    {
      draft: false,
      form: {
        ...formB(),
        permissions: [
          {
            description: 'Pobór próbek',
            executive: 'Urząd Morski',
            scan: { name: 'permission.pdf', content: `data:application/pdf;base64,${pdf.toString('base64')}` },
          },
        ],
      },
    },
  ]);
});

test('an invalid form B names the section and reason of the first error in an empty row', async ({ page }) => {
  await page.goto(`/applications/${applicationId}/formB?mode=edit`);
  await page.getByRole('group', { name: '12. Szczegóły rejsu' }).getByRole('button', { name: 'Dodaj sprzęt' }).click();
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();

  await expect(
    page
      .getByRole('region', { name: 'Powiadomienia' })
      .getByText('Formularz błędny w sekcji nr 12: Data rozpoczęcia jest wymagana')
  ).toBeVisible();
  await expect(
    page.getByRole('group', { name: '12. Szczegóły rejsu' }).getByRole('button', { name: 'Od: Wybierz datę' })
  ).toBeFocused();
});

test('a form B table cell keeps focus and the caret when its table re-renders', async ({ page }) => {
  await page.goto(`/applications/${applicationId}/formB?mode=edit`);
  const addPort = page.getByRole('button', { name: 'Dodaj port', exact: true });
  await addPort.click();
  const port = page.getByLabel('Nazwa portu, wiersz 1');
  await port.fill('Gdynia');
  await port.press('ArrowLeft');
  // A dispatched click adds a row without moving focus.
  await addPort.dispatchEvent('click');
  await expect(page.getByLabel('Nazwa portu, wiersz 2')).toBeVisible();
  await expect(port).toBeFocused();
  await page.keyboard.type('x');
  await expect(port).toHaveValue('Gdynixa');
});

test('form B offers going back to editing only while eligible, explains a stale refusal and saves on the refilled revision', async ({
  page,
  network,
  requests,
}) => {
  let status: CruiseApplicationStatus = 'formBRequired';
  let revision = formB().revision;
  const refusal = 'Formularz B jest już dostępny do edycji i czeka na wysłanie przez kierownika rejsu.';
  network.use(
    getGetApplicationMockHandler(() => ({ ...application(), status })),
    getGetApplicationFormBMockHandler(() => ({ ...formB(), revision })),
    getRefillApplicationFormBMockHandler(fail(403, { status: 403, detail: refusal }), { once: true }),
    getRefillApplicationFormBMockHandler(() => {
      revision = 'AAAAAAAAB+A=';
    }),
    getUpdateApplicationFormBMockHandler()
  );
  const revert = page.getByRole('button', { name: 'Cofnij do edycji' });

  await page.goto(`/applications/${applicationId}/formB?mode=preview`);
  await expect(page.getByRole('button', { name: 'Wydrukuj' })).toBeVisible();
  await expect(revert).toHaveCount(0);

  status = 'formBFilled';
  await page.goto(`/applications/${applicationId}/formB`);
  await expect(page.getByRole('button', { name: 'Wydrukuj' })).toBeVisible();
  await expect(revert).toHaveCount(0);
  await page.goto(`/applications/${applicationId}/formB?mode=preview`);
  await expect(revert).toBeVisible();
  status = 'formBRequired';
  await revert.click();
  await expect(
    page
      .getByRole('region', { name: 'Powiadomienia' })
      .getByText(`Nie udało się cofnąć formularza B do edycji: ${refusal}`)
  ).toBeVisible();
  await expect(revert).toHaveCount(0);

  status = 'formBFilled';
  await page.goto(`/applications/${applicationId}/formB?mode=preview`);
  await revert.click();
  await page.getByRole('button', { name: 'Zapisz wersję roboczą' }).click();
  await expect
    .poll(() => requests.bodies(savedForm('form-b')))
    .toEqual([expect.objectContaining({ form: expect.objectContaining({ revision: 'AAAAAAAAB+A=' }) })]);
});

test('form C clears point awards for an unfinished task and saves attached photos', async ({
  page,
  network,
  requests,
}) => {
  network.use(getUpdateApplicationFormCMockHandler());
  await page.goto(`/applications/${applicationId}/formC?mode=edit`);
  const done = page.getByRole('checkbox', { name: 'Zrealizowane' });
  const awards = [
    page.getByRole('checkbox', { name: 'Czy naliczyć punkty kierownikowi?' }),
    page.getByRole('checkbox', { name: 'Czy naliczyć punkty zastępcy?' }),
  ];
  for (const award of awards) await expect(award).toBeDisabled();
  await done.check();
  for (const award of awards) await award.check();
  await done.uncheck();
  for (const award of awards) {
    await expect(award).toBeDisabled();
    await expect(award).not.toBeChecked();
  }

  const photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await page
    .getByRole('group', { name: '18. Krótki opis podsumowujący dany rejs' })
    .locator('input[type="file"]')
    .setInputFiles({ name: 'zdjecie.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.getByRole('button', { name: 'zdjecie.jpg', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(page).toHaveURL('/applications');
  expect(requests.bodies(savedForm('form-c'))).toEqual([
    expect.objectContaining({
      draft: false,
      form: expect.objectContaining({
        researchTasksEffects: [
          expect.objectContaining({ done: 'false', managerConditionMet: 'false', deputyConditionMet: 'false' }),
        ],
        photos: [{ name: 'zdjecie.jpg', content: `data:image/jpeg;base64,${photo.toString('base64')}` }],
      }),
    }),
  ]);
});

test('form C marks the permission scan as required and moves an earlier end date with the start date', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getGetApplicationFormCMockHandler({
      ...formC(),
      shortResearchEquipments: [{ name: 'Sonda CTD', startDate: '2026-06-01', endDate: '2026-06-02' }],
      ports: [{ name: 'Gdynia', startTime: '2026-06-01T08:00:00.000Z', endTime: '2026-06-02T08:00:00.000Z' }],
    }),
    getUpdateApplicationFormCMockHandler()
  );
  await page.goto(`/applications/${applicationId}/formC?mode=edit`);
  const permissions = page.getByRole('group', {
    name: '4. Dodatkowe pozwolenia do przeprowadzonych w trakcie rejsu badań',
  });
  await permissions.getByRole('button', { name: 'Dodaj pozwolenie' }).click();
  await expect(permissions.getByRole('columnheader', { name: 'Skan wymagane' })).toBeVisible();

  const details = page.getByRole('group', { name: '12. Szczegóły rejsu' });
  await details.getByRole('button', { name: /^Od/ }).click();
  // The grid only repeats days before the 7th and after the 22nd.
  const calendar = page.getByRole('dialog', { name: 'Wybierz datę' });
  await calendar.getByRole('button', { name: '15', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await details.getByRole('button', { name: /^Wejście/ }).click();
  await calendar.getByRole('button', { name: '15', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zapisz wersję roboczą' }).click();
  await expect
    .poll(() => requests.bodies(savedForm('form-c')))
    .toEqual([
      expect.objectContaining({
        form: expect.objectContaining({
          shortResearchEquipments: [{ name: 'Sonda CTD', startDate: '2026-06-15', endDate: '2026-06-15' }],
          ports: [{ name: 'Gdynia', startTime: '2026-06-15T08:00:00.000Z', endTime: '2026-06-15T08:00:00.000Z' }],
        }),
      }),
    ]);
});

for (const [label, path, heading] of [
  ['form A', `/applications/${applicationId}/formA`, 'Formularz A'],
  ['form B', `/applications/${applicationId}/formB`, 'Formularz B'],
  ['form C', `/applications/${applicationId}/formC`, 'Formularz C'],
] as const) {
  test(`${label} mounts its print snapshot and prints on click`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(() => {
      const originalAppendChild = Reflect.get(Node.prototype, 'appendChild') as <T extends Node>(node: T) => T;
      (window as unknown as { __printed?: string[] }).__printed = [];
      Node.prototype.appendChild = function <T extends Node>(node: T): T {
        const result = Reflect.apply(originalAppendChild, this, [node]) as T;
        if (node instanceof HTMLIFrameElement && node.contentWindow) {
          node.contentWindow.print = () => {
            (window as unknown as { __printed: string[] }).__printed.push(
              node.contentDocument?.body?.textContent ?? ''
            );
          };
        }
        return result;
      };
    });

    await page.goto(path);
    await page.getByRole('button', { name: 'Wydrukuj' }).click();

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __printed: string[] }).__printed))
      .toEqual([expect.stringContaining(heading)]);

    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    // The page's own title and the one of the printed document.
    await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(2);
    expect(errors).toEqual([]);
  });
}

test('form A folds the publication examples on screen but prints them', async ({ page }) => {
  await page.goto(`/applications/${applicationId}/formA?mode=edit`);
  const examples = page.locator('details').getByRole('listitem');
  await expect(page.locator('summary')).toBeVisible();
  await expect(examples.first()).toBeHidden();

  await page.emulateMedia({ media: 'print' });
  await expect(examples.first()).toBeVisible();

  await page.emulateMedia({ media: 'screen' });
  await page.locator('summary').click();
  await expect(examples.first()).toBeVisible();
});
