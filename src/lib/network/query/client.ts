import { MutationCache, QueryClient } from "@tanstack/react-query";
import { NOTIFICATIONS_ENABLED } from "../notificationsFlag";

// Any successful change (an approval, a stock move, a gate pass) may
// move the bell's numbers, so refresh them right away instead of
// waiting for the five-minute poll. One small call per change.
const mutationCache = new MutationCache({
  onSuccess: () => {
    // the home page is one cached call now: mark it stale after any
    // change so the next visit shows fresh numbers (no request is made
    // unless the dashboard is on screen)
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    if (!NOTIFICATIONS_ENABLED) return;
    void queryClient.invalidateQueries({ queryKey: ["notification-counts"] });
  },
});

export const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      // one retry for network blips and 5xx; a 4xx (no access, not
      // found, bad input) will fail the same way again, so never repeat it
      retry: (failureCount, error) => {
        const status = (error as { response?: { status?: number } })?.response
          ?.status;
        if (status && status >= 400 && status < 500) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
    },
  },
});
