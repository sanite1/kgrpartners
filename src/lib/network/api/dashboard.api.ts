import { api } from "../api";
import type { ApiResponse } from "../types/api.types";
import type {
  ReceiptSummary,
  OutstandingSummary,
  ReceiptSeriesData,
} from "../types/receipt.types";
import type { BatterySummaryData } from "../types/battery.types";
import type { ChecklistTotals } from "../types/checklist.types";
import type {
  FinanceOverviewData,
  FinanceSeriesData,
} from "../types/finance.types";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Everything the console's home page shows, in one request. A section
// the signed-in user may not see comes back null; the server applies
// the same role and tab-access rules as the pages themselves.
export interface DashboardData {
  summary: ReceiptSummary | null;
  outstanding: OutstandingSummary | null;
  activeBuses: number | null;
  lowStock: number | null;
  batterySummary: BatterySummaryData | null;
  openRepairs: number | null;
  pendingRequests: number | null;
  approvedPasses: number | null;
  sheetTotals: ChecklistTotals | null;
  idle: { count: number; snoozedCount: number } | null;
  todoAttention: number | null;
  receiptSeries: ReceiptSeriesData | null; // daily
  financeSeries: FinanceSeriesData | null; // monthly
  financeOverview: FinanceOverviewData | null;
}

export const getDashboardFn = (): Promise<ApiResponse<DashboardData>> =>
  api.get<ApiResponse<DashboardData>>("/api/dashboard");

export const dashboardKeys = {
  all: ["dashboard"] as const,
} as const;

export const useGetDashboard = () =>
  useQuery<ApiResponse<DashboardData>, AxiosError>({
    queryKey: dashboardKeys.all,
    queryFn: getDashboardFn,
  });
