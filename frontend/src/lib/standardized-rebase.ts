// 값 표준화 409 회복 — 관리자가 카탈로그 값을 바꾼 뒤 열린 에디터의 메모리 노드를 서버 값에 맞춘다 (design 2026-12-14 §E).
import type { GraphNode } from "@/lib/api";
import type { AppNode } from "@/lib/canvas";

// 관리자 일괄 바꾸기가 고치는 노드 필드 — backend app/catalog_values.py CATALOG_KINDS의 node_column과 같은 집합
const STANDARDIZED_FIELDS = ["system", "assignee_role"] as const;
type StandardizedField = (typeof STANDARDIZED_FIELDS)[number];

export type StandardizedBaseline = Map<string, Record<StandardizedField, string>>;

// 마지막으로 서버와 맞춘(로드·저장 성공) 값 — 이것과 지금 메모리 값이 같으면 사용자가 손대지 않은 것이다
export function buildStandardizedBaseline(nodes: readonly Pick<GraphNode, "id" | "system" | "assignee_role">[]): StandardizedBaseline {
  return new Map(nodes.map((node) => [node.id, { system: node.system ?? "", assignee_role: node.assignee_role ?? "" }]));
}

// 사용자가 손대지 않았고 서버에서 바뀐 값만 서버 값으로 덮는다 — 사용자가 고친 값과 다른 편집은 그대로 둔다.
// 3방향 비교라 같은 값을 관리자와 사용자가 둘 다 바꿨으면 사용자 쪽이 이긴다(사용자가 방금 본 값).
export function rebaseStandardizedValues(
  local: readonly AppNode[],
  baseline: StandardizedBaseline,
  server: readonly Pick<GraphNode, "id" | "system" | "assignee_role">[],
): { nodes: AppNode[]; changed: number } {
  const serverById = new Map(server.map((node) => [node.id, node]));
  let changed = 0;
  const nodes = local.map((node) => {
    const base = baseline.get(node.id);
    const remote = serverById.get(node.id);
    if (base === undefined || remote === undefined) return node;
    const patch: Partial<Record<StandardizedField, string>> = {};
    for (const field of STANDARDIZED_FIELDS) {
      const mine = node.data[field] ?? "";
      const theirs = remote[field] ?? "";
      if (mine === base[field] && theirs !== base[field]) patch[field] = theirs;
    }
    if (Object.keys(patch).length === 0) return node;
    changed += 1;
    return { ...node, data: { ...node.data, ...patch } };
  });
  return { nodes, changed };
}
