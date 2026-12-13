import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import test from "node:test";
import {
  RunnableEach,
  RunnableLambda,
  RunnableMap,
} from "@langchain/core/runnables";
import { analyze, inspect, normalize } from "../src/chains/analysis.js";
import { router, triage } from "../src/chains/routing.js";
import { gateTicket, tickets } from "../src/tickets.js";

test("Passthrough 保留当前步骤的输入，assign 追加字段，不修改调用者对象", async () => {
  const raw = Object.freeze({ ...gateTicket, text: "  " + gateTicket.text });
  assert.deepEqual(await inspect.invoke(raw), {
    original: gateTicket,
    blocked: true,
    billing: true,
  });
  assert.deepEqual(await analyze.invoke(raw), {
    ...gateTicket,
    blocked: true,
    billing: true,
  });
  assert.ok(raw.text.startsWith("  "));
});

test("Map 的两个分支能一起启动，完成顺序不决定字段名", async () => {
  // 用信号代替耗时比较。若分支串行，左侧一直等不到右侧的信号。
  const events = new EventEmitter();
  const started = once(events, "right");
  const parallel = RunnableMap.from({
    left: async (value: string) => {
      await started;
      return value + "-L";
    },
    right: (value: string) => {
      events.emit("right");
      return value + "-R";
    },
  });
  assert.deepEqual(await parallel.invoke("P"), { left: "P-L", right: "P-R" });
});

test("同时命中入场和扣款时优先入场，Pick 仅保留交付字段", async () => {
  assert.deepEqual(await triage.invoke(gateTicket), {
    id: "P-1024",
    queue: "gate",
    action: "先核验入场权限，再核对扣款记录。",
  });
  assert.equal(
    (await triage.invoke({ id: "P-3", text: "闸机未开" })).action,
    "核验预约时段和闸机记录。",
  );
});

test("不存在的路由不会落到默认处理器", async () => {
  const input = await analyze.invoke(gateTicket);
  // 模拟绕过 TypeScript 的外部数据。
  // @ts-expect-error 故意传入未注册的 key，验证运行期异常
  await assert.rejects(router.invoke({ key: "unknown", input }), /No runnable/);
});

test("batch 和 Each 保持输入顺序，跨批次混合 key 仍走正确处理器", async () => {
  const options = { maxConcurrency: 2 };
  const results = await triage.batch(tickets, options);
  assert.deepEqual(
    results.map((x) => x.id),
    tickets.map((x) => x.id),
  );
  assert.deepEqual(
    results.map((x) => x.queue),
    ["gate", "billing", "support"],
  );
  assert.equal(results[2]?.action, "查阅预约变更说明并回复。");
  const each = new RunnableEach({ bound: triage });
  assert.deepEqual(await each.invoke(tickets, options), results);
  assert.deepEqual(await each.invoke([]), []);
});

test("单节点校验批次可逐项返回异常，默认拒绝整次调用", async () => {
  const inputs = [gateTicket, { id: "P-0", text: "  " }, gateTicket];
  const rows = await normalize.batch(inputs, {}, { returnExceptions: true });
  assert.deepEqual(rows[0], gateTicket);
  assert.ok(rows[1] instanceof Error);
  assert.deepEqual(rows[2], gateTicket);
  await assert.rejects(normalize.batch(inputs));
});

test("该 Lambda 的 maxConcurrency 限制同时进行的调用数", async () => {
  let active = 0;
  let peak = 0;
  const step = RunnableLambda.from(async (id: number) => {
    active++;
    peak = Math.max(active, peak);
    await new Promise<void>((resolve) => setImmediate(resolve));
    active--;
    return id;
  });
  const numbers = [3, 1, 4, 2];
  assert.deepEqual(await step.batch(numbers, { maxConcurrency: 2 }), numbers);
  assert.equal(peak, 2);
});
