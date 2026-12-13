import { RunnableEach } from "@langchain/core/runnables";
import { normalize } from "../chains/analysis.js";
import { triage } from "../chains/routing.js";
import { gateTicket, tickets } from "../tickets.js";

const options = { maxConcurrency: 2 };
const each = new RunnableEach({ bound: triage });

console.log("batch 接收多份输入", await triage.batch(tickets, options));
console.log("Each 把数组当作一次输入", await each.invoke(tickets, options));

// 在单节点做逐项校验。不要把 Error 当作工单传给后续步骤。
const checked = await normalize.batch(
  [gateTicket, { id: "P-0", text: "  " }, { id: "P-17", text: "可以改期吗？" }],
  options,
  { returnExceptions: true },
);
console.log(
  "逐项校验",
  checked.map((item) => (item instanceof Error ? "拒绝空正文" : item.id)),
);
