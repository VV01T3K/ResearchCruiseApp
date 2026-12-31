import { expect, type Page } from '@playwright/test';
import { compose } from './stack';

// The accounts the app creates in an empty database: backend's users.json and docker/compose.full-app-test.yaml.
const accounts = {
  administrator: 'admin@gmail.com',
  shipowner: 'armator@test.example',
  cruiseManager: 'kierownik@o2.com',
  deputyManager: 'zastepca@test.example',
  shipCrew: 'zaloga@test.example',
  guest: 'gosc@test.example',
};

/** Leaves the page signed out, whoever used it before. */
export async function signOut(page: Page) {
  await page.goto('/');
  const signOutButton = page.getByRole('button', { name: 'Wyloguj' });
  const signedOut = page.getByRole('button', { name: 'Zaloguj' });
  await expect(signOutButton.or(signedOut)).toBeVisible();
  if (await signOutButton.isVisible()) await signOutButton.click();
  await expect(signedOut).toBeVisible();
}

export async function signIn(page: Page, role: keyof typeof accounts) {
  const email = accounts[role];
  const log = compose('logs', '--no-log-prefix', 'backend');
  const password = log.split(`Seed User Created: ${email} - `)[1].split('\n')[0];

  await signOut(page);
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło').fill(password);
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await expect(page.getByRole('button', { name: 'Wyloguj' })).toBeVisible();
}

/** Waits for the e-mail sent to the address and returns the link to the app in it. */
export async function emailLink(recipient: string) {
  const findLink = () => {
    const emails = compose('exec', '-T', 'backend', 'sh', '-c', 'cat /tmp/fake-emails/*.html 2>/dev/null || true');
    const email = emails.split('<!-- To: ').find((text) => text.startsWith(`${recipient}\n`));
    return email?.match(/href="(http[^"]+)"/)?.[1];
  };
  await expect.poll(findLink, { message: `an e-mail with a link to ${recipient}` }).toBeDefined();
  return findLink()!;
}
