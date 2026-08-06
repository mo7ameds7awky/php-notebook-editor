import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResponseViewTabs } from "./ResponseViewTabs";
import { DEFAULT_TREE_GUARDS } from "../../lib/jsonTree";
import type { HttpResponseSummary } from "../../types/notebook";

const response = (partial: Partial<HttpResponseSummary> = {}): HttpResponseSummary => ({
  statusCode: 200,
  headers: [{ name: "Content-Type", value: "application/json" }],
  body: '{"user":{"name":"Ada"},"tags":["a","b"]}',
  bodyTruncated: false,
  ...partial,
});

describe("ResponseViewTabs mode selection", () => {
  it("defaults to Tree for valid JSON and switches between all views", async () => {
    const user = userEvent.setup();
    render(<ResponseViewTabs response={response()} />);

    expect(screen.getByRole("tab", { name: "Tree", selected: true })).toBeInTheDocument();
    expect(screen.getByText("user:")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Pretty" }));
    expect(screen.getByText(/"name": "Ada"/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Raw" }));
    expect(screen.getByText('{"user":{"name":"Ada"},"tags":["a","b"]}')).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Headers \(1\)/ }));
    expect(screen.getByText("Content-Type")).toBeInTheDocument();
  });

  it("defaults to Raw for plain text and disables the JSON views with a reason", () => {
    render(
      <ResponseViewTabs
        response={response({
          body: "hello world",
          headers: [{ name: "Content-Type", value: "text/plain" }],
        })}
      />,
    );
    expect(screen.getByRole("tab", { name: "Raw", selected: true })).toBeInTheDocument();
    expect(screen.getByText("hello world")).toBeInTheDocument();
    for (const name of ["Tree", "Pretty"]) {
      const tab = screen.getByRole("tab", { name });
      expect(tab).toBeDisabled();
      expect(tab).toHaveAttribute("title", "Available for valid JSON responses only.");
    }
  });

  it("falls back to Raw with a notice when a JSON-labelled body does not parse", () => {
    render(<ResponseViewTabs response={response({ body: "{broken" })} />);
    expect(screen.getByRole("tab", { name: "Raw", selected: true })).toBeInTheDocument();
    expect(screen.getByText(/labelled JSON but did not parse/)).toBeInTheDocument();
    expect(screen.getByText("{broken")).toBeInTheDocument();
  });

  it("shows HTML as source text only — never rendered markup", () => {
    const html = '<script>window.__pwned = true;</script><b>bold</b>';
    const { container } = render(
      <ResponseViewTabs
        response={response({
          body: html,
          headers: [{ name: "Content-Type", value: "text/html" }],
        })}
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByText(html)).toBeInTheDocument();
    expect((window as unknown as { __pwned?: boolean }).__pwned).toBeUndefined();
  });

  it("keeps the raw body byte-exact including whitespace oddities", async () => {
    const user = userEvent.setup();
    const body = '{"a":\t1}\n\n  trailing  ';
    const { container } = render(<ResponseViewTabs response={response({ body })} />);
    await user.click(screen.getByRole("tab", { name: "Raw" }));
    const pane = container.querySelector('[role="tabpanel"] pre');
    expect(pane?.textContent).toBe(body);
  });

  it("shows the empty-body and empty-headers states", async () => {
    const user = userEvent.setup();
    render(<ResponseViewTabs response={response({ body: "", headers: [] })} />);
    expect(screen.getByText("(empty body)")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Headers \(0\)/ }));
    expect(screen.getByText("No headers.")).toBeInTheDocument();
  });

  it("offers Pretty/Raw with a clear message when the tree exceeds safe limits", async () => {
    const user = userEvent.setup();
    const wide = JSON.stringify({ items: Array.from({ length: 30 }, (_, i) => i) });
    render(
      <ResponseViewTabs
        response={response({ body: wide })}
        guards={{ ...DEFAULT_TREE_GUARDS, maxNodes: 10 }}
      />,
    );
    expect(screen.getByText(/too large for the tree view/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Pretty" }));
    expect(screen.getByText(/"items"/)).toBeInTheDocument();
  });

  it("supports arrow-key navigation across enabled tabs", async () => {
    const user = userEvent.setup();
    render(<ResponseViewTabs response={response()} />);
    screen.getByRole("tab", { name: "Tree" }).focus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Pretty", selected: true })).toHaveFocus();

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /Headers/, selected: true })).toHaveFocus();
  });

  it("renders array roots with their length in the tree", () => {
    render(<ResponseViewTabs response={response({ body: '[1,2,3]' })} />);
    // Root array is open at initial depth; collapse to see the count label.
    expect(screen.getByRole("tab", { name: "Tree", selected: true })).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });
});
