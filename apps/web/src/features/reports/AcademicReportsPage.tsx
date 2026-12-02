import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { fetchApi } from "../../lib/api-client";

type AcademicYear = {
  id: string;
  name: string;
  status: string;
  startsOn: string;
  endsOn: string;
};
type PageResult<T> = { items: T[] };
type EnrollmentCounts = {
  totalCount: number;
  enrolledCount: number;
  completedCount: number;
  withdrawnCount: number;
  transferredCount: number;
  archivedCount: number;
};
type EnrollmentSummary = {
  academicYear: Pick<AcademicYear, "id" | "name" | "startsOn" | "endsOn">;
  totals: EnrollmentCounts;
  sections: Array<
    EnrollmentCounts & { className: string | null; sectionName: string | null }
  >;
};

const countColumns: Array<{ key: keyof EnrollmentCounts; label: string }> = [
  { key: "totalCount", label: "reportTotalStudents" },
  { key: "enrolledCount", label: "enrolled" },
  { key: "completedCount", label: "completed" },
  { key: "withdrawnCount", label: "withdrawn" },
  { key: "transferredCount", label: "transferred" },
  { key: "archivedCount", label: "archived" },
];

export function AcademicReportsPage() {
  const { t } = useTranslation();
  const [academicYearId, setAcademicYearId] = useState("");
  const years = useQuery({
    queryKey: ["academic-years", "report"],
    queryFn: () =>
      fetchApi<PageResult<AcademicYear>>(
        "/api/v1/academic/years?page=1&pageSize=100",
      ),
  });
  useEffect(() => {
    if (!academicYearId && years.data?.items.length) {
      setAcademicYearId(
        years.data.items.find((year) => year.status === "ACTIVE")?.id ??
          years.data.items[0].id,
      );
    }
  }, [academicYearId, years.data]);

  const summary = useQuery({
    queryKey: ["academic-enrollment-summary", academicYearId],
    queryFn: () =>
      fetchApi<EnrollmentSummary>(
        `/api/v1/academic/reports/enrollment-summary?academicYearId=${encodeURIComponent(academicYearId)}`,
      ),
    enabled: Boolean(academicYearId),
  });

  function downloadCsv() {
    if (!summary.data) return;
    const rows = [
      [
        t("classLevel"),
        t("section"),
        ...countColumns.map((column) => t(column.label)),
      ],
      ...summary.data.sections.map((section) => [
        section.className ?? t("notPlaced"),
        section.sectionName ?? t("notPlaced"),
        ...countColumns.map((column) => String(section[column.key])),
      ]),
      [
        t("reportTotals"),
        "",
        ...countColumns.map((column) =>
          String(summary.data!.totals[column.key]),
        ),
      ],
    ];
    const csv = rows
      .map((row) =>
        row
          .map((value) => {
            let firstVisibleIndex = 0;
            while (
              firstVisibleIndex < value.length &&
              value.charCodeAt(firstVisibleIndex) <= 0x20
            ) {
              firstVisibleIndex += 1;
            }
            const firstVisibleCharacter = value[firstVisibleIndex];
            const safeValue =
              firstVisibleCharacter !== undefined &&
              ["=", "+", "-", "@"].includes(firstVisibleCharacter)
                ? `'${value}`
                : value;
            return `"${safeValue.replace(/"/g, '""')}"`;
          })
          .join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `enrollment-summary-${summary.data.academicYear.name.replace(/[^a-z0-9_-]+/gi, "-")}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-indigo-700">
            {t("navReports")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {t("enrollmentSummaryReport")}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {t("enrollmentSummaryDescription")}
          </p>
        </div>
        <button
          type="button"
          disabled={!summary.data}
          onClick={downloadCsv}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-50"
        >
          <Download aria-hidden="true" className="h-4 w-4" />
          {t("downloadReport")}
        </button>
      </header>

      <label className="block max-w-xl text-sm font-medium text-slate-700">
        {t("academicYear")}
        <select
          value={academicYearId}
          onChange={(event) => setAcademicYearId(event.target.value)}
          disabled={years.isLoading || years.isError}
          className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
        >
          <option value="">{t("selectAcademicYear")}</option>
          {(years.data?.items ?? []).map((year) => (
            <option key={year.id} value={year.id}>
              {year.name}
            </option>
          ))}
        </select>
      </label>

      {years.isError && (
        <ReportError
          message={t("requestFailed")}
          onRetry={() => void years.refetch()}
        />
      )}
      {years.isSuccess && years.data.items.length === 0 && (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          {t("noAcademicYears")}
        </p>
      )}
      {summary.isLoading && (
        <p
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500"
        >
          {t("loading")}
        </p>
      )}
      {summary.isError && (
        <ReportError
          message={t("requestFailed")}
          onRetry={() => void summary.refetch()}
        />
      )}
      {summary.data && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {countColumns.map((column) => (
              <article
                key={column.key}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-sm text-slate-500">{t(column.label)}</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">
                  {summary.data.totals[column.key]}
                </p>
              </article>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <caption className="p-4 text-left font-semibold text-slate-900">
                {summary.data.academicYear.name} ·{" "}
                {t("enrollmentSummaryReport")}
              </caption>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">{t("classLevel")}</th>
                  <th className="px-4 py-3">{t("section")}</th>
                  {countColumns.map((column) => (
                    <th key={column.key} className="px-4 py-3 text-right">
                      {t(column.label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.data.sections.map((section, index) => (
                  <tr
                    key={`${section.className ?? "none"}-${section.sectionName ?? "none"}-${index}`}
                  >
                    <td className="px-4 py-3">
                      {section.className ?? t("notPlaced")}
                    </td>
                    <td className="px-4 py-3">
                      {section.sectionName ?? t("notPlaced")}
                    </td>
                    {countColumns.map((column) => (
                      <td
                        key={column.key}
                        className="px-4 py-3 text-right tabular-nums"
                      >
                        {section[column.key]}
                      </td>
                    ))}
                  </tr>
                ))}
                {summary.data.sections.length === 0 && (
                  <tr>
                    <td
                      colSpan={countColumns.length + 2}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      {t("noEnrollments")}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <tr>
                  <td className="px-4 py-3" colSpan={2}>
                    {t("reportTotals")}
                  </td>
                  {countColumns.map((column) => (
                    <td
                      key={column.key}
                      className="px-4 py-3 text-right tabular-nums"
                    >
                      {summary.data!.totals[column.key]}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function ReportError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-red-200 bg-white p-5 text-center">
      <p role="alert" className="text-sm text-red-700">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 min-h-10 rounded-lg border border-slate-200 px-4 text-sm"
      >
        {t("retry")}
      </button>
    </div>
  );
}
