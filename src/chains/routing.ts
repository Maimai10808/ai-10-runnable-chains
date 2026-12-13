import {
  RouterRunnable,
  RunnableBranch,
  RunnableLambda,
  RunnablePassthrough,
  RunnablePick,
} from "@langchain/core/runnables";
import { addSignals, normalize, type Analyzed } from "./analysis.js";

type Queue = "gate" | "billing" | "support";
type Routed = Analyzed & { queue: Queue };
type Recommendation = Routed & { action: string };
export type Dispatch = Pick<Recommendation, "id" | "queue" | "action">;

// 两个条件可能同时成立，排在前面的入场问题优先。返回非空的队列名。
export const chooseQueue = RunnableBranch.from<Analyzed, Queue>([
  [(ticket) => ticket.blocked, () => "gate"],
  [(ticket) => ticket.billing, () => "billing"],
  () => "support",
]);

// Router 接收 { key, input }，目标节点只会收到其中的 input。
export const router = new RouterRunnable<
  { key: Queue; input: Analyzed },
  Analyzed,
  string
>({
  runnables: {
    gate: RunnableLambda.from((ticket: Analyzed) =>
      ticket.billing
        ? "先核验入场权限，再核对扣款记录。"
        : "核验预约时段和闸机记录。",
    ),
    billing: RunnableLambda.from(() => "核对支付流水和退款进度。"),
    support: RunnableLambda.from(() => "查阅预约变更说明并回复。"),
  },
});

// 每个元素独立调用 router.invoke，避开当前版本混合 key 分批的索引问题。
export const suggest = RunnableLambda.from(
  ({ queue, ...ticket }: Routed, config) =>
    router.invoke({ key: queue, input: ticket }, config),
);

export const dispatch = addSignals
  .pipe(
    RunnablePassthrough.assign<Analyzed, { queue: Queue }>({
      queue: chooseQueue,
    }),
  )
  .pipe(
    RunnablePassthrough.assign<Routed, { action: string }>({ action: suggest }),
  )
  .pipe(new RunnablePick<Recommendation, Dispatch>(["id", "queue", "action"]));

export const triage = normalize.pipe(dispatch);
