type EnvConfig = Record<string, unknown> & {
  PORT?: string;
};

export function validateEnv(config: EnvConfig): EnvConfig {
  const port = config.PORT ?? '3000';
  const parsedPort = Number(port);

  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return {
    ...config,
    PORT: String(parsedPort),
  };
}
