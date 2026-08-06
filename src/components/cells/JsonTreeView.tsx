import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  DEFAULT_TREE_GUARDS,
  type JsonNodeKind,
  type JsonTreeNode,
  type TreeGuards,
} from "../../lib/jsonTree";
import { Button } from "../common/Button";

/** Type-differentiated value tones — semantic theme tokens only. */
const VALUE_TONE: Record<JsonNodeKind, string> = {
  string: "text-success",
  number: "text-info",
  boolean: "text-warning",
  null: "text-muted italic",
  object: "text-muted",
  array: "text-muted",
};

function containerLabel(node: JsonTreeNode): string {
  return node.kind === "array" ? `[${node.childCount}]` : `{${node.childCount}}`;
}

/** Collects the path keys of container nodes down to the given depth. */
function collectExpandedPaths(
  node: JsonTreeNode,
  path: string,
  maxDepth: number | null,
  into: Set<string>,
) {
  if (node.children.length === 0) return;
  if (maxDepth !== null && node.depth >= maxDepth) return;
  into.add(path);
  node.children.forEach((child, index) =>
    collectExpandedPaths(child, `${path}.${index}`, maxDepth, into),
  );
}

interface NodeRowProps {
  node: JsonTreeNode;
  path: string;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}

/** One tree row; children render lazily — only while the row is expanded. */
function NodeRow({ node, path, expanded, onToggle }: NodeRowProps) {
  const isContainer = node.children.length > 0 || node.kind === "object" || node.kind === "array";
  const isOpen = expanded.has(path);

  return (
    <li className="min-w-0">
      <div className="flex min-w-0 items-baseline gap-1">
        {isContainer && node.childCount > 0 ? (
          <button
            type="button"
            className="flex shrink-0 cursor-pointer items-center text-muted hover:text-primary"
            onClick={() => onToggle(path)}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${node.key ?? "root"}`}
          >
            {isOpen ? (
              <ChevronDown size={12} aria-hidden />
            ) : (
              <ChevronRight size={12} aria-hidden />
            )}
          </button>
        ) : (
          <span className="w-3 shrink-0" aria-hidden />
        )}
        {node.key !== null && <span className="shrink-0 text-secondary">{node.key}:</span>}
        {isContainer ? (
          <span className={`break-all ${VALUE_TONE[node.kind]}`}>
            {node.kind === "array" ? "Array" : "Object"}
            {!isOpen && ` ${containerLabel(node)}`}
          </span>
        ) : (
          <span className={`break-all ${VALUE_TONE[node.kind]}`}>{node.preview}</span>
        )}
      </div>
      {isOpen && node.children.length > 0 && (
        <ul className="ml-1.5 flex list-none flex-col gap-0.5 border-l border-subtle p-0 pl-3">
          {node.children.map((child, index) => (
            <NodeRow
              key={`${child.key ?? index}`}
              node={child}
              path={`${path}.${index}`}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

interface JsonTreeViewProps {
  root: JsonTreeNode;
  nodeCount: number;
  guards?: TreeGuards;
}

/** Collapsible JSON tree over the pure tree model: type-toned values,
 *  indentation guides, count labels on collapsed containers, and clamped
 *  expand-all so huge documents can never freeze the renderer. */
export function JsonTreeView({ root, nodeCount, guards = DEFAULT_TREE_GUARDS }: JsonTreeViewProps) {
  const initialExpanded = useMemo(() => {
    const paths = new Set<string>();
    collectExpandedPaths(root, "0", guards.initialDepth, paths);
    return paths;
  }, [root, guards.initialDepth]);

  const [expanded, setExpanded] = useState(initialExpanded);
  const canExpandAll = nodeCount <= guards.expandAllLimit;

  function toggle(path: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function expandAll() {
    const paths = new Set<string>();
    collectExpandedPaths(root, "0", null, paths);
    setExpanded(paths);
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          onClick={expandAll}
          disabled={!canExpandAll}
          title={
            canExpandAll
              ? undefined
              : "Too many nodes to expand at once — expand branches individually."
          }
        >
          Expand all
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setExpanded(new Set())}>
          Collapse all
        </Button>
      </div>
      <ul className="max-h-80 min-w-0 list-none overflow-auto rounded-md bg-code-bg p-3 font-mono text-xs">
        <NodeRow node={root} path="0" expanded={expanded} onToggle={toggle} />
      </ul>
    </div>
  );
}
