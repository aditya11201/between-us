import { createContext, useContext, useLayoutEffect } from "react";

// Each mounted app owns its handlers. The menu reads the active app on open.
export const AppCommands = createContext(null);

export function useAppCommands(id, commands) {
  const registry = useContext(AppCommands);
  useLayoutEffect(() => {
    if (!registry) return;
    registry.set(id, commands);
    return () => registry.delete(id);
  }, [registry, id, commands]);
}
