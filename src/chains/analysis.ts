import {
  RunnableLambda,
  RunnableMap,
  RunnablePassthrough,
} from "@langchain/core/runnables";
import { ticketSchema, type Ticket } from "../tickets.js";

// parse 会校验字段并 trim。Passthrough 将看到清理后的对象。
export const normalize = RunnableLambda.from((ticket: Ticket) =>
  ticketSchema.parse(ticket),
);

type Signals = { blocked: boolean; billing: boolean };
export type Analyzed = Ticket & Signals;

// 仅为实验提供可预测的分类规则，不判断实际订单状态。
const signals = {
  blocked: ({ text }: Ticket) => /无法入场|进不去|闸机未开/.test(text),
  billing: ({ text }: Ticket) => /扣款|退款|支付/.test(text),
};

// 两种结果结构。Map 只给出声明的键，assign 在输入展开后追加或覆盖字段。
export const inspect = normalize.pipe(
  RunnableMap.from<Ticket, { original: Ticket } & Signals>({
    original: new RunnablePassthrough<Ticket>(),
    ...signals,
  }),
);

export const addSignals = RunnablePassthrough.assign<Ticket, Signals>(signals);
export const analyze = normalize.pipe(addSignals);
