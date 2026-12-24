"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
  type HospitalSite,
} from "@/lib/api/hospitals";
import { hospitalKeys, requestKeys } from "@/lib/query-keys";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  type ColumnFiltersState,
} from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { StatusToast } from "@/components/status-toast";
import {
  Building2,
  CheckCircle2,
  FileSearch,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { getHospitalColumns, HOSPITAL_COLUMN_LABELS } from "./columns";
import { HospitalFormDialog } from "./hospital-form-dialog";

type GroupFilter = "all" | HospitalGroup;
type StatusFilter = "all" | "active" | "inactive";

export default function HospitalsManagement() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingHospital, setEditingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [deletingHospital, setDeletingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [actionError, setActionError] = useState("");

  const isAdmin = currentUser?.role === "admin";

  const hospitalsQuery = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    enabled: isAdmin,
  });

  const hospitals = hospitalsQuery.data?.hospitals ?? [];
  const loading = hospitalsQuery.isLoading;

  const stats = useMemo(() => {
    let active = 0;
    let withPatterns = 0;
    let totalRequests = 0;
    for (const h of hospitals) {
      if (h.is_active) active += 1;
      if (
        (h.name_patterns?.length ?? 0) > 0 ||
        (h.ref_no_patterns?.length ?? 0) > 0
      ) {
        withPatterns += 1;
      }
      totalRequests += h.request_count || 0;
    }
    return {
      total: hospitals.length,
      active,
      withPatterns,
      totalRequests,
    };
  }, [hospitals]);

  const columnFilters = useMemo<ColumnFiltersState>(() => {
    const filters: ColumnFiltersState = [];
    if (groupFilter !== "all") {
      filters.push({ id: "hospital_group", value: groupFilter });
    }
    if (statusFilter !== "all") {
      filters.push({ id: "is_active", value: statusFilter });
    }
    return filters;
  }, [groupFilter, statusFilter]);

  const filteredHospitals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return hospitals;
    return hospitals.filter((h) => {
      const haystacks = [
        h.code,
        h.name_th,
        h.name_en ?? "",
        h.hospital_group,
        ...(h.name_patterns ?? []),
        ...(h.ref_no_patterns ?? []),
      ];
      return haystacks.some((val) => val.toLowerCase().includes(q));
    });
  }, [hospitals, search]);

  const hasActiveFilters =
    search.trim() !== "" || groupFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setGroupFilter("all");
    setStatusFilter("all");
  };

  const invalidateHospitalCaches = () => {
    queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
    queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
  };

  const createMutation = useMutation({
    mutationFn: (payload: HospitalPayload) =>
      hospitalService.createHospital(payload),
    onSuccess: () => {
      setFormOpen(false);
      setEditingHospital(null);
      setActionError("");
      invalidateHospitalCaches();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: HospitalPayload }) =>
      hospitalService.updateHospital(id, payload),
    onSuccess: () => {
      setFormOpen(false);
      setEditingHospital(null);
      setActionError("");
      invalidateHospitalCaches();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => hospitalService.deleteHospital(id),
    onSuccess: (_res, id) => {
      setDeletingHospital(null);
      setActionError("");
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? { hospitals: prev.hospitals.filter((h) => h.id !== id) }
            : prev,
      );
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete hospital site.",
      );
      setDeletingHospital(null);
    },
  });

  const handleOpenCreate = () => {
    setActionError("");
    setEditingHospital(null);
    setFormOpen(true);
  };

  const handleOpenEdit = useCallback((hospital: HospitalSite) => {
    setActionError("");
    setEditingHospital(hospital);
    setFormOpen(true);
  }, []);

  const handleOpenDelete = useCallback((hospital: HospitalSite) => {
    setActionError("");
    setDeletingHospital(hospital);
  }, []);

  const handleFormSubmit = async (payload: HospitalPayload) => {
    if (editingHospital) {
      await updateMutation.mutateAsync({ id: editingHospital.id, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
  };

  const columns = useMemo(
    () =>
      getHospitalColumns({
        onEdit: handleOpenEdit,
        onDelete: handleOpenDelete,
      }),
    [handleOpenEdit, handleOpenDelete],
  );

  if (!isAdmin) {
    return (
      <div className="w-full py-12">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>Administrator access required</EmptyTitle>
            <EmptyDescription>
              Only administrators can manage hospital sites and document
              matching patterns.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            Hospital Sites
          </h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            Manage hospital names and document matching patterns (name aliases
            and Ref No rules). Automatic site creation is disabled.
          </p>
        </div>
        <Button size="sm" onClick={handleOpenCreate} className="shrink-0">
          <Plus data-icon="inline-start" />
          <span>Add hospital</span>
        </Button>
      </div>

      {!loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>Total sites</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.total}
              </CardTitle>
              <CardAction>
                <Building2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Active</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.active}
              </CardTitle>
              <CardAction>
                <CheckCircle2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>With patterns</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.withPatterns}
              </CardTitle>
              <CardAction>
                <FileSearch className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Linked requests</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.totalRequests}
              </CardTitle>
              <CardAction>
                <Link2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>
        </div>
      )}

      {(hospitalsQuery.isError || actionError) && (
        <StatusToast
          tone="error"
          message={
            actionError ||
            (hospitalsQuery.error instanceof Error
              ? hospitalsQuery.error.message
              : "Failed to load hospital sites")
          }
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <DataTable
        columns={columns}
        data={filteredHospitals}
        isLoading={loading}
        loadingRows={6}
        getRowId={(h) => String(h.id)}
        columnFilters={columnFilters}
        initialPagination={{ pageIndex: 0, pageSize: 15 }}
        features={{
          enableSorting: true,
          enableFiltering: true,
          enableHiding: true,
          enablePagination: true,
        }}
        toolbar={(table) => (
          <DataTableToolbar
            actions={
              <DataTableViewOptions
                table={table}
                columnLabels={HOSPITAL_COLUMN_LABELS}
              />
            }
          >
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, name, or pattern..."
                aria-label="Search hospital sites"
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <Select
              value={groupFilter}
              onValueChange={(val) => setGroupFilter(val as GroupFilter)}
            >
              <SelectTrigger aria-label="Filter by group" className="w-36">
                <SelectValue>
                  {groupFilter === "all"
                    ? "All groups"
                    : groupFilter.charAt(0).toUpperCase() +
                      groupFilter.slice(1)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All groups</SelectItem>
                <SelectItem value="phyathai">Phyathai</SelectItem>
                <SelectItem value="paolo">Paolo</SelectItem>
                <SelectItem value="prasit">Prasit</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as StatusFilter)}
            >
              <SelectTrigger aria-label="Filter by status" className="w-35">
                <SelectValue>
                  {statusFilter === "all"
                    ? "All statuses"
                    : statusFilter === "active"
                      ? "Active"
                      : "Inactive"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </DataTableToolbar>
        )}
        emptyState={
          hospitals.length === 0 ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Building2 />
                </EmptyMedia>
                <EmptyTitle>No hospital sites found</EmptyTitle>
                <EmptyDescription>
                  Add a hospital site and configure its document patterns to
                  enable request matching.
                </EmptyDescription>
              </EmptyHeader>
              <Button size="sm" onClick={handleOpenCreate}>
                <Plus data-icon="inline-start" />
                <span>Add hospital</span>
              </Button>
            </Empty>
          ) : (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>No matching hospital sites</EmptyTitle>
                <EmptyDescription>
                  Adjust your search query or group and status filters to see
                  hospital sites.
                </EmptyDescription>
              </EmptyHeader>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </Empty>
          )
        }
        footer={(table) =>
          table.getFilteredRowModel().rows.length > 0 ? (
            <DataTablePagination
              table={table}
              pageSizeOptions={[10, 15, 30, 50]}
              itemLabel="hospitals"
            />
          ) : null
        }
      />

      <HospitalFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        hospital={editingHospital}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleFormSubmit}
      />

      <AlertDialog
        open={!!deletingHospital}
        onOpenChange={(open) =>
          !deleteMutation.isPending && !open && setDeletingHospital(null)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete hospital site</AlertDialogTitle>
            {deletingHospital && deletingHospital.request_count > 0 ? (
              <AlertDialogDescription>
                <span className="font-mono font-semibold text-foreground">
                  {deletingHospital.code}
                </span>{" "}
                ({deletingHospital.name_th}) cannot be deleted because it is
                linked to{" "}
                <span className="font-semibold text-foreground">
                  {deletingHospital.request_count}
                </span>{" "}
                request(s). Edit the site and mark it as{" "}
                <span className="font-semibold text-foreground">Inactive</span>{" "}
                instead.
              </AlertDialogDescription>
            ) : (
              <AlertDialogDescription>
                This will permanently delete{" "}
                <span className="font-mono font-semibold text-foreground">
                  {deletingHospital?.code}
                </span>{" "}
                ({deletingHospital?.name_th}) and remove any user scope
                assignments referencing it.
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            {deletingHospital && deletingHospital.request_count > 0 ? (
              <Button
                type="button"
                onClick={() => {
                  const target = deletingHospital;
                  setDeletingHospital(null);
                  handleOpenEdit(target);
                }}
              >
                Edit site
              </Button>
            ) : (
              <AlertDialogAction
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (deletingHospital) {
                    deleteMutation.mutate(deletingHospital.id);
                  }
                }}
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete site"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
