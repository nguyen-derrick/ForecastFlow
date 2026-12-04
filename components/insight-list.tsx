"use client";

/**
 * Shared presentation for insight-engine output. Identical in both apps.
 *
 * Two things here are deliberate rather than decorative:
 *
 *  - Every finding shows its `evidence` figures underneath the prose. The
 *    sentences are generated, so the receipts travel with them; a reader never
 *    has to trust the narrative over the dashboard.
 *  - The method disclosure says, in the UI and not only in the README, that
 *    this is a rule engine. Nothing here is captioned "AI".
 */

import { useState } from "react";
import {
  SEVERITY_TONE,
  type Insight,
  type Rule,
  describeMethod,
} from "@/lib/insights/engine";
import { Panel, PanelHeader, StatusBadge, Button, Tag } from "@/components/ds";
import { IconInfo } from "@/components/ds/icons";

const SEVERITY_LABEL = {
  critical: "Critical",
  serious: "Serious",
  warning: "Watch",
  info: "Context",
  good: "Healthy",
} as const;

export function InsightList<TInput>({
  insights,
  rules,
  title = "What the data says",
  subtitle,
  emptyMessage = "No findings fired against the current data.",
}: {
  insights: Insight[];
  /** Passed so the method disclosure is generated from the live registry. */
  rules: Rule<TInput>[];
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
}) {
  const [showMethod, setShowMethod] = useState(false);
  const method = describeMethod(rules);

  return (
    <Panel>
      <PanelHeader
        level={2}
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <Tag>Rule-based</Tag>
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={showMethod}
              onClick={() => setShowMethod((s) => !s)}
            >
              <IconInfo size={13} />
              Method
            </Button>
          </>
        }
      />

      {showMethod ? (
        <div className="mt-4 rounded-md border border-line bg-surface-2 p-4">
          <p className="text-xs leading-normal text-ink-2">{method.summary}</p>
          <ul className="mt-3 space-y-1.5">
            {method.checks.map((c) => (
              <li key={c.id} className="flex gap-2 text-micro leading-snug text-ink-2">
                <code className="shrink-0 font-mono text-ink-3">{c.id}</code>
                <span>{c.describes}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {insights.length === 0 ? (
        <p className="mt-4 text-sm text-ink-2">{emptyMessage}</p>
      ) : (
        <ol className="mt-4 space-y-4">
          {insights.map((insight) => (
            <li
              key={insight.id}
              className="rounded-md border border-line bg-surface-1 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-sm font-semibold leading-snug text-ink-1">
                  {insight.title}
                </h3>
                <StatusBadge tone={SEVERITY_TONE[insight.severity]} size="sm">
                  {SEVERITY_LABEL[insight.severity]}
                </StatusBadge>
              </div>

              <p className="mt-2 text-sm leading-normal text-ink-2">{insight.body}</p>

              {insight.evidence.length > 0 ? (
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-3">
                  {insight.evidence.map((e) => (
                    <div key={e.label}>
                      <dt className="text-micro text-ink-3">{e.label}</dt>
                      <dd className="text-xs font-semibold tabular-nums text-ink-1">
                        {e.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {insight.recommendation ? (
                <p className="mt-3 border-l-2 border-accent pl-3 text-xs leading-snug text-ink-2">
                  <span className="font-semibold text-ink-1">Do this: </span>
                  {insight.recommendation}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
