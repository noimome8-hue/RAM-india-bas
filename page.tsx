import Home from "@/components/Home";
import Login from "@/components/Login";
import { limits, missingConfig } from "@/lib/env";
import { hasSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Page() {
  const missing = missingConfig();
  if (!missing.length && (await hasSession())) return <Home limits={limits()} />;
  return <Login missing={missing} />;
}
