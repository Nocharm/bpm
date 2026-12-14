// 시스템 입력의 Other 입구 — Other를 고르면 직접 입력칸이 열리고, 적은 글이 시스템 값, 비우고 닫으면 Other (2026-12-14)
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SystemSuggestInput } from "@/components/system-suggest-input";
import { LangProvider } from "@/lib/i18n";

vi.mock("@/lib/catalogs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/catalogs")>();
  const catalogs = {
    assignee_roles: [],
    systems: [{ value: "Other", aliases: ["기타"] }, { value: "SAP ERP", aliases: ["sap"] }],
  };
  return { ...actual, useCatalogs: () => catalogs };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DATA_ID = "sys";

function Harness({ initial, onCommit }: { initial: string; onCommit: (value: string) => void }) {
  const [system, setSystem] = useState(initial);
  return createElement(SystemSuggestInput, {
    mode: "field",
    dataId: DATA_ID,
    system,
    onCommit: (next: string) => {
      onCommit(next);
      setSystem(next);
    },
  });
}

const find = (dataId: string) => document.querySelector<HTMLElement>(`[data-id="${dataId}"]`);

const typeInto = (input: HTMLInputElement, value: string) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

const pressEnter = (element: HTMLElement) => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
};

describe("SystemSuggestInput Other entry", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onCommit = vi.fn();

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onCommit.mockReset();
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = (initial: string) => {
    act(() => root.render(createElement(LangProvider, null, createElement(Harness, { initial, onCommit }))));
  };
  // 입력에 포커스해 메뉴를 열고 Other 항목을 마우스로 고른다
  const pickOther = () => {
    act(() => find(DATA_ID)?.focus());
    const option = Array.from(document.querySelectorAll<HTMLElement>(`[data-id^="${DATA_ID}-option-"]`)).find(
      (element) => element.textContent?.startsWith("Other"),
    );
    act(() => {
      option?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
  };

  it("opens a text input on Other and stores what the user types", () => {
    render("");
    pickOther();
    expect(onCommit).toHaveBeenLastCalledWith("Other");
    const other = find(`${DATA_ID}-other`) as HTMLInputElement;
    expect(other).not.toBeNull();

    act(() => typeInto(other, "  Legacy ledger "));
    act(() => pressEnter(other));

    expect(onCommit).toHaveBeenLastCalledWith("Legacy ledger");
    expect(find(`${DATA_ID}-other`)).toBeNull();
    expect((find(DATA_ID) as HTMLInputElement).value).toBe("Legacy ledger");
  });

  it("keeps Other when the text input closes empty", () => {
    render("");
    pickOther();
    act(() => (find(`${DATA_ID}-other`) as HTMLInputElement).blur());

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenLastCalledWith("Other");
    expect((find(DATA_ID) as HTMLInputElement).value).toBe("Other");
  });

  it("reopens the text input when Other is picked again", () => {
    render("Other");
    pickOther();
    expect(onCommit).not.toHaveBeenCalled();
    expect(find(`${DATA_ID}-other`)).not.toBeNull();
  });

  it("normalizes a typed catalog alias in the Other input", () => {
    render("");
    pickOther();
    const other = find(`${DATA_ID}-other`) as HTMLInputElement;
    act(() => typeInto(other, "sap"));
    act(() => pressEnter(other));
    expect(onCommit).toHaveBeenLastCalledWith("SAP ERP");
  });
});
