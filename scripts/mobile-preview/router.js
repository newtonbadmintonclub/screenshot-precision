// Minimal adapter for the TanStack route declarations, used only by this staging build.
export const createFileRoute = (path) => (options) => ({ path, handlers: options.server.handlers });
