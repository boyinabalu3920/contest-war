import { AlertCircle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title: string;
  message: string;
  errorType?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}

export function ErrorState({
  title,
  message,
  errorType,
  onRetry,
  children,
}: ErrorStateProps) {
  return (
    <Alert variant="destructive" className="space-y-3">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle className="flex flex-wrap items-center gap-2">
        <span>{title}</span>
        {errorType && (
          <span className="rounded bg-rose-200/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-rose-900 dark:bg-rose-900 dark:text-rose-100">
            {errorType}
          </span>
        )}
      </AlertTitle>
      <AlertDescription className="space-y-3">
        <p>{message}</p>
        {children}
        {onRetry && (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="border-rose-300 bg-white text-rose-800 hover:bg-rose-50 dark:bg-rose-950 dark:border-rose-800 dark:text-rose-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}
