import type { BaseMessage } from "@langchain/core/messages";
import { StructuredOutputParser } from "@langchain/core/output_parsers";
import type { StringPromptValueInterface } from "@langchain/core/prompt_values";
import { PromptTemplate } from "@langchain/core/prompts";
import { RunnableSequence, type Runnable } from "@langchain/core/runnables";
import { z } from "zod";

const schema = z.strictObject({
  translation: z.string().trim().min(1).describe("英文译文"),
  keywords: z
    .array(z.string().trim().min(1))
    .length(3)
    .describe("三个英文关键词"),
});

export type Translation = z.infer<typeof schema>;
export type TranslationModel = Runnable<
  string | StringPromptValueInterface,
  BaseMessage
>;

export const parser = StructuredOutputParser.fromZodSchema(schema);
export const prompt = PromptTemplate.fromTemplate(
  "将停车客服工单译为英文，并提取三个英文关键词。按下方格式输出，不添加解释。\n{format_instructions}\n工单原文：{text}",
);

export function translationInput(text: string) {
  return {
    text: z.string().trim().min(1).max(500).parse(text),
    format_instructions: parser.getFormatInstructions(),
  };
}

type Input = ReturnType<typeof translationInput>;

// 同一套组件，三种写法。创建链时还没有发起模型请求。
export function translationChains(model: TranslationModel) {
  async function manual(input: Input) {
    const text = await prompt.format(input);
    const message = await model.invoke(text);
    return parser.invoke(message);
  }

  const sequence = RunnableSequence.from<Input, Translation>([
    prompt,
    model,
    parser,
  ]);

  const piped = prompt.pipe(model).pipe(parser);
  return { manual, sequence, piped };
}
