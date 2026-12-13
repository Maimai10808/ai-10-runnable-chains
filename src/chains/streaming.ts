import { AIMessageChunk } from "@langchain/core/messages";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { PromptTemplate } from "@langchain/core/prompts";
import { RunnableLambda } from "@langchain/core/runnables";
import { FakeStreamingChatModel } from "@langchain/core/utils/testing";
import { parser, prompt } from "./translation.js";

// 精确控制块边界，观察同一批 chunk 在下游如何变化。这些块不代表 tokenizer 的分词。
function replay(parts: string[]) {
  return new FakeStreamingChatModel({
    chunks: parts.map((text) => new AIMessageChunk(text)),
  });
}

const reply = PromptTemplate.fromTemplate("给客服工单拟一条简短回复。\n{text}");

export const incremental = reply
  .pipe(replay(["请先", "核验", "入场权限。"]))
  .pipe(new StringOutputParser());

// 普通 Lambda 要收齐上游文本后才能运行。原样返回也会改变流式行为。
export const buffered = incremental.pipe(
  RunnableLambda.from((text: string) => text),
);

export const structured = prompt
  .pipe(
    replay([
      '{"translation":"I was charged for the reservation but cannot enter the garage.",',
      '"keywords":["reservation",',
      '"charge","entry"]}',
    ]),
  )
  .pipe(parser);
