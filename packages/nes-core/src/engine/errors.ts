/** An invalid invocation, such as an unknown domain or category; the CLI exits 64. */
export class UsageError extends Error {
  override readonly name = 'UsageError';
}

/** Registry content that is missing, malformed or fails integrity verification. */
export class RegistryError extends Error {
  override readonly name = 'RegistryError';
}
