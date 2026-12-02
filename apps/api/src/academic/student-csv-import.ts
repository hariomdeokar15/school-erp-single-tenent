import { BadRequestException } from "@nestjs/common";

export const MAX_STUDENT_IMPORT_ROWS = 100;
export const MAX_STUDENT_IMPORT_BYTES = 1_000_000;

export interface StudentCsvRow {
  rowNumber: number;
  studentNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  academicYearCode?: string;
  classCode?: string;
  sectionCode?: string;
  enrollmentDate?: string;
  guardianFirstName?: string;
  guardianLastName?: string;
  guardianEmail?: string;
  guardianPhone?: string;
  relationship?: string;
}

const REQUIRED_HEADERS = ["studentnumber", "firstname", "lastname"] as const;
const ENROLLMENT_HEADERS = [
  "academicyearcode",
  "classcode",
  "sectioncode",
  "enrollmentdate",
] as const;
const GUARDIAN_HEADERS = [
  "guardianfirstname",
  "guardianlastname",
  "guardianemail",
  "guardianphone",
  "relationship",
] as const;
const ALLOWED_HEADERS = new Set([
  ...REQUIRED_HEADERS,
  "dateofbirth",
  ...ENROLLMENT_HEADERS,
  ...GUARDIAN_HEADERS,
]);

export function parseStudentCsv(file: Buffer): StudentCsvRow[] {
  if (file.byteLength > MAX_STUDENT_IMPORT_BYTES) {
    throw new BadRequestException("The CSV file must be 1 MB or smaller.");
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    throw new BadRequestException(
      "Save the spreadsheet as UTF-8 CSV and retry.",
    );
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!text.trim()) throw new BadRequestException("The CSV file is empty.");

  const records = parseCsvRecords(text);
  const header = records.shift();
  if (!header) throw new BadRequestException("The CSV header row is missing.");

  const headers = header.map((value) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[\s_-]/g, ""),
  );
  if (
    headers.length > ALLOWED_HEADERS.size ||
    headers.some((name) => !ALLOWED_HEADERS.has(name)) ||
    new Set(headers).size !== headers.length ||
    REQUIRED_HEADERS.some((name) => !headers.includes(name))
  ) {
    throw new BadRequestException(
      "Use the provided template with studentNumber, firstName, lastName, and optional dateOfBirth columns.",
    );
  }
  const hasEnrollmentHeaders = ENROLLMENT_HEADERS.filter((name) =>
    headers.includes(name),
  ).length;
  const hasGuardianHeaders = GUARDIAN_HEADERS.filter((name) =>
    headers.includes(name),
  ).length;
  if (
    (hasEnrollmentHeaders !== 0 &&
      hasEnrollmentHeaders !== ENROLLMENT_HEADERS.length) ||
    (hasGuardianHeaders !== 0 && hasGuardianHeaders !== GUARDIAN_HEADERS.length)
  ) {
    throw new BadRequestException(
      "Include all academic placement columns together and all guardian columns together.",
    );
  }

  return records
    .map((cells, index) => ({ cells, rowNumber: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""))
    .map(({ cells: sourceCells, rowNumber }) => {
      const cells = [...sourceCells];
      if (
        cells.length === headers.length - 1 &&
        headers[headers.length - 1] === "dateofbirth"
      ) {
        cells.push("");
      }
      if (cells.length !== headers.length) {
        throw new BadRequestException(
          `Spreadsheet row ${rowNumber} has a different number of columns than the header.`,
        );
      }
      const record = new Map(
        headers.map((name, index) => [name, cells[index].trim()]),
      );
      return {
        rowNumber,
        studentNumber: record.get("studentnumber") ?? "",
        firstName: record.get("firstname") ?? "",
        lastName: record.get("lastname") ?? "",
        ...(record.get("dateofbirth")
          ? { dateOfBirth: record.get("dateofbirth") }
          : {}),
        ...(headers.includes("academicyearcode")
          ? { academicYearCode: record.get("academicyearcode") ?? "" }
          : {}),
        ...(headers.includes("classcode")
          ? { classCode: record.get("classcode") ?? "" }
          : {}),
        ...(headers.includes("sectioncode")
          ? { sectionCode: record.get("sectioncode") ?? "" }
          : {}),
        ...(headers.includes("enrollmentdate")
          ? { enrollmentDate: record.get("enrollmentdate") ?? "" }
          : {}),
        ...(headers.includes("guardianfirstname")
          ? { guardianFirstName: record.get("guardianfirstname") ?? "" }
          : {}),
        ...(headers.includes("guardianlastname")
          ? { guardianLastName: record.get("guardianlastname") ?? "" }
          : {}),
        ...(headers.includes("guardianemail")
          ? { guardianEmail: record.get("guardianemail") ?? "" }
          : {}),
        ...(headers.includes("guardianphone")
          ? { guardianPhone: record.get("guardianphone") ?? "" }
          : {}),
        ...(headers.includes("relationship")
          ? { relationship: record.get("relationship") ?? "" }
          : {}),
      };
    });
}

function parseCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;

  const endField = () => {
    row.push(field);
    field = "";
    closedQuote = false;
    if (row.length > ALLOWED_HEADERS.size) {
      throw new BadRequestException("The spreadsheet has too many columns.");
    }
  };
  const endRow = () => {
    endField();
    records.push(row);
    row = [];
    if (records.length > MAX_STUDENT_IMPORT_ROWS + 1) {
      throw new BadRequestException(
        `Import no more than ${MAX_STUDENT_IMPORT_ROWS} students at a time.`,
      );
    }
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (
      closedQuote &&
      character !== "," &&
      character !== "\r" &&
      character !== "\n"
    ) {
      throw new BadRequestException(
        "The CSV file contains invalid quotation marks.",
      );
    }
    if (character === '"') {
      if (field.length !== 0) {
        throw new BadRequestException(
          "The CSV file contains invalid quotation marks.",
        );
      }
      quoted = true;
    } else if (character === ",") {
      endField();
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      endRow();
    } else {
      field += character;
    }
  }

  if (quoted)
    throw new BadRequestException("The CSV file has an unclosed quoted field.");
  if (field.length || row.length) endRow();
  return records;
}
