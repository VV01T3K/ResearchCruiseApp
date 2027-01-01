import type { Page } from '@playwright/test';
import {
  getConfirmEmailMockHandler,
  getLoginMockHandler,
  getLogoutMockHandler,
  getGetCurrentSessionMockHandler,
  getRefreshTokensMockHandler,
  getRegisterAccountMockHandler,
  getRequestPasswordResetMockHandler,
  getResendConfirmationEmailMockHandler,
  getResetPasswordMockHandler,
} from '@/api/generated/mocks/auth/auth.msw.gen';
import {
  getChangeCurrentUserPasswordMockHandler,
  getGetCurrentUserMockHandler,
  getGetUsersMockHandler,
  getUpdateUserMockHandler,
} from '@/api/generated/mocks/users/users.msw.gen';
import { getGetApplicationFormAMockHandler } from '@/api/generated/mocks/applications/applications.msw.gen';
import { test, expect, fail, applicationForms } from './fixtures';
import { admin, outsider, session } from '../data/accounts';
import { applicationId } from '../data/forms';

const signOut = (page: Page) => page.getByRole('button', { name: 'Wyloguj', exact: true }).click();

async function logIn(page: Page, password = 'Password1!') {
  await page.getByLabel('E-mail').fill(admin.email);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Zaloguj', exact: true }).click();
}

test('login returns to the requested page and logout removes access', async ({ page, network, requests }) => {
  network.use(
    getLoginMockHandler(() => {
      network.use(getGetCurrentUserMockHandler(admin));
      return session();
    }),
    getLogoutMockHandler(() => network.resetHandlers())
  );
  await page.goto('/login?redirect=%2Fhelp');
  await logIn(page);
  await expect(page).toHaveURL('/help');
  expect(requests.bodies('POST /auth/login')).toEqual([{ email: admin.email, password: 'Password1!' }]);

  await signOut(page);
  await expect.poll(() => requests.bodies('POST /auth/logout')).toHaveLength(1);
  await page.goto('/user-management');
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem('authDetails'))).toBeNull();
});

test('rejected login explains the error and permits another attempt', async ({ page, network }) => {
  network.use(
    getLoginMockHandler(fail(401, { detail: 'Nieprawidłowe dane logowania' }), { once: true }),
    getLoginMockHandler(() => {
      network.use(getGetCurrentUserMockHandler(admin));
      return session();
    })
  );
  await page.goto('/login');
  await logIn(page, 'wrong-password');
  await expect(page.getByText('Nieprawidłowe dane logowania')).toBeVisible();
  const notifications = page.getByRole('region', { name: 'Powiadomienia' });
  await expect(notifications).toBeAttached();
  await expect(notifications.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/login');

  await logIn(page);
  await expect(page).toHaveURL('/');
});

test('invalid login submissions show the app errors instead of the browser ones and focus the first invalid field', async ({
  page,
  requests,
}) => {
  await page.goto('/login');
  const email = page.getByLabel('E-mail');
  await email.fill('asds@');
  await email.press('Enter');
  await expect(page.getByText('Nieprawidłowy adres e-mail')).toBeVisible();
  await expect(email).toHaveAttribute('type', 'email');
  expect(requests.bodies('POST /auth/login')).toEqual([]);

  await page.reload();
  await page.getByLabel('Hasło', { exact: true }).fill('Password1!');
  await page.getByLabel('Hasło', { exact: true }).press('Enter');
  await expect(email).toBeFocused();
  await page.getByLabel('Hasło', { exact: true }).focus();
  await page.getByRole('button', { name: 'Zaloguj', exact: true }).click();
  await expect(email).toBeFocused();
  expect(requests.bodies('POST /auth/login')).toEqual([]);
});

test('a login whose profile cannot load is revoked and can be retried', async ({ page, network, requests }) => {
  network.use(
    getLoginMockHandler(session()),
    getGetCurrentUserMockHandler(fail(503, { detail: 'Profil chwilowo niedostępny' }), { once: true }),
    getLogoutMockHandler(() => network.use(getGetCurrentUserMockHandler(admin)))
  );
  await page.goto('/login');
  await logIn(page);
  await expect(page.getByRole('alert')).toContainText('Profil chwilowo niedostępny');
  await expect.poll(() => requests.bodies('POST /auth/logout')).toHaveLength(1);

  await logIn(page);
  await expect(page).toHaveURL('/');
});

test.describe('authenticated session', () => {
  test.use({ account: admin });
  test.beforeEach(({ network }) => network.use(getGetUsersMockHandler([])));

  for (const failing of ['profile', 'session'] as const) {
    test(`a server error from the ${failing} request does not log the user out`, async ({ page, network }) => {
      network.use(
        ...(failing === 'profile'
          ? [getGetCurrentSessionMockHandler(session()), getGetCurrentUserMockHandler(fail(500))]
          : [getGetCurrentSessionMockHandler(fail(500))])
      );
      await page.goto('/user-management');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page).not.toHaveURL(/\/login/);
    });
  }

  test('reload restores access through the session cookie without persisting the token in localStorage', async ({
    page,
    requests,
  }) => {
    await page.goto('/user-management');
    await expect(page.getByRole('button', { name: 'Dodaj użytkownika' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Dodaj użytkownika' })).toBeVisible();
    // The refresh token travels as a cookie, never in the body.
    expect(requests.bodies('GET /auth/session')).toEqual([null, null]);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(session().accessToken);
  });

  test('logout propagates between tabs', async ({ page, context, network }) => {
    network.use(getLogoutMockHandler());
    await page.goto('/user-management');
    const other = await context.newPage();
    await other.goto('/user-management');
    await expect(other.getByRole('button', { name: 'Dodaj użytkownika' })).toBeVisible();

    await signOut(page);
    await expect(other).toHaveURL(/\/login/);
    await expect(other.getByRole('button', { name: 'Dodaj użytkownika' })).toHaveCount(0);
  });

  test('a refresh into another account reloads without the previous account form or its unsaved edits', async ({
    page,
    network,
    requests,
  }) => {
    const claim = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier';
    const payload = (id: string) => Buffer.from(JSON.stringify({ [claim]: id, jti: '?>~' })).toString('base64url');
    const tokens = (id: string) => ({ ...session(), accessToken: `header.${payload(id)}.signature` });
    network.use(getGetCurrentSessionMockHandler(tokens(admin.id)), ...applicationForms());
    await page.clock.install();
    await page.goto(`/applications/${applicationId}/formA?mode=edit`);
    await page.getByLabel('Uwagi dotyczące terminu').fill('Niezapisana notatka');
    network.use(
      getGetCurrentSessionMockHandler(tokens(outsider.id)),
      getRefreshTokensMockHandler(tokens(outsider.id)),
      getGetCurrentUserMockHandler(outsider),
      getGetApplicationFormAMockHandler(fail(403))
    );
    page.on('dialog', (dialog) => dialog.dismiss());
    await page.clock.fastForward(30 * 60_000);
    await expect.poll(() => requests.bodies('GET /auth/session')).toHaveLength(2);
    await expect(page.getByLabel('Uwagi dotyczące terminu')).toHaveCount(0);
  });

  test('the administrator screen rechecks a role that changed since it was loaded', async ({ page, network }) => {
    await page.clock.install();
    await page.goto('/');
    const link = page.getByRole('link', { name: /Zarządzanie użytkownikami/ });
    await expect(link).toBeVisible();

    const demoted = { ...admin, roles: ['Guest'] };
    network.use(getGetCurrentUserMockHandler(demoted), getGetCurrentSessionMockHandler(session(undefined, demoted)));
    await page.clock.fastForward(60_001);
    await link.click();
    await expect(page).toHaveURL('/');
    await page.goto('/user-management');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Dodaj użytkownika' })).toHaveCount(0);
  });

  test('an edit of the own account after the session was refreshed shows the new name', async ({ page, network }) => {
    const renamed = { ...admin, firstName: 'Zmienione' };
    network.use(
      getGetCurrentSessionMockHandler(session(60_000, admin)),
      getRefreshTokensMockHandler(session(undefined, admin)),
      getGetUsersMockHandler([admin]),
      getUpdateUserMockHandler(() =>
        network.use(getGetUsersMockHandler([renamed]), getGetCurrentUserMockHandler(renamed))
      )
    );
    await page.goto('/user-management');
    await page.getByRole('button', { name: 'Odśwież sesję', exact: true }).click();
    await page.getByRole('button', { name: 'Edytuj' }).click();
    await page.getByLabel('Imię', { exact: true }).fill(renamed.firstName);
    await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: renamed.firstName })).toBeVisible();
    await page.getByRole('link', { name: 'Portal rejsów badawczych R/V Oceanograf' }).click();
    await page.getByRole('link', { name: 'Ustawienia konta' }).click();
    await expect(page.getByText(`${renamed.firstName} ${renamed.lastName}`)).toBeVisible();
  });

  for (const outcome of ['extended', 'rejected'] as const) {
    test(`an expiring session warning, when refreshed, is ${outcome}`, async ({ page, network }) => {
      network.use(
        getGetCurrentSessionMockHandler(session(60_000)),
        getRefreshTokensMockHandler(outcome === 'extended' ? session() : fail(401))
      );
      await page.goto('/user-management');
      await expect(page.getByText('Sesja wygasa', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Odśwież sesję', exact: true }).click();
      await expect(page.getByText('Sesja wygasa', { exact: true })).toBeHidden();
      await expect(page.getByRole('button', { name: 'Dodaj użytkownika' })).toHaveCount(outcome === 'extended' ? 1 : 0);
    });
  }

  test('a refused password change shows the reason once and can be retried', async ({ page, network, requests }) => {
    network.use(
      getChangeCurrentUserPasswordMockHandler(fail(400, { detail: 'Powód odmowy' }), { once: true }),
      getChangeCurrentUserPasswordMockHandler()
    );
    await page.goto('/account-settings');
    await page.locator('input[name="password"]').fill('CurrentPass1');
    await page.locator('input[name="newPassword"]').fill('NewStrongPass1');
    await page.locator('input[name="repeatedNewPassword"]').fill('NewStrongPass1');
    const change = page.getByRole('button', { name: 'Zmień hasło' });
    await change.click();
    await expect(page.getByText('Powód odmowy')).toHaveCount(1);
    await expect(page.getByRole('alert')).toContainText('Powód odmowy');
    await change.click();
    await expect(page.getByText('Hasło zostało zmienione')).toBeVisible();
    const passwords = { password: 'CurrentPass1', newPassword: 'NewStrongPass1' };
    expect(requests.bodies('PATCH /users/me/password')).toEqual([passwords, passwords]);
  });
});

test.describe(() => {
  test.use({ account: { ...admin, emailConfirmed: false } });

  test('an unconfirmed address can have its confirmation email sent again', async ({ page, network, requests }) => {
    network.use(getResendConfirmationEmailMockHandler());
    await page.goto('/account-settings');
    await expect(page.getByText('Niepotwierdzony adres e-mail', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Wyślij ponownie', exact: true }).click();
    await expect(page.getByText('Wiadomość potwierdzająca została wysłana ponownie')).toBeVisible();
    expect(requests.bodies('POST /auth/resend-confirmation-email')).toEqual([{ email: admin.email }]);
  });
});

test('a rejected registration explains why and can be resubmitted', async ({ page, network, requests }) => {
  network.use(
    getRegisterAccountMockHandler(fail(400, { detail: "Adres e-mail 'person@example.com' jest już zajęty." }), {
      once: true,
    }),
    getRegisterAccountMockHandler()
  );
  await page.goto('/register');
  await page.getByLabel('E-mail').fill('person@example.com');
  await page.getByLabel('Imię').fill('Ada');
  await page.getByLabel('Nazwisko').fill('Lovelace');
  await page.getByLabel('Hasło', { exact: true }).fill('Password1');
  await page.getByLabel('Potwierdź hasło').fill('Password1');
  const register = page.getByRole('button', { name: 'Zarejestruj się' });
  await register.click();
  await expect(page.getByText("Adres e-mail 'person@example.com' jest już zajęty.")).toBeVisible();
  const notifications = page.getByRole('region', { name: 'Powiadomienia' });
  await expect(notifications).toBeAttached();
  await expect(notifications.getByRole('dialog')).toHaveCount(0);

  await register.click();
  await expect(page.getByRole('status')).toContainText('person@example.com');
  await expect(page).toHaveURL(/\/register$/);
  const account = { email: 'person@example.com', firstName: 'Ada', lastName: 'Lovelace', password: 'Password1' };
  expect(requests.bodies('POST /auth/register')).toEqual([account, account]);
  await page.getByRole('main').getByRole('link').click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a failed password reset request can be retried and confirms where the link went', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getRequestPasswordResetMockHandler(fail(503, { detail: 'Wysyłka wiadomości chwilowo niedostępna' }), {
      once: true,
    }),
    getRequestPasswordResetMockHandler()
  );
  await page.goto('/forgot-password');
  await page.getByLabel('E-mail').fill(admin.email);
  const send = page.getByRole('button', { name: 'Przypomnij hasło' });
  await send.click();
  await expect(page.getByText('Wysyłka wiadomości chwilowo niedostępna')).toBeVisible();

  await send.click();
  await expect(page.getByText(`Link do resetowania hasła został wysłany na adres: ${admin.email}`)).toBeVisible();
  expect(requests.bodies('POST /auth/password-reset-request')).toEqual([
    { email: admin.email },
    { email: admin.email },
  ]);
});

test('a failed password reset keeps the new password and retries with the emailed token', async ({
  page,
  network,
  requests,
}) => {
  network.use(
    getResetPasswordMockHandler(fail(400, { detail: 'Link do resetowania hasła wygasł.' }), { once: true }),
    getResetPasswordMockHandler()
  );
  await page.goto('/reset-password?emailBase64=email-token&resetCode=reset-token');
  const password = page.getByLabel('Hasło', { exact: true });
  const confirm = page.getByLabel('Potwierdź hasło');
  await password.fill('StrongPass1!');
  await confirm.fill('StrongPass1!');
  const change = page.getByRole('button', { name: 'Zmień hasło' });
  await change.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(password).toHaveValue('StrongPass1!');
  await expect(confirm).toHaveValue('StrongPass1!');

  await change.click();
  await expect(page.getByText('Hasło zostało zmienione')).toBeVisible();
  const body = {
    emailBase64: 'email-token',
    resetCode: 'reset-token',
    password: 'StrongPass1!',
    passwordConfirm: 'StrongPass1!',
  };
  expect(requests.bodies('POST /auth/password-reset')).toEqual([body, body]);
});

test('a reset link without parameters shows the error page instead of redirecting', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { name: 'Błąd podczas resetowania hasła' })).toBeVisible();
  await expect(page).toHaveURL('/reset-password');
});

test('email confirmation sends the link parameters', async ({ page, network, requests }) => {
  network.use(getConfirmEmailMockHandler());
  await page.goto(`/confirm-email?userId=${admin.id}&code=confirmation-token`);
  await expect(page.getByText('E-mail został potwierdzony', { exact: true })).toBeVisible();
  expect(requests.queries('GET /auth/confirm-email')).toEqual([{ userId: admin.id, code: 'confirmation-token' }]);
});
