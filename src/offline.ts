import { AIMessage } from "@langchain/core/messages";
import { RunnableLambda } from "@langchain/core/runnables";
import type { Translation, TranslationModel } from "./chains/translation.js";

// 固定回放按工单原文查找，不依赖调用次序。未知输入绝不套用其他工单的结果。
const replies = new Map<string, Translation>([
  [
    "预约已扣款，但无法入场。",
    {
      translation:
        "I was charged for the reservation but cannot enter the garage.",
      keywords: ["reservation", "charge", "entry"],
    },
  ],
  [
    "取消预约后还没收到退款。",
    {
      translation:
        "I have not received a refund after cancelling my reservation.",
      keywords: ["cancellation", "refund", "reservation"],
    },
  ],
  [
    "如何修改预约时间？",
    {
      translation: "How can I change my reservation time?",
      keywords: ["change", "reservation", "time"],
    },
  ],
]);

export const offlineModel: TranslationModel = RunnableLambda.from((input) => {
  const rendered = input.toString();
  const marker = "\n工单原文：";
  const pos = rendered.indexOf(marker);
  const result =
    pos < 0 ? undefined : replies.get(rendered.slice(pos + marker.length));
  if (!result) throw new Error("没有匹配的离线译文，请使用内置工单。");
  return new AIMessage(JSON.stringify(result));
});
