import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JsonTreeView } from "./JsonTreeView";
import { buildTree, DEFAULT_TREE_GUARDS, type JsonValue } from "../../lib/jsonTree";

const renderTree = (value: JsonValue, guards = DEFAULT_TREE_GUARDS) => {
  const result = buildTree(value, guards);
  if (!result.ok) throw new Error("fixture must build");
  return render(
    <JsonTreeView root={result.root} nodeCount={result.nodeCount} guards={guards} />,
  );
};

describe("JsonTreeView", () => {
  it("renders keys with type-toned scalar previews", () => {
    renderTree({ name: "Ada", age: 36, active: true, meta: null });
    expect(screen.getByText("name:")).toBeInTheDocument();
    expect(screen.getByText('"Ada"').className).toContain("text-success");
    expect(screen.getByText("36").className).toContain("text-info");
    expect(screen.getByText("true").className).toContain("text-warning");
    expect(screen.getByText("null").className).toContain("text-muted");
  });

  it("collapses and expands containers, showing counts while collapsed", async () => {
    const user = userEvent.setup();
    renderTree({ user: { name: "Ada", tags: ["a", "b"] } });

    // initialDepth 2: root and `user` open, `tags` collapsed with its length.
    expect(screen.getByText(/Array \[2\]/)).toBeInTheDocument();
    expect(screen.queryByText('"a"')).toBeNull();

    await user.click(screen.getByRole("button", { name: "Expand tags" }));
    expect(screen.getByText('"a"')).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse tags" }));
    expect(screen.queryByText('"a"')).toBeNull();
  });

  it("renders children lazily — deep nodes absent from the DOM until expanded", () => {
    renderTree({ l1: { l2: { l3: { secretly: "deep" } } } });
    expect(screen.queryByText('"deep"')).toBeNull();
    expect(screen.queryByText("l3:")).toBeNull();
  });

  it("expand all reveals everything and collapse all hides it again", async () => {
    const user = userEvent.setup();
    renderTree({ a: { b: { c: { d: "leaf" } } } });

    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(screen.getByText('"leaf"')).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.queryByText('"leaf"')).toBeNull();
    // Root row remains with its count label.
    expect(screen.getByText(/Object \{1\}/)).toBeInTheDocument();
  });

  it("disables expand all above the clamp with an explanatory title", () => {
    const guards = { ...DEFAULT_TREE_GUARDS, expandAllLimit: 3 };
    renderTree({ a: 1, b: 2, c: 3, d: 4 }, guards);
    const button = screen.getByRole("button", { name: "Expand all" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", expect.stringContaining("Too many nodes"));
  });

  it("marks empty containers with a zero count and no toggle", () => {
    renderTree({ empty: {} });
    expect(screen.getByText(/Object \{0\}/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Expand empty/ })).toBeNull();
  });
});
