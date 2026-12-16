import type { LoadResult, Overview } from "./types";

export async function fetchPlanningOverview(): Promise<LoadResult<Overview>> {
  try {
    // GET reads bypass Next's sequential Server Action dispatcher, so they
    // cannot hold up saves, deletes or other user-initiated mutations.
    const response = await fetch("/dashboard/overview", { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error("Overview unavailable");
    return await response.json() as LoadResult<Overview>;
  } catch { return { status: "error", message: "Notifications and balances could not be refreshed. Please retry." }; }
}
