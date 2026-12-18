import React from "react";
import { getDashboardFilterOptions } from "../services/dashboard-service";
import { DashboardControls } from "./dashboard-controls";

export async function DashboardControlsLoader({
  hospital = "all",
}: {
  hospital?: string;
}) {
  const filtersRes = await getDashboardFilterOptions();
  const hospitalOptions = filtersRes.data?.hospitals ?? [];

  return (
    <DashboardControls hospital={hospital} hospitalOptions={hospitalOptions} />
  );
}
