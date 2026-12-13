import { RunnableSequence } from "@langchain/core/runnables";
import {
  prompt,
  translationChains,
  translationInput,
} from "../chains/translation.js";
import { offlineModel } from "../offline.js";
import { gateTicket } from "../tickets.js";

const input = translationInput(gateTicket.text);
const { manual, sequence, piped } = translationChains(offlineModel);

console.log("format 返回", typeof (await prompt.format(input)));
console.log("invoke 返回", (await prompt.invoke(input)).constructor.name);
console.log("pipe 组装出 Sequence", RunnableSequence.isRunnableSequence(piped));

console.log("手动调用", await manual(input));
console.log("Sequence", await sequence.invoke(input));
console.log("pipe", await piped.invoke(input));
