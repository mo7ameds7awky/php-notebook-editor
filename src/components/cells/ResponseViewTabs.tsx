import { useId, useMemo, useState, type KeyboardEvent } from "react";
import type { HttpResponseSummary } from "../../types/notebook";
import { deriveResponseMeta } from "../../lib/responseMeta";
import {
  buildTree,
  DEFAULT_TREE_GUARDS,
  safeParseJson,
  type TreeGuards,
} from "../../lib/jsonTree";
import { JsonTreeView } from "./JsonTreeView";

type ViewMode = "tree" | "pretty" | "raw" | "headers";

const MODES: Array<{ id: ViewMode; label: (r: HttpResponseSummary) => string }> = [
  { id: "tree", label: () => "Tree" },
  { id: "pretty", label: () => "Pretty" },
  { id: "raw", label: () => "Raw" },
  { id: "headers", label: (r) => `Headers (${r.headers.length})` },
];

const PANE_CLASSES =
  "max-h-80 min-w-0 overflow-auto whitespace-pre-wrap break-words rounded-md bg-code-bg p-3 text-xs";

interface ResponseViewTabsProps {
  response: HttpResponseSummary;
  guards?: TreeGuards;
}

/** Tree | Pretty | Raw | Headers views over a response. View mode is
 *  session-only UI state; Raw is always available and byte-exact; JSON views
 *  disable with a reason when the body is not parseable JSON; HTML stays
 *  source text — nothing here ever renders response markup. */
export function ResponseViewTabs({
  response,
  guards = DEFAULT_TREE_GUARDS,
}: ResponseViewTabsProps) {
  const baseId = useId();
  const meta = useMemo(() => deriveResponseMeta(response), [response]);
  const jsonViewsAvailable = meta.bodyIsValidJson;

  const defaultMode: ViewMode = jsonViewsAvailable ? "tree" : "raw";
  const [mode, setMode] = useState<ViewMode>(defaultMode);

  // A new run re-derives the smart default (state adjustment during render,
  // not an effect, so no cascading re-render pass).
  const [lastResponse, setLastResponse] = useState(response);
  if (lastResponse !== response) {
    setLastResponse(response);
    setMode(defaultMode);
  }

  const parsed = useMemo(
    () => (jsonViewsAvailable ? safeParseJson(response.body) : { ok: false as const }),
    [jsonViewsAvailable, response.body],
  );

  const tree = useMemo(
    () => (mode === "tree" && parsed.ok ? buildTree(parsed.value, guards) : null),
    [mode, parsed, guards],
  );

  const pretty = useMemo(
    () => (mode === "pretty" && parsed.ok ? JSON.stringify(parsed.value, null, 2) : null),
    [mode, parsed],
  );

  const activeMode = jsonViewsAvailable || mode === "headers" ? mode : mode === "tree" || mode === "pretty" ? "raw" : mode;

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const enabled = MODES.filter((m) => jsonViewsAvailable || m.id === "raw" || m.id === "headers");
    const index = enabled.findIndex((m) => m.id === activeMode);
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = enabled[(index + step + enabled.length) % enabled.length];
    setMode(next.id);
    document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
  }

  const jsonLabelledButInvalid = meta.kind === "json" && !meta.bodyIsValidJson;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div
        role="tablist"
        aria-label="Response views"
        className="flex flex-wrap items-center gap-1"
        onKeyDown={onTabKeyDown}
      >
        {MODES.map(({ id, label }) => {
          const disabled = (id === "tree" || id === "pretty") && !jsonViewsAvailable;
          const selected = activeMode === id;
          return (
            <button
              key={id}
              id={`${baseId}-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              disabled={disabled}
              title={disabled ? "Available for valid JSON responses only." : undefined}
              tabIndex={selected ? 0 : -1}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                selected
                  ? "border-default bg-elevated text-primary"
                  : "border-transparent bg-transparent text-secondary hover:bg-surface"
              }`}
              onClick={() => setMode(id)}
            >
              {label(response)}
            </button>
          );
        })}
      </div>

      {jsonLabelledButInvalid && activeMode === "raw" && (
        <p className="text-xs text-warning">
          The response is labelled JSON but did not parse — showing the raw body.
        </p>
      )}

      <div id={`${baseId}-panel`} role="tabpanel" className="min-w-0">
        {activeMode === "tree" &&
          (tree && tree.ok ? (
            <JsonTreeView root={tree.root} nodeCount={tree.nodeCount} guards={guards} />
          ) : (
            <p className="rounded-md border border-subtle bg-subtle px-3 py-2 text-xs text-warning">
              {tree && !tree.ok && tree.reason === "tooDeep"
                ? "This JSON nests too deeply for the tree view — use Pretty or Raw."
                : "This JSON is too large for the tree view — use Pretty or Raw."}
            </p>
          ))}

        {activeMode === "pretty" && <pre className={PANE_CLASSES}>{pretty ?? ""}</pre>}

        {activeMode === "raw" && (
          <pre className={PANE_CLASSES}>
            {response.body === "" ? (
              <span className="text-muted">(empty body)</span>
            ) : (
              response.body
            )}
          </pre>
        )}

        {activeMode === "headers" &&
          (response.headers.length === 0 ? (
            <p className="rounded-md border border-dashed border-subtle bg-subtle px-3 py-2 text-xs text-muted">
              No headers.
            </p>
          ) : (
            <ul className="flex max-h-80 min-w-0 list-none flex-col gap-0.5 overflow-auto rounded-md bg-code-bg p-3 font-mono text-xs text-muted">
              {response.headers.map((header, index) => (
                <li key={index} className="break-all">
                  <span className="text-secondary">{header.name}</span>: {header.value}
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}
