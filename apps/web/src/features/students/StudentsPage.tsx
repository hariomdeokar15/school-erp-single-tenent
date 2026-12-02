import { useDeferredValue, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Download,
  FileUp,
  Search,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { Permission } from "@schoolerp/contracts";
import { fetchApi } from "../../lib/api-client";
import { useAuth } from "../auth/AuthContext";
import { StudentField } from "./StudentField";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { useToast } from "../shared/ToastProvider";

type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};
type Student = {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  status: string;
  dateOfBirth?: string | null;
  className?: string | null;
  sectionName?: string | null;
};
type ClassLevelOption = {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
};
type SectionOption = {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
};
type AcademicYearOption = { id: string; status: string };
type CreatedStudent = Student & {
  familyPortal?: { email: string; setupEmailQueued?: boolean };
};
type FamilyPortalAccount = {
  userId: string;
  displayName: string;
  email: string;
};
type FamilyPortalInput =
  | {
      action: "CREATE";
      guardianFirstName: string;
      guardianLastName: string;
      relationship: string;
      email: string;
      phone?: string;
    }
  | { action: "LINK_EXISTING"; relationship: string; userId: string };
type StudentImportResult = {
  total: number;
  created: number;
  failed: number;
  enrolled: number;
  guardiansLinked: number;
  setupEmailsQueued: number;
  results: Array<{
    row: number;
    status: "CREATED" | "FAILED";
    message?: string;
  }>;
};

export function StudentsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const notify = useToast();
  const canWrite =
    user?.permissions.includes(Permission.STUDENT_WRITE) ?? false;
  const role = user?.roles[0];
  const titleKey =
    role === "PARENT"
      ? "navMyChildren"
      : role === "STUDENT"
        ? "navMyRecord"
        : "navStudents";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [classLevelId, setClassLevelId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File>();
  const [guardianDetailsVerified, setGuardianDetailsVerified] = useState(false);
  const [importResult, setImportResult] = useState<StudentImportResult>();
  const [createFamilyPortal, setCreateFamilyPortal] = useState(true);
  const [familyPortalAction, setFamilyPortalAction] = useState<
    "CREATE" | "LINK_EXISTING"
  >("CREATE");
  const [formError, setFormError] = useState("");
  const [statusActionError, setStatusActionError] = useState("");
  const canPromote =
    user?.roles.some((item) =>
      ["OWNER", "PRINCIPAL", "ADMIN"].includes(item),
    ) ?? false;
  const familyPortalAccounts = useQuery({
    queryKey: ["family-portal-accounts"],
    queryFn: () =>
      fetchApi<FamilyPortalAccount[]>(
        "/api/v1/students/family-portal-accounts",
      ),
    enabled:
      showCreate &&
      createFamilyPortal &&
      familyPortalAction === "LINK_EXISTING",
  });

  const classLevels = useQuery({
    queryKey: ["student-filter-class-levels"],
    queryFn: () =>
      fetchApi<PageResult<ClassLevelOption>>(
        "/api/v1/academic/class-levels?page=1&pageSize=100",
      ),
  });
  const academicYears = useQuery({
    queryKey: ["student-filter-academic-years"],
    queryFn: () =>
      fetchApi<PageResult<AcademicYearOption>>(
        "/api/v1/academic/years?page=1&pageSize=100",
      ),
  });
  const activeAcademicYearId =
    academicYears.data?.items.find((year) => year.status === "ACTIVE")?.id ??
    "";
  const sections = useQuery({
    queryKey: ["student-filter-sections", classLevelId, activeAcademicYearId],
    queryFn: () =>
      fetchApi<PageResult<SectionOption>>(
        `/api/v1/academic/sections?classLevelId=${encodeURIComponent(classLevelId)}&academicYearId=${encodeURIComponent(activeAcademicYearId)}&page=1&pageSize=100`,
      ),
    enabled: Boolean(classLevelId && activeAcademicYearId),
  });

  const students = useQuery({
    queryKey: [
      "students",
      deferredSearch,
      page,
      classLevelId,
      sectionId,
      statusFilter,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
      });
      if (deferredSearch) params.set("search", deferredSearch);
      if (classLevelId) params.set("classLevelId", classLevelId);
      if (sectionId) params.set("sectionId", sectionId);
      if (statusFilter) params.set("status", statusFilter);
      return fetchApi<PageResult<Student>>(
        `/api/v1/students?${params.toString()}`,
      );
    },
  });
  const createStudent = useMutation({
    mutationFn: (input: {
      studentNumber: string;
      firstName: string;
      lastName: string;
      dateOfBirth?: string;
      familyPortal?: FamilyPortalInput;
    }) =>
      fetchApi<CreatedStudent>("/api/v1/students", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["students"] });
      setShowCreate(false);
      notify(
        created.familyPortal?.setupEmailQueued
          ? t("familySetupEmailSent")
          : t("successSaved"),
        "success",
      );
      navigate(`/students/${created.id}`);
    },
    onError: () => setFormError(t("requestFailed")),
  });
  const importStudents = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      if (guardianDetailsVerified) {
        form.append("guardianDetailsVerified", "true");
      }
      return fetchApi<StudentImportResult>("/api/v1/students/import", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: async (result) => {
      setImportResult(result);
      await queryClient.invalidateQueries({ queryKey: ["students"] });
      notify(
        t("studentImportFinished", {
          created: result.created,
          failed: result.failed,
        }),
        result.failed ? "info" : "success",
      );
    },
    onError: () => notify(t("studentImportFailed"), "error"),
  });
  const changeStudentStatus = useMutation({
    mutationFn: (input: { id: string; action: "archive" | "reactivate" }) =>
      fetchApi(
        `/api/v1/students/${encodeURIComponent(input.id)}/${input.action}`,
        {
          method: "POST",
        },
      ),
    onSuccess: async () => {
      setStatusActionError("");
      await queryClient.invalidateQueries({ queryKey: ["students"] });
    },
    onError: () => setStatusActionError(t("requestFailed")),
  });

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const data = new FormData(event.currentTarget);
    const dateOfBirth = String(data.get("dateOfBirth") ?? "");
    const relationship = String(data.get("relationship") ?? "").trim();
    const familyPortal: FamilyPortalInput | undefined = createFamilyPortal
      ? familyPortalAction === "CREATE"
        ? {
            action: "CREATE" as const,
            guardianFirstName: String(
              data.get("guardianFirstName") ?? "",
            ).trim(),
            guardianLastName: String(data.get("guardianLastName") ?? "").trim(),
            relationship,
            email: String(data.get("guardianEmail") ?? "").trim(),
            ...(String(data.get("guardianPhone") ?? "").trim()
              ? { phone: String(data.get("guardianPhone") ?? "").trim() }
              : {}),
          }
        : {
            action: "LINK_EXISTING" as const,
            relationship,
            userId: String(data.get("familyPortalUserId") ?? ""),
          }
      : undefined;
    createStudent.mutate({
      studentNumber: String(data.get("studentNumber") ?? "").trim(),
      firstName: String(data.get("firstName") ?? "").trim(),
      lastName: String(data.get("lastName") ?? "").trim(),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(familyPortal ? { familyPortal } : {}),
    });
  }

  function downloadStudentTemplate() {
    const file = new Blob(
      [
        "studentNumber,firstName,lastName,dateOfBirth,academicYearCode,classCode,sectionCode,enrollmentDate,guardianFirstName,guardianLastName,guardianEmail,guardianPhone,relationship\r\n",
      ],
      {
        type: "text/csv;charset=utf-8",
      },
    );
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "schoolerp-student-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importFile && guardianDetailsVerified)
      importStudents.mutate(importFile);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-indigo-700">{t("students")}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {t(titleKey)}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {t("studentsPageDescription")}
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCreate((current) => !current);
                setFormError("");
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              {t("addStudent")}
            </button>
            <button
              type="button"
              onClick={() => setShowImport((current) => !current)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileUp aria-hidden="true" className="h-4 w-4" />
              {t("importStudents")}
            </button>
          </div>
        )}
        {canPromote && (
          <Link
            to="/students/promote"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-white px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            <TrendingUp aria-hidden="true" className="h-4 w-4" />
            {t("promoteStudents")}
          </Link>
        )}
      </header>

      {showImport && canWrite && (
        <section className="space-y-4 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {t("importStudents")}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {t("studentImportHelp")}
            </p>
          </div>
          <button
            type="button"
            onClick={downloadStudentTemplate}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            {t("downloadStudentTemplate")}
          </button>
          <form
            onSubmit={submitImport}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <label className="block flex-1 text-sm font-medium text-slate-700">
              {t("studentCsvFile")}
              <input
                type="file"
                accept=".csv,text/csv"
                required
                onChange={(event) => {
                  setImportFile(event.currentTarget.files?.[0]);
                  setImportResult(undefined);
                  setGuardianDetailsVerified(false);
                }}
                className="mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={guardianDetailsVerified}
                onChange={(event) =>
                  setGuardianDetailsVerified(event.currentTarget.checked)
                }
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{t("studentImportGuardianVerification")}</span>
            </label>
            <button
              type="submit"
              disabled={
                !importFile ||
                !guardianDetailsVerified ||
                importStudents.isPending
              }
              className="min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {importStudents.isPending
                ? t("importingStudents")
                : t("uploadStudents")}
            </button>
          </form>
          {importResult && (
            <div className="space-y-2" role="status">
              <p className="text-sm font-medium text-slate-800">
                {t("studentImportFinished", {
                  created: importResult.created,
                  failed: importResult.failed,
                })}
              </p>
              <p className="text-sm text-slate-600">
                {t("studentImportDetails", {
                  enrolled: importResult.enrolled,
                  guardians: importResult.guardiansLinked,
                  setupEmails: importResult.setupEmailsQueued,
                })}
              </p>
              {importResult.failed > 0 && (
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                  {importResult.results
                    .filter((item) => item.status === "FAILED")
                    .map((item) => (
                      <li key={item.row}>
                        {t("studentImportRowError", {
                          row: item.row,
                          message: item.message
                            ? t(item.message)
                            : t("requestFailed"),
                        })}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {showCreate && (
        <form
          onSubmit={submitCreate}
          className="grid gap-4 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
        >
          <StudentField
            name="studentNumber"
            label={t("studentNumber")}
            required
          />
          <StudentField name="firstName" label={t("firstName")} required />
          <StudentField name="lastName" label={t("lastName")} required />
          <StudentField
            name="dateOfBirth"
            label={t("dateOfBirth")}
            type="date"
          />
          <fieldset className="space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 sm:col-span-2 lg:col-span-4">
            <legend className="px-1 text-sm font-semibold text-slate-900">
              {t("familyPortalLogin")}
            </legend>
            <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={createFamilyPortal}
                onChange={(event) =>
                  setCreateFamilyPortal(event.target.checked)
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              {t("createFamilyPortalLogin")}
            </label>
            {createFamilyPortal && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-sm font-medium text-slate-700">
                  {t("familyPortalAccount")}
                  <select
                    value={familyPortalAction}
                    onChange={(event) =>
                      setFamilyPortalAction(
                        event.target.value as "CREATE" | "LINK_EXISTING",
                      )
                    }
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                  >
                    <option value="CREATE">{t("createNewFamilyLogin")}</option>
                    <option value="LINK_EXISTING">
                      {t("useExistingFamilyLogin")}
                    </option>
                  </select>
                </label>
                {familyPortalAction === "CREATE" ? (
                  <>
                    <StudentField
                      name="guardianFirstName"
                      label="guardianFirstName"
                      required
                    />
                    <StudentField
                      name="guardianLastName"
                      label="guardianLastName"
                      required
                    />
                    <StudentField
                      name="guardianEmail"
                      label="email"
                      type="email"
                      required
                    />
                    <StudentField
                      name="guardianPhone"
                      label="phone"
                      type="tel"
                    />
                  </>
                ) : (
                  <label className="block text-sm font-medium text-slate-700">
                    {t("familyPortalAccount")}
                    <select
                      name="familyPortalUserId"
                      required
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                    >
                      <option value="">{t("selectOption")}</option>
                      {familyPortalAccounts.data?.map((account) => (
                        <option key={account.userId} value={account.userId}>
                          {account.displayName} ({account.email})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(familyPortalAction === "CREATE" ||
                  familyPortalAction === "LINK_EXISTING") && (
                  <StudentField
                    name="relationship"
                    label="relationship"
                    required
                  />
                )}
                <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-3">
                  {t("familyPortalLoginHelp")}
                </p>
                {familyPortalAction === "CREATE" && (
                  <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-3">
                    {t("generatedPasswordNotice")}
                  </p>
                )}
              </div>
            )}
          </fieldset>
          {formError && (
            <p
              role="alert"
              className="text-sm text-red-700 sm:col-span-2 lg:col-span-4"
            >
              {formError}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={createStudent.isPending}
              className="min-h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {createStudent.isPending ? t("saving") : t("save")}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-11 rounded-lg border border-slate-200 px-5 text-sm font-medium text-slate-700"
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      )}

      {statusActionError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {statusActionError}
        </p>
      )}

      <label className="relative block max-w-xl">
        <Search
          aria-hidden="true"
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <span className="sr-only">{t("searchStudents")}</span>
        <input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder={t("searchStudents")}
          className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label className="block text-sm font-medium text-slate-700">
          {t("classFilter")}
          <select
            value={classLevelId}
            onChange={(event) => {
              setClassLevelId(event.target.value);
              setSectionId("");
              setPage(1);
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
          >
            <option value="">{t("allClasses")}</option>
            {(classLevels.data?.items ?? [])
              .filter((item) => item.isActive)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          {t("sectionFilter")}
          <select
            value={sectionId}
            disabled={!classLevelId}
            onChange={(event) => {
              setSectionId(event.target.value);
              setPage(1);
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">{t("allSections")}</option>
            {(sections.data?.items ?? [])
              .filter((item) => item.isActive)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          {t("studentStatus")}
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
          >
            <option value="">{t("allStatuses")}</option>
            <option value="ACTIVE">{t("active")}</option>
            <option value="ARCHIVED">{t("archived")}</option>
          </select>
        </label>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {students.isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500" role="status">
            {t("loading")}
          </p>
        ) : students.isError ? (
          <div className="p-8 text-center">
            <p role="alert" className="text-sm text-red-700">
              {t("requestFailed")}
            </p>
            <button
              type="button"
              onClick={() => void students.refetch()}
              className="mt-3 min-h-10 rounded-lg border border-slate-200 px-4 text-sm"
            >
              {t("retry")}
            </button>
          </div>
        ) : students.data?.items.length ? (
          <>
            <div className="hidden grid-cols-[1.1fr_1.6fr_1fr_1fr_1fr_auto] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
              <span>{t("studentNumber")}</span>
              <span>{t("studentName")}</span>
              <span>{t("classLevel")}</span>
              <span>{t("section")}</span>
              <span>{t("studentStatus")}</span>
              <span className="sr-only">{t("details")}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {students.data.items.map((student) => (
                <div
                  key={student.id}
                  className="flex flex-col gap-3 px-4 py-4 transition hover:bg-slate-50 sm:grid sm:grid-cols-[1.1fr_1.6fr_1fr_1fr_1fr_auto] sm:items-center sm:gap-4 sm:px-5"
                >
                  <Link
                    to={`/students/${student.id}`}
                    className="grid min-h-10 flex-1 gap-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:col-span-5 sm:grid-cols-[1.1fr_1.6fr_1fr_1fr_1fr_auto] sm:items-center sm:gap-4"
                  >
                    <span className="font-mono text-xs text-slate-500">
                      {student.studentNumber}
                    </span>
                    <span className="font-medium text-slate-900">
                      {student.firstName} {student.lastName}
                    </span>
                    <span className="text-sm text-slate-600">
                      {student.className ?? "—"}
                    </span>
                    <span className="text-sm text-slate-600">
                      {student.sectionName ?? "—"}
                    </span>
                    <span>
                      <StudentStatusBadge status={student.status} />
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="hidden h-4 w-4 text-slate-400 sm:block"
                    />
                  </Link>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={changeStudentStatus.isPending}
                      onClick={() => {
                        const action =
                          student.status === "ARCHIVED"
                            ? "reactivate"
                            : "archive";
                        if (
                          action === "archive" &&
                          !window.confirm(t("confirmArchiveStudent"))
                        ) {
                          return;
                        }
                        changeStudentStatus.mutate({ id: student.id, action });
                      }}
                      className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
                    >
                      {student.status === "ARCHIVED"
                        ? t("reactivateStudent")
                        : t("archiveStudent")}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center">
              <span>
                {students.data.total} {t("records")}
              </span>
              <nav
                className="flex items-center justify-between gap-3 sm:justify-end"
                aria-label={t("pagination")}
              >
                <span>
                  {t("pageOf", {
                    page: students.data.page,
                    pages: Math.max(
                      1,
                      Math.ceil(students.data.total / students.data.pageSize),
                    ),
                  })}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={students.data.page <= 1}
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
                      students.data.page * students.data.pageSize >=
                      students.data.total
                    }
                    onClick={() => setPage((current) => current + 1)}
                    className="min-h-9 rounded-lg border border-slate-200 px-3 disabled:opacity-40"
                  >
                    {t("next")}
                  </button>
                </div>
              </nav>
            </div>
          </>
        ) : (
          <p className="p-10 text-center text-sm text-slate-500">
            {t("noStudents")}
          </p>
        )}
      </section>
    </div>
  );
}
