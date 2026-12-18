import React from "react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { getDashboardOperationsData } from "../services/dashboard-service";
import { OperationsRail } from "./operations-rail";

export async function DashboardOperations() {
  const user = await getServerCurrentUser();
  if (!user) {
    return null;
  }

  const ops = await getDashboardOperationsData(user);

  return (
    <OperationsRail
      role={user.role}
      user={user}
      currentSyncJob={ops.currentSyncJob}
      latestSyncRun={ops.latestSyncRun}
      autoSync={ops.autoSync}
      usersList={ops.usersList}
      dbStats={ops.dbStats}
      recentLogs={ops.recentLogs}
      isLogsError={ops.isLogsError}
    />
  );
}
