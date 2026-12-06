// Research Cruise's staging: SQL Server, the backend and the frontend, as docker/compose.staging.yaml declared them for
// Arcane. The stage `staging` deploys to mantis, the lab's guest for side projects, over SSH; any other stage deploys
// to this computer's Docker under its own names. Secrets come in as environment variables, named as in the Compose
// file; they are sealed in Alchemy's state with its passphrase (`ALCHEMY_STATE_PASSPHRASE`).
import * as Docker from '@alchemy.run/docker';
import * as Alchemy from 'alchemy';
import { localState } from 'alchemy/State/LocalState';
import { passphraseEncryption } from 'alchemy/State/PassphraseEncryption';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Redacted from 'effect/Redacted';

const host = 'cruise.wsiwiec.com';

/**
 * The names on mantis are the ones Compose gave: the nightly backup runs `docker exec researchcruiseapp-db` and reads
 * the volume's folder, and `apps` is the network apps-proxy's Traefik routes on. A local stage prefixes its own.
 */
const namesFor = (stage: string) => {
  const prefix = stage === 'staging' ? 'researchcruiseapp' : `rca-${stage}`;
  return {
    db: `${prefix}-db`,
    backend: `${prefix}-backend`,
    frontend: `${prefix}-frontend`,
    network: prefix,
    volume: `${prefix}-db`,
    apps: stage === 'staging' ? 'apps' : `${prefix}-apps`,
  };
};

const secrets = Config.all({
  dbPassword: Config.Redacted('DB_PASSWORD'),
  dbConnectionString: Config.Redacted('DB_CONNECTION_STRING'),
  smtpUsername: Config.Redacted('SMTP_USERNAME'),
  smtpPassword: Config.Redacted('SMTP_PASSWORD'),
  jwtSecret: Config.Redacted('JWT_SECRET'),
  sentryDsnBackend: Config.Redacted('SENTRY_DSN_BACKEND').pipe(Config.withDefault(Redacted.make(''))),
  sentryDsnFrontend: Config.Redacted('SENTRY_DSN_FRONTEND').pipe(Config.withDefault(Redacted.make(''))),
  sentryTracesSampleRate: Config.String('SENTRY_TRACES_SAMPLE_RATE').pipe(Config.withDefault('1')),
  sentryReplaysSessionSampleRate: Config.String('SENTRY_REPLAYS_SESSION_SAMPLE_RATE').pipe(Config.withDefault('1')),
});

export default Alchemy.Stack(
  'research-cruise',
  {
    providers: Docker.providers(),
    state: localState().pipe(Layer.provide(passphraseEncryption()), Layer.orDie),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;
    const names = namesFor(stage);
    const secret = yield* secrets;
    const context =
      stage === 'staging'
        ? yield* Docker.Context('mantis', { docker: 'host=ssh://root@mantis.lab.wsiwiec.com' })
        : 'default';

    const network = yield* Docker.Network('network', { name: names.network, context });

    const dbImage = yield* Docker.RemoteImage('db-image', {
      name: 'mcr.microsoft.com/mssql/server',
      tag: '2022-CU28-ubuntu-22.04',
      alwaysPull: false,
      context,
    });
    // `staging` moves with every build: each deploy pulls it, and a container is replaced only when its image changed.
    const backendImage = yield* Docker.RemoteImage('backend-image', {
      name: 'ghcr.io/vv01t3k/researchcruiseapp/backend',
      tag: 'staging',
      context,
    });
    const frontendImage = yield* Docker.RemoteImage('frontend-image', {
      name: 'ghcr.io/vv01t3k/researchcruiseapp/frontend',
      tag: 'staging',
      context,
    });

    yield* Docker.Container('db', {
      name: names.db,
      context,
      image: dbImage,
      // Trace flag 272 disables identity caching: Docker force-kills SQL Server on every stop, which otherwise skips
      // ~1000 application numbers (#466).
      command: ['/opt/mssql/bin/sqlservr', '-T272'],
      environment: {
        ACCEPT_EULA: 'Y',
        MSSQL_MEMORY_LIMIT_MB: '2048',
        MSSQL_SA_PASSWORD: secret.dbPassword,
      },
      memory: '3g',
      // A named volume this stack never declares, so no destroy or replacement can remove it: Docker makes it when
      // missing, and it outlives every container.
      volumes: [{ hostPath: names.volume, containerPath: '/var/opt/mssql' }],
      networks: [{ name: network.name, aliases: ['db'] }],
      healthcheck: {
        cmd: [
          'CMD-SHELL',
          '/opt/mssql-tools18/bin/sqlcmd -S 127.0.0.1 -U sa -P "$MSSQL_SA_PASSWORD" -C -b -Q "SELECT 1" >/dev/null',
        ],
        interval: '10 seconds',
        timeout: '5 seconds',
        retries: 30,
        startPeriod: '30 seconds',
      },
      restart: 'unless-stopped',
      dnsSearch: ['.'],
      start: true,
    });

    // Its healthcheck is the image's own (backend/Dockerfile). Until SQL Server takes logins it exits and restarts.
    yield* Docker.Container('backend', {
      name: names.backend,
      context,
      image: backendImage,
      environment: {
        ConnectionStrings__Database: secret.dbConnectionString,
        Database__ApplyMigrations: 'true',
        Database__SeedAccountsAutomatically: 'false',
        Database__LogUserPasswordsWhenSeeding: 'false',
        FrontendUrl: `https://${host}`,
        SmtpSettings__SmtpUsername: secret.smtpUsername,
        SmtpSettings__SmtpPassword: secret.smtpPassword,
        JWT__Secret: secret.jwtSecret,
        Sentry__Dsn: secret.sentryDsnBackend,
        Sentry__TracesSampleRate: secret.sentryTracesSampleRate,
      },
      networks: [{ name: network.name, aliases: ['backend'] }],
      restart: 'unless-stopped',
      dnsSearch: ['.'],
      start: true,
    });

    // Routed by apps-proxy's Traefik on mantis; zoltan's Traefik in front of it does HTTPS and CrowdSec.
    const frontend = yield* Docker.Container('frontend', {
      name: names.frontend,
      context,
      image: frontendImage,
      environment: {
        API_URL: 'http://backend:8080/',
        SENTRY_DSN: secret.sentryDsnFrontend,
        SENTRY_TRACES_SAMPLE_RATE: secret.sentryTracesSampleRate,
        SENTRY_REPLAYS_SESSION_SAMPLE_RATE: secret.sentryReplaysSessionSampleRate,
      },
      networks: [{ name: network.name, aliases: ['frontend'] }, { name: names.apps }],
      labels: {
        'traefik.enable': 'true',
        'traefik.docker.network': names.apps,
        'traefik.http.routers.cruise.rule': `Host(\`${host}\`)`,
        'traefik.http.routers.cruise.entrypoints': 'websecure',
        'traefik.http.routers.cruise.tls': 'true',
        'traefik.http.services.cruise.loadbalancer.server.port': '8080',
      },
      restart: 'unless-stopped',
      dnsSearch: ['.'],
      start: true,
    });

    return { url: `https://${host}`, frontend: frontend.name };
  })
);
