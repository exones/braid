// Every agent state × command signed in to T3 (test/support/agent-states.ts).
import "./support/git-pin.ts";
import { after } from "node:test";
import { startT3Mock } from "./fixtures/t3-mcp-mock.ts";
import { signedInTo, stateTests } from "./support/agent-states.ts";

const mock = await startT3Mock();
after(() => mock.close());
stateTests("signed in", signedInTo(mock));
