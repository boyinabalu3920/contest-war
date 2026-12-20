"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface JsonViewerProps {
  data: unknown;
  title?: string;
  maxHeightClass?: string;
  className?: string;
}

export function JsonViewer({
  data,
  title,
  maxHeightClass = "max-h-96",
  className,
}: JsonViewerProps) {
  const [copied, setCopied] = useState(false);

  const formatted =
    typeof data === "string"
      ? (() => {
          try {
            return JSON.stringify(JSON.parse(data), null, 2);
          } catch {
            return data;
          }
        })()
      : JSON.stringify(data, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-navy-800/15 bg-navy-950 text-slate-100 dark:border-border",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-navy-900 px-3 py-2">
        <span className="font-mono text-xs text-slate-300">
          {title ?? "JSON Payload"}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-7 px-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </Button>
      </div>
      <pre
        className={cn(
          "overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200",
          maxHeightClass
        )}
      >
        <code>{formatted}</code>
      </pre>
    </div>
  );
}
