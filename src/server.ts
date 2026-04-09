import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { bootstrap } from "./lib/bootstrap";

// Run server-side initialisation (config validation, data-dir creation, etc.)
bootstrap();

const handler = createStartHandler(defaultStreamHandler);

export default {
  fetch: handler,
};
