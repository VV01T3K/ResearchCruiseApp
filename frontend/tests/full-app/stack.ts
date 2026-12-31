import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** Runs docker compose on this run's own copy of the app. */
export function compose(...args: string[]) {
  return execFileSync('docker', ['compose', ...args], {
    encoding: 'utf8',
    maxBuffer: Infinity,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/** Builds and starts an empty copy of the app on a free port, and returns the function that removes it. */
export default async function startApp() {
  const port = await freePort();
  // The test workers inherit these, so docker compose finds the same copy there.
  process.env.COMPOSE_FILE = fileURLToPath(new URL('../../../docker/compose.full-app-test.yaml', import.meta.url));
  process.env.COMPOSE_PROJECT_NAME = `rca-full-app-test-${port}`;
  process.env.FULL_APP_PORT = String(port);
  process.env.FULL_APP_URL = `http://localhost:${port}`;

  const stopApp = () => {
    try {
      mkdirSync('full-app-results', { recursive: true });
      writeFileSync('full-app-results/app.log', compose('logs', '--no-color'));
    } finally {
      compose('down', '--volumes', '--rmi', 'local');
    }
  };

  try {
    compose('up', '--build', '--wait');
  } catch (error) {
    stopApp();
    throw error;
  }
  return stopApp;
}
