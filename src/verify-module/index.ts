import { runAction } from '../utils/action.js';

runAction('Verify federated module', async ({ utils, logger }) => {
  const input = utils.getInputs({
    origin: { required: true },
    module: { required: true },
    sha: { required: true },
    'access-client-id': { secret: true },
    'access-client-secret': { secret: true },
  });
  const origin = new URL(input.origin);
  if (origin.protocol !== 'https:' || origin.origin !== input.origin) {
    throw new Error('Expected an HTTPS origin without a path');
  }
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(input.module) ||
      !/^[a-f0-9]{40}$/.test(input.sha)) {
    throw new Error('Invalid module identity');
  }
  const id = input['access-client-id'];
  const secret = input['access-client-secret'];
  if (Boolean(id) !== Boolean(secret)) {
    throw new Error('Both Access credentials are required together');
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (id && secret) {
    headers['CF-Access-Client-Id'] = id;
    headers['CF-Access-Client-Secret'] = secret;
  }
  async function getJson(path: string) {
    const response = await fetch(new URL(path, origin), {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(`Invalid JSON response: ${path} (HTTP ${response.status})`);
    }
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Invalid manifest: ${path}`);
    }
    return value as Record<string, unknown>;
  }
  const path = `/modules/${input.module}/${input.sha}/mf-manifest.json`;
  const manifest = new URL(path, origin).href;
  const discovery = await getJson('/rod-module.json');
  if ((discovery.gitSha ?? discovery.sha) !== input.sha ||
      (discovery.entry ?? discovery.manifest) !== manifest ||
      discovery.id !== input.module) {
    throw new Error('Discovery does not match the expected deployment');
  }
  logger.info('Discovery matches expected module and SHA');
  const remote = await getJson(path);
  if (!remote.metaData || !Array.isArray(remote.exposes)) {
    throw new Error('Invalid federation manifest structure');
  }
  logger.info('Federation manifest verified');
  utils.setOutputs({ manifest });
});
