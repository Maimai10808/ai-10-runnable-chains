import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import { StringOutputParser } from "@langchain/core/output_parsers";
import type { ChatPromptValueInterface } from "@langchain/core/prompt_values";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import {
  RunnableLambda,
  RunnableWithMessageHistory,
  type Runnable,
} from "@langchain/core/runnables";

// 离线规则仅识别 P-数字。回答时从历史 human 消息回查，忽略助手自己的回复。
const offlineModel = RunnableLambda.from((prompt: ChatPromptValueInterface) => {
  const messages = prompt.toChatMessages();
  const pattern = /\bP-\d+\b/;
  if (messages.at(-1)?.text.match(pattern)) {
    return new AIMessage("已记下预约编号。");
  }
  for (const message of messages.slice(0, -1).reverse()) {
    if (message.type !== "human") continue;
    const id = message.text.match(pattern)?.[0];
    if (id) return new AIMessage(`最近的预约编号是 ${id}。`);
  }
  return new AIMessage("请先提供预约编号。");
});

export function createHistoryChain(
  model: Runnable<ChatPromptValueInterface, BaseMessage> = offlineModel,
) {
  const sessions = new Map<string, InMemoryChatMessageHistory>();
  const prompt = ChatPromptTemplate.fromMessages([
    ["system", "你是停车预约客服。只依据本会话中顾客提供的最新预约编号回答。"],
    new MessagesPlaceholder("history"),
    ["human", "{question}"],
  ]);

  // @langchain/core 1.5.2 已将此类标为 deprecated。这里保留课程写法，
  // 用来观察历史的读写时机。新项目可评估 LangGraph 持久化。
  return new RunnableWithMessageHistory<{ question: string }, string>({
    runnable: prompt.pipe(model).pipe(new StringOutputParser()),
    inputMessagesKey: "question",
    historyMessagesKey: "history",
    getMessageHistory(sessionId: string) {
      if (typeof sessionId !== "string" || !sessionId.trim()) {
        throw new Error("sessionId 需要是非空字符串");
      }
      let history = sessions.get(sessionId);
      if (!history) {
        history = new InMemoryChatMessageHistory();
        sessions.set(sessionId, history);
      }
      return history;
    },
  });
}
