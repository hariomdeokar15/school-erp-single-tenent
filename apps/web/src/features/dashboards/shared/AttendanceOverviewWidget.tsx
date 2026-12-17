import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { fetchApi } from "../../../lib/api-client";

type AttendanceOverview = {
  date: string;
  totals: {
    students: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    unmarked: number;
  };
  sections: Array<{
    sectionId: string;
    sectionCode: string;
    sectionName: string;
    className: string;
    studentCount: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    unmarked: number;
  }>;
  items: Array<{
    enrollmentId: string;
    studentNumber: string;
    firstName: string;
    lastName: string;
    sectionId: string;
    sectionCode: string;
    sectionName: string;
    className: string;
    status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" | null;
  }>;
  page: number;
  pageSize: number;
  total: number;
};

function schoolToday() {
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
}

export function AttendanceOverviewWidget() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [sectionId, setSectionId] = useState("");
  const date = schoolToday();
  const attendance = useQuery({
    queryKey: ["dashboard-attendance-overview", date, sectionId, page],
    queryFn: () => {
      const query = new URLSearchParams({
        date,
        page: String(page),
        pageSize: "50",
      });
      if (sectionId) query.set("sectionId", sectionId);
      return fetchApi<AttendanceOverview>(
        `/api/v1/attendance/overview?${query.toString()}`,
      );
    },
  });

  return (
    <section className="space-y-4" aria-labelledby="dashboard-attendance-title">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2
            id="dashboard-attendance-title"
            className="text-lg font-semibold text-slate-900"
          >
            {t("attendanceOverview")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t("todayAttendanceDetails", {
              date: new Date(`${date}T00:00:00+05:30`).toLocaleDateString(),
            })}
          </p>
        </div>
        <Link
          to="/attendance"
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
        >
          {t("openAttendance")}
        </Link>
      </div>

      {attendance.isLoading && (
        <p
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500"
        >
          {t("loading")}
        </p>
      )}
      {attendance.isError && (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          {attendance.error instanceof Error
            ? attendance.error.message
            : t("attendanceLoadFailed")}
        </p>
      )}
      {attendance.data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {[
              [
                "attendanceTotalStudents",
                attendance.data.totals.students,
                "bg-slate-100 text-slate-800",
              ],
              [
                "attendance_PRESENT",
                attendance.data.totals.present,
                "bg-emerald-50 text-emerald-800",
              ],
              [
                "attendance_ABSENT",
                attendance.data.totals.absent,
                "bg-rose-50 text-rose-800",
              ],
              [
                "attendance_LATE",
                attendance.data.totals.late,
                "bg-amber-50 text-amber-900",
              ],
              [
                "attendance_EXCUSED",
                attendance.data.totals.excused,
                "bg-sky-50 text-sky-800",
              ],
              [
                "attendanceUnmarked",
                attendance.data.totals.unmarked,
                "bg-orange-50 text-orange-800",
              ],
            ].map(([label, value, color]) => (
              <div
                key={String(label)}
                className={`rounded-xl border border-white p-4 ${color}`}
              >
                <p className="text-xs font-medium opacity-80">
                  {t(String(label))}
                </p>
                <p className="mt-2 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>

          {attendance.data.sections.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                <caption className="px-4 py-3 text-left font-semibold text-slate-800">
                  {t("attendanceBySection")}
                </caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t("classSection")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("attendanceTotalStudents")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("attendance_PRESENT")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("attendance_ABSENT")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("attendance_LATE")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("attendanceUnmarked")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.data.sections.map((section) => (
                    <tr key={section.sectionId}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSectionId(section.sectionId);
                            setPage(1);
                          }}
                          className="text-left font-medium text-indigo-700 hover:underline"
                        >
                          {section.className} · {section.sectionName}
                        </button>
                        <span className="ml-2 text-xs text-slate-400">
                          {section.sectionCode}
                        </span>
                      </td>
                      <td className="px-4 py-3">{section.studentCount}</td>
                      <td className="px-4 py-3">{section.present}</td>
                      <td className="px-4 py-3">{section.absent}</td>
                      <td className="px-4 py-3">{section.late}</td>
                      <td className="px-4 py-3">{section.unmarked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-semibold text-slate-900">
                  {t("allStudentAttendance")}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {t("attendancePageDetails", {
                    page,
                    pageSize: attendance.data.pageSize,
                    total: attendance.data.total,
                  })}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <span>{t("filterSection")}</span>
                <select
                  value={sectionId}
                  onChange={(event) => {
                    setSectionId(event.target.value);
                    setPage(1);
                  }}
                  className="min-h-10 rounded-lg border border-slate-300 bg-white px-3"
                >
                  <option value="">{t("allSections")}</option>
                  {attendance.data.sections.map((section) => (
                    <option key={section.sectionId} value={section.sectionId}>
                      {section.className} · {section.sectionName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {attendance.data.items.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                {t("noAttendanceDetails")}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        {t("attendanceStudent")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("studentNumber")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("classSection")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("attendanceStatus")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendance.data.items.map((student) => (
                      <tr key={student.enrollmentId}>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {student.firstName} {student.lastName}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {student.studentNumber}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {student.className} · {student.sectionName}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${student.status === "PRESENT" ? "bg-emerald-50 text-emerald-800" : student.status === "ABSENT" ? "bg-rose-50 text-rose-800" : student.status === "LATE" ? "bg-amber-50 text-amber-900" : student.status === "EXCUSED" ? "bg-sky-50 text-sky-800" : "bg-slate-100 text-slate-600"}`}
                          >
                            {student.status
                              ? t(`attendance_${student.status}`)
                              : t("attendanceUnmarked")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
              <button
                type="button"
                disabled={page <= 1 || attendance.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="min-h-9 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 disabled:opacity-40"
              >
                {t("previousPage")}
              </button>
              <span className="text-xs text-slate-500">
                {t("attendancePageDetails", {
                  page,
                  pageSize: attendance.data.pageSize,
                  total: attendance.data.total,
                })}
              </span>
              <button
                type="button"
                disabled={
                  page * attendance.data.pageSize >= attendance.data.total ||
                  attendance.isFetching
                }
                onClick={() => setPage((current) => current + 1)}
                className="min-h-9 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 disabled:opacity-40"
              >
                {t("nextPage")}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
