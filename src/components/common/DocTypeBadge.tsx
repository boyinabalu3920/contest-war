import { Badge } from "@/components/ui/badge";
import {
  type AuthorityLevel,
  type DocStatus,
  type DocType,
  DOC_TYPE_LABELS,
} from "@/types";

const typeVariantMap: Record<
  DocType,
  "default" | "warning" | "info" | "indigo" | "slate" | "secondary"
> = {
  final_policy: "default",
  draft_policy: "warning",
  official_record: "info",
  official_correction: "indigo",
  unofficial_message: "slate",
  other: "secondary",
};

export function DocTypeBadge({
  type,
  className,
}: {
  type: DocType;
  className?: string;
}) {
  return (
    <Badge variant={typeVariantMap[type]} className={className}>
      {DOC_TYPE_LABELS[type]}
    </Badge>
  );
}

export function AuthorityBadge({
  level,
  className,
}: {
  level: AuthorityLevel;
  className?: string;
}) {
  const variant =
    level === "high" ? "success" : level === "medium" ? "warning" : "slate";
  const label =
    level === "high" ? "High" : level === "medium" ? "Medium" : "Low";
  return (
    <Badge variant={variant} className={className}>
      {label} Authority
    </Badge>
  );
}

export function DocStatusBadge({
  status,
  className,
}: {
  status: DocStatus;
  className?: string;
}) {
  return (
    <Badge
      variant={status === "active" ? "success" : "warning"}
      className={className}
    >
      {status === "active" ? "Active" : "Superseded"}
    </Badge>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="warning"
      className={`border-amber-300 bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700 ${className ?? ""}`}
    >
      DEMO DATA
    </Badge>
  );
}
