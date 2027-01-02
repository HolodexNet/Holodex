/// <reference types="vite/client" />

declare module "*.yml" {
  const value: Record<string, unknown>
  export default value
}

/**
 * The English update message the currently user-visible build shipped with. `define` in
 * vite.config.ts replaces the name with the text from src/update-message.ts.
 */
declare const __OWN_UPDATE_MESSAGE__: string
