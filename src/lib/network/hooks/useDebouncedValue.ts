import { useEffect, useState } from "react";

// Holds a typed value back until the typing pauses, so a search box
// sends one request for "Sub 34" instead of six. Clearing the box
// applies at once: an empty search should never feel laggy.
export const useDebouncedValue = <T>(value: T, delayMs = 350): T => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    if (value === "" || value === undefined || value === null) {
      setDebounced(value);
      return;
    }
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
};
