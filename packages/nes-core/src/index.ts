import metadata from '../package.json' with { type: 'json' };
/** The engine version; Registry versions are resolved independently. */
export const engineVersion: string = metadata.version;
