"use client";

import React from "react";
import type { KpiStats } from "@/types";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Progress } from "@repo/ui/components/progress";
import { Activity, CheckCircle2, Clock, Layers } from "lucide-react";

interface KpiCardsProps {
  stats: KpiStats;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ stats }) => {
  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card size="sm">
        <CardHeader>
          <CardDescription>Total Requests</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {stats.total}
          </CardTitle>
          <CardAction>
            <Layers className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            All provisioning intake records
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription>Needs Action</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {stats.pending}
          </CardTitle>
          <CardAction>
            <Clock className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Awaiting AD or mailbox setup
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription>Provisioned</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {stats.completed}
          </CardTitle>
          <CardAction>
            <CheckCircle2 className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Completed access requests
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription>Completion Rate</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {completionPct}%
          </CardTitle>
          <CardAction>
            <Activity className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Progress value={completionPct} aria-label="Completion rate" />
          <p className="text-xs text-muted-foreground">
            {stats.completed} of {stats.total} completed
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
