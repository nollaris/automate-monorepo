"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { urgentService, type UrgentStatus } from "@/lib/api/urgent";
import { urgentKeys } from "@/lib/query-keys";
import type { UrgentEditFormState } from "./urgent-info-card";

export interface UseUrgentDetailMutationsOptions {
  urgentId: number;
  editForm: UrgentEditFormState;
  setNotice: (msg: string | null) => void;
  setErrorMsg: (msg: string | null) => void;
  setIsEditing: (editing: boolean) => void;
  setNewPassword: (pw: string) => void;
  setRevealedPassword: (pw: string | null) => void;
  scheduleAutoHide: () => void;
}

/**
 * Bundles the TanStack Query mutations used on the urgent request detail view.
 */
export function useUrgentDetailMutations({
  urgentId,
  editForm,
  setNotice,
  setErrorMsg,
  setIsEditing,
  setNewPassword,
  setRevealedPassword,
  scheduleAutoHide,
}: UseUrgentDetailMutationsOptions) {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: urgentKeys.detail(urgentId) });
    queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
  };

  const statusMutation = useMutation({
    mutationFn: (status: UrgentStatus) =>
      urgentService.updateStatus(urgentId, status),
    onSuccess: () => {
      setNotice("อัปเดตสถานะเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      urgentService.update(urgentId, {
        request_id: editForm.requestId.trim() || null,
        req_type: editForm.reqType,
        name_th: editForm.nameTh.trim() || null,
        name_en: editForm.nameEn.trim() || null,
        employee_id: editForm.employeeId.trim() || null,
        position: editForm.position.trim() || null,
        department_affil: editForm.departmentAffil.trim() || null,
        division: editForm.division.trim() || null,
        department: editForm.department.trim() || null,
        provisioned_username: editForm.provisionedUsername.trim() || null,
        provisioned_email: editForm.provisionedEmail.trim() || null,
        additional_info: editForm.additionalInfo.trim() || null,
        hospital_ids: editForm.hospitalIds,
        account_codes: editForm.accountCodes,
      }),
    onSuccess: () => {
      setIsEditing(false);
      setNotice("บันทึกการแก้ไขข้อมูลเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const uploadPdfMutation = useMutation({
    mutationFn: (file: File) => urgentService.uploadPdf(urgentId, file),
    onSuccess: () => {
      setNotice("อัปโหลดไฟล์ PDF เรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const setPwMutation = useMutation({
    mutationFn: (pw: string) => urgentService.setPassword(urgentId, pw),
    onSuccess: () => {
      setNewPassword("");
      setRevealedPassword(null);
      setNotice("บันทึกรหัสผ่านแบบเข้ารหัสเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const revealPwMutation = useMutation({
    mutationFn: () => urgentService.revealPassword(urgentId),
    onSuccess: (res) => {
      setRevealedPassword(res.password);
      scheduleAutoHide();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const copyPwMutation = useMutation({
    mutationFn: () => urgentService.copyPassword(urgentId),
    onSuccess: async (res) => {
      try {
        await navigator.clipboard.writeText(res.password);
        setNotice("คัดลอกรหัสผ่านแล้ว (บันทึก audit แล้ว)");
      } catch {
        setErrorMsg("เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ");
      }
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deletePwMutation = useMutation({
    mutationFn: () => urgentService.deletePassword(urgentId),
    onSuccess: () => {
      setRevealedPassword(null);
      setNotice("ลบรหัสผ่านเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const confirmMatchMutation = useMutation({
    mutationFn: (reqId: number) => urgentService.confirmMatch(urgentId, reqId),
    onSuccess: () => {
      setNotice("ยืนยันการจับคู่เรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const rejectMatchMutation = useMutation({
    mutationFn: (reqId: number) => urgentService.rejectMatch(urgentId, reqId),
    onSuccess: () => {
      setNotice("ปฏิเสธรายการแนะนำแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const unlinkMatchMutation = useMutation({
    mutationFn: () => urgentService.unlinkMatch(urgentId),
    onSuccess: () => {
      setNotice("ยกเลิกการจับคู่แล้ว (sync รอบถัดไปจะไม่จับคู่รายการเดิมซ้ำ)");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return {
    statusMutation,
    updateMutation,
    uploadPdfMutation,
    setPwMutation,
    revealPwMutation,
    copyPwMutation,
    deletePwMutation,
    confirmMatchMutation,
    rejectMatchMutation,
    unlinkMatchMutation,
  };
}
