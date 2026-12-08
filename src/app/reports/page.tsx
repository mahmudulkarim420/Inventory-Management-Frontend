import { ReportsDashboard } from "@/components/reports/ReportsDashboard";

export default function ReportsPage() {
  return (
    <ReportsDashboard
      title="Financial"
      titleMuted="Reports"
      subtitle="Live Profit & Loss, stock valuation, cashflow & expenses (/api/v1/reports)"
    />
  );
}
