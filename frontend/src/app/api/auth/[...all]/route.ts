import { auth } from "@orcaeng/backend/auth";
import { toNextJsHandler } from "better-auth/next-js";

// Todas as rotas do Better Auth (/api/auth/*) sao servidas por este handler.
export const { GET, POST } = toNextJsHandler(auth);
