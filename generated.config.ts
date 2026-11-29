import { httpWire } from "@mit-sdg/sync-engine-http/tooling";
import { assembleApplication } from "./src/assembly.ts";
import { policy } from "./src/http.ts";

export default {
  assemble: assembleApplication,
  title: "Communal Item Tracker",
  wireName: "CommunalItemTrackerWire",
  design: {
    version: 1,
    documents: [],
  },
  projections: [httpWire({ policy, name: "CommunalItemTrackerWireHttp" })],
};
