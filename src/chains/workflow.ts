import { RunnableLambda, RunnableMap } from "@langchain/core/runnables";
import type { Ticket } from "../tickets.js";
import { normalize } from "./analysis.js";
import { dispatch, type Dispatch } from "./routing.js";
import {
  translationChains,
  translationInput,
  type Translation,
  type TranslationModel,
} from "./translation.js";

type Card = { dispatch: Dispatch; english: Translation };

export function createWorkflow(model: TranslationModel) {
  const english = RunnableLambda.from((ticket: Ticket) =>
    translationInput(ticket.text),
  ).pipe(translationChains(model).piped);

  // 校验先于分流，不让无效工单进入模型。两条分支只给建议，不执行退款或放行。
  return normalize.pipe(RunnableMap.from<Ticket, Card>({ dispatch, english }));
}
