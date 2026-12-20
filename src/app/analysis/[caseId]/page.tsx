import { AnalysisWorkspace } from "@/components/analysis/AnalysisWorkspace";

export default function AnalysisCasePage({
  params,
}: {
  params: { caseId: string };
}) {
  return <AnalysisWorkspace initialCaseId={params.caseId} />;
}
