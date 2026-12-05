import { ConfigService } from '@nestjs/config';

/**
 * CR-03: read a required configuration value, failing fast when it is absent.
 *
 * The JWT secrets previously fell back to the literals `at-secret` / `rt-secret`.
 * Those strings live in the public repository, so with the environment variable
 * unset the app signed and verified real access tokens with a value anyone can
 * read - a complete authentication bypass (AGENTS.md rule 6; skillgap-auth-rbac
 * rule 1). Refusing to start is the fail-closed behaviour: a missing secret is a
 * deployment error, never something to paper over with a well-known default.
 */
export function requireConfig(config: ConfigService, key: string): string {
  const value = config.get<string>(key);
  if (!value) {
    throw new Error(`${key} is required - refusing to start with a fallback value`);
  }
  return value;
}
