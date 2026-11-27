import { Redirect } from "expo-router";
import { decisionTarget, decideRoute, type SessionStatus } from "@/features/auth/guard";
import { useSessionStore } from "@/store/session";

/** Root entry: send the app to the correct gate once the session is hydrated. */
export default function Index() {
  const status = useSessionStore((state) => state.status);
  const configured = useSessionStore((state) => state.configured);
  const authenticated = useSessionStore((state) => state.authenticated);

  const decision = decideRoute({ status: status as SessionStatus, configured, authenticated });
  if (decision === "loading") return null;
  return <Redirect href={decisionTarget(decision) as never} />;
}
