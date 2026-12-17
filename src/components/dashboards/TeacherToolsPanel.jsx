import React, { useEffect, useMemo, useState } from "react";
import ExportButtons from "./ExportButtons";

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

function extractGradeNumber(gradeLabel = "") {
  const norm = normalizeGradeLabel(gradeLabel);
  const m = norm.match(/^Grade\s*([1-9])$/i);
  return m ? m[1] : norm;
}

function formatTermWord(termCode = "") {
  const map = { T1: "One", T2: "Two", T3: "Three" };
  const clean = String(termCode || "").trim();
  return map[clean.toUpperCase()] || clean || "One";
}

function formatDisplayDate(isoDate = "") {
  const raw = String(isoDate || "").trim();
  if (!raw) return "";
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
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

function extractOutcomeItems(raw) {
  return String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !/^by the end of (?:the\s+)?(?:lesson|sub[\s-]*strand)\b/i.test(line)
    )
    .map((line) =>
      line
        .replace(/^(?:[a-z]|[1-9])[.)]\s*/i, "")
        .trim()
        .replace(/[,;.]+$/, "")
    )
    .filter(Boolean);
}

function formatSampleOutcomes(raw, subStrandTitle, areaName) {
  const header = "By the end of the sub strand, the learner should be able to:";
  const topic =
    stripCurriculumNumbering(subStrandTitle)
      .replace(/\s*\((?:PP[12]|Grade\s*[1-9])\)\s*$/i, "")
      .trim() ||
    stripCurriculumNumbering(areaName) ||
    "the sub strand";

  const parsedItems = extractOutcomeItems(raw).slice(0, 3);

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

function formatNumberedLessonPlanOutcomes(raw, topic) {
  const cleanTopic = stripCurriculumNumbering(topic) || "the sub strand";
  const parsed = extractOutcomeItems(raw)
    .slice(0, 3)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1) + ".");

  const defaults = [
    `Identify and explain key concepts of ${cleanTopic}.`,
    `Demonstrate and classify skills related to ${cleanTopic}.`,
    `Appreciate the application of ${cleanTopic} in daily life.`,
  ];

  const items = [...parsed];
  while (items.length < 3) {
    items.push(defaults[items.length]);
  }

  return items.slice(0, 3).map((txt, idx) => `${idx + 1}. ${txt}`).join("\n");
}

function parseDevelopmentSteps(lessonDev = "", s1 = "", s2 = "", s3 = "") {
  let step1 = String(s1 || "").trim();
  let step2 = String(s2 || "").trim();
  let step3 = String(s3 || "").trim();
  const text = String(lessonDev || "").trim();

  if (!step1 && !step2 && !step3 && text) {
    const m1 = text.match(/step\s*1\s*:\s*([\s\S]*?)(?=\n\s*step\s*2\s*:|$)/i);
    const m2 = text.match(/step\s*2\s*:\s*([\s\S]*?)(?=\n\s*step\s*3\s*:|$)/i);
    const m3 = text.match(/step\s*3\s*:\s*([\s\S]*?)$/i);
    if (m1 || m2 || m3) {
      step1 = (m1?.[1] || "").trim();
      step2 = (m2?.[1] || "").trim();
      step3 = (m3?.[1] || "").trim();
    } else {
      step1 = text;
    }
  }

  return { step1, step2, step3 };
}

function formatSampleKeyInquiry(raw, subStrandTitle) {
  const text = String(raw || "").trim();
  if (text) return text;
  const topic = stripCurriculumNumbering(subStrandTitle) || "this sub strand";
  return `How is ${topic} applied in day-to-day life?`;
}

function formatSampleExperiences(raw, subStrandTitle) {
  const text = String(raw || "").trim();
  const topic = stripCurriculumNumbering(subStrandTitle) || "the sub strand";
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

  const suggestedRaw = String(
    entry?.suggested_resources || entry?.resources_and_notes || ""
  ).trim();
  if (suggestedRaw) {
    const parsed = suggestedRaw
      .split(/\r?\n|;/)
      .map((item) => item.replace(/^[•\-*]\s*/, "").trim())
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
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

function formatApiErrorMessage(data, status) {
  if (!data) return `Request failed (${status})`;
  if (typeof data === "string") return data;
  if (data.detail) return String(data.detail);
  if (data.error) return String(data.error);
  if (typeof data === "object") {
    const parts = Object.entries(data).map(([key, val]) => {
      const text = Array.isArray(val) ? val.join(", ") : String(val);
      return `${key}: ${text}`;
    });
    if (parts.length) return parts.join(" | ");
  }
  return `Request failed (${status})`;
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
    throw new Error(formatApiErrorMessage(data, res.status));
  }
  return data;
}

function buildLocalLessonDraft(
  subStrand,
  areaName,
  className,
  schoolName,
  gradeLabel = "",
  rollBoys = 0,
  rollGirls = 0
) {
  const cleanArea = stripCurriculumNumbering(areaName) || "Learning Area";
  const cleanStrand =
    stripCurriculumNumbering(subStrand?.strand_title) || cleanArea;
  const topic = stripCurriculumNumbering(subStrand?.title) || cleanArea;

  const kiq =
    String(subStrand?.key_inquiry_questions || "").trim() ||
    `How do the properties and applications of ${topic} relate to everyday life?`;

  const suggestedRes = String(
    subStrand?.suggested_resources || subStrand?.resources_and_notes || ""
  ).trim();
  const resources =
    suggestedRes ||
    `Charts, realia/models, approved ${gradeLabel || ""} ${cleanArea} Learner's Book, laptop/projector displaying visuals on ${topic}.`.trim();

  const intro = `The learner responds to the following question;\nWhat is the meaning of the term ${topic.toLowerCase()}?`;

  const step1 = `Learners observe a simulation, chart, or visual presentation displayed by the teacher on ${topic}. This infuses digital literacy.`;
  const step2 = `In pairs, learners carry out guided practical or classification activities on ${topic}. Learners are able to communicate and collaborate.`;
  const step3 = `In pairs, learners make conclusions from the observations made in the activity on ${topic} and share their findings with the class.`;
  const dev = `Step 1:\n${step1}\n\nStep 2:\n${step2}\n\nStep 3:\n${step3}`;

  const conclusion = `Learners are guided in giving more examples of ${topic}.`;
  const nonFormal = String(subStrand?.non_formal_activities || "").trim();
  const extendedActivity = nonFormal
    ? `Learners to classify examples of ${topic} at home with the help of the guardian. Non-formal activity: ${nonFormal}`
    : `Learners to classify examples of ${topic} at home with the help of the guardian.`;

  return {
    strand_title: cleanStrand,
    sub_strand_title: topic,
    learning_objectives: formatNumberedLessonPlanOutcomes(
      subStrand?.learning_outcomes || "",
      topic
    ),
    key_inquiry_question: kiq,
    learning_resources: resources,
    introduction: intro,
    step_1: step1,
    step_2: step2,
    step_3: step3,
    lesson_development: dev,
    conclusion,
    extended_activity: extendedActivity,
    reflection: "",
    roll_boys: Number(rollBoys) || 0,
    roll_girls: Number(rollGirls) || 0,
    conclusion_and_reflection: `Conclusion:\n${conclusion}\n\nExtended Activity:\n${extendedActivity}`,
    resources_and_notes: resources,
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
  link.remove();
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
        margin: 22px;
        line-height: 1.38;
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
        padding: 14px;
        margin-bottom: 14px;
        page-break-inside: avoid;
      }
      .plan-card h2 {
        margin: 0 0 8px;
        font-size: 15px;
        text-align: center;
        text-transform: uppercase;
      }
      .lp-grid {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 10px;
        font-size: 11.5px;
      }
      .lp-grid td {
        border: 1px solid #000000;
        padding: 5px 7px;
        vertical-align: top;
      }
      .lp-sec-title {
        font-weight: 700;
        font-size: 12px;
        margin-top: 8px;
        margin-bottom: 2px;
      }
      .lp-sec-body {
        font-size: 11.5px;
        white-space: pre-line;
        margin-bottom: 4px;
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
    ${subtitleHtml ? `<div class="doc-meta">${subtitleHtml}</div>` : ""}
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
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingRecordsDocx, setExportingRecordsDocx] = useState(false);
  const [exportingProgressDocx, setExportingProgressDocx] = useState(false);
  const [exportingLessonId, setExportingLessonId] = useState(null);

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
    strand_title: "",
    sub_strand_title: "",
    lesson_date: todayStr,
    time_slot: "12.00 - 12.40 pm",
    duration_minutes: 40,
    roll_boys: 0,
    roll_girls: 0,
    learning_objectives: "",
    key_inquiry_question: "",
    learning_resources: "",
    introduction: "",
    step_1: "",
    step_2: "",
    step_3: "",
    lesson_development: "",
    conclusion: "",
    extended_activity: "",
    reflection: "",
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

  async function refreshWorkflowItems(areaId, classId, yearVal, termVal) {
    if (!areaId) return;
    const params = new URLSearchParams({
      area: String(areaId),
      academic_year: String(yearVal),
      term: String(termVal),
    });
    if (classId) params.set("classroom", String(classId));

    const [plansRes, rowRes] = await Promise.all([
      apiRequest(`${apiBase}/tools/lesson-plans/?${params.toString()}`).catch(
        () => []
      ),
      apiRequest(`${apiBase}/tools/records-of-work/?${params.toString()}`).catch(
        () => []
      ),
    ]);

    setLessonPlans(Array.isArray(plansRes) ? plansRes : plansRes.results || []);
    setRecordsOfWork(Array.isArray(rowRes) ? rowRes : rowRes.results || []);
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

  const activeSubStrandObj = useMemo(
    () =>
      subStrands.find(
        (s) => String(s.id) === String(lessonForm.sub_strand_id)
      ) || null,
    [subStrands, lessonForm.sub_strand_id]
  );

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
      setLessonForm((prev) => ({
        ...prev,
        sub_strand_id: subStrandId,
        sub_strand_title: "",
      }));
      return;
    }
    const drafted = buildLocalLessonDraft(
      found,
      currentArea?.name,
      currentClass?.name,
      schoolName,
      selectedGrade,
      lessonForm.roll_boys,
      lessonForm.roll_girls
    );
    setLessonForm((prev) => ({
      ...prev,
      sub_strand_id: String(subStrandId),
      ...drafted,
    }));
    const remarkParts = [];
    if (found.learning_outcomes) {
      remarkParts.push(
        `Outcome focus: ${formatSampleOutcomes(found.learning_outcomes, found.clean_title, currentArea?.name)}`
      );
    }
    if (found.assessment_methods) {
      remarkParts.push(`Assessment: ${found.assessment_methods}`);
    }
    if (found.non_formal_activities) {
      remarkParts.push(`Non-formal: ${found.non_formal_activities}`);
    }
    setRowForm((prev) => ({
      ...prev,
      sub_strand_id: String(subStrandId),
      topic_or_work_done: prev.topic_or_work_done || found.clean_title,
      remarks:
        prev.remarks ||
        (remarkParts.length
          ? remarkParts.join(" | ")
          : "Completed per KICD rationalized sub strand plan."),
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
          duration_minutes: Number(lessonForm.duration_minutes) || 40,
          school_name: schoolName.trim(),
          lesson_date: lessonForm.lesson_date,
          time_slot: lessonForm.time_slot,
          academic_year: Number(academicYear),
          term,
          teacher_name: teacherName,
          tsc_number: tscNumber,
          roll_boys: Number(lessonForm.roll_boys) || 0,
          roll_girls: Number(lessonForm.roll_girls) || 0,
        }),
      });
      if (res?.draft) {
        const d = res.draft;
        const steps = parseDevelopmentSteps(
          d.lesson_development,
          d.step_1,
          d.step_2,
          d.step_3
        );
        const topicLabel =
          d.sub_strand || chosenSub?.clean_title || currentArea?.name || "";
        const formattedOutcomes = formatNumberedLessonPlanOutcomes(
          d.learning_objectives || "",
          topicLabel
        );
        const combinedDev = `Step 1:\n${steps.step1}\n\nStep 2:\n${steps.step2}\n\nStep 3:\n${steps.step3}`;
        const nonFormalNote = chosenSub?.non_formal_activities
          ? `\nNon-formal activity: ${chosenSub.non_formal_activities}`
          : "";

        setLessonForm((prev) => {
          const mergedExtended = `${d.extended_activity || prev.extended_activity || ""}${nonFormalNote}`.trim();
          return {
            ...prev,
            sub_strand_id: chosenSub ? String(chosenSub.id) : prev.sub_strand_id,
            strand_title:
              d.strand || prev.strand_title || chosenSub?.strand_title || "",
            sub_strand_title: topicLabel,
            learning_objectives: formattedOutcomes,
            key_inquiry_question:
              d.key_inquiry_question || prev.key_inquiry_question,
            learning_resources:
              d.learning_resources ||
              chosenSub?.suggested_resources ||
              prev.learning_resources,
            introduction: d.introduction || prev.introduction,
            step_1: steps.step1,
            step_2: steps.step2,
            step_3: steps.step3,
            lesson_development: combinedDev,
            conclusion: d.conclusion || prev.conclusion,
            extended_activity: mergedExtended,
            reflection: d.reflection ?? prev.reflection ?? "",
            conclusion_and_reflection:
              d.conclusion_and_reflection ||
              `Conclusion:\n${d.conclusion || prev.conclusion}\n\nExtended Activity:\n${mergedExtended}`,
            resources_and_notes:
              d.learning_resources ||
              chosenSub?.suggested_resources ||
              prev.resources_and_notes,
          };
        });
        showNotice(
          "success",
          res.ai_assisted
            ? "AI drafted CBC lesson plan with stepped development and learning outcomes."
            : "Populated structured KICD CBC lesson plan draft."
        );
      }
    } catch {
      const drafted = buildLocalLessonDraft(
        chosenSub,
        currentArea?.name,
        currentClass?.name,
        schoolName,
        selectedGrade,
        lessonForm.roll_boys,
        lessonForm.roll_girls
      );
      setLessonForm((prev) => ({
        ...prev,
        sub_strand_id: chosenSub ? String(chosenSub.id) : prev.sub_strand_id,
        ...drafted,
      }));
      showNotice("success", "Populated lesson plan from CBC sub strand data.");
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
        const mappedStudents = roster.map((r) => ({
          id: r.student_id,
          full_name: r.student_name,
          admission_number: r.admission_number,
          gender: r.gender || "",
        }));
        setStudents(mappedStudents);

        if (mappedStudents.length > 0) {
          let bCount = 0;
          let gCount = 0;
          mappedStudents.forEach((st) => {
            const gen = String(st.gender || "").trim().toLowerCase();
            if (["m", "male", "boy", "boys"].includes(gen)) bCount += 1;
            else if (["f", "female", "girl", "girls"].includes(gen)) gCount += 1;
          });
          setLessonForm((prev) => {
            if (Number(prev.roll_boys) > 0 || Number(prev.roll_girls) > 0) {
              return prev;
            }
            if (bCount === 0 && gCount === 0) {
              return { ...prev, roll_boys: mappedStudents.length, roll_girls: 0 };
            }
            return { ...prev, roll_boys: bCount, roll_girls: gCount };
          });
        }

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
        school_name: schoolName.trim(),
        teacher_gender: teacherGender.trim(),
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
      const resolvedAreaId =
        created.area || (selectedAreaId ? Number(selectedAreaId) : null);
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
      if (resolvedAreaId) {
        await refreshWorkflowItems(
          resolvedAreaId,
          selectedClassroomId,
          academicYear,
          term
        );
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
      String(term || "").toUpperCase() === "T1" &&
      Number(entry.week_number) === 1 &&
      Number(entry.lesson_number) === 1;
    const matchedSub =
      typeof entry.sub_strand === "object"
        ? entry.sub_strand
        : subStrands.find((s) => String(s.id) === String(entry.sub_strand));

    const rawSubTitle = isOpeningRev
      ? "Revision of Previous Work"
      : entry.sub_strand_title || matchedSub?.title || entry.sub_strand || "-";
    const subTitle = stripCurriculumNumbering(rawSubTitle);

    const rawStrand = isOpeningRev
      ? "REVISION"
      : stripCurriculumNumbering(
          entry.strand_title || matchedSub?.strand?.title || ""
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
      entry.specific_learning_outcomes || matchedSub?.learning_outcomes || "",
      subTitle,
      currentArea?.name || ""
    );
    const expText = formatSampleExperiences(
      entry.learning_experiences || matchedSub?.suggested_activities || "",
      subTitle
    );
    const kiqText = isOpeningRev
      ? "Which previous concepts and skills do we need to review to get ready for this term?"
      : formatSampleKeyInquiry(
          entry.key_inquiry_questions || matchedSub?.key_inquiry_questions || "",
          subTitle
        );
    const resourceSource = {
      ...entry,
      suggested_resources:
        entry.suggested_resources || matchedSub?.suggested_resources || "",
    };
    const resList = formatSampleResources(
      resourceSource,
      currentArea?.name || "",
      selectedGrade
    );
    const assList = formatSampleAssessment(
      entry.assessment_method || matchedSub?.assessment_methods || ""
    );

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
      nonFormalActivities:
        entry.non_formal_activities || matchedSub?.non_formal_activities || "",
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
    const matchedSub =
      typeof entry.sub_strand === "object"
        ? entry.sub_strand
        : subStrands.find((s) => String(s.id) === String(entry.sub_strand));

    setEditingEntryId(entry.id);
    setEntryDraft({
      specific_learning_outcomes: formatSampleOutcomes(
        entry.specific_learning_outcomes || matchedSub?.learning_outcomes || "",
        subTitle,
        currentArea?.name || ""
      ),
      learning_experiences: formatSampleExperiences(
        entry.learning_experiences || matchedSub?.suggested_activities || "",
        subTitle
      ),
      assessment_method: formatSampleAssessment(
        entry.assessment_method || matchedSub?.assessment_methods || ""
      ).join("\n"),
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
    const outcomeItems = extractOutcomeItems(entryDraft.specific_learning_outcomes);
    if (outcomeItems.length > 3) {
      showNotice(
        "error",
        "KSA validation requires at most 3 learning outcomes (Knowledge, Skill, Attitude) per entry."
      );
      return;
    }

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
      if (selectedAreaId) {
        await refreshWorkflowItems(
          selectedAreaId,
          selectedClassroomId,
          academicYear,
          term
        );
      }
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
      if (selectedAreaId) {
        await refreshWorkflowItems(
          selectedAreaId,
          selectedClassroomId,
          academicYear,
          term
        );
      }
    } catch {
      // Retain local reflection input
    }
  }

  async function handleExportSchemePdf() {
    if (!activeScheme?.id) {
      showNotice("error", "No generated scheme available to export as PDF.");
      return;
    }
    setExportingPdf(true);
    try {
      const params = new URLSearchParams();
      if (schoolName.trim()) params.set("school_name", schoolName.trim());
      if (teacherName.trim()) params.set("teacher_name", teacherName.trim());
      if (tscNumber.trim()) params.set("tsc_number", tscNumber.trim());
      if (teacherGender.trim()) params.set("gender", teacherGender.trim());
      if (planTitle.trim()) params.set("title", planTitle.trim());
      const query = params.toString() ? `?${params.toString()}` : "";

      const res = await fetch(
        `${apiBase}/tools/schemes/${activeScheme.id}/export-pdf/${query}`,
        {
          method: "GET",
          headers: { ...getAuthHeaders(false) },
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail || `PDF export failed (${res.status})`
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
      link.setAttribute("download", `${slug || "scheme-of-work"}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice("success", "Exported Scheme of Work as PDF.");
    } catch (err) {
      showNotice("error", `PDF export error: ${err.message}`);
    } finally {
      setExportingPdf(false);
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
    const schoolVal = schoolName.trim();
    const teacherVal = teacherName.trim();
    const tscVal = tscNumber.trim();
    const genderVal = teacherGender.trim();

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

  function buildNormalizedLessonPlanModel(plan) {
    const chosenSub = subStrands.find(
      (s) => String(s.id) === String(plan.sub_strand)
    );
    const strandVal =
      plan.strand_title ||
      plan.strand_display ||
      chosenSub?.strand_title ||
      currentArea?.name ||
      "";
    const subStrandVal =
      plan.sub_strand_title ||
      plan.sub_strand_display ||
      chosenSub?.clean_title ||
      currentArea?.name ||
      "";

    const steps = parseDevelopmentSteps(
      plan.lesson_development,
      plan.step_1,
      plan.step_2,
      plan.step_3
    );

    let conclusionVal = String(plan.conclusion || "").trim();
    let extendedVal = String(plan.extended_activity || "").trim();
    const reflectionVal = String(plan.reflection || "").trim();

    if (!extendedVal && chosenSub?.non_formal_activities) {
      extendedVal = `Non-formal activity: ${chosenSub.non_formal_activities}`;
    }

    if (!conclusionVal && !extendedVal && plan.conclusion_and_reflection) {
      const legacy = String(plan.conclusion_and_reflection);
      const extMatch = legacy.match(/extended\s*activity\s*:\s*([\s\S]*?)$/i);
      const concMatch = legacy.match(
        /conclusion\s*:\s*([\s\S]*?)(?=\n\s*extended\s*activity\s*:|$)/i
      );
      if (concMatch || extMatch) {
        conclusionVal = (concMatch?.[1] || "").trim();
        extendedVal = (extMatch?.[1] || "").trim();
      } else {
        conclusionVal = legacy.trim();
      }
    }

    const boys = Number(plan.roll_boys ?? lessonForm.roll_boys ?? 0) || 0;
    const girls = Number(plan.roll_girls ?? lessonForm.roll_girls ?? 0) || 0;
    const total = Number(plan.roll_total ?? boys + girls) || boys + girls;

    return {
      school: plan.school_name || schoolName.trim(),
      date: formatDisplayDate(plan.lesson_date || todayStr),
      learningArea: plan.area_name || currentArea?.name || "Learning Area",
      time:
        plan.time_slot ||
        lessonForm.time_slot ||
        `${plan.duration_minutes || 40} mins`,
      year: String(plan.academic_year || academicYear),
      grade: extractGradeNumber(plan.grade_label || selectedGrade),
      term: formatTermWord(plan.term || term),
      teacherName: plan.teacher_name || teacherName.trim(),
      tscNo: plan.tsc_number || tscNumber.trim(),
      boys,
      girls,
      total,
      strand: strandVal,
      subStrand: subStrandVal,
      outcomes: formatNumberedLessonPlanOutcomes(
        plan.learning_objectives || "",
        subStrandVal
      ),
      kiq:
        plan.key_inquiry_question ||
        chosenSub?.key_inquiry_questions ||
        `How do the properties and applications of ${subStrandVal} relate to everyday life?`,
      resources:
        plan.learning_resources ||
        plan.resources_and_notes ||
        chosenSub?.suggested_resources ||
        `Charts, realia/models, approved ${selectedGrade} ${currentArea?.name || ""} Learner's Book, laptop/projector displaying visuals on ${subStrandVal}.`.trim(),
      introduction: plan.introduction || "",
      step1: steps.step1,
      step2: steps.step2,
      step3: steps.step3,
      conclusion: conclusionVal,
      extendedActivity: extendedVal,
      reflection: reflectionVal,
    };
  }

  function renderSingleLessonPlanHtml(plan) {
    const m = buildNormalizedLessonPlanModel(plan);
    return `<div class="plan-card">
      <h2>LESSON PLAN</h2>
      <table class="lp-grid">
        <tbody>
          <tr><td colspan="4" style="background:#f1f5f9;font-weight:700;">Administrative Details</td></tr>
          <tr>
            <td colspan="2"><strong>School:</strong> ${escapeHtml(m.school)}</td>
            <td colspan="2"><strong>Date:</strong> ${escapeHtml(m.date)}</td>
          </tr>
          <tr>
            <td colspan="2"><strong>Learning Area:</strong> ${escapeHtml(m.learningArea)}</td>
            <td colspan="2"><strong>Time:</strong> ${escapeHtml(m.time)}</td>
          </tr>
          <tr>
            <td colspan="2"><strong>Year:</strong> ${escapeHtml(m.year)}</td>
            <td colspan="2"><strong>Grade:</strong> ${escapeHtml(m.grade)}</td>
          </tr>
          <tr>
            <td colspan="4"><strong>Term:</strong> ${escapeHtml(m.term)}</td>
          </tr>
          <tr>
            <td colspan="2">
              <strong>Teacher's Details:</strong><br/>
              <strong>Name:</strong> ${escapeHtml(m.teacherName)}<br/>
              <strong>TSC No:</strong> ${escapeHtml(m.tscNo)}
            </td>
            <td colspan="2">
              <strong>Roll:</strong><br/>
              <strong>Boys:</strong> ${escapeHtml(m.boys)}<br/>
              <strong>Girls:</strong> ${escapeHtml(m.girls)}<br/>
              <strong>Total:</strong> ${escapeHtml(m.total)}
            </td>
          </tr>
        </tbody>
      </table>
      <div class="lp-sec-title">Strand:</div>
      <div class="lp-sec-body">${escapeHtml(m.strand)}</div>

      <div class="lp-sec-title">Sub- strand:</div>
      <div class="lp-sec-body">${escapeHtml(m.subStrand)}</div>

      <div class="lp-sec-title">Lesson learning outcomes:</div>
      <div class="lp-sec-body">${escapeHtml(m.outcomes)}</div>

      <div class="lp-sec-title">Key Inquiry Question:</div>
      <div class="lp-sec-body">${escapeHtml(m.kiq)}</div>

      <div class="lp-sec-title">Learning Resources:</div>
      <div class="lp-sec-body">${escapeHtml(m.resources)}</div>

      <div class="lp-sec-title">Introduction</div>
      <div class="lp-sec-body">${escapeHtml(m.introduction)}</div>

      <div class="lp-sec-title">Lesson Development:</div>
      <div class="lp-sec-body"><strong>Step1:</strong>\n${escapeHtml(m.step1)}\n\n<strong>Step 2:</strong>\n${escapeHtml(m.step2)}\n\n<strong>Step 3:</strong>\n${escapeHtml(m.step3)}</div>

      <div class="lp-sec-title">Conclusion</div>
      <div class="lp-sec-body">${escapeHtml(m.conclusion)}</div>

      <div class="lp-sec-title">Extended Activity</div>
      <div class="lp-sec-body">${escapeHtml(m.extendedActivity)}</div>

      <div class="lp-sec-title">Reflection</div>
      <div class="lp-sec-body">${escapeHtml(m.reflection)}</div>
    </div>`;
  }

  async function handleExportLessonPlanDocx(plan) {
    if (!plan?.id) {
      showNotice("error", "Lesson plan must be saved before exporting .docx.");
      return;
    }
    setExportingLessonId(plan.id);
    try {
      const params = new URLSearchParams();
      if (schoolName.trim()) params.set("school_name", schoolName.trim());
      if (teacherName.trim()) params.set("teacher_name", teacherName.trim());
      if (tscNumber.trim()) params.set("tsc_number", tscNumber.trim());
      if (lessonForm.time_slot.trim()) {
        params.set("time_slot", lessonForm.time_slot.trim());
      }
      const query = params.toString() ? `?${params.toString()}` : "";

      const res = await fetch(
        `${apiBase}/tools/lesson-plans/${plan.id}/export-docx/${query}`,
        {
          method: "GET",
          headers: { ...getAuthHeaders(false) },
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail || `Lesson plan .docx export failed (${res.status})`
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const m = buildNormalizedLessonPlanModel(plan);
      const slug = `lesson-plan-${m.subStrand || m.learningArea}-${plan.lesson_date || ""}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = url;
      link.setAttribute("download", `${slug || "lesson-plan"}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice("success", "Exported Lesson Plan as a Word document (.docx).");
    } catch (err) {
      showNotice("error", `Lesson plan export error: ${err.message}`);
    } finally {
      setExportingLessonId(null);
    }
  }

  function handlePrintSingleLessonPlan(plan) {
    try {
      const m = buildNormalizedLessonPlanModel(plan);
      openPrintableDocument(
        "LESSON PLAN",
        "",
        "",
        renderSingleLessonPlanHtml(plan)
      );
      showNotice(
        "success",
        `Opened print view for ${m.subStrand || "Lesson Plan"}.`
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
        schoolName,
        selectedGrade,
        lessonForm.roll_boys,
        lessonForm.roll_girls
      );

      const topicLabel =
        lessonForm.sub_strand_title ||
        chosenSub?.clean_title ||
        currentArea?.name ||
        "";
      const strandLabel =
        lessonForm.strand_title ||
        chosenSub?.strand_title ||
        currentArea?.name ||
        "";

      const cleanOutcomes = formatNumberedLessonPlanOutcomes(
        lessonForm.learning_objectives || fallbackDraft.learning_objectives,
        topicLabel
      );

      const steps = parseDevelopmentSteps(
        lessonForm.lesson_development,
        lessonForm.step_1,
        lessonForm.step_2,
        lessonForm.step_3
      );
      const step1Val = steps.step1 || fallbackDraft.step_1;
      const step2Val = steps.step2 || fallbackDraft.step_2;
      const step3Val = steps.step3 || fallbackDraft.step_3;
      const combinedDev =
        lessonForm.lesson_development ||
        `Step 1:\n${step1Val}\n\nStep 2:\n${step2Val}\n\nStep 3:\n${step3Val}`;

      const conclusionVal = lessonForm.conclusion || fallbackDraft.conclusion;
      const extendedVal =
        lessonForm.extended_activity || fallbackDraft.extended_activity;
      const reflectionVal = lessonForm.reflection || "";
      const combinedCR =
        lessonForm.conclusion_and_reflection ||
        `Conclusion:\n${conclusionVal}\n\nExtended Activity:\n${extendedVal}`;

      const created = await apiRequest(`${apiBase}/tools/lesson-plans/`, {
        method: "POST",
        body: JSON.stringify({
          classroom: Number(selectedClassroomId),
          area: selectedAreaId ? Number(selectedAreaId) : null,
          sub_strand: lessonForm.sub_strand_id
            ? Number(lessonForm.sub_strand_id)
            : null,
          school_name: schoolName.trim(),
          lesson_date: lessonForm.lesson_date,
          time_slot: lessonForm.time_slot.trim(),
          duration_minutes: Number(lessonForm.duration_minutes) || 40,
          academic_year: Number(academicYear),
          grade_label: selectedGrade,
          term,
          teacher_name: teacherName.trim(),
          tsc_number: tscNumber.trim(),
          roll_boys: Number(lessonForm.roll_boys) || 0,
          roll_girls: Number(lessonForm.roll_girls) || 0,
          strand_title: strandLabel,
          sub_strand_title: topicLabel,
          learning_objectives: cleanOutcomes,
          key_inquiry_question:
            lessonForm.key_inquiry_question || fallbackDraft.key_inquiry_question,
          learning_resources:
            lessonForm.learning_resources || fallbackDraft.learning_resources,
          introduction: lessonForm.introduction || fallbackDraft.introduction,
          step_1: step1Val,
          step_2: step2Val,
          step_3: step3Val,
          lesson_development: combinedDev,
          conclusion: conclusionVal,
          extended_activity: extendedVal,
          reflection: reflectionVal,
          conclusion_and_reflection: combinedCR,
          resources_and_notes:
            lessonForm.learning_resources ||
            lessonForm.resources_and_notes ||
            fallbackDraft.learning_resources,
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
        "School",
        "Date",
        "Learning Area",
        "Time",
        "Year",
        "Grade",
        "Term",
        "Teacher Name",
        "TSC No",
        "Boys",
        "Girls",
        "Total Roll",
        "Strand",
        "Sub-strand",
        "Lesson Learning Outcomes",
        "Key Inquiry Question",
        "Learning Resources",
        "Introduction",
        "Step 1",
        "Step 2",
        "Step 3",
        "Conclusion",
        "Extended Activity",
        "Reflection",
      ],
      ...lessonPlans.map((plan) => {
        const m = buildNormalizedLessonPlanModel(plan);
        return [
          m.school,
          m.date,
          m.learningArea,
          m.time,
          m.year,
          m.grade,
          m.term,
          m.teacherName,
          m.tscNo,
          m.boys,
          m.girls,
          m.total,
          m.strand,
          m.subStrand,
          m.outcomes,
          m.kiq,
          m.resources,
          m.introduction,
          m.step1,
          m.step2,
          m.step3,
          m.conclusion,
          m.extendedActivity,
          m.reflection,
        ];
      }),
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
    const title = planTitle.trim() || "LESSON PLAN";
    const cardsHtml = lessonPlans.map(renderSingleLessonPlanHtml).join("");

    try {
      openPrintableDocument(title, "", "", cardsHtml);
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
        "Sub Strand Lesson";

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
        term,
        academic_year: Number(academicYear),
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

  async function handleExportRecordsDocx() {
    if (!recordsOfWork.length) {
      showNotice("error", "No records of work available to export as Word.");
      return;
    }
    setExportingRecordsDocx(true);
    try {
      const params = new URLSearchParams();
      if (selectedClassroomId) {
        params.set("classroom", String(selectedClassroomId));
      }
      if (selectedAreaId) params.set("area", String(selectedAreaId));
      if (currentArea?.name) params.set("area_name", currentArea.name);
      if (selectedGrade) params.set("grade_label", selectedGrade);
      if (academicYear) params.set("academic_year", String(academicYear));
      if (term) params.set("term", term);
      if (schoolName.trim()) params.set("school_name", schoolName.trim());
      if (teacherName.trim()) params.set("teacher_name", teacherName.trim());
      if (tscNumber.trim()) params.set("tsc_number", tscNumber.trim());
      if (planTitle.trim()) params.set("title", planTitle.trim());

      const query = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(
        `${apiBase}/tools/records-of-work/export-docx/${query}`,
        {
          method: "GET",
          headers: { ...getAuthHeaders(false) },
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail || `Records of Work .docx export failed (${res.status})`
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const slug = (
        planTitle.trim() ||
        `records-of-work-${selectedGrade}-${currentArea?.name || "area"}-${term}-${academicYear}`
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = url;
      link.setAttribute("download", `${slug || "records-of-work"}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice("success", "Exported Records of Work as a Word document (.docx).");
    } catch (err) {
      showNotice("error", `Records of Work Word export error: ${err.message}`);
    } finally {
      setExportingRecordsDocx(false);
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

  async function handleExportProgressDocx() {
    if (!selectedClassroomId || !currentArea) {
      showNotice("error", "Please select a class and a learning area.");
      return;
    }
    if (!students.length) {
      showNotice("error", "No learners available to export as Word.");
      return;
    }

    setExportingProgressDocx(true);
    try {
      const params = new URLSearchParams({
        classroom: String(selectedClassroomId),
        term,
        academic_year: String(academicYear),
      });
      if (selectedAreaId) params.set("area", String(selectedAreaId));
      if (progressSubStrandId) {
        params.set("sub_strand", String(progressSubStrandId));
      }
      if (currentArea?.name) params.set("area_name", currentArea.name);
      if (selectedGrade) params.set("grade_label", selectedGrade);
      if (schoolName.trim()) params.set("school_name", schoolName.trim());
      if (teacherName.trim()) params.set("teacher_name", teacherName.trim());
      if (tscNumber.trim()) params.set("tsc_number", tscNumber.trim());
      if (planTitle.trim()) params.set("title", planTitle.trim());

      const res = await fetch(
        `${apiBase}/tools/learner-progress/export-docx/?${params.toString()}`,
        {
          method: "GET",
          headers: { ...getAuthHeaders(false) },
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail || `Learner Progress .docx export failed (${res.status})`
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const slug = (
        planTitle.trim() ||
        `learner-progress-${selectedGrade}-${currentArea?.name || "area"}-${term}-${academicYear}`
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = url;
      link.setAttribute("download", `${slug || "learner-progress"}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice("success", "Exported Learner Progress as a Word document (.docx).");
    } catch (err) {
      showNotice("error", `Learner progress Word export error: ${err.message}`);
    } finally {
      setExportingProgressDocx(false);
    }
  }

  const exportParams = {
    classroom: selectedClassroomId, area: selectedAreaId, term,
    academic_year: academicYear, grade_label: selectedGrade,
    area_name: currentArea?.name, school_name: schoolName,
    teacher_name: teacherName, tsc_number: tscNumber, title: planTitle,
  };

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
  const rollTotalDraft =
    (Number(lessonForm.roll_boys) || 0) + (Number(lessonForm.roll_girls) || 0);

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
          Administrative &amp; Teacher&apos;s Details
        </div>
        <div style={styles.grid}>
          <label style={styles.field}>
            <span>School</span>
            <input
              type="text"
              style={styles.control}
              placeholder="School name"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Teacher&apos;s Name</span>
            <input
              type="text"
              style={styles.control}
              placeholder="Teacher name"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>TSC Number</span>
            <input
              type="text"
              style={styles.control}
              placeholder="TSC number"
              value={tscNumber}
              onChange={(e) => setTscNumber(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Gender</span>
            <input
              type="text"
              style={styles.control}
              placeholder="Gender"
              value={teacherGender}
              onChange={(e) => setTeacherGender(e.target.value)}
            />
          </label>

          <label style={styles.field}>
            <span>Plan / Scheme Title</span>
            <input
              type="text"
              style={styles.control}
              placeholder="Document title"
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
                      opacity: exportingPdf ? 0.65 : 1,
                    }}
                    disabled={exportingPdf}
                    onClick={handleExportSchemePdf}
                  >
                    {exportingPdf ? "Exporting PDF..." : "Export PDF"}
                  </button>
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
                  {planTitle.trim()}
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
                        {schoolName.trim()}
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
                        Name: {teacherName.trim()}
                        &nbsp;&nbsp;&nbsp;TSC: {tscNumber.trim()}
                        &nbsp;&nbsp;&nbsp;Gender: {teacherGender.trim()}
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
                              {entry.break_label}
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
              <div>
                <strong style={{ fontSize: 15 }}>CBC Lesson Plan Builder</strong>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  School: {schoolName.trim()} • Grade:{" "}
                  {extractGradeNumber(selectedGrade)} • Term:{" "}
                  {formatTermWord(term)} • Roll: {rollTotalDraft} (Boys:{" "}
                  {Number(lessonForm.roll_boys) || 0}, Girls:{" "}
                  {Number(lessonForm.roll_girls) || 0})
                </div>
              </div>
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
                <span>Strand</span>
                <input
                  type="text"
                  style={styles.control}
                  placeholder="Strand"
                  value={lessonForm.strand_title}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      strand_title: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Date</span>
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
                <span>Time</span>
                <input
                  type="text"
                  style={styles.control}
                  placeholder="12.00 - 12.40 pm"
                  value={lessonForm.time_slot}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      time_slot: e.target.value,
                    }))
                  }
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

              <label style={styles.field}>
                <span>Roll — Boys</span>
                <input
                  type="number"
                  min={0}
                  style={styles.control}
                  value={lessonForm.roll_boys}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      roll_boys: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Roll — Girls</span>
                <input
                  type="number"
                  min={0}
                  style={styles.control}
                  value={lessonForm.roll_girls}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      roll_girls: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            {activeSubStrandObj &&
              (activeSubStrandObj.assessment_methods ||
                activeSubStrandObj.suggested_resources ||
                activeSubStrandObj.non_formal_activities) && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                    color: "#334155",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <strong style={{ color: "#1e1b4b" }}>
                    KICD Sub-Strand Reference ({activeSubStrandObj.clean_title})
                  </strong>
                  {activeSubStrandObj.assessment_methods && (
                    <div>
                      <strong>Assessment Methods:</strong>{" "}
                      {activeSubStrandObj.assessment_methods}
                    </div>
                  )}
                  {activeSubStrandObj.suggested_resources && (
                    <div>
                      <strong>Suggested Resources:</strong>{" "}
                      {activeSubStrandObj.suggested_resources}
                    </div>
                  )}
                  {activeSubStrandObj.non_formal_activities && (
                    <div>
                      <strong>Non-Formal Activities:</strong>{" "}
                      {activeSubStrandObj.non_formal_activities}
                    </div>
                  )}
                </div>
              )}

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
              <span>Key Inquiry Question</span>
              <textarea
                rows={2}
                style={styles.control}
                value={lessonForm.key_inquiry_question}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    key_inquiry_question: e.target.value,
                  }))
                }
              />
            </label>

            <label style={styles.field}>
              <span>Learning Resources</span>
              <textarea
                rows={2}
                style={styles.control}
                value={lessonForm.learning_resources}
                onChange={(e) =>
                  setLessonForm((prev) => ({
                    ...prev,
                    learning_resources: e.target.value,
                  }))
                }
              />
            </label>

            <label style={styles.field}>
              <span>Introduction</span>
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

            <div style={styles.grid}>
              <label style={styles.field}>
                <span>Lesson Development — Step 1</span>
                <textarea
                  rows={3}
                  style={styles.control}
                  value={lessonForm.step_1}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      step_1: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Lesson Development — Step 2</span>
                <textarea
                  rows={3}
                  style={styles.control}
                  value={lessonForm.step_2}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      step_2: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Lesson Development — Step 3</span>
                <textarea
                  rows={3}
                  style={styles.control}
                  value={lessonForm.step_3}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      step_3: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div style={styles.grid}>
              <label style={styles.field}>
                <span>Conclusion</span>
                <textarea
                  rows={2}
                  style={styles.control}
                  value={lessonForm.conclusion}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      conclusion: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Extended Activity</span>
                <textarea
                  rows={2}
                  style={styles.control}
                  value={lessonForm.extended_activity}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      extended_activity: e.target.value,
                    }))
                  }
                />
              </label>

              <label style={styles.field}>
                <span>Reflection</span>
                <textarea
                  rows={2}
                  style={styles.control}
                  value={lessonForm.reflection}
                  onChange={(e) =>
                    setLessonForm((prev) => ({
                      ...prev,
                      reflection: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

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
                    Print All Lesson Plans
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
                {lessonPlans.map((plan) => {
                  const model = buildNormalizedLessonPlanModel(plan);
                  return (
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
                        alignItems: "flex-start",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ whiteSpace: "pre-line", flex: "1 1 420px" }}>
                        <strong>
                          {model.date} ({model.time}) — {model.subStrand}
                        </strong>
                        {"\n"}
                        {plan.learning_objectives}
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          style={styles.secondaryBtn}
                          disabled={exportingLessonId === plan.id}
                          onClick={() => handleExportLessonPlanDocx(plan)}
                        >
                          {exportingLessonId === plan.id
                            ? "Exporting..."
                            : "Export Word (.docx)"}
                        </button>
                        <ExportButtons base={`${apiBase}/tools/lesson-plans/${plan.id}`} name="lesson-plan" showPrint={false}
                          params={{ school_name: schoolName, teacher_name: teacherName, tsc_number: tscNumber }} />
                        <button
                          type="button"
                          style={styles.secondaryBtn}
                          onClick={() => handlePrintSingleLessonPlan(plan)}
                        >
                          Print
                        </button>
                        <button
                          type="button"
                          style={styles.dangerBtn}
                          onClick={() => handleDeleteLessonPlan(plan.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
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
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <ExportButtons base={`${apiBase}/tools/records-of-work`} name="records-of-work" params={exportParams} />
                  <button
                    type="button"
                    style={{
                      ...styles.primaryBtn,
                      padding: "8px 14px",
                      fontSize: 12,
                      opacity: exportingRecordsDocx ? 0.65 : 1,
                    }}
                    disabled={exportingRecordsDocx}
                    onClick={handleExportRecordsDocx}
                  >
                    {exportingRecordsDocx
                      ? "Exporting .docx..."
                      : "Export Word (.docx)"}
                  </button>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    onClick={handleExportRecordsCsv}
                  >
                    Export CSV
                  </button>
                </div>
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
                <ExportButtons base={`${apiBase}/tools/learner-progress`} name="learner-progress"
                  params={{ ...exportParams, sub_strand: progressSubStrandId }} />
                <button
                  type="button"
                  style={{
                    ...styles.primaryBtn,
                    padding: "8px 14px",
                    fontSize: 12,
                    opacity: exportingProgressDocx ? 0.65 : 1,
                  }}
                  disabled={exportingProgressDocx}
                  onClick={handleExportProgressDocx}
                >
                  {exportingProgressDocx
                    ? "Exporting .docx..."
                    : "Export Word (.docx)"}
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