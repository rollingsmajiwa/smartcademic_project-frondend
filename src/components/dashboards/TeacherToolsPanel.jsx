import React, { useEffect, useMemo, useState } from "react";

const CBC_RATINGS = [
  { code: "EE", label: "Exceeding Expectations" },
  { code: "ME", label: "Meeting Expectations" },
  { code: "AE", label: "Approaching Expectations" },
  { code: "BE", label: "Below Expectations" },
];

const RATING_STYLES = {
  EE: { bg: "#dcfce7", color: "#166534", border: "#86efac" },
  ME: { bg: "#e0e7ff", color: "#3730a3", border: "#a5b4fc" },
  AE: { bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  BE: { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
};

const ALL_CBC_GRADES = [
  "PP1",
  "PP2",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
];

// Standardized Kenya KICD Rationalized CBC learning areas & weekly lesson counts
const RATIONALIZED_CBC_AREAS_BY_LEVEL = {
  "Pre-Primary": [
    { name: "Language Activities", lessons_per_week: 5 },
    { name: "Mathematical Activities", lessons_per_week: 5 },
    { name: "Environmental Activities", lessons_per_week: 5 },
    { name: "Creative Activities", lessons_per_week: 6 },
    { name: "Religious Education Activities", lessons_per_week: 3 },
  ],
  "Lower Primary": [
    { name: "Indigenous Language Activities", lessons_per_week: 2 },
    { name: "Kiswahili Language Activities / KSL", lessons_per_week: 4 },
    { name: "English Language Activities", lessons_per_week: 5 },
    { name: "Mathematical Activities", lessons_per_week: 5 },
    { name: "Environmental Activities", lessons_per_week: 4 },
    { name: "Creative Activities", lessons_per_week: 7 },
    { name: "Religious Education Activities", lessons_per_week: 3 },
  ],
  "Upper Primary": [
    { name: "English", lessons_per_week: 5 },
    { name: "Kiswahili / Kenyan Sign Language", lessons_per_week: 4 },
    { name: "Mathematics", lessons_per_week: 5 },
    { name: "Science and Technology", lessons_per_week: 4 },
    { name: "Agriculture and Nutrition", lessons_per_week: 4 },
    { name: "Social Studies", lessons_per_week: 3 },
    { name: "Creative Arts", lessons_per_week: 6 },
    { name: "Religious Education", lessons_per_week: 3 },
  ],
  "Junior School": [
    { name: "English", lessons_per_week: 5 },
    { name: "Kiswahili / Kenyan Sign Language", lessons_per_week: 4 },
    { name: "Mathematics", lessons_per_week: 5 },
    { name: "Integrated Science", lessons_per_week: 5 },
    { name: "Pre-Technical Studies", lessons_per_week: 4 },
    { name: "Agriculture and Nutrition", lessons_per_week: 4 },
    { name: "Social Studies", lessons_per_week: 4 },
    { name: "Creative Arts and Sports", lessons_per_week: 5 },
    { name: "Religious Education", lessons_per_week: 4 },
  ],
};

function normalizeGradeLabel(value = "") {
  const raw = String(value).trim();
  if (!raw) return "";
  const pp = raw.match(/^PP\s*([12])$/i);
  if (pp) return `PP${pp[1]}`;
  const gr = raw.match(/^(?:Grade|Grd|G)\s*([1-9])$/i);
  if (gr) return `Grade ${gr[1]}`;
  return raw;
}

function getCbcLevelForGrade(gradeLabel = "") {
  const g = normalizeGradeLabel(gradeLabel);
  if (g === "PP1" || g === "PP2") return "Pre-Primary";
  if (["Grade 1", "Grade 2", "Grade 3"].includes(g)) return "Lower Primary";
  if (["Grade 4", "Grade 5", "Grade 6"].includes(g)) return "Upper Primary";
  if (["Grade 7", "Grade 8", "Grade 9"].includes(g)) return "Junior School";
  return "Junior School";
}

function getDefaultLessonsPerWeek(
  gradeLabel = "",
  areaName = "",
  rationalizedByLevel = RATIONALIZED_CBC_AREAS_BY_LEVEL
) {
  const level = getCbcLevelForGrade(gradeLabel);
  const catalogList =
    rationalizedByLevel?.[level] ||
    RATIONALIZED_CBC_AREAS_BY_LEVEL[level] ||
    [];
  const matched = catalogList.find(
    (item) =>
      item.name.toLowerCase() === String(areaName || "").trim().toLowerCase()
  );
  if (matched?.lessons_per_week) {
    return Number(matched.lessons_per_week);
  }
  return 5;
}

function stripCurriculumNumbering(label = "") {
  const cleaned = String(label || "")
    .trim()
    .replace(/^(?:\d+(?:\.\d+)*\s+|\([A-Za-z0-9\s]+\)\s*)+/, "")
    .trim();
  return cleaned || String(label || "").trim();
}

function isHalfTermOrBreakEntry(entry) {
  if (!entry) return false;
  if (entry.is_holiday_or_break) return true;
  const label = String(entry.break_label || entry.title || "").trim();
  return /\b(?:half[\s-]*term|mid[\s-]*term)\b/i.test(label);
}

function isHalfTermCalendarEvent(ev) {
  if (!ev) return false;
  const combinedText = `${ev.title || ""} ${ev.event_type || ""} ${ev.break_label || ""}`;
  return /\b(?:half[\s-]*term|mid[\s-]*term)\b/i.test(combinedText);
}

function normalizeSchemeEntriesPostBreak(rawEntries = [], currentTerm = "T1") {
  if (!Array.isArray(rawEntries) || rawEntries.length === 0) return [];

  const isTermThree = String(currentTerm || "").toUpperCase() === "T3";
  const filteredEntries = isTermThree
    ? rawEntries.filter((entry) => !isHalfTermOrBreakEntry(entry))
    : rawEntries;

  let currentWeek = 0;
  let nextWeekAfterBreak = null;

  return filteredEntries.map((entry) => {
    const rawWeek = Number(entry.week_number);
    const hasExplicitWeek = Number.isFinite(rawWeek) && rawWeek > 0;

    if (!isTermThree && entry.is_holiday_or_break) {
      const breakWeek = hasExplicitWeek ? rawWeek : Math.max(1, currentWeek + 1);
      currentWeek = breakWeek;
      nextWeekAfterBreak = breakWeek + 1;
      return {
        ...entry,
        week_number: breakWeek,
      };
    }

    if (nextWeekAfterBreak !== null) {
      // Advance by +1 past the half-term week for the next week
      currentWeek = hasExplicitWeek
        ? Math.max(rawWeek, nextWeekAfterBreak)
        : nextWeekAfterBreak;
      nextWeekAfterBreak = null;
    } else if (hasExplicitWeek) {
      currentWeek = Math.max(rawWeek, currentWeek);
    } else if (currentWeek === 0) {
      currentWeek = 1;
    }

    return {
      ...entry,
      week_number: currentWeek,
    };
  });
}

function formatSampleOutcomes(raw, subStrandTitle, areaName) {
  const header = "By the end of the lesson, the learner should be able to:";
  const topic =
    stripCurriculumNumbering(subStrandTitle)
      .replace(/\s*\((?:PP[12]|Grade\s*[1-9])\)\s*$/i, "")
      .trim() ||
    stripCurriculumNumbering(areaName) ||
    "the sub-strand";

  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !/^by the end of (?:the\s+)?(?:lesson|sub[\s-]*strand)\b/i.test(line)
    );

  const parsedItems = lines
    .map((line) => {
      const match = line.match(/^(?:[a-z]|[1-9])\)\s*(.+)$/i);
      return (match ? match[1] : line).trim().replace(/[,;.]+$/, "");
    })
    .filter(Boolean)
    .slice(0, 3);

  const fallbacks = [
    `identify key concepts and features of ${topic}`,
    `demonstrate and apply skills on ${topic} accurately`,
    `appreciate the use and value of ${topic} in daily life`,
  ];

  const items = [...parsedItems];
  while (items.length < 3) {
    items.push(fallbacks[items.length]);
  }

  const letters = ["a", "b", "c"];
  const formatted = items.slice(0, 3).map((item, idx) => {
    const ending = idx === 2 ? "." : ",";
    return `${letters[idx]}) ${item}${ending}`;
  });

  return `${header}\n${formatted.join("\n")}`;
}

function formatSampleKeyInquiry(raw, subStrandTitle) {
  const text = String(raw || "").trim();
  if (text) return text;
  const topic = stripCurriculumNumbering(subStrandTitle) || "this sub-strand";
  return `How is ${topic} applied in day-to-day life?`;
}

function formatSampleExperiences(raw, subStrandTitle) {
  const text = String(raw || "").trim();
  const topic = stripCurriculumNumbering(subStrandTitle) || "the sub-strand";
  if (!text) {
    return `The learner is guided to:\n• use print or digital media to search for information on ${topic},\n• discuss and practise key activities related to ${topic}.`;
  }
  if (/the learner is guided to/i.test(text)) {
    return text;
  }
  const lines = text
    .split(/\n|;/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.startsWith("•") ? s : `• ${s}`));
  return `The learner is guided to:\n${lines.join("\n")}`;
}

function formatSampleResources(entry, areaName, gradeLabel) {
  const fromEntry = Array.isArray(entry?.reference_resources)
    ? entry.reference_resources
        .map((r) => (typeof r === "string" ? r : r?.title))
        .filter(Boolean)
    : [];

  if (fromEntry.length > 0) {
    return fromEntry.map((item) => item.replace(/^•\s*/, "").trim());
  }

  const shortArea = String(areaName || "Learning Area")
    .replace(/Pre-Technical Studies/i, "Pretech. Studies")
    .trim();

  return [
    "Digital Devices • Print / Audio-Visual Media",
    "Manilla Papers • Charts • Realia / Models",
    `Approved ${gradeLabel} ${shortArea} Learner's Book & Teacher's Guide`,
  ];
}

function formatSampleAssessment(raw) {
  const text = String(raw || "").trim();
  if (!text) {
    return [
      "• Rubrics",
      "• Observation Schedules",
      "• Checklists",
      "• Oral & Written Tests",
    ];
  }
  return text
    .split(/\n|,|;/)
    .map((s) => s.replace(/^•\s*/, "").trim())
    .filter(Boolean);
}

const ROW_STATUSES = [
  { value: "COVERED", label: "Covered as Planned" },
  { value: "PARTIAL", label: "Partially Covered" },
  { value: "CARRIED_FORWARD", label: "Carried Forward" },
];

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractGradeFromClassName(className = "") {
  const normalized = String(className).trim();
  if (!normalized) return "";
  const ppMatch = normalized.match(/\b(PP\s*[12])\b/i);
  if (ppMatch) return normalizeGradeLabel(ppMatch[1]);
  const gradeMatch = normalized.match(/\bGrade\s*([1-9])\b/i);
  if (gradeMatch) return `Grade ${gradeMatch[1]}`;
  return "";
}

function getDefaultTermDates(year, term, calendarEvents = []) {
  const matching = calendarEvents.filter(
    (ev) => Number(ev.academic_year) === Number(year) && ev.term === term
  );
  const startEvent = matching.find((ev) => ev.event_type === "TERM_START");
  const endEvent = matching.find((ev) => ev.event_type === "TERM_END");

  if (startEvent?.start_date && endEvent?.end_date) {
    return {
      start_date: startEvent.start_date,
      end_date: endEvent.end_date,
    };
  }

  const fallbackByTerm = {
    T1: { start_date: `${year}-01-04`, end_date: `${year}-04-09` },
    T2: { start_date: `${year}-05-03`, end_date: `${year}-07-30` },
    T3: { start_date: `${year}-08-30`, end_date: `${year}-11-05` },
  };
  return fallbackByTerm[term] || fallbackByTerm.T1;
}

function getRawAuthToken() {
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("access") ||
    localStorage.getItem("authToken") ||
    sessionStorage.getItem("access_token") ||
    ""
  );
}

function getAuthHeaders(includeJson = true) {
  const headers = {};
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  const token = getRawAuthToken();
  if (token) {
    headers.Authorization =
      token.startsWith("Bearer ") || token.startsWith("Token ")
        ? token
        : `Bearer ${token}`;
  }
  return headers;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...getAuthHeaders(true),
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) {
    return {};
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data.detail ||
      data.error ||
      (typeof data === "string" ? data : JSON.stringify(data)) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

function buildLocalLessonDraft(subStrand, areaName, className, schoolName) {
  if (!subStrand) {
    return {
      learning_objectives: formatSampleOutcomes(
        "",
        areaName || "the learning area",
        className || "the class"
      ),
      introduction: "Recap prior lesson and pose the key inquiry question.",
      lesson_development:
        "The learner is guided to:\n• participate in structured class/group activities,\n• practise key skills with teacher guidance.",
      conclusion_and_reflection:
        "Summarize key takeaways and check learner progress.",
      resources_and_notes:
        schoolName || "KICD Rationalized Curriculum Design & Reference Materials",
    };
  }

  return {
    learning_objectives: formatSampleOutcomes(
      subStrand.learning_outcomes,
      subStrand.title,
      areaName
    ),
    introduction: formatSampleKeyInquiry(
      subStrand.key_inquiry_questions,
      subStrand.title
    ),
    lesson_development: formatSampleExperiences(
      subStrand.suggested_activities,
      subStrand.title
    ),
    conclusion_and_reflection: `Review key points on ${stripCurriculumNumbering(subStrand.title)} and record learner reflections.`,
    resources_and_notes: schoolName
      ? `${schoolName} - ${stripCurriculumNumbering(subStrand.strand_title || areaName)}`
      : stripCurriculumNumbering(subStrand.strand_title || areaName) || "",
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename, rows) {
  const csvContent = rows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintableDocument(title, subtitleHtml, metaTableHtml, bodyHtml) {
  const printWindow = window.open("", "_blank", "width=1120,height=780");
  if (!printWindow) {
    throw new Error("Pop-up blocked. Please allow pop-ups to print.");
  }
  printWindow.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      body {
        font-family: Arial, Helvetica, sans-serif;
        color: #000000;
        margin: 20px;
        line-height: 1.35;
      }
      .doc-title {
        text-align: center;
        font-size: 16px;
        font-weight: 700;
        text-transform: uppercase;
        margin-bottom: 10px;
      }
      .doc-meta {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 700;
        margin-bottom: 10px;
      }
      .details-table {
        margin-bottom: 12px;
      }
      .details-table .section-row td {
        background: #f1f5f9;
        font-weight: 700;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      th, td {
        border: 1px solid #000000;
        padding: 5px 6px;
        text-align: left;
        vertical-align: top;
        white-space: pre-line;
      }
      th {
        font-weight: 700;
        background: #ffffff;
      }
      .break-row td {
        text-align: center;
        font-weight: 700;
        background: #fef9c3;
      }
      .plan-card {
        border: 1px solid #000000;
        padding: 12px;
        margin-bottom: 12px;
        page-break-inside: avoid;
      }
      .plan-card h2 {
        margin: 0 0 6px;
        font-size: 14px;
      }
      .plan-field {
        margin-bottom: 5px;
        font-size: 12px;
        white-space: pre-line;
      }
      @media print {
        body {
          margin: 10px;
        }
      }
    </style>
  </head>
  <body>
    <div class="doc-title">${escapeHtml(title)}</div>
    <div class="doc-meta">${subtitleHtml}</div>
    ${metaTableHtml || ""}
    ${bodyHtml}
    <script>
      window.onload = function () {
        window.print();
      };
    </script>
  </body>
</html>`);
  printWindow.document.close();
}

const SCHEME_HEADERS = [
  "Week",
  "Lesson",
  "Strand",
  "Sub Strand",
  "Lesson Learning Outcomes",
  "Learning Experiences",
  "Key Inquiry Questions(KIQ)",
  "Learning Resources",
  "Assessment",
  "Reflection",
];

const styles = {
  page: {
    padding: 20,
    display: "flex",
    flexDirection: "column",
    gap: 18,
    maxWidth: 1320,
    margin: "0 auto",
    fontFamily:
      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    color: "#1e1b4b",
  },
  headerCard: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 14,
    padding: "18px 20px",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  badge: {
    display: "inline-block",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    padding: "4px 10px",
    borderRadius: 999,
    background: "#f3e8ff",
    color: "#5b21b6",
    marginBottom: 6,
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 14,
    padding: 18,
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
    gap: 14,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    fontSize: 13,
    fontWeight: 600,
    color: "#334155",
  },
  control: {
    padding: "9px 11px",
    borderRadius: 9,
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#0f172a",
    fontSize: 13,
    fontWeight: 500,
    outline: "none",
  },
  primaryBtn: {
    padding: "10px 16px",
    borderRadius: 9,
    border: "none",
    background: "#1e1b4b",
    color: "#ffffff",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  secondaryBtn: {
    padding: "8px 13px",
    borderRadius: 9,
    border: "1px solid #cbd5e1",
    background: "#f8fafc",
    color: "#1e1b4b",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  dangerBtn: {
    padding: "6px 10px",
    borderRadius: 8,
    border: "1px solid #fecaca",
    background: "#fef2f2",
    color: "#991b1b",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  sampleTableWrap: {
    overflowX: "auto",
    background: "#ffffff",
    border: "1px solid #000000",
  },
  sampleTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: 12,
    color: "#000000",
    background: "#ffffff",
  },
  sampleTh: {
    border: "1px solid #000000",
    padding: "6px 7px",
    textAlign: "left",
    verticalAlign: "top",
    fontWeight: 700,
    background: "#ffffff",
    color: "#000000",
  },
  sampleTd: {
    border: "1px solid #000000",
    padding: "6px 7px",
    textAlign: "left",
    verticalAlign: "top",
    color: "#000000",
    lineHeight: 1.35,
  },
  detailsTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: 12,
    color: "#000000",
    background: "#ffffff",
    marginBottom: 12,
  },
  detailsLabelTd: {
    width: 210,
    border: "1px solid #000000",
    padding: "5px 8px",
    fontWeight: 700,
    color: "#000000",
  },
  detailsValueTd: {
    border: "1px solid #000000",
    padding: "5px 8px",
    color: "#000000",
  },
  tableWrap: {
    overflowX: "auto",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: 13,
  },
  th: {
    textAlign: "left",
    padding: "11px 12px",
    background: "#f8fafc",
    color: "#334155",
    fontWeight: 700,
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "10px 12px",
    borderBottom: "1px solid #f1f5f9",
    verticalAlign: "top",
    color: "#1e293b",
  },
};

export default function TeacherToolsPanel({ apiBase = "/api/teachers" }) {
  const todayStr = useMemo(() => getLocalDateString(), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);

  const [activeTab, setActiveTab] = useState("schemes");
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [banner, setBanner] = useState(null);

  const [schoolName, setSchoolName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [tscNumber, setTscNumber] = useState("");
  const [teacherGender, setTeacherGender] = useState("");
  const [planTitle, setPlanTitle] = useState("");
  const [exportingDocx, setExportingDocx] = useState(false);

  const [areas, setAreas] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [rationalizedByLevel, setRationalizedByLevel] = useState(
    RATIONALIZED_CBC_AREAS_BY_LEVEL
  );

  const [selectedGrade, setSelectedGrade] = useState("Grade 9");
  const [selectedAreaKey, setSelectedAreaKey] = useState("");
  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [academicYear, setAcademicYear] = useState(currentYear);
  const [term, setTerm] = useState("T1");

  const [schemes, setSchemes] = useState([]);
  const [activeScheme, setActiveScheme] = useState(null);
  const [schemeForm, setSchemeForm] = useState(() => ({
    ...getDefaultTermDates(currentYear, "T1", []),
    lessons_per_week: 4,
  }));
  const [savingScheme, setSavingScheme] = useState(false);

  const [editingEntryId, setEditingEntryId] = useState(null);
  const [entryDraft, setEntryDraft] = useState({
    specific_learning_outcomes: "",
    learning_experiences: "",
    assessment_method: "",
    reflection: "",
  });
  const [savingEntryId, setSavingEntryId] = useState(null);

  const [lessonPlans, setLessonPlans] = useState([]);
  const [lessonForm, setLessonForm] = useState(() => ({
    sub_strand_id: "",
    lesson_date: todayStr,
    duration_minutes: 35,
    learning_objectives: "",
    introduction: "",
    lesson_development: "",
    conclusion_and_reflection: "",
    resources_and_notes: "",
  }));
  const [savingLesson, setSavingLesson] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);

  const [recordsOfWork, setRecordsOfWork] = useState([]);
  const [rowForm, setRowForm] = useState(() => ({
    sub_strand_id: "",
    date_taught: todayStr,
    topic_or_work_done: "",
    status: "COVERED",
    remarks: "",
  }));
  const [savingRow, setSavingRow] = useState(false);

  const [students, setStudents] = useState([]);
  const [progressSubStrandId, setProgressSubStrandId] = useState("");
  const [progressDrafts, setProgressDrafts] = useState({});
  const [bulkRating, setBulkRating] = useState("ME");
  const [savingProgress, setSavingProgress] = useState(false);

  function showNotice(type, text) {
    setBanner({ type, text });
  }

  useEffect(() => {
    let mounted = true;
    async function init() {
      setLoadingCatalog(true);
      try {
        const catalogData = await apiRequest(`${apiBase}/tools/catalog/`);
        if (!mounted) return;

        const loadedAreas = Array.isArray(catalogData)
          ? catalogData
          : catalogData.curriculum_areas || [];
        const loadedEvents = catalogData.calendar_events || [];
        let loadedClasses = catalogData.classrooms || [];

        if (
          catalogData.rationalized_learning_areas &&
          typeof catalogData.rationalized_learning_areas === "object"
        ) {
          setRationalizedByLevel({
            ...RATIONALIZED_CBC_AREAS_BY_LEVEL,
            ...catalogData.rationalized_learning_areas,
          });
        }

        if (!loadedClasses.length) {
          const classData = await apiRequest(`${apiBase}/classes/`).catch(
            () => []
          );
          loadedClasses = Array.isArray(classData)
            ? classData
            : classData.classes || classData.results || [];
        }

        if (!mounted) return;

        setAreas(loadedAreas);
        setCalendarEvents(loadedEvents);
        setClasses(loadedClasses);

        const firstClass = loadedClasses[0] || null;
        const inferredGrade = firstClass
          ? extractGradeFromClassName(firstClass.name)
          : "";
        const initialGrade =
          inferredGrade ||
          normalizeGradeLabel(loadedAreas[0]?.grade_label) ||
          "Grade 9";

        if (firstClass) {
          setSelectedClassroomId(String(firstClass.id));
        }

        setSelectedGrade(initialGrade);

        const termDates = getDefaultTermDates(currentYear, "T1", loadedEvents);
        setSchemeForm((prev) => ({
          ...prev,
          start_date: termDates.start_date,
          end_date: termDates.end_date,
        }));
      } catch (err) {
        if (mounted) {
          showNotice("error", `Failed to load catalog: ${err.message}`);
        }
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [apiBase, currentYear]);

  useEffect(() => {
    const termDates = getDefaultTermDates(academicYear, term, calendarEvents);
    setSchemeForm((prev) => ({
      ...prev,
      start_date: termDates.start_date,
      end_date: termDates.end_date,
    }));
  }, [academicYear, term, calendarEvents]);

  const grades = useMemo(() => {
    const catalogGrades = [
      ...new Set(
        areas.map((a) => normalizeGradeLabel(a.grade_label)).filter(Boolean)
      ),
    ];
    const combined = [...new Set([...ALL_CBC_GRADES, ...catalogGrades])];
    return combined.sort((a, b) => {
      const ia = ALL_CBC_GRADES.indexOf(a);
      const ib = ALL_CBC_GRADES.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [areas]);

  const currentLevel = useMemo(
    () => getCbcLevelForGrade(selectedGrade),
    [selectedGrade]
  );

  const levelAreaOptions = useMemo(() => {
    const normGrade = normalizeGradeLabel(selectedGrade);
    const levelName = getCbcLevelForGrade(normGrade);
    const officialEntries =
      rationalizedByLevel[levelName] ||
      RATIONALIZED_CBC_AREAS_BY_LEVEL[levelName] ||
      [];

    const exactGradeDbAreas = areas.filter(
      (a) => normalizeGradeLabel(a.grade_label) === normGrade
    );

    const sameLevelDbAreas = areas.filter(
      (a) =>
        (a.level_label &&
          a.level_label.toLowerCase() === levelName.toLowerCase()) ||
        getCbcLevelForGrade(a.grade_label) === levelName
    );

    const options = [];
    const usedIds = new Set();

    exactGradeDbAreas.forEach((dbArea) => {
      usedIds.add(dbArea.id);
      options.push({
        key: `db:${dbArea.id}`,
        id: dbArea.id,
        name: dbArea.name,
        grade_label: normGrade,
        level_label: levelName,
        strands: dbArea.strands || [],
        lessons_per_week: getDefaultLessonsPerWeek(
          normGrade,
          dbArea.name,
          rationalizedByLevel
        ),
      });
    });

    officialEntries.forEach((officialItem) => {
      const officialName =
        typeof officialItem === "string" ? officialItem : officialItem.name;
      const officialLessons =
        typeof officialItem === "object" && officialItem.lessons_per_week
          ? Number(officialItem.lessons_per_week)
          : getDefaultLessonsPerWeek(normGrade, officialName, rationalizedByLevel);

      const alreadyPresent = options.some(
        (opt) => opt.name.toLowerCase() === officialName.toLowerCase()
      );
      if (alreadyPresent) return;

      const levelFallbackDb = sameLevelDbAreas.find(
        (a) => a.name.toLowerCase() === officialName.toLowerCase()
      );

      if (levelFallbackDb) {
        options.push({
          key: `db:${levelFallbackDb.id}`,
          id: levelFallbackDb.id,
          name: officialName,
          grade_label: normGrade,
          level_label: levelName,
          strands: levelFallbackDb.strands || [],
          lessons_per_week: officialLessons,
        });
      } else {
        options.push({
          key: `rationalized:${levelName}:${officialName}`,
          id: null,
          name: officialName,
          grade_label: normGrade,
          level_label: levelName,
          strands: [],
          lessons_per_week: officialLessons,
        });
      }
    });

    sameLevelDbAreas.forEach((dbArea) => {
      if (usedIds.has(dbArea.id)) return;
      const existsByName = options.some(
        (opt) => opt.name.toLowerCase() === dbArea.name.toLowerCase()
      );
      if (!existsByName) {
        options.push({
          key: `db:${dbArea.id}`,
          id: dbArea.id,
          name: dbArea.name,
          grade_label: normGrade,
          level_label: levelName,
          strands: dbArea.strands || [],
          lessons_per_week: getDefaultLessonsPerWeek(
            normGrade,
            dbArea.name,
            rationalizedByLevel
          ),
        });
      }
    });

    return options;
  }, [areas, selectedGrade, rationalizedByLevel]);

  useEffect(() => {
    if (!levelAreaOptions.length) {
      setSelectedAreaKey("");
      return;
    }
    const stillValid = levelAreaOptions.some(
      (opt) => opt.key === selectedAreaKey
    );
    if (!stillValid) {
      const firstOpt = levelAreaOptions[0];
      setSelectedAreaKey(firstOpt.key);
      setSchemeForm((prev) => ({
        ...prev,
        lessons_per_week:
          firstOpt.lessons_per_week ||
          getDefaultLessonsPerWeek(
            selectedGrade,
            firstOpt.name,
            rationalizedByLevel
          ),
      }));
    }
  }, [levelAreaOptions, selectedAreaKey, selectedGrade, rationalizedByLevel]);

  const currentArea = useMemo(
    () =>
      levelAreaOptions.find((opt) => opt.key === selectedAreaKey) ||
      levelAreaOptions[0] ||
      null,
    [levelAreaOptions, selectedAreaKey]
  );

  const selectedAreaId = currentArea?.id ? String(currentArea.id) : "";

  const currentClass = useMemo(
    () =>
      classes.find((c) => String(c.id) === String(selectedClassroomId)) || null,
    [classes, selectedClassroomId]
  );

  const subStrands = useMemo(() => {
    if (!currentArea || !Array.isArray(currentArea.strands)) return [];
    const list = [];
    currentArea.strands.forEach((strand) => {
      (strand.sub_strands || []).forEach((sub) => {
        list.push({
          ...sub,
          clean_title: stripCurriculumNumbering(sub.title),
          strand_title: stripCurriculumNumbering(strand.title),
        });
      });
    });
    return list;
  }, [currentArea]);

  const entries = useMemo(
    () => normalizeSchemeEntriesPostBreak(activeScheme?.entries || [], term),
    [activeScheme, term]
  );

  function handleClassChange(nextClassId) {
    setSelectedClassroomId(nextClassId);
    const chosen = classes.find((c) => String(c.id) === String(nextClassId));
    const inferred = chosen ? extractGradeFromClassName(chosen.name) : "";
    if (inferred) {
      setSelectedGrade(inferred);
      setLessonForm((prev) => ({ ...prev, sub_strand_id: "" }));
      setRowForm((prev) => ({ ...prev, sub_strand_id: "" }));
      setProgressSubStrandId("");
    }
  }

  function handleGradeChange(nextGrade) {
    setSelectedGrade(normalizeGradeLabel(nextGrade));
    setSelectedAreaKey("");
    setLessonForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setRowForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setProgressSubStrandId("");
  }

  function handleAreaDropdownChange(nextKey) {
    setSelectedAreaKey(nextKey);
    const chosen = levelAreaOptions.find((opt) => opt.key === nextKey);
    if (chosen) {
      setSchemeForm((prev) => ({
        ...prev,
        lessons_per_week:
          chosen.lessons_per_week ||
          getDefaultLessonsPerWeek(
            selectedGrade,
            chosen.name,
            rationalizedByLevel
          ),
      }));
    }
    setLessonForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setRowForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setProgressSubStrandId("");
  }

  function applySubStrandDefaults(subStrandId) {
    const found = subStrands.find((s) => String(s.id) === String(subStrandId));
    if (!found) {
      setLessonForm((prev) => ({ ...prev, sub_strand_id: subStrandId }));
      return;
    }
    const drafted = buildLocalLessonDraft(
      found,
      currentArea?.name,
      currentClass?.name,
      schoolName
    );
    setLessonForm((prev) => ({
      ...prev,
      sub_strand_id: String(subStrandId),
      ...drafted,
    }));
    setRowForm((prev) => ({
      ...prev,
      sub_strand_id: String(subStrandId),
      topic_or_work_done: prev.topic_or_work_done || found.clean_title,
      remarks:
        prev.remarks ||
        (found.learning_outcomes
          ? `Outcome focus: ${formatSampleOutcomes(found.learning_outcomes, found.clean_title, currentArea?.name)}`
          : "Completed per KICD rationalized sub-strand plan."),
    }));
  }

  async function handleAiDraftLesson() {
    const chosenSub =
      subStrands.find((s) => String(s.id) === String(lessonForm.sub_strand_id)) ||
      subStrands[0] ||
      null;

    setDraftingAi(true);
    try {
      const res = await apiRequest(`${apiBase}/tools/lesson-plans/ai-draft/`, {
        method: "POST",
        body: JSON.stringify({
          classroom: selectedClassroomId ? Number(selectedClassroomId) : null,
          area: selectedAreaId ? Number(selectedAreaId) : null,
          area_name: currentArea?.name || "",
          grade_label: selectedGrade,
          sub_strand: chosenSub ? Number(chosenSub.id) : null,
          duration_minutes: Number(lessonForm.duration_minutes) || 35,
          school_name: schoolName,
        }),
      });
      if (res?.draft) {
        setLessonForm((prev) => ({
          ...prev,
          sub_strand_id: chosenSub ? String(chosenSub.id) : prev.sub_strand_id,
          ...res.draft,
          learning_objectives: formatSampleOutcomes(
            res.draft.learning_objectives || "",
            chosenSub?.clean_title || currentArea?.name || "",
            currentArea?.name || ""
          ),
        }));
        showNotice(
          "success",
          res.ai_assisted
            ? "AI drafted lesson activities from KICD rationalized outcomes."
            : "Populated structured KICD CBC lesson draft."
        );
      }
    } catch {
      const drafted = buildLocalLessonDraft(
        chosenSub,
        currentArea?.name,
        currentClass?.name,
        schoolName
      );
      setLessonForm((prev) => ({
        ...prev,
        sub_strand_id: chosenSub ? String(chosenSub.id) : prev.sub_strand_id,
        ...drafted,
      }));
      showNotice("success", "Populated lesson plan from CBC sub-strand data.");
    } finally {
      setDraftingAi(false);
    }
  }

  useEffect(() => {
    if (!selectedAreaId) {
      setSchemes([]);
      setActiveScheme(null);
      setLessonPlans([]);
      setRecordsOfWork([]);
      return;
    }
    let active = true;

    async function loadWorkflowData() {
      const params = new URLSearchParams({
        area: selectedAreaId,
        academic_year: String(academicYear),
        term,
      });
      if (selectedClassroomId) params.set("classroom", selectedClassroomId);

      try {
        const [schemesRes, plansRes, rowRes] = await Promise.all([
          apiRequest(`${apiBase}/tools/schemes/?${params.toString()}`).catch(
            () => []
          ),
          apiRequest(`${apiBase}/tools/lesson-plans/?${params.toString()}`).catch(
            () => []
          ),
          apiRequest(
            `${apiBase}/tools/records-of-work/?${params.toString()}`
          ).catch(() => []),
        ]);
        if (!active) return;

        const schemeList = Array.isArray(schemesRes)
          ? schemesRes
          : schemesRes.results || [];
        const planList = Array.isArray(plansRes)
          ? plansRes
          : plansRes.results || [];
        const rowList = Array.isArray(rowRes) ? rowRes : rowRes.results || [];

        setSchemes(schemeList);
        setActiveScheme(schemeList[0] || null);
        setEditingEntryId(null);
        setLessonPlans(planList);
        setRecordsOfWork(rowList);
      } catch {
        // Keep existing state
      }
    }

    loadWorkflowData();
    return () => {
      active = false;
    };
  }, [apiBase, selectedAreaId, selectedClassroomId, academicYear, term]);

  useEffect(() => {
    if (!selectedClassroomId || !currentArea) {
      setStudents([]);
      return;
    }
    let active = true;

    async function loadRoster() {
      const params = new URLSearchParams({
        classroom: selectedClassroomId,
        term,
        year: String(academicYear),
      });
      if (selectedAreaId) params.set("area", selectedAreaId);
      if (progressSubStrandId) params.set("sub_strand", progressSubStrandId);

      try {
        const data = await apiRequest(
          `${apiBase}/tools/learner-progress/?${params.toString()}`
        );
        if (!active) return;
        const roster = Array.isArray(data?.roster) ? data.roster : [];
        setStudents(
          roster.map((r) => ({
            id: r.student_id,
            full_name: r.student_name,
            admission_number: r.admission_number,
          }))
        );

        const nextDrafts = {};
        roster.forEach((r) => {
          nextDrafts[r.student_id] = {
            rating_or_level: r.rating_or_level || "ME",
            score_percent: r.score_percent ?? "",
            teacher_comment: r.teacher_comment || "",
          };
        });
        setProgressDrafts(nextDrafts);
      } catch {
        if (active) setStudents([]);
      }
    }

    loadRoster();
    return () => {
      active = false;
    };
  }, [
    apiBase,
    selectedClassroomId,
    selectedAreaId,
    currentArea,
    progressSubStrandId,
    term,
    academicYear,
  ]);

  async function handleSelectScheme(schemeId) {
    try {
      const detail = await apiRequest(`${apiBase}/tools/schemes/${schemeId}/`);
      setActiveScheme(detail);
      setEditingEntryId(null);
    } catch (err) {
      showNotice("error", `Could not load scheme details: ${err.message}`);
    }
  }

  async function handleCreateScheme(e) {
    e.preventDefault();
    if (!selectedClassroomId || !currentArea) {
      showNotice("error", "Please select a class and a learning area.");
      return;
    }
    setSavingScheme(true);
    try {
      const payload = {
        classroom: Number(selectedClassroomId),
        academic_year: Number(academicYear),
        term,
        start_date: schemeForm.start_date,
        end_date: schemeForm.end_date,
        lessons_per_week: Number(schemeForm.lessons_per_week) || 4,
        area_name: currentArea.name,
        grade_label: selectedGrade,
      };
      if (selectedAreaId) {
        payload.area = Number(selectedAreaId);
      }

      const created = await apiRequest(`${apiBase}/tools/schemes/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setActiveScheme(created);
      setEditingEntryId(null);
      setSchemes((prev) => [
        created,
        ...prev.filter((s) => s.id !== created.id),
      ]);
      if (created.area && !selectedAreaId) {
        setAreas((prev) => {
          if (prev.some((a) => a.id === created.area)) return prev;
          return [
            ...prev,
            {
              id: created.area,
              name: currentArea.name,
              grade_label: selectedGrade,
              level_label: currentLevel,
              strands: [],
            },
          ];
        });
        setSelectedAreaKey(`db:${created.area}`);
      }
      showNotice(
        "success",
        `Generated scheme${planTitle ? ` "${planTitle}"` : ""} with calendar breaks applied.`
      );
    } catch (err) {
      showNotice("error", `Scheme creation failed: ${err.message}`);
    } finally {
      setSavingScheme(false);
    }
  }

  function getEntryRowValues(entry, lastStrandRef) {
    const isOpeningRev =
      Number(entry.week_number) === 1 && Number(entry.lesson_number) === 1;
    const rawSubTitle = isOpeningRev
      ? "Revision of Previous Work"
      : entry.sub_strand_title ||
        (typeof entry.sub_strand === "object"
          ? entry.sub_strand?.title
          : entry.sub_strand) ||
        "-";
    const subTitle = stripCurriculumNumbering(rawSubTitle);

    const rawStrand = isOpeningRev
      ? "REVISION"
      : stripCurriculumNumbering(
          entry.strand_title ||
            (typeof entry.sub_strand === "object"
              ? entry.sub_strand?.strand?.title
              : "") ||
            ""
        );

    let strandDisplay = "";
    if (
      rawStrand &&
      rawStrand.toLowerCase() !==
        String(lastStrandRef.current || "").toLowerCase()
    ) {
      strandDisplay = rawStrand.toUpperCase();
      lastStrandRef.current = rawStrand;
    }

    const outcomesText = formatSampleOutcomes(
      entry.specific_learning_outcomes || "",
      subTitle,
      currentArea?.name || ""
    );
    const expText = formatSampleExperiences(
      entry.learning_experiences || "",
      subTitle
    );
    const kiqText = isOpeningRev
      ? "Which previous concepts and skills do we need to review to get ready for this term?"
      : formatSampleKeyInquiry(entry.key_inquiry_questions || "", subTitle);
    const resList = formatSampleResources(
      entry,
      currentArea?.name || "",
      selectedGrade
    );
    const assList = formatSampleAssessment(entry.assessment_method);

    return {
      isOpeningRev,
      subTitle,
      rawStrand,
      strandDisplay,
      outcomesText,
      expText,
      kiqText,
      resList,
      assList,
    };
  }

  function startEditingEntry(entry) {
    const rawSubTitle =
      entry.sub_strand_title ||
      (typeof entry.sub_strand === "object"
        ? entry.sub_strand?.title
        : entry.sub_strand) ||
      "";
    const subTitle = stripCurriculumNumbering(rawSubTitle);
    setEditingEntryId(entry.id);
    setEntryDraft({
      specific_learning_outcomes: formatSampleOutcomes(
        entry.specific_learning_outcomes || "",
        subTitle,
        currentArea?.name || ""
      ),
      learning_experiences: formatSampleExperiences(
        entry.learning_experiences || "",
        subTitle
      ),
      assessment_method: formatSampleAssessment(entry.assessment_method).join(
        "\n"
      ),
      reflection: entry.reflection || "",
    });
  }

  function cancelEditingEntry() {
    setEditingEntryId(null);
    setEntryDraft({
      specific_learning_outcomes: "",
      learning_experiences: "",
      assessment_method: "",
      reflection: "",
    });
  }

  async function handleSaveEntryEdit(entryId) {
    setSavingEntryId(entryId);
    const normalizedDraft = {
      ...entryDraft,
      specific_learning_outcomes: formatSampleOutcomes(
        entryDraft.specific_learning_outcomes,
        currentArea?.name || "",
        currentArea?.name || ""
      ),
    };
    try {
      const updated = await apiRequest(
        `${apiBase}/tools/scheme-entries/${entryId}/`,
        {
          method: "PATCH",
          body: JSON.stringify(normalizedDraft),
        }
      );
      setActiveScheme((prev) => {
        if (!prev?.entries) return prev;
        return {
          ...prev,
          entries: prev.entries.map((item) =>
            item.id === entryId
              ? { ...item, ...updated, ...normalizedDraft }
              : item
          ),
        };
      });
      setEditingEntryId(null);
      showNotice("success", "Updated scheme entry.");
    } catch (err) {
      showNotice("error", `Could not update scheme entry: ${err.message}`);
    } finally {
      setSavingEntryId(null);
    }
  }

  function handleInlineReflectionChange(entryId, reflectionValue) {
    setActiveScheme((prev) => {
      if (!prev?.entries) return prev;
      return {
        ...prev,
        entries: prev.entries.map((item) =>
          item.id === entryId ? { ...item, reflection: reflectionValue } : item
        ),
      };
    });
  }

  async function handleInlineReflectionSave(entryId, reflectionValue) {
    try {
      await apiRequest(`${apiBase}/tools/scheme-entries/${entryId}/`, {
        method: "PATCH",
        body: JSON.stringify({ reflection: reflectionValue }),
      });
    } catch {
      // Retain local reflection input
    }
  }

  async function handleExportSchemeDocx() {
    if (!activeScheme?.id) {
      showNotice("error", "No generated scheme available to export as Word.");
      return;
    }
    setExportingDocx(true);
    try {
      const params = new URLSearchParams();
      if (schoolName.trim()) params.set("school_name", schoolName.trim());
      if (teacherName.trim()) params.set("teacher_name", teacherName.trim());
      if (tscNumber.trim()) params.set("tsc_number", tscNumber.trim());
      if (teacherGender.trim()) params.set("gender", teacherGender.trim());
      if (planTitle.trim()) params.set("title", planTitle.trim());
      const query = params.toString() ? `?${params.toString()}` : "";

      const res = await fetch(
        `${apiBase}/tools/schemes/${activeScheme.id}/export-docx/${query}`,
        {
          method: "GET",
          headers: { ...getAuthHeaders(false) },
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail || `Word (.docx) export failed (${res.status})`
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const slug = (
        planTitle.trim() ||
        `${selectedGrade}-${currentArea?.name || "scheme"}-${term}-${academicYear}`
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = url;
      link.setAttribute("download", `${slug || "scheme-of-work"}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice("success", "Exported Scheme of Work as a Word document (.docx).");
    } catch (err) {
      showNotice("error", `Word export error: ${err.message}`);
    } finally {
      setExportingDocx(false);
    }
  }

  function handleExportSchemeCsv() {
    if (!entries.length) {
      showNotice("error", "No scheme entries available to export.");
      return;
    }
    const heading =
      planTitle.trim() ||
      `${selectedGrade} ${currentArea?.name || "LEARNING AREA"} SCHEMES OF WORK (${term} ${academicYear})`;
    const lastStrandRef = { current: "" };
    const rows = [
      SCHEME_HEADERS,
      ...entries.map((entry) => {
        if (entry.is_holiday_or_break) {
          lastStrandRef.current = "";
          return [
            entry.week_number ?? "",
            "",
            entry.break_label || "HALF TERM",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
          ];
        }
        const rowData = getEntryRowValues(entry, lastStrandRef);

        return [
          entry.week_number ?? "",
          entry.lesson_number ?? "",
          rowData.strandDisplay,
          rowData.subTitle,
          rowData.outcomesText,
          rowData.expText,
          rowData.kiqText,
          rowData.resList.map((r) => `• ${r}`).join("\n"),
          rowData.assList.map((a) => `• ${a}`).join("\n"),
          entry.reflection || "",
        ];
      }),
    ];
    const slug = heading
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    downloadCsvFile(`${slug || "scheme-of-work"}.csv`, rows);
    showNotice("success", "Exported scheme of work to CSV.");
  }

  function handlePrintScheme() {
    if (!entries.length) {
      showNotice("error", "No scheme entries available to print.");
      return;
    }
    const title = planTitle.trim() || "SCHEME OF WORK TEMPLATE";
    const termRoman =
      term === "T1" ? "I" : term === "T2" ? "II" : term === "T3" ? "III" : term;
    const schoolVal = schoolName.trim() || ".................................";
    const teacherVal = teacherName.trim() || ".................................";
    const tscVal = tscNumber.trim() || "......................";
    const genderVal = teacherGender.trim() || "......................";

    const subtitleHtml = `
      <span>SCHOOL: ${escapeHtml(schoolVal)}</span>
      <span>TERM: ${escapeHtml(termRoman)} (${escapeHtml(academicYear)})</span>
      <span>TEACHERS NAME: ${escapeHtml(teacherVal)}</span>
    `;

    const metaTableHtml = `<table class="details-table">
      <tbody>
        <tr class="section-row"><td colspan="2">Administrative Details</td></tr>
        <tr><td><strong>School</strong></td><td>${escapeHtml(schoolVal)}</td></tr>
        <tr><td><strong>Year</strong></td><td>${escapeHtml(academicYear)}</td></tr>
        <tr><td><strong>Term</strong></td><td>Term ${escapeHtml(termRoman)}</td></tr>
        <tr><td><strong>Subject/Learning Area</strong></td><td>${escapeHtml(currentArea?.name || "")}</td></tr>
        <tr><td><strong>Grade</strong></td><td>${escapeHtml(selectedGrade)}</td></tr>
        <tr class="section-row"><td><strong>Teacher's Details</strong></td><td>Name: ${escapeHtml(teacherVal)} &nbsp;&nbsp;&nbsp; TSC: ${escapeHtml(tscVal)} &nbsp;&nbsp;&nbsp; Gender: ${escapeHtml(genderVal)}</td></tr>
      </tbody>
    </table>`;

    const lastStrandRef = { current: "" };
    const tableRows = entries
      .map((entry) => {
        if (entry.is_holiday_or_break) {
          lastStrandRef.current = "";
          return `<tr class="break-row">
            <td>${escapeHtml(entry.week_number ?? "")}</td>
            <td colspan="9">${escapeHtml(entry.break_label || "HALF TERM")}</td>
          </tr>`;
        }
        const rowData = getEntryRowValues(entry, lastStrandRef);
        const resText = rowData.resList.map((r) => `• ${r}`).join("\n");
        const assText = rowData.assList.map((a) => `• ${a}`).join("\n");

        return `<tr>
          <td>${escapeHtml(entry.week_number ?? "")}</td>
          <td>${escapeHtml(entry.lesson_number ?? "")}</td>
          <td><strong>${escapeHtml(rowData.strandDisplay)}</strong></td>
          <td>${escapeHtml(rowData.subTitle)}</td>
          <td>${escapeHtml(rowData.outcomesText)}</td>
          <td>${escapeHtml(rowData.expText)}</td>
          <td>${escapeHtml(rowData.kiqText)}</td>
          <td>${escapeHtml(resText)}</td>
          <td>${escapeHtml(assText)}</td>
          <td>${escapeHtml(entry.reflection || "")}</td>
        </tr>`;
      })
      .join("");

    try {
      openPrintableDocument(
        title,
        subtitleHtml,
        metaTableHtml,
        `<table>
          <thead>
            <tr>
              ${SCHEME_HEADERS.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>`
      );
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleCreateLessonPlan(e) {
    e.preventDefault();
    if (!selectedClassroomId) {
      showNotice("error", "Please select a class first.");
      return;
    }
    setSavingLesson(true);
    try {
      const chosenSub = subStrands.find(
        (s) => String(s.id) === String(lessonForm.sub_strand_id)
      );
      const fallbackDraft = buildLocalLessonDraft(
        chosenSub,
        currentArea?.name,
        currentClass?.name,
        schoolName
      );
      const cleanOutcomes = formatSampleOutcomes(
        lessonForm.learning_objectives || fallbackDraft.learning_objectives,
        chosenSub?.clean_title || currentArea?.name || "",
        currentArea?.name || ""
      );
      const created = await apiRequest(`${apiBase}/tools/lesson-plans/`, {
        method: "POST",
        body: JSON.stringify({
          classroom: Number(selectedClassroomId),
          sub_strand: lessonForm.sub_strand_id
            ? Number(lessonForm.sub_strand_id)
            : null,
          lesson_date: lessonForm.lesson_date,
          duration_minutes: Number(lessonForm.duration_minutes) || 35,
          learning_objectives: cleanOutcomes,
          introduction: lessonForm.introduction || fallbackDraft.introduction,
          lesson_development:
            lessonForm.lesson_development || fallbackDraft.lesson_development,
          conclusion_and_reflection:
            lessonForm.conclusion_and_reflection ||
            fallbackDraft.conclusion_and_reflection,
          resources_and_notes:
            lessonForm.resources_and_notes || fallbackDraft.resources_and_notes,
        }),
      });
      setLessonPlans((prev) => [created, ...prev]);
      showNotice("success", "Lesson plan saved.");
    } catch (err) {
      showNotice("error", `Failed to save lesson plan: ${err.message}`);
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleDeleteLessonPlan(planId) {
    try {
      await apiRequest(`${apiBase}/tools/lesson-plans/${planId}/`, {
        method: "DELETE",
      });
      setLessonPlans((prev) => prev.filter((item) => item.id !== planId));
      showNotice("success", "Deleted lesson plan.");
    } catch (err) {
      showNotice("error", `Could not delete lesson plan: ${err.message}`);
    }
  }

  function handleExportLessonPlansCsv() {
    if (!lessonPlans.length) {
      showNotice("error", "No saved lesson plans to export.");
      return;
    }
    const rows = [
      [
        "Lesson Date",
        "Duration (mins)",
        "Learning Objectives",
        "Introduction",
        "Lesson Development",
        "Conclusion & Reflection",
        "Resources & Notes",
      ],
      ...lessonPlans.map((plan) => [
        plan.lesson_date || "",
        plan.duration_minutes ?? "",
        plan.learning_objectives || "",
        plan.introduction || "",
        plan.lesson_development || "",
        plan.conclusion_and_reflection || "",
        plan.resources_and_notes || "",
      ]),
    ];
    downloadCsvFile(
      `lesson-plans-${selectedGrade || "cbc"}-${term}-${academicYear}.csv`.toLowerCase(),
      rows
    );
    showNotice("success", "Exported lesson plans to CSV.");
  }

  function handlePrintLessonPlans() {
    if (!lessonPlans.length) {
      showNotice("error", "No saved lesson plans to print.");
      return;
    }
    const title =
      planTitle.trim() ||
      `Lesson Plans — ${currentClass?.name || ""} ${currentArea?.name || ""}`.trim();
    const subtitleHtml = `
      <span>SCHOOL: ${escapeHtml(schoolName.trim() || ".................................")}</span>
      <span>TERM: ${escapeHtml(term)} ${escapeHtml(academicYear)}</span>
      <span>TEACHERS NAME: ${escapeHtml(teacherName.trim() || ".................................")}</span>
    `;

    const cardsHtml = lessonPlans
      .map(
        (plan) => `<div class="plan-card">
          <h2>${escapeHtml(plan.lesson_date || "")} (${escapeHtml(plan.duration_minutes || 35)} mins)</h2>
          <div class="plan-field"><strong>Learning Objectives:</strong> ${escapeHtml(plan.learning_objectives || "-")}</div>
          <div class="plan-field"><strong>Introduction:</strong> ${escapeHtml(plan.introduction || "-")}</div>
          <div class="plan-field"><strong>Lesson Development:</strong> ${escapeHtml(plan.lesson_development || "-")}</div>
          <div class="plan-field"><strong>Conclusion &amp; Reflection:</strong> ${escapeHtml(plan.conclusion_and_reflection || "-")}</div>
          <div class="plan-field"><strong>Resources &amp; Notes:</strong> ${escapeHtml(plan.resources_and_notes || "-")}</div>
        </div>`
      )
      .join("");

    try {
      openPrintableDocument(title, subtitleHtml, "", cardsHtml);
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleCreateRecordOfWork(e) {
    e.preventDefault();
    if (!selectedClassroomId || !currentArea) {
      showNotice("error", "Please select a class and a learning area.");
      return;
    }
    setSavingRow(true);
    try {
      const chosenSub = subStrands.find(
        (s) => String(s.id) === String(rowForm.sub_strand_id)
      );
      const topicValue =
        stripCurriculumNumbering(rowForm.topic_or_work_done).trim() ||
        chosenSub?.clean_title ||
        currentArea?.name ||
        "Sub-Strand Lesson";

      const payload = {
        classroom: Number(selectedClassroomId),
        sub_strand: rowForm.sub_strand_id
          ? Number(rowForm.sub_strand_id)
          : null,
        date_taught: rowForm.date_taught,
        topic_or_work_done: topicValue,
        status: rowForm.status,
        remarks:
          rowForm.remarks ||
          (chosenSub?.learning_outcomes
            ? `Outcomes addressed: ${formatSampleOutcomes(chosenSub.learning_outcomes, chosenSub.clean_title, currentArea?.name)}`
            : ""),
        area_name: currentArea.name,
        grade_label: selectedGrade,
      };
      if (selectedAreaId) {
        payload.area = Number(selectedAreaId);
      }

      const created = await apiRequest(`${apiBase}/tools/records-of-work/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setRecordsOfWork((prev) => [created, ...prev]);
      setRowForm((prev) => ({ ...prev, topic_or_work_done: "", remarks: "" }));
      showNotice("success", "Record of work entry logged.");
    } catch (err) {
      showNotice("error", `Failed to log record of work: ${err.message}`);
    } finally {
      setSavingRow(false);
    }
  }

  async function handleDeleteRecordOfWork(rowId) {
    try {
      await apiRequest(`${apiBase}/tools/records-of-work/${rowId}/`, {
        method: "DELETE",
      });
      setRecordsOfWork((prev) => prev.filter((item) => item.id !== rowId));
      showNotice("success", "Deleted record of work entry.");
    } catch (err) {
      showNotice("error", `Could not delete record of work: ${err.message}`);
    }
  }

  function handleExportRecordsCsv() {
    if (!recordsOfWork.length) {
      showNotice("error", "No records of work to export.");
      return;
    }
    const rows = [
      ["Date Taught", "Topic / Work Done", "Status", "Remarks"],
      ...recordsOfWork.map((item) => [
        item.date_taught || "",
        item.topic_or_work_done || "",
        item.status || "",
        item.remarks || "",
      ]),
    ];
    downloadCsvFile(
      `records-of-work-${selectedGrade || "cbc"}-${term}-${academicYear}.csv`.toLowerCase(),
      rows
    );
    showNotice("success", "Exported records of work to CSV.");
  }

  function updateStudentDraft(studentId, field, value) {
    setProgressDrafts((prev) => ({
      ...prev,
      [studentId]: {
        rating_or_level: "ME",
        score_percent: "",
        teacher_comment: "",
        ...(prev[studentId] || {}),
        [field]: value,
      },
    }));
  }

  function handleApplyBulkRating() {
    if (!students.length) return;
    setProgressDrafts((prev) => {
      const next = { ...prev };
      students.forEach((st) => {
        next[st.id] = {
          rating_or_level: bulkRating,
          score_percent: next[st.id]?.score_percent ?? "",
          teacher_comment: next[st.id]?.teacher_comment || "",
        };
      });
      return next;
    });
    showNotice("success", `Set all ${students.length} learners to ${bulkRating}.`);
  }

  function handleClearScores() {
    if (!students.length) return;
    setProgressDrafts((prev) => {
      const next = { ...prev };
      students.forEach((st) => {
        next[st.id] = {
          rating_or_level: next[st.id]?.rating_or_level || "ME",
          score_percent: "",
          teacher_comment: next[st.id]?.teacher_comment || "",
        };
      });
      return next;
    });
  }

  async function handleSaveLearnerProgress(e) {
    e.preventDefault();
    if (!selectedClassroomId || !currentArea) {
      showNotice("error", "Please select a class and a learning area.");
      return;
    }
    if (!students.length) {
      showNotice("error", "No learners found for the selected class.");
      return;
    }

    setSavingProgress(true);
    try {
      const records = students.map((st) => {
        const draft = progressDrafts[st.id] || {};
        return {
          student_id: st.id,
          rating_or_level: draft.rating_or_level || "ME",
          score_percent:
            draft.score_percent !== "" && draft.score_percent !== undefined
              ? Number(draft.score_percent)
              : null,
          teacher_comment: draft.teacher_comment || "",
        };
      });

      const payload = {
        classroom: Number(selectedClassroomId),
        sub_strand: progressSubStrandId ? Number(progressSubStrandId) : null,
        term,
        academic_year: Number(academicYear),
        records,
        area_name: currentArea.name,
        grade_label: selectedGrade,
      };
      if (selectedAreaId) {
        payload.area = Number(selectedAreaId);
      }

      await apiRequest(`${apiBase}/tools/learner-progress/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showNotice("success", `Saved progress for ${records.length} learner(s).`);
    } catch (err) {
      showNotice("error", `Failed to save learner progress: ${err.message}`);
    } finally {
      setSavingProgress(false);
    }
  }

  if (loadingCatalog) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          Loading CBC curriculum catalog &amp; calendar schedule...
        </div>
      </div>
    );
  }

  const isTermThree = String(term || "").toUpperCase() === "T3";
  const activeBreaks = calendarEvents.filter((ev) => {
    if (
      Number(ev.academic_year) !== Number(academicYear) ||
      ev.term !== term ||
      !ev.blocks_teaching
    ) {
      return false;
    }
    if (isTermThree && isHalfTermCalendarEvent(ev)) {
      return false;
    }
    return true;
  });
  const termRoman =
    term === "T1" ? "I" : term === "T2" ? "II" : term === "T3" ? "III" : term;

  const lastRenderedStrandRef = { current: "" };

  return (
    <div style={styles.page}>
      <div style={styles.headerCard}>
        <div>
          <span style={styles.badge}>
            KICD Rationalized CBC • {currentLevel} ({selectedGrade})
          </span>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
            Teacher Planning &amp; Assessment Tools
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b" }}>
            Standardized CBC schemes, lesson plans, records of work, and
            learner progress aligned with KICD rationalized learning areas.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[
            { id: "schemes", label: "Schemes of Work" },
            { id: "lessons", label: "Lesson Plans" },
            { id: "row", label: "Records of Work" },
            { id: "progress", label: "Learner Progress" },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: "9px 14px",
                  borderRadius: 9,
                  border: active ? "1px solid #1e1b4b" : "1px solid #e2e8f0",
                  background: active ? "#1e1b4b" : "#f8fafc",
                  color: active ? "#ffffff" : "#334155",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          role="alert"
          style={{
            padding: "12px 16px",
            borderRadius: 10,
            background: banner.type === "error" ? "#fef2f2" : "#f0fdf4",
            border: `1px solid ${banner.type === "error" ? "#fecaca" : "#bbf7d0"}`,
            color: banner.type === "error" ? "#991b1b" : "#166534",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={styles.secondaryBtn}
          >
            Dismiss
          </button>
        </div>
      )}

      <div style={styles.card}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "#64748b",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            marginBottom: 10,
          }}
        >
          Administrative &amp; Teacher&apos;s Details (Auto-Defaulted If Left Blank)
        </div>
        <div style={styles.grid}>
          <label style={styles.field}>
            <span>School</span>
            <input
              type="text"
              style={styles.control}
              placeholder="e.g. Ngegu Junior School"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Teacher&apos;s Name</span>
            <input
              type="text"
              style={styles.control}
              placeholder="e.g. M. Kamau"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>TSC Number</span>
            <input
              type="text"
              style={styles.control}
              placeholder="e.g. 123456"
              value={tscNumber}
              onChange={(e) => setTscNumber(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Gender</span>
            <input
              type="text"
              style={styles.control}
              placeholder="e.g. Male / Female"
              value={teacherGender}
              onChange={(e) => setTeacherGender(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Plan / Scheme Title</span>
            <input
              type="text"
              style={styles.control}
              placeholder="SCHEME OF WORK TEMPLATE"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div style={styles.card}>
        <div style={styles.grid}>
          <label style={styles.field}>
            <span>Class</span>
            <select
              style={styles.control}
              value={selectedClassroomId}
              onChange={(e) => handleClassChange(e.target.value)}
            >
              <option value="">Select Class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>

          <label style={styles.field}>
            <span>Grade Level ({currentLevel})</span>
            <select
              style={styles.control}
              value={selectedGrade}
              onChange={(e) => handleGradeChange(e.target.value)}
            >
              {grades.map((g) => (
                <option key={g} value={g}>
                  {g} ({getCbcLevelForGrade(g)})
                </option>
              ))}
            </select>
          </label>

          <label style={styles.field}>
            <span>Learning Area ({currentLevel})</span>
            <select
              style={styles.control}
              value={selectedAreaKey}
              onChange={(e) => handleAreaDropdownChange(e.target.value)}
            >
              {levelAreaOptions.map((area) => (
                <option key={area.key} value={area.key}>
                  {area.name} ({selectedGrade})
                </option>
              ))}
            </select>
          </label>

          <label style={styles.field}>
            <span>Academic Year</span>
            <input
              type="number"
              style={styles.control}
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Term</span>
            <select
              style={styles.control}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            >
              <option value="T1">Term 1 (T1)</option>
              <option value="T2">Term 2 (T2)</option>
              <option value="T3">Term 3 (T3)</option>
            </select>
          </label>
        </div>
      </div>

      {activeTab === "schemes" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form onSubmit={handleCreateScheme} style={styles.card}>
            <div style={styles.grid}>
              <label style={styles.field}>
                <span>Start Date</span>
                <input
                  type="date"
                  style={styles.control}
                  value={schemeForm.start_date}
                  onChange={(e) =>
                    setSchemeForm((prev) => ({
                      ...prev,
                      start_date: e.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label style={styles.field}>
                <span>End Date</span>
                <input
                  type="date"
                  style={styles.control}
                  value={schemeForm.end_date}
                  onChange={(e) =>
                    setSchemeForm((prev) => ({
                      ...prev,
                      end_date: e.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label style={styles.field}>
                <span>Lessons / Week</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  style={styles.control}
                  value={schemeForm.lessons_per_week}
                  onChange={(e) =>
                    setSchemeForm((prev) => ({
                      ...prev,
                      lessons_per_week: e.target.value,
                    }))
                  }
                  required
                />
              </label>

              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <button
                  type="submit"
                  style={{
                    ...styles.primaryBtn,
                    opacity:
                      savingScheme || !selectedClassroomId || !currentArea
                        ? 0.55
                        : 1,
                  }}
                  disabled={
                    savingScheme || !selectedClassroomId || !currentArea
                  }
                >
                  {savingScheme ? "Generating..." : "Generate Scheme"}
                </button>
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px solid #f1f5f9",
                fontSize: 12,
                color: "#475569",
              }}
            >
              <strong>
                Teaching Blocks ({academicYear} {term}):
              </strong>{" "}
              {activeBreaks.length > 0
                ? activeBreaks
                    .map(
                      (ev) => `${ev.title} (${ev.start_date} to ${ev.end_date})`
                    )
                    .join(" • ")
                : isTermThree
                  ? "No half-term break in Term 3; no other teaching-blocking events configured."
                  : "No teaching-blocking events configured for this term."}
            </div>
          </form>

          {schemes.length > 1 && (
            <div style={{ ...styles.card, padding: "12px 18px" }}>
              <label
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "center",
                  flexWrap: "wrap",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span>Saved Schemes:</span>
                <select
                  style={styles.control}
                  value={activeScheme?.id || ""}
                  onChange={(e) => handleSelectScheme(e.target.value)}
                >
                  {schemes.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} - {s.area_name || ""} ({s.term} {s.academic_year})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {entries.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <strong style={{ fontSize: 14 }}>
                  Scheme Entries ({entries.length})
                </strong>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    style={{
                      ...styles.primaryBtn,
                      padding: "8px 14px",
                      fontSize: 12,
                      opacity: exportingDocx ? 0.65 : 1,
                    }}
                    disabled={exportingDocx}
                    onClick={handleExportSchemeDocx}
                  >
                    {exportingDocx ? "Exporting .docx..." : "Export Word (.docx)"}
                  </button>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    onClick={handleExportSchemeCsv}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    onClick={handlePrintScheme}
                  >
                    Print Scheme
                  </button>
                </div>
              </div>

              <div style={{ ...styles.sampleTableWrap, padding: 12 }}>
                <div
                  style={{
                    padding: "4px 4px 10px",
                    textAlign: "center",
                    fontSize: 16,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "#000000",
                  }}
                >
                  {planTitle.trim() || "SCHEME OF WORK TEMPLATE"}
                </div>

                <table style={styles.detailsTable}>
                  <tbody>
                    <tr style={{ background: "#f1f5f9" }}>
                      <td colSpan={2} style={styles.detailsLabelTd}>
                        Administrative Details
                      </td>
                    </tr>
                    <tr>
                      <td style={styles.detailsLabelTd}>School</td>
                      <td style={styles.detailsValueTd}>
                        {schoolName.trim() || "................................."}
                      </td>
                    </tr>
                    <tr>
                      <td style={styles.detailsLabelTd}>Year</td>
                      <td style={styles.detailsValueTd}>{academicYear}</td>
                    </tr>
                    <tr>
                      <td style={styles.detailsLabelTd}>Term</td>
                      <td style={styles.detailsValueTd}>Term {termRoman}</td>
                    </tr>
                    <tr>
                      <td style={styles.detailsLabelTd}>
                        Subject/Learning Area
                      </td>
                      <td style={styles.detailsValueTd}>
                        {currentArea?.name || ""}
                      </td>
                    </tr>
                    <tr>
                      <td style={styles.detailsLabelTd}>Grade</td>
                      <td style={styles.detailsValueTd}>{selectedGrade}</td>
                    </tr>
                    <tr style={{ background: "#f1f5f9" }}>
                      <td style={styles.detailsLabelTd}>Teacher&apos;s Details</td>
                      <td style={styles.detailsValueTd}>
                        Name:{" "}
                        {teacherName.trim() || "................................."}
                        &nbsp;&nbsp;&nbsp;TSC:{" "}
                        {tscNumber.trim() || "......................"}
                        &nbsp;&nbsp;&nbsp;Gender:{" "}
                        {teacherGender.trim() || "......................"}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table style={styles.sampleTable}>
                  <thead>
                    <tr>
                      <th style={{ ...styles.sampleTh, width: 48 }}>Week</th>
                      <th style={{ ...styles.sampleTh, width: 54 }}>Lesson</th>
                      <th style={{ ...styles.sampleTh, width: 125 }}>Strand</th>
                      <th style={{ ...styles.sampleTh, width: 130 }}>
                        Sub Strand
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 230 }}>
                        Lesson Learning Outcomes
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 185 }}>
                        Learning Experiences
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 140 }}>
                        Key Inquiry Questions(KIQ)
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 165 }}>
                        Learning Resources
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 125 }}>
                        Assessment
                      </th>
                      <th style={{ ...styles.sampleTh, minWidth: 120 }}>
                        Reflection
                      </th>
                      <th style={{ ...styles.sampleTh, width: 70 }}>Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry) => {
                      if (entry.is_holiday_or_break) {
                        lastRenderedStrandRef.current = "";
                        return (
                          <tr
                            key={entry.id}
                            style={{ background: "#fef9c3" }}
                          >
                            <td
                              style={{
                                ...styles.sampleTd,
                                fontWeight: 700,
                                textAlign: "center",
                              }}
                            >
                              {entry.week_number}
                            </td>
                            <td
                              colSpan={10}
                              style={{
                                ...styles.sampleTd,
                                fontWeight: 700,
                                textAlign: "center",
                              }}
                            >
                              {entry.break_label || "HALF TERM"}
                            </td>
                          </tr>
                        );
                      }

                      const isEditing = editingEntryId === entry.id;
                      const rowData = getEntryRowValues(
                        entry,
                        lastRenderedStrandRef
                      );

                      return (
                        <tr key={entry.id} style={{ background: "#ffffff" }}>
                          <td
                            style={{
                              ...styles.sampleTd,
                              fontWeight: 700,
                              textAlign: "center",
                            }}
                          >
                            {entry.week_number}
                          </td>
                          <td
                            style={{
                              ...styles.sampleTd,
                              textAlign: "center",
                            }}
                          >
                            {entry.lesson_number}
                          </td>
                          <td
                            style={{
                              ...styles.sampleTd,
                              fontWeight: 700,
                              textTransform: "uppercase",
                            }}
                          >
                            {rowData.strandDisplay}
                          </td>
                          <td style={styles.sampleTd}>{rowData.subTitle}</td>
                          <td
                            style={{
                              ...styles.sampleTd,
                              whiteSpace: "pre-line",
                            }}
                          >
                            {isEditing ? (
                              <textarea
                                rows={5}
                                style={{ ...styles.control, width: "100%" }}
                                value={entryDraft.specific_learning_outcomes}
                                onChange={(e) =>
                                  setEntryDraft((prev) => ({
                                    ...prev,
                                    specific_learning_outcomes: e.target.value,
                                  }))
                                }
                              />
                            ) : (
                              rowData.outcomesText
                            )}
                          </td>
                          <td
                            style={{
                              ...styles.sampleTd,
                              whiteSpace: "pre-line",
                            }}
                          >
                            {isEditing ? (
                              <textarea
                                rows={4}
                                style={{ ...styles.control, width: "100%" }}
                                value={entryDraft.learning_experiences}
                                onChange={(e) =>
                                  setEntryDraft((prev) => ({
                                    ...prev,
                                    learning_experiences: e.target.value,
                                  }))
                                }
                              />
                            ) : (
                              rowData.expText
                            )}
                          </td>
                          <td
                            style={{
                              ...styles.sampleTd,
                              whiteSpace: "pre-line",
                            }}
                          >
                            {rowData.kiqText}
                          </td>
                          <td style={styles.sampleTd}>
                            <ul
                              style={{
                                margin: 0,
                                paddingLeft: 14,
                                listStyleType: "disc",
                              }}
                            >
                              {rowData.resList.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </td>
                          <td style={styles.sampleTd}>
                            {isEditing ? (
                              <textarea
                                rows={4}
                                style={{ ...styles.control, width: "100%" }}
                                value={entryDraft.assessment_method}
                                onChange={(e) =>
                                  setEntryDraft((prev) => ({
                                    ...prev,
                                    assessment_method: e.target.value,
                                  }))
                                }
                              />
                            ) : (
                              <ul
                                style={{
                                  margin: 0,
                                  paddingLeft: 14,
                                  listStyleType: "disc",
                                }}
                              >
                                {rowData.assList.map((item, idx) => (
                                  <li key={idx}>{item}</li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td style={styles.sampleTd}>
                            <textarea
                              rows={4}
                              style={{
                                width: "100%",
                                border: "1px solid #cbd5e1",
                                borderRadius: 4,
                                padding: 4,
                                fontSize: 11,
                                color: "#000000",
                                background: "#ffffff",
                              }}
                              value={
                                isEditing
                                  ? entryDraft.reflection
                                  : entry.reflection || ""
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (isEditing) {
                                  setEntryDraft((prev) => ({
                                    ...prev,
                                    reflection: val,
                                  }));
                                } else {
                                  handleInlineReflectionChange(entry.id, val);
                                }
                              }}
                              onBlur={(e) => {
                                if (!isEditing) {
                                  handleInlineReflectionSave(
                                    entry.id,
                                    e.target.value
                                  );
                                }
                              }}
                            />
                          </td>
                          <td style={{ ...styles.sampleTd, whiteSpace: "nowrap" }}>
                            {isEditing ? (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 4,
                                }}
                              >
                                <button
                                  type="button"
                                  style={{
                                    ...styles.primaryBtn,
                                    padding: "5px 8px",
                                    fontSize: 11,
                                  }}
                                  disabled={savingEntryId === entry.id}
                                  onClick={() => handleSaveEntryEdit(entry.id)}
                                >
                                  {savingEntryId === entry.id
                                    ? "Saving..."
                                    : "Save"}
                                </button>
                                <button
                                  type="button"
                                  style={{
                                    ...styles.secondaryBtn,
                                    padding: "5px 8px",
                                    fontSize: 11,
                                  }}
                                  onClick={cancelEditingEntry}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                style={{
                                  ...styles.secondaryBtn,
                                  padding: "5px 8px",
                                  fontSize: 11,
                                }}
                                onClick={() => startEditingEntry(entry)}
                              >
                                Edit
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "lessons" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form
            onSubmit={handleCreateLessonPlan}
            style={{
              ...styles.card,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <strong style={{ fontSize: 15 }}>CBC Lesson Plan Builder</strong>
              <button
                type="button"
                style={styles.secondaryBtn}
                onClick={handleAiDraftLesson}
                disabled={draftingAi}
              >
                {draftingAi ? "Drafting..." : "AI Assist Draft"}
              </button>
            </div>

            <div style={styles.grid}>
              <label style={styles.field}>
                <span>Sub-Strand</span>
                <select
                  style={styles.control}
                  value={lessonForm.sub_strand_id}
                  onChange={(e) => applySubStrandDefaults(e.target.value)}
                >
                  <option value="">Select Sub-Strand</option>
                  {subStrands.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.clean_title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={styles.field}>
                <span>Lesson Date</span>
                <input
                  type="date"
                  style={styles.control}
                  value={lessonForm.lesson_date}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      lesson_date: e.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label style={styles.field}>
                <span>Duration (mins)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  style={styles.control}
                  value={lessonForm.duration_minutes}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      duration_minutes: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <label style={styles.field}>
              <span>Lesson Learning Outcomes</span>
              <textarea
                rows={4}
                style={styles.control}
                value={lessonForm.learning_objectives}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    learning_objectives: e.target.value,
                  }))
                }
                required
              />
            </label>

            <label style={styles.field}>
              <span>Introduction / Key Inquiry Question(s)</span>
              <textarea
                rows={2}
                style={styles.control}
                value={lessonForm.introduction}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    introduction: e.target.value,
                  }))
                }
              />
            </label>

            <label style={styles.field}>
              <span>Learning Experiences</span>
              <textarea
                rows={3}
                style={styles.control}
                value={lessonForm.lesson_development}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    lesson_development: e.target.value,
                  }))
                }
              />
            </label>

            <label style={styles.field}>
              <span>Conclusion, Reflection &amp; Learning Resources</span>
              <textarea
                rows={2}
                style={styles.control}
                value={lessonForm.conclusion_and_reflection}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    conclusion_and_reflection: e.target.value,
                  }))
                }
              />
            </label>

            <div>
              <button
                type="submit"
                style={styles.primaryBtn}
                disabled={savingLesson}
              >
                {savingLesson ? "Saving..." : "Save Lesson Plan"}
              </button>
            </div>
          </form>

          <div style={styles.card}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>
                Saved Lesson Plans ({lessonPlans.length})
              </h3>
              {lessonPlans.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    onClick={handleExportLessonPlansCsv}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    onClick={handlePrintLessonPlans}
                  >
                    Print Lesson Plans
                  </button>
                </div>
              )}
            </div>
            {lessonPlans.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                No lesson plans saved yet for this selection.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {lessonPlans.map((plan) => (
                  <div
                    key={plan.id}
                    style={{
                      padding: 12,
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      background: "#f8fafc",
                      fontSize: 13,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <div style={{ whiteSpace: "pre-line" }}>
                      <strong>{plan.lesson_date}</strong> -{" "}
                      {plan.learning_objectives}
                    </div>
                    <button
                      type="button"
                      style={styles.dangerBtn}
                      onClick={() => handleDeleteLessonPlan(plan.id)}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "row" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form onSubmit={handleCreateRecordOfWork} style={styles.card}>
            <div style={styles.grid}>
              <label style={styles.field}>
                <span>Sub-Strand</span>
                <select
                  style={styles.control}
                  value={rowForm.sub_strand_id}
                  onChange={(e) => applySubStrandDefaults(e.target.value)}
                >
                  <option value="">Select Sub-Strand</option>
                  {subStrands.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.clean_title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={styles.field}>
                <span>Date Taught</span>
                <input
                  type="date"
                  style={styles.control}
                  value={rowForm.date_taught}
                  onChange={(e) =>
                    setRowForm((prev) => ({
                      ...prev,
                      date_taught: e.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label style={styles.field}>
                <span>Status</span>
                <select
                  style={styles.control}
                  value={rowForm.status}
                  onChange={(e) =>
                    setRowForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                >
                  {ROW_STATUSES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ marginTop: 12 }}>
              <label style={styles.field}>
                <span>Topic / Work Done</span>
                <input
                  type="text"
                  style={styles.control}
                  placeholder="Auto-filled from Sub-Strand when selected"
                  value={rowForm.topic_or_work_done}
                  onChange={(e) =>
                    setRowForm((prev) => ({
                      ...prev,
                      topic_or_work_done: e.target.value,
                    }))
                  }
                  required
                />
              </label>
            </div>

            <div style={{ marginTop: 12 }}>
              <label style={styles.field}>
                <span>Remarks / Reflection</span>
                <input
                  type="text"
                  style={styles.control}
                  value={rowForm.remarks}
                  onChange={(e) =>
                    setRowForm((prev) => ({ ...prev, remarks: e.target.value }))
                  }
                />
              </label>
            </div>

            <div style={{ marginTop: 14 }}>
              <button
                type="submit"
                style={styles.primaryBtn}
                disabled={savingRow}
              >
                {savingRow ? "Logging..." : "Log Record of Work"}
              </button>
            </div>
          </form>

          <div style={styles.card}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>
                Logged Records of Work ({recordsOfWork.length})
              </h3>
              {recordsOfWork.length > 0 && (
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={handleExportRecordsCsv}
                >
                  Export CSV
                </button>
              )}
            </div>
            {recordsOfWork.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                No records of work logged yet for this selection.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {recordsOfWork.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: 12,
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      background: "#f8fafc",
                      fontSize: 13,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <div>
                      <strong>{item.date_taught}</strong> -{" "}
                      {stripCurriculumNumbering(item.topic_or_work_done)}{" "}
                      <span
                        style={{
                          marginLeft: 6,
                          padding: "2px 8px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: "#eef2ff",
                          color: "#3730a3",
                        }}
                      >
                        {item.status}
                      </span>
                      {item.remarks ? ` - ${item.remarks}` : ""}
                    </div>
                    <button
                      type="button"
                      style={styles.dangerBtn}
                      onClick={() => handleDeleteRecordOfWork(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "progress" && (
        <form
          onSubmit={handleSaveLearnerProgress}
          style={{
            ...styles.card,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 12,
            }}
          >
            <label style={{ ...styles.field, minWidth: 260, flex: "1 1 280px" }}>
              <span>Sub-Strand Assessed</span>
              <select
                style={styles.control}
                value={progressSubStrandId}
                onChange={(e) => setProgressSubStrandId(e.target.value)}
              >
                <option value="">General Learning Area / Select Sub-Strand</option>
                {subStrands.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.clean_title}
                  </option>
                ))}
              </select>
            </label>

            {students.length > 0 && (
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <select
                  style={styles.control}
                  value={bulkRating}
                  onChange={(e) => setBulkRating(e.target.value)}
                >
                  {CBC_RATINGS.map((r) => (
                    <option key={r.code} value={r.code}>
                      Set All: {r.code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={handleApplyBulkRating}
                >
                  Apply to All
                </button>
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={handleClearScores}
                >
                  Clear Scores
                </button>
              </div>
            )}
          </div>

          {students.length === 0 ? (
            <div
              style={{
                padding: 14,
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
                fontSize: 13,
                color: "#64748b",
              }}
            >
              No learners found for this class and term yet.
            </div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Learner</th>
                    <th style={styles.th}>CBC Level</th>
                    <th style={styles.th}>Score (%)</th>
                    <th style={styles.th}>Teacher Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const draft = progressDrafts[st.id] || {
                      rating_or_level: "ME",
                      score_percent: "",
                      teacher_comment: "",
                    };
                    const rStyle =
                      RATING_STYLES[draft.rating_or_level] || RATING_STYLES.ME;
                    return (
                      <tr key={st.id}>
                        <td style={{ ...styles.td, fontWeight: 600 }}>
                          {st.full_name}
                        </td>
                        <td style={styles.td}>
                          <select
                            value={draft.rating_or_level}
                            onChange={(e) =>
                              updateStudentDraft(
                                st.id,
                                "rating_or_level",
                                e.target.value
                              )
                            }
                            style={{
                              ...styles.control,
                              background: rStyle.bg,
                              color: rStyle.color,
                              borderColor: rStyle.border,
                              fontWeight: 700,
                            }}
                          >
                            {CBC_RATINGS.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.code} - {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={styles.td}>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={draft.score_percent}
                            onChange={(e) =>
                              updateStudentDraft(
                                st.id,
                                "score_percent",
                                e.target.value
                              )
                            }
                            style={{ ...styles.control, width: 92 }}
                          />
                        </td>
                        <td style={styles.td}>
                          <input
                            type="text"
                            value={draft.teacher_comment}
                            onChange={(e) =>
                              updateStudentDraft(
                                st.id,
                                "teacher_comment",
                                e.target.value
                              )
                            }
                            placeholder="Optional observation..."
                            style={{ ...styles.control, width: "100%" }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <button
              type="submit"
              style={{
                ...styles.primaryBtn,
                opacity: savingProgress || students.length === 0 ? 0.55 : 1,
              }}
              disabled={savingProgress || students.length === 0}
            >
              {savingProgress ? "Saving Progress..." : "Save Learner Progress"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}