import { useEffect, useState, type FormEvent } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { Plus, RotateCw, X } from "lucide-react";
import { fetchApi } from "../../lib/api-client";
import { useToast } from "./ToastProvider";

type ApiRecord = Record<string, unknown> & { id?: string };
type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalCapacity?: number;
};
type CollectionData = {
  items: ApiRecord[];
  page: number;
  pageSize: number;
  total: number;
  totalCapacity?: number;
};
type FieldDefinition = {
  name: string;
  label: string;
  type?: "text" | "date" | "number" | "email" | "tel" | "checkbox" | "select";
  required?: boolean;
  optional?: boolean;
  defaultChecked?: boolean;
  defaultValue?: string;
  minDate?: string;
  maxDate?: string;
  dateRange?: {
    dependsOnField: string;
    optionPath: string;
    startDatePath: string[];
    endDatePath: string[];
  };
  optionPath?: string;
  optionLabelFields?: string[];
};

type ApiCollectionProps = {
  title: string;
  description: string;
  path: string;
  queryPath?: string;
  queryKey: string;
  fields?: FieldDefinition[];
  displayFields: string[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  presentation?: "cards" | "table";
  actions?: (record: ApiRecord, refresh: () => void) => ReactNode;
  headerAction?: ReactNode;
  children?: ReactNode;
  serverSortOptions?: {
    value: string;
    label: string;
    sortBy: string;
    sortDirection: "ASC" | "DESC";
  }[];
  showTotalCapacity?: boolean;
};

function withPagination(path: string, page: number, pageSize = 25): string {
  const [resource, search = ""] = path.split("?", 2);
  const params = new URLSearchParams(search);
  params.set("page", String(page));
  if (!params.has("pageSize")) params.set("pageSize", String(pageSize));
  return `${resource}?${params.toString()}`;
}

function getDisplayValue(record: ApiRecord, field: string): string {
  const related = (...parts: string[]) =>
    parts.reduce<unknown>(
      (value, part) =>
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)[part]
          : undefined,
      record,
    );
  const aliases: Record<string, unknown> = {
    academicYearScope: Array.isArray(record.academicYearScope)
      ? record.academicYearScope.join(", ")
      : undefined,
    termScope: Array.isArray(record.termScope)
      ? record.termScope.join(", ")
      : undefined,
    academicYearId:
      related("academicYear", "name") ?? related("academicYear", "code"),
    classLevelId: related("classLevel", "name"),
    subjectId: related("subject", "name"),
    classSubjectId: related("classSubject", "subject", "name"),
    sectionId: related("section", "name"),
    sectionSubjectId: related(
      "sectionSubject",
      "classSubject",
      "subject",
      "name",
    ),
    teacherUserId:
      related("teacher", "displayName") ?? related("teacher", "email"),
  };
  const value = aliases[field] ?? record[field];
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return "";
  return String(value);
}

export function ApiCollection({
  title,
  description,
  path,
  queryPath,
  queryKey,
  fields = [],
  displayFields,
  canCreate = false,
  canEdit = false,
  canDelete = false,
  presentation = "cards",
  actions,
  headerAction,
  children,
  serverSortOptions = [],
  showTotalCapacity = false,
}: ApiCollectionProps) {
  const { t } = useTranslation();
  const notify = useToast();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ApiRecord | null>(null);
  const [page, setPage] = useState(1);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ApiRecord | null>(null);
  const [selectedFormValues, setSelectedFormValues] = useState<
    Record<string, string>
  >({});
  const [sortValue, setSortValue] = useState("");
  const listPath = (() => {
    const [resource, search = ""] = (queryPath ?? path).split("?", 2);
    const params = new URLSearchParams(search);
    const selectedSort = serverSortOptions.find(
      (option) => option.value === sortValue,
    );
    if (selectedSort) {
      params.set("sortBy", selectedSort.sortBy);
      params.set("sortDirection", selectedSort.sortDirection);
    } else {
      params.delete("sortBy");
      params.delete("sortDirection");
    }
    const query = params.toString();
    return query ? `${resource}?${query}` : resource;
  })();
  const optionPaths = [
    ...new Set(
      fields
        .map((field) => field.optionPath)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const optionQueries = useQueries({
    queries: optionPaths.map((optionPath) => ({
      queryKey: ["academic-field-options", optionPath],
      queryFn: () =>
        fetchApi<PageResult<ApiRecord> | ApiRecord[]>(
          withPagination(optionPath, 1, 100),
        ),
      staleTime: 60_000,
    })),
  });
  const optionsByPath = new Map(
    optionPaths.map((optionPath, index) => {
      const data = optionQueries[index]?.data;
      return [optionPath, Array.isArray(data) ? data : (data?.items ?? [])];
    }),
  );
  useEffect(() => setPage(1), [listPath]);
  const collectionQuery = useQuery({
    queryKey: [queryKey, listPath, page],
    queryFn: async () => {
      const response = await fetchApi<PageResult<ApiRecord> | ApiRecord[]>(
        withPagination(listPath, page),
      );
      if (Array.isArray(response)) {
        const pageSize = 25;
        return {
          items: response.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          total: response.length,
        } satisfies CollectionData;
      }
      return response;
    },
  });
  const saveMutation = useMutation({
    mutationFn: ({
      payload,
      recordId,
    }: {
      payload: Record<string, unknown>;
      recordId?: string;
    }) =>
      fetchApi(recordId ? `${path}/${encodeURIComponent(recordId)}` : path, {
        method: recordId ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setShowForm(false);
      setEditingRecord(null);
      setFormError("");
      await queryClient.invalidateQueries({ queryKey: [queryKey] });
      notify(t("successSaved"));
    },
    onError: () => {
      setFormError(t("requestFailed"));
      notify(t("requestFailed"), "error");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (recordId: string) =>
      fetchApi(`${path}/${encodeURIComponent(recordId)}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: [queryKey] });
      notify(t("successSaved"));
    },
    onError: () =>
      notify(
        t("deleteFailed", { defaultValue: "Could not delete this record." }),
        "error",
      ),
  });
  const deleteErrorMessage =
    deleteMutation.error instanceof Error
      ? deleteMutation.error.message
      : t("deleteFailed", { defaultValue: "Could not delete this record." });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const value = form.get(field.name);
      if (field.type === "checkbox") {
        payload[field.name] = value === "on";
      } else if (typeof value === "string" && value.length > 0) {
        payload[field.name] = field.type === "number" ? Number(value) : value;
      } else if (field.required) {
        setFormError(t("requiredField"));
        return;
      }
    }
    saveMutation.mutate({ payload, recordId: editingRecord?.id });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <div className="flex gap-2">
          {headerAction}
          {serverSortOptions.length > 0 && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              {t("sortBy", { defaultValue: "Sort by" })}
              <select
                value={sortValue}
                onChange={(event) => setSortValue(event.target.value)}
                className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
              >
                <option value="">
                  {t("defaultOrder", { defaultValue: "Default" })}
                </option>
                {serverSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => void collectionQuery.refetch()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <RotateCw aria-hidden="true" className="h-4 w-4" />
            {t("refresh")}
          </button>
          {canCreate && fields.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setShowForm((open) => !open);
                setFormError("");
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
              {showForm ? (
                <X aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Plus aria-hidden="true" className="h-4 w-4" />
              )}
              {showForm ? t("cancel") : t("create")}
            </button>
          )}
        </div>
      </div>

      {deleteMutation.isError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {deleteErrorMessage}
        </p>
      )}
      {children}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !deleteMutation.isPending
            )
              setDeleteTarget(null);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-description"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <X aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2
                  id="delete-dialog-title"
                  className="text-lg font-semibold text-slate-900"
                >
                  {t("confirmDeleteTitle", {
                    defaultValue: "Delete this record?",
                  })}
                </h2>
                <p
                  id="delete-dialog-description"
                  className="mt-2 text-sm leading-6 text-slate-600"
                >
                  {t("confirmDeleteRecord", {
                    defaultValue:
                      "This action cannot be undone. Any records that depend on this item must be removed first.",
                  })}
                </p>
              </div>
            </div>
            {deleteMutation.isError && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {deleteErrorMessage}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  setDeleteTarget(null);
                  deleteMutation.reset();
                }}
                className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {t("cancel", { defaultValue: "Cancel" })}
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (deleteTarget.id) deleteMutation.mutate(deleteTarget.id);
                }}
                className="min-h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleteMutation.isPending
                  ? t("deleting", { defaultValue: "Deleting…" })
                  : t("delete", { defaultValue: "Delete" })}
              </button>
            </div>
          </section>
        </div>
      )}

      {showForm && (
        <form
          key={editingRecord?.id ?? "new-record"}
          onSubmit={submit}
          className="grid gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {fields.map((field) => {
            const dependencyValue = field.dateRange
              ? (selectedFormValues[field.dateRange.dependsOnField] ??
                String(
                  editingRecord?.[field.dateRange.dependsOnField] ??
                    fields.find(
                      (candidate) =>
                        candidate.name === field.dateRange?.dependsOnField,
                    )?.defaultValue ??
                    "",
                ))
              : "";
            const rangeOption = field.dateRange
              ? (optionsByPath.get(field.dateRange.optionPath) ?? []).find(
                  (option) =>
                    String(option.id ?? option.value ?? "") === dependencyValue,
                )
              : undefined;
            const readDatePath = (path?: string[]) =>
              path?.reduce<unknown>(
                (value, part) =>
                  typeof value === "object" && value !== null
                    ? (value as Record<string, unknown>)[part]
                    : undefined,
                rangeOption,
              );
            const minDate =
              field.minDate ??
              String(readDatePath(field.dateRange?.startDatePath) ?? "");
            const maxDate =
              field.maxDate ??
              String(readDatePath(field.dateRange?.endDatePath) ?? "");
            return (
              <label
                key={field.name}
                className={`block text-sm font-medium text-slate-700 ${field.type === "checkbox" ? "flex items-center gap-3" : ""}`}
              >
                {field.type === "checkbox" ? (
                  <>
                    <input
                      type="checkbox"
                      name={field.name}
                      defaultChecked={
                        editingRecord
                          ? Boolean(editingRecord[field.name])
                          : field.defaultChecked
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    {t(field.label)}
                  </>
                ) : field.type === "select" ? (
                  <>
                    {t(field.label)}
                    <select
                      name={field.name}
                      required={field.required}
                      onChange={(event) =>
                        setSelectedFormValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      defaultValue={
                        editingRecord
                          ? String(editingRecord[field.name] ?? "")
                          : (field.defaultValue ?? "")
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="">{t("selectOption")}</option>
                      {(optionsByPath.get(field.optionPath ?? "") ?? []).map(
                        (option) => {
                          const value = String(option.id ?? option.value ?? "");
                          const label =
                            (
                              field.optionLabelFields ?? [
                                "name",
                                "code",
                                "email",
                              ]
                            )
                              .map((key) =>
                                key
                                  .split(".")
                                  .reduce<unknown>((current, part) => {
                                    if (
                                      typeof current !== "object" ||
                                      current === null
                                    )
                                      return undefined;
                                    return (current as Record<string, unknown>)[
                                      part
                                    ];
                                  }, option),
                              )
                              .filter(
                                (part): part is string =>
                                  typeof part === "string" &&
                                  Boolean(part.trim()),
                              )
                              .join(" · ") || String(option.label ?? value);
                          return (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          );
                        },
                      )}
                    </select>
                  </>
                ) : (
                  <>
                    {t(field.label)}
                    <input
                      type={field.type ?? "text"}
                      name={field.name}
                      required={field.required}
                      defaultValue={
                        editingRecord
                          ? String(editingRecord[field.name] ?? "")
                          : field.defaultValue
                      }
                      min={
                        field.type === "date" ? minDate || undefined : undefined
                      }
                      max={
                        field.type === "date" ? maxDate || undefined : undefined
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </>
                )}
              </label>
            );
          })}
          {formError && (
            <p
              role="alert"
              className="text-sm text-red-700 sm:col-span-2 lg:col-span-3"
            >
              {formError}
            </p>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
              {saveMutation.isPending ? t("saving") : t("save")}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {collectionQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500" role="status">
            {t("loading")}
          </div>
        ) : collectionQuery.isError ? (
          <div className="flex flex-col items-center gap-3 p-8 text-center">
            <p role="alert" className="text-sm text-red-700">
              {t("requestFailed")}
            </p>
            <button
              type="button"
              onClick={() => void collectionQuery.refetch()}
              className="min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t("retry")}
            </button>
          </div>
        ) : collectionQuery.data?.items.length ? (
          <>
            {presentation === "table" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      {displayFields.map((field) => {
                        const headerKey: Record<string, string> = {
                          academicYearId: "academicYear",
                          classLevelId: "classLevel",
                          subjectId: "subject",
                          classSubjectId: "subject",
                          sectionSubjectId: "subject",
                          sectionId: "section",
                          teacherUserId: "teacher",
                        };
                        const key = headerKey[field] ?? field;
                        const fallback =
                          field === "academicYearScope"
                            ? "Academic years (sections)"
                            : field === "termScope"
                              ? "Terms in those years"
                              : key.replace(/([A-Z])/g, " $1");
                        return (
                          <th
                            key={field}
                            scope="col"
                            className="px-4 py-3 font-semibold"
                          >
                            {t(key, { defaultValue: fallback })}
                          </th>
                        );
                      })}
                      <th
                        scope="col"
                        className="px-4 py-3 text-right font-semibold"
                      >
                        {t("actions", { defaultValue: "Actions" })}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {collectionQuery.data.items.map((record, index) => (
                      <tr
                        key={record.id ?? `${queryKey}-${index}`}
                        className="hover:bg-slate-50/70"
                      >
                        {displayFields.map((field) => (
                          <td key={field} className="px-4 py-3 text-slate-700">
                            {getDisplayValue(record, field)}
                          </td>
                        ))}
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            {canEdit && record.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRecord(record);
                                  setShowForm(true);
                                  setFormError("");
                                }}
                                className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-white"
                              >
                                {t("edit")}
                              </button>
                            )}
                            {canDelete && record.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTarget(record);
                                  deleteMutation.reset();
                                }}
                                className="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                {t("delete", { defaultValue: "Delete" })}
                              </button>
                            )}
                            {actions?.(
                              record,
                              () =>
                                void queryClient.invalidateQueries({
                                  queryKey: [queryKey],
                                }),
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {showTotalCapacity && (
                    <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                      <tr>
                        <th
                          colSpan={displayFields.length}
                          className="px-4 py-3 text-right font-semibold text-slate-700"
                        >
                          {t("totalCapacity", {
                            defaultValue: "Total capacity",
                          })}
                        </th>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {collectionQuery.data.totalCapacity ?? "—"}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {collectionQuery.data.items.map((record, index) => (
                  <article
                    key={record.id ?? `${queryKey}-${index}`}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {displayFields
                          .map((field) => getDisplayValue(record, field))
                          .filter((value) => value !== "—")
                          .join(" · ") ||
                          record.id ||
                          t("noRecords")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canEdit && record.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(record);
                            setShowForm(true);
                            setFormError("");
                          }}
                          className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {t("edit")}
                        </button>
                      )}
                      {canDelete && record.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(record);
                            deleteMutation.reset();
                          }}
                          className="min-h-10 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          {t("delete", { defaultValue: "Delete" })}
                        </button>
                      )}
                      {actions?.(
                        record,
                        () =>
                          void queryClient.invalidateQueries({
                            queryKey: [queryKey],
                          }),
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {collectionQuery.data.total > collectionQuery.data.pageSize && (
              <nav
                className="flex flex-col justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-5"
                aria-label={t("pagination")}
              >
                <span>
                  {collectionQuery.data.total} {t("records")}
                </span>
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span>
                    {t("pageOf", {
                      page: collectionQuery.data.page,
                      pages: Math.ceil(
                        collectionQuery.data.total /
                          collectionQuery.data.pageSize,
                      ),
                    })}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() =>
                        setPage((current) => Math.max(1, current - 1))
                      }
                      className="min-h-9 rounded-lg border border-slate-200 px-3 disabled:opacity-40"
                    >
                      {t("previous")}
                    </button>
                    <button
                      type="button"
                      disabled={
                        page * collectionQuery.data.pageSize >=
                        collectionQuery.data.total
                      }
                      onClick={() => setPage((current) => current + 1)}
                      className="min-h-9 rounded-lg border border-slate-200 px-3 disabled:opacity-40"
                    >
                      {t("next")}
                    </button>
                  </div>
                </div>
              </nav>
            )}
          </>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            {t("noRecords")}
          </div>
        )}
      </div>
    </section>
  );
}
