import { Suspense } from "react";
import { CaseDetailView } from "@/components/cases/CaseDetailView";
import { LoadingState } from "@/components/common/LoadingState";

export default function CaseDetailPage({
  params,
}: {
  params: { caseId: string };
}) {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <CaseDetailView caseId={params.caseId} />
    </Suspense>
  );
}
