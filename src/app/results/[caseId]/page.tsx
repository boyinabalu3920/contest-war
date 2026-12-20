import { Suspense } from "react";
import { ResultsView } from "@/components/results/ResultsView";
import { LoadingState } from "@/components/common/LoadingState";

export default function ResultsCasePage({
  params,
}: {
  params: { caseId: string };
}) {
  return (
    <Suspense fallback={<LoadingState rows={5} />}>
      <ResultsView caseId={params.caseId} />
    </Suspense>
  );
}
