import assert from "node:assert/strict";
import test from "node:test";
import { AIMessage } from "@langchain/core/messages";
import type { ChatPromptValueInterface } from "@langchain/core/prompt_values";
import { RunnableLambda } from "@langchain/core/runnables";
import { createHistoryChain } from "../src/chains/history.js";

const a = { configurable: { sessionId: "A" } };
const b = { configurable: { sessionId: "B" } };
const recall = { question: "我的预约编号是什么？" };

test("同会话取最近的预约编号，另一会话和新链互不影响", async () => {
  const chain = createHistoryChain();
  await chain.invoke({ question: "请查 P-18。" }, a);
  assert.equal(await chain.invoke(recall, b), "请先提供预约编号。");
  await chain.invoke({ question: "请查 P-52。" }, b);
  assert.equal(await chain.invoke(recall, a), "最近的预约编号是 P-18。");
  await chain.invoke({ question: "改查 P-37。" }, a);
  assert.equal(await chain.invoke(recall, a), "最近的预约编号是 P-37。");
  assert.equal(await chain.invoke(recall, b), "最近的预约编号是 P-52。");
  assert.equal(
    await createHistoryChain().invoke(recall, a),
    "请先提供预约编号。",
  );
});

test("每轮只追加本轮 human 和 ai，系统提示始终只有一条", async () => {
  const inspect = RunnableLambda.from(
    (prompt: ChatPromptValueInterface) =>
      new AIMessage(
        prompt
          .toChatMessages()
          .map((m) => m.type)
          .join(" "),
      ),
  );
  const chain = createHistoryChain(inspect);
  assert.equal(await chain.invoke(recall, a), "system human");
  assert.equal(await chain.invoke(recall, a), "system human ai human");
  assert.equal(await chain.invoke(recall, a), "system human ai human ai human");
});

test("缺失和空白 sessionId 都不能写入共享会话", async () => {
  const chain = createHistoryChain();
  await assert.rejects(chain.invoke(recall), /sessionId/);
  await assert.rejects(
    chain.invoke(recall, { configurable: { sessionId: "   " } }),
    /sessionId/,
  );
});
