import {
  RunnableBranch,
  RunnableLambda,
  RouterRunnable,
} from "@langchain/core/runnables";

// 独立观察当前 SDK 行为，不把版本相关的异常行为当成业务契约。
const falsy = RunnableBranch.from<number, boolean>([
  [(n) => n > 0, () => false],
  () => true,
]);
console.log(
  "条件命中返回 false，默认返回 true。实际收到",
  await falsy.invoke(1),
);

const router = new RouterRunnable({
  runnables: {
    gate: RunnableLambda.from((id: string) => "gate/" + id),
    billing: RunnableLambda.from((id: string) => "billing/" + id),
  },
});
const inputs = [
  { key: "gate", input: "1" },
  { key: "billing", input: "2" },
  { key: "billing", input: "3" },
];

console.log(
  "逐项路由",
  await Promise.all(inputs.map((item) => router.invoke(item))),
);
console.log("直接批量", await router.batch(inputs, { maxConcurrency: 2 }));
