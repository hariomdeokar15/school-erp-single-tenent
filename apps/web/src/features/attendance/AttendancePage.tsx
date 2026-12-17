import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthContext";
import { fetchApi } from "../../lib/api-client";
import { AttendanceOverviewWidget } from "../dashboards/shared/AttendanceOverviewWidget";

type Section = {
  id: string;
  code: string;
  name: string;
  classLevel: { name: string };
};
type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
type AttendanceRoster = {
  session: { id: string; version: number } | null;
  section: { id: string; code: string; name: string; className: string };
  date: string;
  records: Array<{
    enrollmentId: string;
    studentNumber: string;
    firstName: string;
    lastName: string;
    status: AttendanceStatus | null;
    attendanceRecordId: string | null;
    corrections: Array<{
      previousStatus: AttendanceStatus;
      newStatus: AttendanceStatus;
      actorId: string;
      reason: string;
      createdAt: string;
    }>;
  }>;
};

const statusOptions: Array<{
  value: AttendanceStatus;
  code: string;
  idleClass: string;
  selectedClass: string;
}> = [
  {
    value: "PRESENT",
    code: "P",
    idleClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    selectedClass:
      "border-emerald-700 bg-emerald-600 text-white ring-2 ring-emerald-200",
  },
  {
    value: "ABSENT",
    code: "A",
    idleClass: "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100",
    selectedClass:
      "border-rose-700 bg-rose-600 text-white ring-2 ring-rose-200",
  },
  {
    value: "LATE",
    code: "L",
    idleClass: "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100",
    selectedClass:
      "border-amber-600 bg-amber-500 text-white ring-2 ring-amber-200",
  },
  {
    value: "EXCUSED",
    code: "E",
    idleClass: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
    selectedClass: "border-sky-700 bg-sky-600 text-white ring-2 ring-sky-200",
  },
];
const localDate = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
};

export function AttendancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(localDate);
  const [sectionId, setSectionId] = useState("");
  const [statusesByEnrollment, setStatusesByEnrollment] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [correctionReasons, setCorrectionReasons] = useState<
    Record<string, string>
  >({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const officeCanCorrect = Boolean(
    user?.roles.some((role) => role === "OWNER" || role === "PRINCIPAL"),
  );
  const isTeacher = Boolean(user?.roles.includes("TEACHER"));
  const canCorrectAttendance = isTeacher || officeCanCorrect;

  const sections = useQuery({
    queryKey: ["attendance-sections", date],
    queryFn: () =>
      fetchApi<Section[]>(`/api/v1/attendance/my-sections?date=${date}`),
  });
  const effectiveSectionId = sections.data?.some(
    (item) => item.id === sectionId,
  )
    ? sectionId
    : (sections.data?.[0]?.id ?? "");
  const attendance = useQuery({
    queryKey: ["daily-attendance", effectiveSectionId, date],
    enabled: Boolean(effectiveSectionId),
    queryFn: () =>
      fetchApi<AttendanceRoster>(
        `/api/v1/attendance/sections/${effectiveSectionId}/daily?date=${date}`,
      ),
  });
  const roster = attendance.data?.records ?? [];
  const isRecorded =
    roster.length > 0 && roster.every((row) => row.status !== null);
  const initialCounts = useMemo(() => {
    const result = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    for (const row of roster) {
      const status = statusesByEnrollment[row.enrollmentId] ?? row.status;
      if (status) result[status] += 1;
    }
    return result;
  }, [roster, statusesByEnrollment]);

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/api/v1/attendance/sections/${effectiveSectionId}/daily`, {
        method: "POST",
        body: JSON.stringify({
          date,
          requestId: crypto.randomUUID(),
          expectedVersion: attendance.data?.session?.version ?? 0,
          records: roster.map((row) => ({
            enrollmentId: row.enrollmentId,
            status:
              statusesByEnrollment[row.enrollmentId] ?? row.status ?? "PRESENT",
          })),
        }),
      }),
    onSuccess: async () => {
      setError("");
      setMessage(t("attendanceSaved"));
      setStatusesByEnrollment({});
      await queryClient.invalidateQueries({
        queryKey: ["daily-attendance", effectiveSectionId, date],
      });
    },
    onError: (reason) => {
      setMessage("");
      setError(
        reason instanceof Error ? reason.message : t("attendanceSaveFailed"),
      );
    },
  });
  const correct = useMutation({
    mutationFn: ({
      recordId,
      status,
    }: {
      recordId: string;
      status: AttendanceStatus;
    }) =>
      fetchApi(`/api/v1/attendance/records/${recordId}/correction`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          reason: correctionReasons[recordId] ?? "",
        }),
      }),
    onSuccess: async () => {
      setError("");
      setMessage(t("attendanceCorrectionSaved"));
      setCorrectionReasons({});
      await queryClient.invalidateQueries({
        queryKey: ["daily-attendance", effectiveSectionId, date],
      });
    },
    onError: (reason) => {
      setMessage("");
      setError(
        reason instanceof Error ? reason.message : t("attendanceSaveFailed"),
      );
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-indigo-700">
          {t("navAttendance")}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          {t("dailyAttendance")}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {t(
            officeCanCorrect
              ? "attendanceAdminDescription"
              : "attendanceDescription",
          )}
        </p>
      </header>

      {officeCanCorrect && <AttendanceOverviewWidget />}

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-6">
        <label className="grid gap-2 text-sm font-medium text-slate-700">
          {t("attendanceDate")}
          <input
            type="date"
            value={date}
            max={localDate()}
            onChange={(event) => {
              const selectedDate = event.target.value;
              if (selectedDate > localDate()) {
                setError(t("futureAttendanceDate"));
                setMessage("");
                return;
              }
              setError("");
              setDate(event.target.value);
              setStatusesByEnrollment({});
              setMessage("");
            }}
            className="min-h-11 rounded-lg border border-slate-300 px-3"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-slate-700">
          {t("section")}
          <select
            value={effectiveSectionId}
            onChange={(event) => {
              setSectionId(event.target.value);
              setStatusesByEnrollment({});
              setMessage("");
              setError("");
            }}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
          >
            {!sections.data?.length && (
              <option value="">{t("noAttendanceSections")}</option>
            )}
            {sections.data?.map((section) => (
              <option key={section.id} value={section.id}>
                {section.classLevel.name} · {section.name} ({section.code})
              </option>
            ))}
          </select>
        </label>
      </section>

      {sections.isLoading && (
        <p role="status" className="text-sm text-slate-500">
          {t("loading")}
        </p>
      )}
      {sections.isError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {t("attendanceLoadFailed")}
        </p>
      )}
      {effectiveSectionId && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:p-5">
            <div>
              <h2 className="font-semibold text-slate-900">
                {attendance.data?.section.className} ·{" "}
                {attendance.data?.section.name}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {t("attendanceCount", { count: roster.length })}
              </p>
            </div>
            {!isRecorded && roster.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusesByEnrollment(
                    Object.fromEntries(
                      roster.map(
                        (row) => [row.enrollmentId, "PRESENT"] as const,
                      ),
                    ),
                  )
                }
                className="min-h-10 rounded-lg border border-indigo-200 px-3 text-sm font-medium text-indigo-700"
              >
                {t("markAllPresent")}
              </button>
            )}
          </div>
          {attendance.isLoading ? (
            <p className="p-5 text-sm text-slate-500">{t("loading")}</p>
          ) : roster.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              {t("attendanceNoStudents")}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_auto] gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid-cols-[1fr_11rem_12rem]">
                <span>{t("attendanceStudent")}</span>
                <span>{t("attendanceStatus")}</span>
                <span className="hidden sm:block">
                  {t("attendanceCorrection")}
                </span>
              </div>
              {roster.map((row) => {
                const selectedStatus =
                  statusesByEnrollment[row.enrollmentId] ?? row.status;
                return (
                  <div
                    key={row.enrollmentId}
                    className="grid gap-3 border-b border-slate-100 px-4 py-4 last:border-0 sm:grid-cols-[1fr_11rem_12rem] sm:items-center"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {row.firstName} {row.lastName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.studentNumber}
                      </p>
                      {row.corrections.length > 0 && (
                        <details className="mt-2 text-xs text-slate-600">
                          <summary className="cursor-pointer font-medium text-indigo-700">
                            {t("correctionHistory", {
                              count: row.corrections.length,
                            })}
                          </summary>
                          <ul className="mt-2 space-y-1">
                            {row.corrections.map((item, index) => (
                              <li key={`${item.createdAt}-${index}`}>
                                {t(`attendance_${item.previousStatus}`)} →{" "}
                                {t(`attendance_${item.newStatus}`)} ·{" "}
                                {item.reason} ·{" "}
                                {new Date(item.createdAt).toLocaleString()}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                    <div
                      role="group"
                      aria-label={`${t("attendanceStatus")} ${row.firstName} ${row.lastName}`}
                      className="grid grid-cols-4 gap-1.5"
                    >
                      {statusOptions.map((option) => {
                        const isSelected = selectedStatus === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-label={`${t(`attendance_${option.value}`)} — ${row.firstName} ${row.lastName}`}
                            aria-pressed={isSelected}
                            title={t(`attendance_${option.value}`)}
                            disabled={
                              isRecorded ? !canCorrectAttendance : !isTeacher
                            }
                            onClick={() =>
                              setStatusesByEnrollment((current) => ({
                                ...current,
                                [row.enrollmentId]: option.value,
                              }))
                            }
                            className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-lg border px-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                              isSelected
                                ? option.selectedClass
                                : option.idleClass
                            }`}
                          >
                            <span className="text-base font-bold leading-4">
                              {option.code}
                            </span>
                            <span className="mt-0.5 text-[9px] font-medium leading-3">
                              {t(`attendance_${option.value}`)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {isRecorded && row.attendanceRecordId && (
                      <div className="grid gap-2 sm:grid-cols-1">
                        <label
                          className="sr-only"
                          htmlFor={`reason-${row.attendanceRecordId}`}
                        >
                          {t("correctionReason")}
                        </label>
                        <input
                          id={`reason-${row.attendanceRecordId}`}
                          value={
                            correctionReasons[row.attendanceRecordId] ?? ""
                          }
                          onChange={(event) =>
                            setCorrectionReasons((current) => ({
                              ...current,
                              [row.attendanceRecordId!]: event.target.value,
                            }))
                          }
                          placeholder={t("correctionReason")}
                          maxLength={500}
                          className="min-h-10 rounded-lg border border-slate-300 px-2 text-sm"
                        />
                        <button
                          type="button"
                          disabled={
                            selectedStatus === row.status ||
                            selectedStatus === null ||
                            (!user?.roles.includes("TEACHER") &&
                              !officeCanCorrect) ||
                            (correctionReasons[row.attendanceRecordId]?.trim()
                              .length ?? 0) < 8 ||
                            correct.isPending
                          }
                          onClick={() =>
                            selectedStatus &&
                            correct.mutate({
                              recordId: row.attendanceRecordId!,
                              status: selectedStatus,
                            })
                          }
                          className="min-h-9 rounded-lg border border-indigo-200 px-2 text-xs font-semibold text-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t("saveCorrection")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {!isRecorded && isTeacher && (
                <div className="flex flex-col justify-between gap-4 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:p-5">
                  <p className="text-sm text-slate-600">
                    {t("attendanceCounts", {
                      present: initialCounts.PRESENT,
                      absent: initialCounts.ABSENT,
                      late: initialCounts.LATE,
                      excused: initialCounts.EXCUSED,
                    })}
                  </p>
                  <button
                    type="button"
                    disabled={
                      save.isPending ||
                      attendance.isLoading ||
                      roster.some(
                        (row) =>
                          !(
                            statusesByEnrollment[row.enrollmentId] ?? row.status
                          ),
                      )
                    }
                    onClick={() => {
                      setMessage("");
                      setError("");
                      save.mutate();
                    }}
                    className="min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {save.isPending ? t("saving") : t("saveAttendance")}
                  </button>
                </div>
              )}
              {!isRecorded && !isTeacher && (
                <p className="border-t border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  {t("onlyClassTeacherMarks")}
                </p>
              )}
            </>
          )}
        </section>
      )}
      {message && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {attendance.isError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {t("attendanceLoadFailed")}
        </p>
      )}
    </div>
  );
}
