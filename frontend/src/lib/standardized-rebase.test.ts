// 값 표준화 409 회복 — 손대지 않은 값만 서버 값으로 덮는지
import { describe, expect, it } from "vitest";

import type { AppNode } from "./canvas";
import { buildStandardizedBaseline, rebaseStandardizedValues } from "./standardized-rebase";

function node(id: string, system: string, role = "", label = id): AppNode {
  return {
    id,
    position: { x: 0, y: 0 },
    data: { label, description: "", nodeType: "process", color: "", assignee: "", assignee_role: role, department: "", system, duration: "" },
  } as AppNode;
}

describe("rebaseStandardizedValues", () => {
  it("takes the server value for a field the user did not touch", () => {
    const baseline = buildStandardizedBaseline([{ id: "a", system: "설비 EAM", assignee_role: "QA" }]);
    const local = [node("a", "설비 EAM", "QA", "renamed by user")];

    const { nodes, changed } = rebaseStandardizedValues(local, baseline, [{ id: "a", system: "EAM", assignee_role: "QA" }]);

    expect(changed).toBe(1);
    expect(nodes[0].data.system).toBe("EAM");
    expect(nodes[0].data.label).toBe("renamed by user");
  });

  it("keeps a value the user changed after loading", () => {
    const baseline = buildStandardizedBaseline([{ id: "a", system: "설비 EAM", assignee_role: "" }]);
    const local = [node("a", "LIMS")];

    const { nodes, changed } = rebaseStandardizedValues(local, baseline, [{ id: "a", system: "EAM", assignee_role: "" }]);

    expect(changed).toBe(0);
    expect(nodes[0].data.system).toBe("LIMS");
  });

  it("rebases roles too and leaves nodes unknown to the server or the baseline alone", () => {
    const baseline = buildStandardizedBaseline([{ id: "a", system: "", assignee_role: "qa 담당" }]);
    const fresh = node("new", "설비 EAM");
    const local = [node("a", "", "qa 담당"), fresh];

    const { nodes, changed } = rebaseStandardizedValues(local, baseline, [
      { id: "a", system: "", assignee_role: "QA" },
      { id: "new", system: "EAM", assignee_role: undefined },
    ]);

    expect(changed).toBe(1);
    expect(nodes[0].data.assignee_role).toBe("QA");
    expect(nodes[1]).toBe(fresh);
  });

  it("treats a missing role as empty", () => {
    const baseline = buildStandardizedBaseline([{ id: "a", system: "", assignee_role: undefined }]);
    const local = [node("a", "")];

    const { changed } = rebaseStandardizedValues(local, baseline, [{ id: "a", system: "", assignee_role: undefined }]);

    expect(changed).toBe(0);
  });
});
