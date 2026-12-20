import { CheckCircle2, HelpCircle, MinusCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type Decision, DECISION_LABELS } from "@/types";

interface DecisionBadgeProps {
  decision?: Decision | string | null;
  className?: string;
}

export function DecisionBadge({ decision, className }: DecisionBadgeProps) {
  if (!decision) {
    return (
      <Badge variant="slate" className={className}>
        <MinusCircle className="h-3 w-3" aria-hidden="true" />
        Not Analyzed
      </Badge>
    );
  }

  if (decision === "eligible") {
    return (
      <Badge variant="success" className={className}>
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {DECISION_LABELS.eligible}
      </Badge>
    );
  }

  if (decision === "ineligible") {
    return (
      <Badge variant="danger" className={className}>
        <XCircle className="h-3 w-3" aria-hidden="true" />
        {DECISION_LABELS.ineligible}
      </Badge>
    );
  }

  if (decision === "insufficient_info") {
    return (
      <Badge variant="warning" className={className}>
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
        {DECISION_LABELS.insufficient_info}
      </Badge>
    );
  }

  return (
    <Badge variant="danger" className={className}>
      Invalid: {decision}
    </Badge>
  );
}
