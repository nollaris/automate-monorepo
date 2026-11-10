"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { requestService } from '@/lib/api';
import type { RequestRecord, KpiStats } from '@/types';
import { KpiCards } from '@/components/kpi-cards';
import { RecentRequestsTable } from '@/components/recent-requests-table';
import { Alert } from '@/components/ui/alert';

export function Dashboard() {
    const [allRecords, setAllRecords] = useState<RequestRecord[]>([]);
    const [_loading, setLoading] = useState(true);
    const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await requestService.getData();
            setAllRecords(res.records || []);
        } catch (err: any) {
            setNotification({ type: 'error', message: err.message || 'Failed to fetch data' });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Compute KPI statistics over all records from database
    const stats: KpiStats = useMemo(() => {
        let completed = 0;
        let pending = 0;
        let adCount = 0;

        for (const r of allRecords) {
            if (r.status === 'completed') completed++;
            else pending++;

            const isAd = r['Domain Phyathai (AD)']?.trim().toUpperCase() === 'Y';
            const isInternet = r['Internet']?.trim().toUpperCase() === 'Y';
            if (isAd || isInternet) adCount++;
        }

        return {
            total: allRecords.length,
            completed,
            pending,
            adCount
        };
    }, [allRecords]);

    // Extract top 10 most recent records ordered by created_at DESC (fallback to id)
    const recentRecords = useMemo(() => {
        const sorted = [...allRecords].sort((a, b) => {
            const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (dateB !== dateA) return dateB - dateA;
            return (b.id || 0) - (a.id || 0);
        });
        return sorted.slice(0, 10);
    }, [allRecords]);

    return (
        <div className="space-y-6 w-full">
            {/* Page Title Section */}
            <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    Dashboard Overview
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
                    System overview, latest access requests, and automated Active Directory provisioning status.
                </p>
            </div>

            {/* Alert Notification */}
            {notification && (
                <Alert
                    type={notification.type}
                    message={notification.message}
                    onClose={() => setNotification(null)}
                />
            )}

            {/* 4 Pastel KPI Cards */}
            <KpiCards stats={stats} />

            {/* Recent 10 Records Table (Responsive Hybrid View) */}
            <RecentRequestsTable records={recentRecords} />
        </div>
    );
}
