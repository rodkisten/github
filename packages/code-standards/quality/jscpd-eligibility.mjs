import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);

export async function discoverEligibleFiles(paths, configPath) {
  const fromJscpd = createRequire(
    require.resolve('jscpd'),
  );

  const { getFilesToDetect } =
    fromJscpd('@jscpd/finder');

  const { getDefaultOptions } =
    fromJscpd('@jscpd/core');

  const { getSupportedFormats } =
    fromJscpd('@jscpd/tokenizer');

  const config = JSON.parse(
    readFileSync(configPath, 'utf8'),
  );

  const options = {
    ...getDefaultOptions(),
    ...config,
    path: paths,
    format: config.format || getSupportedFormats(),
    silent: true,
  };

  return await getFilesToDetect(options);
}

export async function recoverEmptyReport(paths, configPath) {
  const files = await discoverEligibleFiles(
    paths,
    configPath,
  );

  if (files.length !== 0) {
    throw new Error(
      `jscpd report missing despite ${files.length} eligible files`,
    );
  }

  return {
    statistics: {
      formats: {},
      total: {
        lines: 0,
        tokens: 0,
        sources: 0,
        clones: 0,
        duplicatedLines: 0,
        duplicatedTokens: 0,
        percentage: 0,
        percentageTokens: 0,
      },
    },
    duplicates: [],
  };
}
