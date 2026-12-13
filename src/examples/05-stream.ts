import { buffered, incremental, structured } from "../chains/streaming.js";
import { translationInput } from "../chains/translation.js";
import { gateTicket } from "../tickets.js";

const input = translationInput(gateTicket.text);
for (const [name, chain] of Object.entries({
  incremental,
  buffered,
  structured,
})) {
  let n = 0;
  const stream = await chain.stream(input);
  for await (const chunk of stream) {
    console.log(name, ++n, chunk);
  }
}
