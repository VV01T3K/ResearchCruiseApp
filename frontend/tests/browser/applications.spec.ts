import {
  getGetApplicationFormAMockHandler,
  getGetApplicationEvaluationMockHandler,
  getGetApplicationFilterCountsMockHandler,
  getGetApplicationManagersMockHandler,
  getGetApplicationMockHandler,
  getGetApplicationsMockHandler,
  getGetApplicationSupervisorReviewMockHandler,
  getResendApplicationSupervisorReviewInvitationMockHandler,
  getUpdateApplicationDecisionMockHandler,
  getUpdateApplicationSupervisorReviewDecisionMockHandler,
  getUpdateApplicationSupervisorEmailMockHandler,
} from '@/api/generated/mocks/applications/applications.msw.gen';
import type { Page } from '@playwright/test';
import type { ApplicationResponse, ResearchTaskFields } from '@/api/generated/schemas';
import { test, expect, applicationForms, fail } from './fixtures';
import { admin, managerAccount, publication } from '../data/accounts';
import { application, evaluation } from '../data/cruises';
import { applicationId, formA, formOptions } from '../data/forms';

const listPage = (items: ApplicationResponse[], nextCursor: string | null = null) => ({ items, nextCursor });
const listRequests = 'GET /applications';
const filterCounts = () => ({
  year: { 2025: 4, 2026: 12 },
  status: { draft: 3 },
  cruiseManager: { [application().mainManager.id]: 16 },
});

test.describe('application table', () => {
  test.use({ account: admin });
  test.beforeEach(({ network }) =>
    network.use(
      getGetApplicationManagersMockHandler([application().mainManager]),
      getGetApplicationFilterCountsMockHandler(filterCounts())
    )
  );

  test('a failed list load ends in the error page and its button retries', async ({ page, network, requests }) => {
    network.use(getGetApplicationsMockHandler(fail(500)));
    await page.goto('/applications');
    await expect(page.getByText('HTTP 500')).toBeVisible();
    await expect(page.getByText(/automatycznie zgłoszony/)).toBeHidden();
    expect(requests.queries(listRequests)).toHaveLength(2);

    network.use(getGetApplicationsMockHandler(listPage([application()])));
    await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(page.getByRole('heading', { name: 'Zgłoszenia' })).toBeVisible();
    await expect(page.getByRole('table')).toContainText(application().number);
  });

  const changes = {
    sorted: async (page: Page) => {
      await page.getByRole('button', { name: 'Sortuj i filtruj: Nr' }).click();
      await page.getByRole('button', { name: 'Sortuj rosnąco' }).click();
    },
    'filtered by year': async (page: Page) => {
      await page.getByRole('button', { name: 'Sortuj i filtruj: Rok rejsu' }).click();
      await page.getByRole('dialog').getByText('2026', { exact: true }).click();
    },
  };

  for (const [change, apply] of Object.entries(changes)) {
    test(`continues through an empty cursor page and restarts from the first page when ${change}`, async ({
      page,
      network,
      requests,
    }) => {
      const pages: Record<string, ReturnType<typeof listPage>> = {
        first: listPage([], 'empty'),
        empty: listPage([], 'last'),
        last: listPage([{ ...application(), number: 'Last page' }]),
      };
      network.use(
        getGetApplicationsMockHandler(({ request }) => {
          const query = new URL(request.url).searchParams;
          if (query.get('descending') === 'false' || query.has('year')) return listPage([application()]);
          return pages[query.get('cursor') ?? 'first'];
        })
      );
      await page.goto('/applications');
      await expect(page.getByRole('cell', { name: 'Last page', exact: true })).toBeVisible();
      expect(requests.queries(listRequests).map((query) => query.cursor ?? null)).toEqual([null, 'empty', 'last']);

      await apply(page);
      await expect(page.getByRole('cell', { name: '2026/17', exact: true })).toBeVisible();
      expect(requests.queries(listRequests).at(-1)).not.toHaveProperty('cursor');
      expect(requests.queries(listRequests).at(-1)).toMatchObject(
        change === 'sorted' ? { descending: 'false' } : { year: '2026' }
      );
    });
  }

  test('bad links fall back, and filters and sorting survive a reload and a visit to the details', async ({
    page,
    network,
  }) => {
    network.use(
      getGetApplicationsMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        const chosen = query.get('year') === '2026' && query.get('descending') === 'false';
        return listPage([{ ...application(), number: chosen ? 'Chosen view' : 'Default view' }]);
      })
    );
    await page.goto('/applications?year=oops&sortBy=nope&descending=7&status=%5B1%5D');
    await expect(page.getByRole('cell', { name: 'Default view', exact: true })).toBeVisible();
    await changes.sorted(page);
    await page.keyboard.press('Escape');
    await changes['filtered by year'](page);
    const chosen = page.getByRole('cell', { name: 'Chosen view', exact: true });
    await expect(chosen).toBeVisible();

    await page.reload();
    await expect(chosen).toBeVisible();
    network.use(
      getGetApplicationManagersMockHandler([application().mainManager]),
      getGetApplicationEvaluationMockHandler(evaluation()),
      getGetApplicationMockHandler(application())
    );
    await page.getByRole('link', { name: 'Szczegóły' }).click();
    await expect(page).toHaveURL(/details/);
    await page.goBack();
    await expect(chosen).toBeVisible();
  });

  test('filters send exact values, tell same-named managers apart, and clear together', async ({
    page,
    network,
    requests,
  }) => {
    const other = {
      ...application().mainManager,
      id: '55555555-5555-4555-8555-555555555555',
      email: 'other@example.com',
    };
    network.use(
      getGetApplicationManagersMockHandler([application().mainManager, other]),
      getGetApplicationFilterCountsMockHandler(({ request }) => ({
        ...filterCounts(),
        year: new URL(request.url).searchParams.has('cruiseManager') ? { 2026: 2 } : filterCounts().year,
        cruiseManager: { ...filterCounts().cruiseManager, [other.id]: 2 },
      })),
      getGetApplicationsMockHandler(({ request }) =>
        listPage(new URL(request.url).searchParams.has('number') ? [] : [application()])
      )
    );
    await page.goto('/applications');
    await expect(page.getByRole('cell', { name: '2026/17', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Sortuj i filtruj: Nr' }).click();
    await page.getByLabel('Numer zgłoszenia').fill('999');
    await expect(page.getByRole('cell', { name: '2026/17', exact: true })).toHaveCount(0);
    expect(requests.queries(listRequests).at(-1)).toMatchObject({ number: '999' });
    await expect(page.getByRole('cell', { name: 'Brak wyników dla wybranych filtrów' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Filtruj: Kierownik' }).click();
    await page.getByRole('checkbox', { name: `${other.firstName} ${other.lastName} (other@example.com)` }).click();
    await expect.poll(() => requests.queries(listRequests).at(-1)).toMatchObject({ cruiseManager: other.id });
    await expect(page.getByRole('dialog').locator('label').filter({ hasText: 'other@example.com' })).toHaveText(/2$/);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Sortuj i filtruj: Rok rejsu' }).click();
    await expect(page.getByRole('dialog').locator('label')).toHaveText(['20262']);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Wyczyść filtry', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sortuj i filtruj: Nr' })).toBeFocused();
    await expect(page.getByRole('cell', { name: '2026/17', exact: true })).toBeVisible();
    const clearedParams = new URL(page.url()).searchParams;
    expect(clearedParams.has('number')).toBe(false);
    expect(clearedParams.has('cruiseManager')).toBe(false);
  });

  test('counts that arrive while a filter menu is open keep its search and picked options', async ({
    page,
    network,
  }) => {
    const managers = Array.from({ length: 9 }, (_, i) => ({
      ...application().mainManager,
      id: `66666666-6666-4666-8666-66666666666${i}`,
      email: `manager${i}@example.com`,
    }));
    const response = Promise.withResolvers<void>();
    network.use(
      getGetApplicationManagersMockHandler(managers),
      getGetApplicationsMockHandler(listPage([application()])),
      getGetApplicationFilterCountsMockHandler(async ({ request }) => {
        const filtered = new URL(request.url).searchParams.has('year');
        if (filtered) await response.promise;
        const shown = filtered ? managers.slice(1) : managers;
        return { ...filterCounts(), cruiseManager: Object.fromEntries(shown.map(({ id }) => [id, filtered ? 3 : 5])) };
      })
    );
    await page.goto('/applications');
    await changes['filtered by year'](page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Filtruj: Kierownik' }).click();
    const picked = page.getByRole('option', { name: /manager0@/ });
    await picked.click();
    const search = page.getByRole('combobox', { name: 'Szukaj na liście' });
    await search.pressSequentially('manager8');
    const option = page.getByRole('option', { name: /manager8@/ });
    await expect(option).toHaveText(/5$/);

    response.resolve();
    await expect(option).toHaveText(/3$/);
    await expect(search).toHaveValue('manager8');
    await expect(search).toBeFocused();
    await search.clear();
    await expect(picked).toHaveAttribute('aria-selected', 'true');
  });

  test('filter option load failure shows an alert without blocking the table and retries', async ({
    page,
    network,
  }) => {
    const manager = application().mainManager;
    network.use(
      getGetApplicationManagersMockHandler(fail(500)),
      getGetApplicationFilterCountsMockHandler(fail(500)),
      getGetApplicationsMockHandler(listPage([application()]))
    );
    await page.goto('/applications');

    await expect(page.getByRole('cell', { name: '2026/17', exact: true })).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();

    const response = Promise.withResolvers<void>();
    network.use(
      getGetApplicationFilterCountsMockHandler(filterCounts()),
      getGetApplicationManagersMockHandler(async () => {
        await response.promise;
        return [manager];
      })
    );
    await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await page.getByRole('button', { name: 'Filtruj: Kierownik' }).click();
    await expect(page.getByRole('dialog').getByRole('status')).toBeVisible();
    response.resolve();
    await expect(alert).toBeHidden();
    await expect(
      page.getByRole('checkbox', { name: `${manager.firstName} ${manager.lastName} (${manager.email})` })
    ).toBeVisible();
  });

  for (const width of [1440, 390]) {
    test(`large lists remain bounded and reachable at ${width}px`, async ({ page, network }) => {
      await page.setViewportSize({ width, height: 900 });
      const note = 'Pomiary na Bałtyku. '.repeat(12).trim();
      const items = Array.from({ length: 500 }, (_, i) => ({
        ...application(),
        id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        number: `Application ${i}`,
        status: 'draft' as const,
        note: i % 2 ? note : null,
      }));
      network.use(getGetApplicationsMockHandler(listPage(items)));
      await page.goto('/applications');
      const first = page.getByText('Application 0', { exact: true });
      const last = page.getByText('Application 499', { exact: true });
      const rows = page.getByRole('row');
      await expect(first).toBeVisible();
      await expect(page.getByRole('cell').filter({ hasText: note }).first()).toBeVisible();
      await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount', '501');
      expect(await rows.count()).toBeLessThan(35);

      await expect(async () => {
        await page.mouse.wheel(0, 100_000);
        await expect(last).toBeInViewport({ timeout: 250 });
      }).toPass({ timeout: 5_000 });
      expect(await rows.count()).toBeLessThan(35);
      await expect(first).toHaveCount(0);

      // A jump into unmeasured rows of mixed height must still leave the viewport covered.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
      await expect
        .poll(() =>
          rows.evaluateAll((all) =>
            all.some((row) => {
              const { top, bottom } = row.getBoundingClientRect();
              return top < innerHeight / 2 && bottom > innerHeight / 2;
            })
          )
        )
        .toBe(true);
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(first).toBeInViewport();
    });
  }

  test('a laptop-width table fits without scrolling and keeps columns still while rows mount', async ({
    page,
    network,
  }) => {
    // 1366 px at 125% scaling, minus a Windows scrollbar.
    await page.setViewportSize({ width: 1076, height: 800 });
    const kinds = ['draft', 'formBRequired', 'undertaken', 'denied'] as const;
    const items = Array.from({ length: 60 }, (_, i) => ({
      ...application(),
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      number: `2026/${1000 + i}`,
      ...((i < 4 || i >= 20) && {
        status: kinds[i % kinds.length],
        note: 'https://example.com/applications/drafts/very-long-unbroken-reference-to-the-note',
        points: 100,
        hasFormB: true,
        startDate: '2026-06-20T08:00:00Z',
        endDate: '2026-06-30T16:00:00Z',
        mainManager: { ...admin, firstName: 'Aleksandra', lastName: 'Brzęczyszczykiewicz' },
      }),
    }));
    network.use(getGetApplicationsMockHandler(listPage(items)));
    await page.goto('/applications');
    for (const name of ['Kontynuuj wypełnianie', 'Wypełnij', 'Wypełnij formularz C', 'Szczegóły']) {
      const action = page.getByRole('link', { name, exact: name !== 'Szczegóły' }).first();
      // Scrolling it into view vertically leaves only horizontal clipping to hide part of it.
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeInViewport({ ratio: 1 });
    }
    const container = page.getByRole('table').locator('..');
    expect(await container.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const lefts = await page
      .locator('tbody tr[data-index]')
      .first()
      .locator('td')
      .evaluateAll((cells) => cells.map((c) => c.getBoundingClientRect().left));
    for (let y = 0; y <= 3200; y += 400) {
      await page.evaluate((top) => scrollTo(0, top), y);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const cells = await page.locator('tbody tr[data-index]').evaluateAll((rows) =>
        rows.map((row) =>
          [...(row as HTMLTableRowElement).cells].map((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            const { left, right } = cell.getBoundingClientRect();
            return [left, range.getBoundingClientRect().right - right <= -1];
          })
        )
      );
      expect(cells, `scrolled to ${y}`).toEqual(cells.map(() => lefts.map((left) => [left, true])));
    }
  });
});

test.describe('application review', () => {
  test.use({ account: admin });

  test('the office accepts or rejects an application after confirming the rejection', async ({
    page,
    network,
    requests,
  }) => {
    network.use(
      getGetApplicationEvaluationMockHandler(evaluation()),
      getGetApplicationMockHandler(application()),
      getUpdateApplicationDecisionMockHandler()
    );
    const decisions = () => requests.bodies(`PUT /applications/${applicationId}/decision`);
    await page.goto(`/applications/${applicationId}/details`);
    await page.getByRole('button', { name: 'Zaakceptuj zgłoszenie' }).click();
    await expect.poll(decisions).toEqual([{ accept: true, revision: application().revision }]);

    await page.getByRole('button', { name: 'Odrzuć zgłoszenie' }).click();
    expect(decisions()).toHaveLength(1);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Odrzuć/ })
      .click();
    await expect.poll(decisions).toEqual([
      { accept: true, revision: application().revision },
      { accept: false, revision: application().revision },
    ]);
    await expect(page.getByRole('dialog').getByRole('button', { name: /^Odrzuć/ })).toHaveCount(0);
  });

  test('the office resends the supervisor link once', async ({ page, network, requests }) => {
    network.use(
      getGetApplicationEvaluationMockHandler(evaluation()),
      getGetApplicationMockHandler({ ...application(), status: 'waitingForSupervisor' }),
      getResendApplicationSupervisorReviewInvitationMockHandler()
    );
    await page.goto(`/applications/${applicationId}/details`);
    const resend = page.getByRole('button', { name: 'Wyślij ponownie do przełożonego' });
    await resend.dblclick();
    await expect(resend).toBeDisabled();
    expect(requests.bodies(`POST /applications/${applicationId}/supervisor-review/invitation`)).toHaveLength(1);
  });

  test('an inaccessible application offers a way back instead of a crash page', async ({ page, network, requests }) => {
    network.use(
      getGetApplicationMockHandler(fail(404)),
      getGetApplicationEvaluationMockHandler(fail(404)),
      ...applicationForms()
    );
    await page.goto(`/applications/${applicationId}/details`);
    await expect(page.getByRole('heading', { name: 'Nie znaleziono lub brak dostępu' })).toBeVisible();
    expect(requests.queries(`GET /applications/${applicationId}`)).toHaveLength(1);
    await page.getByRole('link', { name: 'Przejdź do strony głównej' }).click();
    await expect(page).toHaveURL('/');
  });

  test('the evaluation shows every scored item with its details and points', async ({ page, network }) => {
    const task = (points: string, researchTask: ResearchTaskFields) => ({ id: `t${points}`, points, researchTask });
    network.use(
      getGetApplicationMockHandler(application()),
      getGetApplicationEvaluationMockHandler({
        ...evaluation(),
        formAResearchTasks: [
          task('11', { type: '0', author: 'Anna Nowak', title: 'Praca o fokach' }),
          task('12', { type: '3', title: 'Wniosek NCN', date: '2026-03-01', financingApproved: 'true' }),
          task('13', {
            type: '4',
            title: 'Projekt krajowy',
            startDate: '2026-01',
            endDate: '2026-12',
            financingAmount: '1500',
            securedAmount: '200',
          }),
          task('14', { type: '9', description: 'Zajęcia terenowe' }),
          task('15', {
            type: '10',
            title: 'Własne badania',
            date: '2026-05-01',
            magazine: 'Oceanologia',
            ministerialPoints: '70',
          }),
          task('16', { type: '11', description: 'Inne badania' }),
        ],
        formAContracts: [
          {
            id: 'c1',
            points: '21',
            contract: {
              category: 'international',
              institutionName: 'Instytut Morski',
              institutionUnit: 'Zakład Biologii',
              institutionLocalization: 'Gdynia',
              description: 'Umowa ramowa',
              scans: [],
            },
          },
        ],
        formAPublications: [
          {
            id: 'p1',
            points: '31',
            publication: {
              ...publication(),
              doi: '10.1000/abc',
              authors: 'Kowalski J.',
              title: 'Bałtyk',
              year: '2024',
            },
          },
        ],
        formASpubTasks: [
          { id: 's1', points: '41', spubTask: { name: 'Monitoring', yearFrom: '2020', yearTo: '2025' } },
        ],
      })
    );
    // What each row shows, by the points awarded in it.
    const rows = {
      '11': ['Praca licencjacka', 'Anna Nowak', 'Praca o fokach'],
      '12': ['Przygotowanie projektu naukowego', 'Wniosek NCN', 'Tak'],
      '13': ['Realizacja projektu krajowego (NCN, NCBiR, itp.)', 'Projekt krajowy', '1500', '200'],
      '14': ['Dydaktyka', 'Zajęcia terenowe'],
      '15': ['Realizacja własnego zadania badawczego', 'Własne badania', 'Oceanologia', '70'],
      '16': ['Inne zadanie', 'Inne badania'],
      '21': ['Międzynarodowa', 'Instytut Morski', 'Zakład Biologii', 'Gdynia', 'Umowa ramowa'],
      '31': ['10.1000/abc', 'Kowalski J.', 'Bałtyk', '2024', '100'],
      '41': ['Monitoring', '2020', '2025'],
    };
    await page.goto(`/applications/${applicationId}/details`);

    for (const [points, texts] of Object.entries(rows)) {
      const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: points, exact: true }) });
      await expect(row).toHaveCount(1);
      for (const text of texts) {
        const shown = row
          .getByText(text, { exact: true })
          .or(row.getByRole('button', { name: text, exact: true }))
          // Dropdowns keep their value in a hidden input as well; only the visible control counts.
          .or(row.locator(`[value="${text}"]:not([type="hidden"])`));
        await expect(shown.first()).toBeVisible();
      }
    }
  });

  test.describe(() => {
    test.use({ account: managerAccount });

    test('the cruise manager can correct the pending invitation but cannot decide on the application', async ({
      page,
      network,
      requests,
    }) => {
      network.use(
        getGetApplicationFormAMockHandler(formA()),
        getGetApplicationEvaluationMockHandler(evaluation()),
        getGetApplicationMockHandler({ ...application(), status: 'waitingForSupervisor' }),
        getUpdateApplicationSupervisorEmailMockHandler({ revision: 'AAAAAAAAB+A=' })
      );
      await page.goto(`/applications/${applicationId}/details`);
      const correct = page.getByRole('button', { name: 'Popraw adres e-mail przełożonego' });
      await expect(page.getByRole('button', { name: /Odrzuć zgłoszenie|Wyślij ponownie/ })).toHaveCount(0);
      await correct.click();
      const dialog = page.getByRole('dialog', { name: 'Popraw adres e-mail przełożonego' });
      const email = dialog.getByLabel('Adres e-mail przełożonego');
      await expect(email).toHaveValue(formA().supervisorEmail!);
      await email.fill('corrected@example.com');
      await dialog.getByRole('button', { name: 'Zapisz i wyślij' }).click();
      await expect(dialog).toHaveCount(0);
      expect(requests.bodies(`PUT /applications/${applicationId}/supervisor-review/email`)).toEqual([
        { supervisorEmail: 'corrected@example.com', revision: formA().revision },
      ]);

      network.use(getGetApplicationMockHandler(application()));
      await page.reload();
      await expect(page.getByLabel('Numer zgłoszenia:')).toHaveValue('2026/17');
      await expect(correct).toHaveCount(0);
      await expect(page.getByRole('button', { name: /zgłoszenie$/ })).toHaveCount(0);
    });
  });
});

test.describe('supervisor review link', () => {
  const reviewLink = `/cruise-approval?cruiseApplicationId=${applicationId}&supervisorCode=review-token`;

  const review = () => ({ number: '2026/17', form: formA(), initValues: formOptions() });
  const decisions = `PUT /applications/${applicationId}/supervisor-review/decision`;

  for (const accept of [true, false]) {
    const action = accept ? 'Zaakceptuj' : 'Odrzuć';
    test(`the supervisor confirms ${accept ? 'acceptance' : 'rejection'} once and sees the result`, async ({
      page,
      network,
      requests,
    }) => {
      network.use(
        getGetApplicationSupervisorReviewMockHandler(review()),
        getUpdateApplicationSupervisorReviewDecisionMockHandler()
      );
      await page.goto(reviewLink);
      await page.getByRole('button', { name: action, exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      expect(requests.bodies(decisions)).toEqual([]);

      await page.getByRole('button', { name: action, exact: true }).click();
      await page.getByRole('button', { name: `${action} zgłoszenie nr 2026/17` }).dblclick();
      await expect(page.getByRole('status')).toContainText('2026/17');
      await expect(page).toHaveURL(reviewLink);
      expect(requests.queries(`GET /applications/${applicationId}/supervisor-review`)[0]).toEqual({
        code: 'review-token',
      });
      expect(requests.bodies(decisions)).toEqual([{ accept, code: 'review-token' }]);
    });
  }

  test('the supervisor can retry after a failed decision', async ({ page, network, requests }) => {
    network.use(
      getGetApplicationSupervisorReviewMockHandler(review()),
      getUpdateApplicationSupervisorReviewDecisionMockHandler(fail(503, { detail: 'Serwer niedostępny.' }), {
        once: true,
      }),
      getUpdateApplicationSupervisorReviewDecisionMockHandler()
    );
    await page.goto(reviewLink);
    await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();
    const confirm = page.getByRole('button', { name: 'Odrzuć zgłoszenie nr 2026/17' });
    await confirm.click();
    await expect(page.getByRole('alert')).toContainText('Serwer niedostępny.');
    await confirm.click();
    await expect(page.getByRole('status')).toContainText('2026/17');
    expect(requests.bodies(decisions)).toHaveLength(2);
  });

  test('the supervisor sees precise cruise dates on the days the manager chose', async ({ page, network }) => {
    const form = {
      ...formA(),
      periodSelectionType: 'precise',
      acceptablePeriod: null,
      optimalPeriod: null,
      precisePeriodStart: '2026-06-01T00:00:00',
      precisePeriodEnd: '2026-06-03T00:00:00',
    };
    network.use(getGetApplicationSupervisorReviewMockHandler({ ...review(), form }));
    await page.goto(reviewLink);
    await expect(page.getByRole('button', { name: 'Dokładny termin rozpoczęcia rejsu' })).toContainText('01.06.2026');
    await expect(page.getByRole('button', { name: 'Dokładny termin zakończenia rejsu' })).toContainText('03.06.2026');
  });
});
