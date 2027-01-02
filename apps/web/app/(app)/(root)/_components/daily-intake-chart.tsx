import React from "react";
import type { DailyIntakeBucket } from "@/lib/api/requests";

interface DailyIntakeChartProps {
  data?: DailyIntakeBucket[];
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split("-");
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

export function DailyIntakeChart({ data = [] }: DailyIntakeChartProps) {
  if (data.length < 2) {
    return (
      <section
        aria-label="ปริมาณคำขอ 7 วันล่าสุด"
        className="rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4"
      >
        <h2 className="font-heading text-base font-semibold text-foreground">
          ปริมาณคำขอ 7 วันล่าสุด
        </h2>
        <p className="mt-3 text-xs text-muted-foreground">
          ยังไม่มีข้อมูลแนวโน้มเพียงพอ
        </p>
      </section>
    );
  }

  const maxTotal = Math.max(...data.map((d) => d.total), 1);
  const sumCompleted = data.reduce((acc, d) => acc + d.completed, 0);
  const sumPending = data.reduce((acc, d) => acc + d.pending, 0);

  return (
    <section
      aria-label="ปริมาณคำขอ 7 วันล่าสุด"
      className="rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-semibold text-foreground">
            ปริมาณคำขอ 7 วันล่าสุด
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            เปรียบเทียบคำขอที่เสร็จสิ้นกับรอดำเนินการ (ตามวันที่มีคำขอเข้า)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[2px] bg-chart-1"
              aria-hidden="true"
            />
            เสร็จสิ้น{" "}
            <span className="font-medium text-foreground tabular-nums">
              {sumCompleted.toLocaleString("th-TH")}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[2px] bg-chart-3"
              aria-hidden="true"
            />
            รอดำเนินการ{" "}
            <span className="font-medium text-foreground tabular-nums">
              {sumPending.toLocaleString("th-TH")}
            </span>
          </span>
        </div>
      </div>

      <div
        role="img"
        aria-label={`กราฟแท่งปริมาณคำขอ ${data.length} วันล่าสุด เสร็จสิ้นรวม ${sumCompleted} รายการ รอดำเนินการรวม ${sumPending} รายการ`}
        className="mt-5 grid items-end gap-2 sm:gap-3"
        style={{
          gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
        }}
      >
        {data.map((bucket) => {
          const totalPct = Math.round((bucket.total / maxTotal) * 100);
          const completedPct =
            bucket.total > 0
              ? Math.round((bucket.completed / bucket.total) * 100)
              : 0;
          const pendingPct = bucket.total > 0 ? 100 - completedPct : 0;
          const shortDate = formatShortDate(bucket.date_key);

          return (
            <div
              key={bucket.date_key}
              className="flex min-w-0 flex-col items-center gap-1.5"
              title={`${shortDate}: ทั้งหมด ${bucket.total.toLocaleString("th-TH")} (เสร็จสิ้น ${bucket.completed.toLocaleString("th-TH")}, รอดำเนินการ ${bucket.pending.toLocaleString("th-TH")})`}
            >
              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                {bucket.total.toLocaleString("th-TH")}
              </span>
              <div className="flex h-32 w-full max-w-12 items-end justify-center overflow-hidden rounded-t-[2px] bg-muted/50">
                {bucket.total > 0 && (
                  <div
                    className="flex w-full flex-col justify-end overflow-hidden rounded-t-[2px]"
                    style={{ height: `${Math.max(totalPct, 6)}%` }}
                  >
                    {bucket.pending > 0 && (
                      <div
                        className="w-full bg-chart-3"
                        style={{ height: `${pendingPct}%` }}
                      />
                    )}
                    {bucket.completed > 0 && (
                      <div
                        className="w-full bg-chart-1"
                        style={{ height: `${completedPct}%` }}
                      />
                    )}
                  </div>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {shortDate}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
