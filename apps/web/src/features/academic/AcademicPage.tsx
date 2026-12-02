import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Permission } from "@schoolerp/contracts";
import { ApiCollection } from "../shared/ApiCollection";
import { useAuth } from "../auth/AuthContext";
import { fetchApi } from "../../lib/api-client";

type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};
type AcademicYear = {
  id: string;
  code: string;
  name: string;
  status: string;
  startsOn: string;
  endsOn: string;
};
type SetupSection = {
  id: string;
  code: string;
  name: string;
  academicYear?: { startsOn: string; endsOn: string };
};

const YEAR_PATH = "/api/v1/academic/years";

export function AcademicPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("years");
  const [showManagement, setShowManagement] = useState(false);
  const canWrite =
    user?.permissions.includes(Permission.ACADEMIC_WRITE) ?? false;
  const tabs = [
    "years",
    "terms",
    "classLevels",
    "sections",
    "subjects",
    "curriculum",
    "teachingAssignments",
  ];

  const setupSteps = [
    { tab: "years", title: "academicYears", path: YEAR_PATH },
    { tab: "terms", title: "terms", path: "/api/v1/academic/terms" },
    {
      tab: "classLevels",
      title: "classLevels",
      path: "/api/v1/academic/class-levels",
    },
    { tab: "sections", title: "sections", path: "/api/v1/academic/sections" },
    { tab: "subjects", title: "subjects", path: "/api/v1/academic/subjects" },
    {
      tab: "curriculum",
      title: "curriculum",
      path: "/api/v1/academic/class-subjects",
    },
    {
      tab: "teachingAssignments",
      title: "teachingAssignments",
      path: "/api/v1/academic/teacher-assignments",
    },
  ];
  const progressQueries = useQuery({
    queryKey: ["academic-setup-progress"],
    queryFn: async () =>
      Promise.all(
        setupSteps.map(async (step) => {
          try {
            const response = await fetchApi<PageResult<unknown> | unknown[]>(
              `${step.path}?page=1&pageSize=1`,
            );
            return Array.isArray(response) ? response.length : response.total;
          } catch {
            return 0;
          }
        }),
      ),
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-indigo-700">
          {t("academicSetup")}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          {t("academicSetup")}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {t("academicSetupDescription")}
        </p>
      </header>

      <section
        className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-6"
        aria-labelledby="setup-checklist-title"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-semibold text-indigo-700">
              {t("guidedSetup")}
            </p>
            <h2
              id="setup-checklist-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              {t("setupChecklistTitle")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t("setupChecklistDescription")}
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-700">
            {progressQueries.data?.filter((count) => count > 0).length ?? 0} /{" "}
            {setupSteps.length} {t("stepsStarted")}
          </span>
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {setupSteps.map((step, index) => {
            const count = progressQueries.data?.[index] ?? 0;
            return (
              <li key={step.tab}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(step.tab);
                    setShowManagement(true);
                  }}
                  className="flex min-h-24 w-full items-start gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${count ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                  >
                    {count ? "✓" : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">
                      {t(step.title)}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {count
                        ? t("setupItemsCreated", {
                            count,
                            defaultValue: "{{count}} record(s) created",
                          })
                        : t("setupNotStarted", {
                            defaultValue: "Not started yet",
                          })}
                    </span>
                  </span>
                  <span className="text-sm font-medium text-indigo-700">
                    {count
                      ? t("review", { defaultValue: "Review" })
                      : t("setupStart", { defaultValue: "Set up" })}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() => setShowManagement((visible) => !visible)}
          aria-expanded={showManagement}
          className="mt-5 min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {showManagement ? t("hideManagementTabs") : t("openManagementTabs")}
        </button>
      </section>

      {showManagement && (
        <div
          className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-1"
          role="tablist"
          aria-label={t("academicSetup")}
        >
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`min-h-10 shrink-0 border-b-2 px-3 text-sm font-medium ${activeTab === tab ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}
            >
              {t(tab)}
            </button>
          ))}
        </div>
      )}

      {showManagement && (
        <>
          {activeTab === "years" && (
            <AcademicYearsCollection canWrite={canWrite} />
          )}
          {activeTab === "terms" && <TermsCollection canWrite={canWrite} />}
          {activeTab === "classLevels" && (
            <ClassLevelsCollection canWrite={canWrite} />
          )}
          {activeTab === "sections" && (
            <ApiCollection
              title={t("sections")}
              description={t("sectionIdHelp")}
              path="/api/v1/academic/sections"
              queryKey="academic-sections"
              presentation="table"
              showTotalCapacity
              serverSortOptions={[
                {
                  value: "class-asc",
                  label: t("classAscending", {
                    defaultValue: "Class: ascending",
                  }),
                  sortBy: "class",
                  sortDirection: "ASC",
                },
                {
                  value: "class-desc",
                  label: t("classDescending", {
                    defaultValue: "Class: descending",
                  }),
                  sortBy: "class",
                  sortDirection: "DESC",
                },
                {
                  value: "capacity-asc",
                  label: t("capacityAscending", {
                    defaultValue: "Capacity: low to high",
                  }),
                  sortBy: "capacity",
                  sortDirection: "ASC",
                },
                {
                  value: "capacity-desc",
                  label: t("capacityDescending", {
                    defaultValue: "Capacity: high to low",
                  }),
                  sortBy: "capacity",
                  sortDirection: "DESC",
                },
              ]}
              canCreate={canWrite}
              canDelete={canWrite}
              canEdit={canWrite}
              displayFields={[
                "code",
                "name",
                "capacity",
                "academicYearId",
                "classLevelId",
              ]}
              fields={[
                {
                  name: "academicYearId",
                  label: "academicYear",
                  type: "select",
                  optionPath: YEAR_PATH,
                  optionLabelFields: ["name", "code"],
                  required: true,
                },
                {
                  name: "classLevelId",
                  label: "classLevel",
                  type: "select",
                  optionPath: "/api/v1/academic/class-levels",
                  optionLabelFields: ["name", "code"],
                  required: true,
                },
                { name: "name", label: "name", required: true },
                {
                  name: "capacity",
                  label: "capacity",
                  type: "number",
                  optional: true,
                },
              ]}
            />
          )}
          {activeTab === "subjects" && (
            <ApiCollection
              title={t("subjects")}
              description={t("subjectsDescription")}
              path="/api/v1/academic/subjects"
              queryKey="academic-subjects"
              presentation="table"
              canCreate={canWrite}
              canDelete={canWrite}
              canEdit={canWrite}
              displayFields={["code", "name", "isActive"]}
              fields={[
                { name: "name", label: "name", required: true },
                {
                  name: "isActive",
                  label: "isActive",
                  type: "checkbox",
                  defaultChecked: true,
                },
              ]}
            />
          )}
          {activeTab === "curriculum" && (
            <CurriculumCollection canWrite={canWrite} />
          )}
          {activeTab === "teachingAssignments" && (
            <TeachingAssignmentsCollection canWrite={canWrite} />
          )}
        </>
      )}
    </div>
  );
}

type ClassLevelRecord = { id: string; name: string; sortOrder: number };
const CLASS_LEVEL_PATH = "/api/v1/academic/class-levels";
const CLASS_LEVEL_TEMPLATES: Record<string, string[]> = {
  primaryToTen: [
    "1st STD",
    "2nd STD",
    "3rd STD",
    "4th STD",
    "5th STD",
    "6th STD",
    "7th STD",
    "8th STD",
    "9th STD",
    "10th STD",
  ],
  primaryToTwelve: [
    "1st STD",
    "2nd STD",
    "3rd STD",
    "4th STD",
    "5th STD",
    "6th STD",
    "7th STD",
    "8th STD",
    "9th STD",
    "10th STD",
    "11th STD",
    "12th STD",
  ],
  kindergartenToTen: [
    "Kindergarten",
    "1st STD",
    "2nd STD",
    "3rd STD",
    "4th STD",
    "5th STD",
    "6th STD",
    "7th STD",
    "8th STD",
    "9th STD",
    "10th STD",
  ],
};

function ClassLevelsCollection({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [template, setTemplate] = useState("primaryToTen");
  const [namesText, setNamesText] = useState(
    CLASS_LEVEL_TEMPLATES.primaryToTen.join("\n"),
  );
  const [bulkMessage, setBulkMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const levels = useQuery({
    queryKey: ["academic-class-levels", CLASS_LEVEL_PATH, 1],
    queryFn: () =>
      fetchApi<PageResult<ClassLevelRecord>>(
        `${CLASS_LEVEL_PATH}?page=1&pageSize=100`,
      ),
  });
  const names = namesText
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean);
  const nextOrder =
    Math.max(0, ...(levels.data?.items ?? []).map((level) => level.sortOrder)) +
    1;

  async function createLevels(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBulkMessage("");
    const seen = new Set<string>();
    const existing = new Set(
      (levels.data?.items ?? []).map((item) =>
        item.name.trim().toLocaleLowerCase(),
      ),
    );
    const pendingNames = names.filter((name) => {
      const key = name.toLocaleLowerCase();
      if (seen.has(key) || existing.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!pendingNames.length) {
      setBulkMessage(
        t("bulkClassNoNew", {
          defaultValue: "All entered class levels already exist.",
        }),
      );
      return;
    }
    if (pendingNames.length > 100) {
      setBulkMessage(
        t("bulkClassLimit", {
          defaultValue: "Add no more than 100 class levels at a time.",
        }),
      );
      return;
    }
    setIsCreating(true);
    let created = 0;
    try {
      for (const [index, name] of pendingNames.entries()) {
        await fetchApi(CLASS_LEVEL_PATH, {
          method: "POST",
          body: JSON.stringify({
            name,
            sortOrder: nextOrder + index,
            isActive: true,
          }),
        });
        created += 1;
      }
      await queryClient.invalidateQueries({
        queryKey: ["academic-class-levels"],
      });
      setBulkMessage(
        t("bulkClassCreated", {
          count: created,
          defaultValue: "Created {{count}} class levels.",
        }),
      );
      setBulkOpen(false);
    } catch (error) {
      await queryClient.invalidateQueries({
        queryKey: ["academic-class-levels"],
      });
      const detail =
        error instanceof Error
          ? error.message
          : t("requestFailed", {
              defaultValue: "The request could not be completed.",
            });
      setBulkMessage(
        t("bulkClassPartial", {
          created,
          detail,
          defaultValue:
            "Created {{created}} class level(s) before stopping: {{detail}}",
        }),
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <ApiCollection
      title={t("classLevels")}
      description={t("classLevelsDescription")}
      path={CLASS_LEVEL_PATH}
      queryKey="academic-class-levels"
      presentation="table"
      canCreate={canWrite}
      canDelete={canWrite}
      canEdit={canWrite}
      headerAction={
        canWrite ? (
          <button
            type="button"
            onClick={() => {
              setBulkOpen((open) => !open);
              setBulkMessage("");
            }}
            className="min-h-10 rounded-lg border border-indigo-200 px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            {t("bulkAddClasses", { defaultValue: "Add multiple classes" })}
          </button>
        ) : null
      }
      displayFields={[
        "code",
        "name",
        "sortOrder",
        "academicYearScope",
        "termScope",
      ]}
      fields={[
        { name: "name", label: "name", required: true },
        {
          name: "sortOrder",
          label: "sortOrder",
          type: "number",
          required: true,
        },
        {
          name: "isActive",
          label: "isActive",
          type: "checkbox",
          defaultChecked: true,
        },
      ]}
    >
      {bulkOpen && canWrite && (
        <form
          onSubmit={(event) => void createLevels(event)}
          className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {t("bulkAddClasses", { defaultValue: "Add multiple classes" })}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {t("bulkClassHelp", {
                defaultValue:
                  "Choose a starting template, then edit the class names. Existing names are skipped.",
              })}
            </p>
          </div>
          <label className="block max-w-xl text-sm font-medium text-slate-700">
            {t("classTemplate", { defaultValue: "Class template" })}
            <select
              value={template}
              onChange={(event) => {
                setTemplate(event.target.value);
                setNamesText(
                  (CLASS_LEVEL_TEMPLATES[event.target.value] ?? []).join("\n"),
                );
              }}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            >
              <option value="primaryToTen">
                {t("templateFirstToTen", {
                  defaultValue: "1st to 10th standard",
                })}
              </option>
              <option value="primaryToTwelve">
                {t("templateFirstToTwelve", {
                  defaultValue: "1st to 12th standard",
                })}
              </option>
              <option value="kindergartenToTen">
                {t("templateKindergartenToTen", {
                  defaultValue: "Kindergarten to 10th standard",
                })}
              </option>
              <option value="custom">
                {t("customList", { defaultValue: "Custom list" })}
              </option>
            </select>
          </label>
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              {t("classNamesOnePerLine", {
                defaultValue: "Class names (one per line)",
              })}
              <textarea
                value={namesText}
                onChange={(event) => {
                  setTemplate("custom");
                  setNamesText(event.target.value);
                }}
                rows={8}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </label>
            <div>
              <p className="text-sm font-medium text-slate-700">
                {t("preview", { defaultValue: "Preview" })} · {names.length}
              </p>
              <ol className="mt-1.5 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white p-2 text-sm">
                {names.map((name, index) => (
                  <li
                    key={`${name}-${index}`}
                    className="flex gap-3 border-b border-slate-100 px-2 py-1.5 last:border-0"
                  >
                    <span className="w-8 text-right text-slate-400">
                      {nextOrder + index}.
                    </span>
                    <span>{name}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-slate-500">
                {t("bulkClassCodeNote", {
                  defaultValue:
                    "Codes are generated automatically when you save.",
                })}
              </p>
            </div>
          </div>
          {bulkMessage && (
            <p role="status" className="text-sm text-slate-700">
              {bulkMessage}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isCreating || names.length === 0}
              className="min-h-10 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isCreating
                ? t("saving")
                : t("createClasses", { defaultValue: "Create class levels" })}
            </button>
            <button
              type="button"
              disabled={isCreating}
              onClick={() => setBulkOpen(false)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </ApiCollection>
  );
}

function AcademicYearsCollection({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState("");
  return (
    <ApiCollection
      title={t("academicYears")}
      description={t("academicYearDescription")}
      path={YEAR_PATH}
      queryKey="academic-years"
      presentation="table"
      canCreate={canWrite}
      canDelete={canWrite}
      canEdit={canWrite}
      displayFields={["code", "name", "status", "startsOn", "endsOn"]}
      fields={[
        { name: "name", label: "name", required: true },
        { name: "startsOn", label: "startsOn", type: "date", required: true },
        { name: "endsOn", label: "endsOn", type: "date", required: true },
      ]}
      actions={(record, refresh) => {
        const year = record as AcademicYear;
        if (!canWrite || !year.id) return null;
        const changeStatus = async (action: "activate" | "close") => {
          if (action === "close" && !window.confirm(t("confirmCloseYear")))
            return;
          setConfirm(year.id);
          try {
            await fetchApi(`${YEAR_PATH}/${year.id}/${action}`, {
              method: "POST",
            });
            refresh();
          } catch {
            setConfirm("");
          }
          setConfirm("");
        };
        return (
          <div className="flex gap-2">
            {year.status === "PLANNED" && (
              <button
                type="button"
                disabled={confirm === year.id}
                onClick={() => void changeStatus("activate")}
                className="min-h-10 rounded-lg border border-indigo-200 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
              >
                {t("activate")}
              </button>
            )}
            {year.status === "ACTIVE" && (
              <button
                type="button"
                disabled={confirm === year.id}
                onClick={() => void changeStatus("close")}
                className="min-h-10 rounded-lg border border-amber-200 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
              >
                {t("closeYear")}
              </button>
            )}
          </div>
        );
      }}
    />
  );
}

function TermsCollection({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const [yearId, setYearId] = useState("");
  const years = useQuery({
    queryKey: ["academic-years", YEAR_PATH],
    queryFn: () => fetchApi<PageResult<AcademicYear>>(YEAR_PATH),
  });
  return (
    <div className="space-y-4">
      <label className="block max-w-xl text-sm font-medium text-slate-700">
        {t("academicYear")}
        <select
          value={yearId}
          onChange={(event) => setYearId(event.target.value)}
          className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        >
          <option value="">{t("selectAcademicYear")}</option>
          {years.data?.items.map((year) => (
            <option key={year.id} value={year.id}>
              {year.name} ({year.code})
            </option>
          ))}
        </select>
      </label>
      {yearId ? (
        <ApiCollection
          title={t("terms")}
          description={t("termDescription")}
          path="/api/v1/academic/terms"
          queryPath={`/api/v1/academic/terms?academicYearId=${encodeURIComponent(yearId)}`}
          queryKey="academic-terms"
          presentation="table"
          canCreate={canWrite}
          canDelete={canWrite}
          canEdit={canWrite}
          displayFields={["code", "name", "sequence", "startsOn", "endsOn"]}
          fields={[
            {
              name: "academicYearId",
              label: "academicYear",
              type: "select",
              optionPath: YEAR_PATH,
              optionLabelFields: ["name", "code"],
              required: true,
              defaultValue: yearId,
            },
            { name: "name", label: "name", required: true },
            {
              name: "sequence",
              label: "sequence",
              type: "number",
              required: true,
            },
            {
              name: "startsOn",
              label: "startsOn",
              type: "date",
              minDate: years.data?.items.find((year) => year.id === yearId)
                ?.startsOn,
              maxDate: years.data?.items.find((year) => year.id === yearId)
                ?.endsOn,
              required: true,
            },
            {
              name: "endsOn",
              label: "endsOn",
              type: "date",
              minDate: years.data?.items.find((year) => year.id === yearId)
                ?.startsOn,
              maxDate: years.data?.items.find((year) => year.id === yearId)
                ?.endsOn,
              required: true,
            },
          ]}
        />
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
          {t("selectAcademicYear")}
        </p>
      )}
    </div>
  );
}

function CurriculumCollection({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const [yearId, setYearId] = useState("");
  const [classLevelId, setClassLevelId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [teacherView, setTeacherView] = useState(false);
  const years = useQuery({
    queryKey: ["academic-years", YEAR_PATH],
    queryFn: () => fetchApi<PageResult<AcademicYear>>(YEAR_PATH),
  });
  const classLevels = useQuery({
    queryKey: ["academic-class-levels"],
    queryFn: () =>
      fetchApi<PageResult<{ id: string; code: string; name: string }>>(
        "/api/v1/academic/class-levels",
      ),
  });
  const sections = useQuery({
    queryKey: ["academic-sections"],
    queryFn: () =>
      fetchApi<
        PageResult<{
          id: string;
          code: string;
          name: string;
          academicYearId: string;
          classLevelId: string;
        }>
      >("/api/v1/academic/sections"),
  });
  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <label className="text-sm font-medium text-slate-700">
          {t("academicYear")}
          <select
            value={yearId}
            onChange={(event) => {
              setYearId(event.target.value);
              setClassLevelId("");
              setSectionId("");
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
          >
            <option value="">{t("selectAcademicYear")}</option>
            {years.data?.items.map((year) => (
              <option key={year.id} value={year.id}>
                {year.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t("classLevel")}
          <select
            value={classLevelId}
            onChange={(event) => {
              setClassLevelId(event.target.value);
              setSectionId("");
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3"
          >
            <option value="">{t("selectOption")}</option>
            {classLevels.data?.items.map((level) => (
              <option key={level.id} value={level.id}>
                {level.name} ({level.code})
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t("section")}
          <select
            value={sectionId}
            onChange={(event) => setSectionId(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3"
          >
            <option value="">{t("selectOption")}</option>
            {sections.data?.items
              .filter(
                (section) =>
                  (!yearId || section.academicYearId === yearId) &&
                  (!classLevelId || section.classLevelId === classLevelId),
              )
              .map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="flex gap-2" role="tablist" aria-label={t("curriculum")}>
        <button
          type="button"
          role="tab"
          aria-selected={!teacherView}
          onClick={() => setTeacherView(false)}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium ${!teacherView ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          {t("curriculum")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={teacherView}
          onClick={() => setTeacherView(true)}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium ${teacherView ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          {t("teachingAssignments")}
        </button>
      </div>
      {teacherView ? (
        <TeachingAssignmentsCollection canWrite={canWrite} />
      ) : (
        <div className="space-y-8">
          {yearId && classLevelId && (
            <ApiCollection
              title={t("curriculum")}
              description={t("curriculumDescription")}
              path={`/api/v1/academic/years/${encodeURIComponent(yearId)}/class-levels/${encodeURIComponent(classLevelId)}/subjects`}
              queryKey="academic-curriculum"
              presentation="table"
              canCreate={canWrite}
              canDelete={canWrite}
              displayFields={["code", "subjectId", "isRequired", "sequence"]}
              fields={[
                {
                  name: "subjectId",
                  label: "subject",
                  type: "select",
                  optionPath: "/api/v1/academic/subjects",
                  optionLabelFields: ["name", "code"],
                  required: true,
                },
                {
                  name: "isRequired",
                  label: "required",
                  type: "checkbox",
                  defaultChecked: true,
                },
                { name: "sequence", label: "sequence", type: "number" },
              ]}
            />
          )}
          {sectionId && (
            <ApiCollection
              title={t("sectionSubjects")}
              description={t("sectionSubjectDescription")}
              path={`/api/v1/academic/sections/${encodeURIComponent(sectionId)}/subjects`}
              queryKey="academic-section-subjects"
              presentation="table"
              canCreate={canWrite}
              canDelete={canWrite}
              displayFields={["code", "classSubjectId"]}
              fields={[
                {
                  name: "classSubjectId",
                  label: "subject",
                  type: "select",
                  optionPath: `/api/v1/academic/years/${encodeURIComponent(yearId)}/class-levels/${encodeURIComponent(classLevelId)}/subjects`,
                  optionLabelFields: ["subject.name", "subject.code"],
                  required: true,
                },
              ]}
            />
          )}
          {(!yearId || !classLevelId || !sectionId) && (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
              {t("curriculumIdHelp")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function TeachingAssignmentsCollection({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const [sectionId, setSectionId] = useState("");
  const [assignmentType, setAssignmentType] = useState<"subject" | "class">(
    "subject",
  );
  const sections = useQuery({
    queryKey: ["academic-sections"],
    queryFn: () =>
      fetchApi<PageResult<SetupSection>>("/api/v1/academic/sections"),
  });
  const selectedSection = sections.data?.items.find(
    (section) => section.id === sectionId,
  );
  return (
    <div className="space-y-4">
      <div
        className="flex gap-2"
        role="tablist"
        aria-label={t("teachingAssignments")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={assignmentType === "subject"}
          onClick={() => setAssignmentType("subject")}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium ${assignmentType === "subject" ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          {t("subjectTeacher")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={assignmentType === "class"}
          onClick={() => setAssignmentType("class")}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium ${assignmentType === "class" ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          {t("classTeacher")}
        </button>
      </div>
      {assignmentType === "subject" ? (
        <>
          <label className="block max-w-xl text-sm font-medium text-slate-700">
            {t("section")}
            <select
              value={sectionId}
              onChange={(event) => setSectionId(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            >
              <option value="">{t("selectOption")}</option>
              {sections.data?.items.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
            </select>
          </label>
          {sectionId && (
            <ApiCollection
              title={t("subjectTeacher")}
              description={t("assignmentIdHelp")}
              path="/api/v1/academic/teacher-assignments"
              queryKey="teacher-assignments"
              presentation="table"
              canCreate={canWrite}
              canDelete={canWrite}
              displayFields={[
                "code",
                "teacherUserId",
                "sectionSubjectId",
                "startsOn",
                "endsOn",
              ]}
              actions={(record, refresh) => (
                <EndAssignmentAction
                  record={record}
                  endpoint="/api/v1/academic/teacher-assignments"
                  refresh={refresh}
                  canWrite={canWrite}
                />
              )}
              fields={[
                {
                  name: "sectionSubjectId",
                  label: "subject",
                  type: "select",
                  optionPath: `/api/v1/academic/sections/${encodeURIComponent(sectionId)}/subjects`,
                  optionLabelFields: [
                    "classSubject.subject.name",
                    "classSubject.subject.code",
                  ],
                  required: true,
                },
                {
                  name: "teacherUserId",
                  label: "teacher",
                  type: "select",
                  optionPath: "/api/v1/auth/users?role=TEACHER&pageSize=100",
                  optionLabelFields: ["displayName", "email"],
                  required: true,
                },
                {
                  name: "startsOn",
                  label: "startsOn",
                  type: "date",
                  minDate: selectedSection?.academicYear?.startsOn,
                  maxDate: selectedSection?.academicYear?.endsOn,
                  required: true,
                },
                {
                  name: "endsOn",
                  label: "endsOn",
                  type: "date",
                  minDate: selectedSection?.academicYear?.startsOn,
                  maxDate: selectedSection?.academicYear?.endsOn,
                  optional: true,
                },
              ]}
            />
          )}
        </>
      ) : (
        <ApiCollection
          title={t("classTeacher")}
          description={t("assignmentIdHelp")}
          path="/api/v1/academic/class-teacher-assignments"
          queryKey="class-teacher-assignments"
          presentation="table"
          canCreate={canWrite}
          canDelete={canWrite}
          displayFields={[
            "code",
            "teacherUserId",
            "sectionId",
            "startsOn",
            "endsOn",
          ]}
          actions={(record, refresh) => (
            <EndAssignmentAction
              record={record}
              endpoint="/api/v1/academic/class-teacher-assignments"
              refresh={refresh}
              canWrite={canWrite}
            />
          )}
          fields={[
            {
              name: "sectionId",
              label: "section",
              type: "select",
              optionPath: "/api/v1/academic/sections",
              optionLabelFields: ["name", "code"],
              defaultValue: sectionId || undefined,
              required: true,
            },
            {
              name: "teacherUserId",
              label: "teacher",
              type: "select",
              optionPath: "/api/v1/auth/users?role=TEACHER&pageSize=100",
              optionLabelFields: ["displayName", "email"],
              required: true,
            },
            {
              name: "startsOn",
              label: "startsOn",
              type: "date",
              dateRange: {
                dependsOnField: "sectionId",
                optionPath: "/api/v1/academic/sections",
                startDatePath: ["academicYear", "startsOn"],
                endDatePath: ["academicYear", "endsOn"],
              },
              required: true,
            },
            {
              name: "endsOn",
              label: "endsOn",
              type: "date",
              dateRange: {
                dependsOnField: "sectionId",
                optionPath: "/api/v1/academic/sections",
                startDatePath: ["academicYear", "startsOn"],
                endDatePath: ["academicYear", "endsOn"],
              },
              optional: true,
            },
            { name: "reason", label: "reason", optional: true },
          ]}
        />
      )}
    </div>
  );
}

function EndAssignmentAction({
  record,
  endpoint,
  refresh,
  canWrite,
}: {
  record: Record<string, unknown>;
  endpoint: string;
  refresh: () => void;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: (endsOn: string) =>
      fetchApi(
        `${endpoint}/${encodeURIComponent(String(record.id ?? ""))}/end`,
        {
          method: "PATCH",
          body: JSON.stringify({ endsOn }),
        },
      ),
    onSuccess: () => {
      setIsOpen(false);
      refresh();
    },
  });
  const nested = (value: unknown, ...keys: string[]): unknown =>
    keys.reduce<unknown>(
      (current, key) =>
        typeof current === "object" && current !== null
          ? (current as Record<string, unknown>)[key]
          : undefined,
      value,
    );
  const assignmentSection =
    nested(record, "sectionSubject", "section") ?? nested(record, "section");
  const yearStart = nested(assignmentSection, "academicYear", "startsOn");
  const yearEnd = nested(assignmentSection, "academicYear", "endsOn");
  const assignmentStart =
    typeof record.startsOn === "string" ? record.startsOn : undefined;
  const endDateMinimum =
    typeof yearStart === "string" && assignmentStart
      ? yearStart > assignmentStart
        ? yearStart
        : assignmentStart
      : typeof yearStart === "string"
        ? yearStart
        : assignmentStart;
  if (!canWrite || record.endsOn) return null;
  return isOpen ? (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const endsOn = String(data.get("endsOn") ?? "");
        if (endsOn) mutation.mutate(endsOn);
      }}
      className="flex items-center gap-2"
    >
      <label
        className="sr-only"
        htmlFor={`assignment-end-${String(record.id ?? "")}`}
      >
        {t("assignmentEndDate")}
      </label>
      <input
        id={`assignment-end-${String(record.id ?? "")}`}
        name="endsOn"
        type="date"
        required
        min={endDateMinimum}
        max={typeof yearEnd === "string" ? yearEnd : undefined}
        className="min-h-10 rounded-lg border border-slate-200 px-2 text-xs"
      />
      <button
        type="submit"
        disabled={mutation.isPending}
        className="min-h-10 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white disabled:opacity-50"
      >
        {t("save")}
      </button>
      <button
        type="button"
        onClick={() => setIsOpen(false)}
        className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs"
      >
        {t("cancel")}
      </button>
    </form>
  ) : (
    <button
      type="button"
      onClick={() => setIsOpen(true)}
      className="min-h-10 rounded-lg border border-amber-200 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50"
    >
      {t("endAssignment")}
    </button>
  );
}

export function MyClassesPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-950">
          {t("navMyClasses")}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {t("myClassesDescription")}
        </p>
      </header>
      <TeachingAssignmentsCollection canWrite={false} />
    </div>
  );
}
