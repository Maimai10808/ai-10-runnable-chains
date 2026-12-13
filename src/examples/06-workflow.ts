import { createWorkflow } from "../chains/workflow.js";
import { offlineModel } from "../offline.js";
import { tickets } from "../tickets.js";

const workflow = createWorkflow(offlineModel);
const results = await workflow.batch(tickets, { maxConcurrency: 2 });

for (const { dispatch, english } of results) {
  console.log(`[${dispatch.id}] ${dispatch.queue} · ${dispatch.action}`);
  console.log(english.translation);
  console.log(english.keywords.join(" / "));
}
