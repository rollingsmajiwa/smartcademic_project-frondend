import React, { useEffect, useMemo, useState } from "react";

const CBC_RATINGS = [
  { code: "EE", label: "Exceeding Expectations" },
  { code: "ME", label: "Meeting Expectations" },
  { code: "AE", label: "Approaching Expectations" },
  { code: "BE", label: "Below Expectations" },
];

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

function getAuthHeaders() {
  const headers = { "Content-Type": "application/json" };
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("authToken");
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
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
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

export default function TeacherToolsPanel({ apiBase = "/api/teachers" }) {
  const todayStr = useMemo(() => getLocalDateString(), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);

  const [activeTab, setActiveTab] = useState("schemes");
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [banner, setBanner] = useState(null);

  // Catalog & classes
  const [areas, setAreas] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [classes, setClasses] = useState([]);

  // Shared filters
  const [selectedGrade, setSelectedGrade] = useState("");
  const [selectedAreaId, setSelectedAreaId] = useState("");
  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [academicYear, setAcademicYear] = useState(currentYear);
  const [term, setTerm] = useState("T1");

  // Schemes state
  const [schemes, setSchemes] = useState([]);
  const [activeScheme, setActiveScheme] = useState(null);
  const [schemeForm, setSchemeForm] = useState(() => ({
    ...getDefaultTermDates(currentYear, "T1", []),
    lessons_per_week: 5,
  }));
  const [savingScheme, setSavingScheme] = useState(false);

  // Lesson plans state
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

  // Records of work state
  const [recordsOfWork, setRecordsOfWork] = useState([]);
  const [rowForm, setRowForm] = useState(() => ({
    sub_strand_id: "",
    date_taught: todayStr,
    topic_or_work_done: "",
    status: "COVERED",
    remarks: "",
  }));
  const [savingRow, setSavingRow] = useState(false);

  // Learner progress state
  const [students, setStudents] = useState([]);
  const [progressSubStrandId, setProgressSubStrandId] = useState("");
  const [progressDrafts, setProgressDrafts] = useState({});
  const [savingProgress, setSavingProgress] = useState(false);

  function showNotice(type, text) {
    setBanner({ type, text });
  }

  // Load catalog + classes on mount
  useEffect(() => {
    let mounted = true;
    async function init() {
      setLoadingCatalog(true);
      try {
        const [catalogData, classData] = await Promise.all([
          apiRequest(`${apiBase}/tools/catalog/`),
          apiRequest(`${apiBase}/classes/`).catch(() => []),
        ]);
        if (!mounted) return;

        const loadedAreas = Array.isArray(catalogData)
          ? catalogData
          : catalogData.curriculum_areas || [];
        const loadedEvents = catalogData.calendar_events || [];
        const loadedClasses = Array.isArray(classData)
          ? classData
          : classData.classes || classData.results || [];

        setAreas(loadedAreas);
        setCalendarEvents(loadedEvents);
        setClasses(loadedClasses);

        const termDates = getDefaultTermDates(academicYear, term, loadedEvents);
        setSchemeForm((prev) => ({
          ...prev,
          start_date: termDates.start_date,
          end_date: termDates.end_date,
        }));

        if (loadedClasses.length > 0) {
          const firstClass = loadedClasses[0];
          setSelectedClassroomId(String(firstClass.id));
          setStudents(firstClass.students || []);
        }

        if (loadedAreas.length > 0) {
          const defaultGrade = loadedAreas[0].grade_label;
          const gradeAreas = loadedAreas.filter((a) => a.grade_label === defaultGrade);
          setSelectedGrade(defaultGrade);
          if (gradeAreas[0]) {
            setSelectedAreaId(String(gradeAreas[0].id));
          }
        }
      } catch (err) {
        if (mounted) showNotice("error", `Failed to load catalog: ${err.message}`);
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [apiBase]);

  // Sync default scheme start/end dates when academicYear, term, or calendarEvents change
  useEffect(() => {
    const termDates = getDefaultTermDates(academicYear, term, calendarEvents);
    setSchemeForm((prev) => ({
      ...prev,
      start_date: termDates.start_date,
      end_date: termDates.end_date,
    }));
  }, [academicYear, term, calendarEvents]);

  // Update student list if classroom object includes students
  useEffect(() => {
    const cls = classes.find((c) => String(c.id) === String(selectedClassroomId));
    if (cls && Array.isArray(cls.students)) {
      setStudents(cls.students);
      const nextDrafts = {};
      cls.students.forEach((st) => {
        nextDrafts[st.id] = {
          rating_or_level: "ME",
          score_percent: "",
          teacher_comment: "",
        };
      });
      setProgressDrafts(nextDrafts);
    }
  }, [selectedClassroomId, classes]);

  const grades = useMemo(() => {
    const order = [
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
    const unique = [...new Set(areas.map((a) => a.grade_label).filter(Boolean))];
    return unique.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [areas]);

  const filteredAreas = useMemo(() => {
    if (!selectedGrade) return areas;
    return areas.filter((a) => a.grade_label === selectedGrade);
  }, [areas, selectedGrade]);

  const currentArea = useMemo(
    () => areas.find((a) => String(a.id) === String(selectedAreaId)) || null,
    [areas, selectedAreaId]
  );

  const subStrands = useMemo(() => {
    if (!currentArea || !Array.isArray(currentArea.strands)) return [];
    const list = [];
    currentArea.strands.forEach((strand) => {
      (strand.sub_strands || []).forEach((sub) => {
        list.push({
          ...sub,
          strand_title: strand.title,
        });
      });
    });
    return list;
  }, [currentArea]);

  function handleGradeChange(nextGrade) {
    setSelectedGrade(nextGrade);
    const matching = areas.filter((a) => a.grade_label === nextGrade);
    setSelectedAreaId(matching[0] ? String(matching[0].id) : "");
    setLessonForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setRowForm((prev) => ({ ...prev, sub_strand_id: "" }));
    setProgressSubStrandId("");
  }

  function applySubStrandDefaults(subStrandId) {
    const found = subStrands.find((s) => String(s.id) === String(subStrandId));
    if (!found) return;
    setLessonForm((prev) => ({
      ...prev,
      sub_strand_id: String(subStrandId),
      learning_objectives: found.learning_outcomes || prev.learning_objectives,
      introduction: found.key_inquiry_questions
        ? `Key Inquiry Question: ${found.key_inquiry_questions}`
        : prev.introduction,
      lesson_development: found.suggested_activities || prev.lesson_development,
    }));
  }

  // Load schemes, lesson plans, and records of work when filters change
  useEffect(() => {
    if (!selectedAreaId) return;
    let active = true;

    async function loadWorkflowData() {
      const params = new URLSearchParams({
        area_id: selectedAreaId,
        academic_year: String(academicYear),
        term,
      });
      if (selectedClassroomId) params.set("classroom_id", selectedClassroomId);

      try {
        const [schemesRes, plansRes, rowRes] = await Promise.all([
          apiRequest(`${apiBase}/tools/schemes/?${params.toString()}`).catch(() => []),
          apiRequest(`${apiBase}/tools/lesson-plans/?${params.toString()}`).catch(() => []),
          apiRequest(`${apiBase}/tools/records-of-work/?${params.toString()}`).catch(() => []),
        ]);
        if (!active) return;

        const schemeList = Array.isArray(schemesRes) ? schemesRes : schemesRes.results || [];
        const planList = Array.isArray(plansRes) ? plansRes : plansRes.results || [];
        const rowList = Array.isArray(rowRes) ? rowRes : rowRes.results || [];

        setSchemes(schemeList);
        setActiveScheme(schemeList[0] || null);
        setLessonPlans(planList);
        setRecordsOfWork(rowList);
      } catch {
        // Silent fallback if individual list filters are handled on backend
      }
    }

    loadWorkflowData();
    return () => {
      active = false;
    };
  }, [apiBase, selectedAreaId, selectedClassroomId, academicYear, term]);

  async function handleSelectScheme(schemeId) {
    try {
      const detail = await apiRequest(`${apiBase}/tools/schemes/${schemeId}/`);
      setActiveScheme(detail);
    } catch (err) {
      showNotice("error", `Could not load scheme details: ${err.message}`);
    }
  }

  async function handleCreateScheme(e) {
    e.preventDefault();
    if (!selectedAreaId || !selectedClassroomId) {
      showNotice("error", "Please select a class and a curriculum learning area.");
      return;
    }
    setSavingScheme(true);
    try {
      const created = await apiRequest(`${apiBase}/tools/schemes/`, {
        method: "POST",
        body: JSON.stringify({
          classroom_id: Number(selectedClassroomId),
          area_id: Number(selectedAreaId),
          academic_year: Number(academicYear),
          term,
          start_date: schemeForm.start_date,
          end_date: schemeForm.end_date,
          lessons_per_week: Number(schemeForm.lessons_per_week) || 5,
        }),
      });
      setActiveScheme(created);
      setSchemes((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
      showNotice("success", "Scheme of work generated with calendar breaks handled.");
    } catch (err) {
      showNotice("error", `Scheme creation failed: ${err.message}`);
    } finally {
      setSavingScheme(false);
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
      const created = await apiRequest(`${apiBase}/tools/lesson-plans/`, {
        method: "POST",
        body: JSON.stringify({
          classroom_id: Number(selectedClassroomId),
          sub_strand_id: lessonForm.sub_strand_id ? Number(lessonForm.sub_strand_id) : null,
          lesson_date: lessonForm.lesson_date,
          duration_minutes: Number(lessonForm.duration_minutes) || 35,
          learning_objectives: lessonForm.learning_objectives,
          introduction: lessonForm.introduction,
          lesson_development: lessonForm.lesson_development,
          conclusion_and_reflection: lessonForm.conclusion_and_reflection,
          resources_and_notes: lessonForm.resources_and_notes,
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

  async function handleCreateRecordOfWork(e) {
    e.preventDefault();
    if (!selectedAreaId || !selectedClassroomId) {
      showNotice("error", "Please select a class and a curriculum learning area.");
      return;
    }
    setSavingRow(true);
    try {
      const created = await apiRequest(`${apiBase}/tools/records-of-work/`, {
        method: "POST",
        body: JSON.stringify({
          classroom_id: Number(selectedClassroomId),
          area_id: Number(selectedAreaId),
          sub_strand_id: rowForm.sub_strand_id ? Number(rowForm.sub_strand_id) : null,
          date_taught: rowForm.date_taught,
          topic_or_work_done: rowForm.topic_or_work_done,
          status: rowForm.status,
          remarks: rowForm.remarks,
        }),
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

  async function handleSaveLearnerProgress(e) {
    e.preventDefault();
    if (!selectedAreaId || !selectedClassroomId) {
      showNotice("error", "Please select a class and a curriculum learning area.");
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

      await apiRequest(`${apiBase}/tools/learner-progress/`, {
        method: "POST",
        body: JSON.stringify({
          classroom_id: Number(selectedClassroomId),
          area_id: Number(selectedAreaId),
          sub_strand_id: progressSubStrandId ? Number(progressSubStrandId) : null,
          term,
          academic_year: Number(academicYear),
          records,
        }),
      });
      showNotice("success", `Saved progress for ${records.length} learner(s).`);
    } catch (err) {
      showNotice("error", `Failed to save learner progress: ${err.message}`);
    } finally {
      setSavingProgress(false);
    }
  }

  if (loadingCatalog) {
    return <div style={{ padding: 16 }}>Loading KICD curriculum & planning tools...</div>;
  }

  const entries = activeScheme?.entries || [];

  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h2 style={{ margin: 0 }}>CBC Teacher Planning & Curriculum Suite</h2>
        <p style={{ margin: "4px 0 0", color: "#555" }}>
          Schemes of work, lesson plans, records of work, and learner progress (PP1–Grade 9)
        </p>
      </div>

      {banner && (
        <div
          role="alert"
          style={{
            padding: "10px 14px",
            borderRadius: 6,
            background: banner.type === "error" ? "#fee2e2" : "#dcfce7",
            color: banner.type === "error" ? "#991b1b" : "#166534",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Shared Context Bar */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
          padding: 12,
          border: "1px solid #ddd",
          borderRadius: 8,
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Class</span>
          <select
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
          >
            <option value="">Select Class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Grade Level</span>
          <select value={selectedGrade} onChange={(e) => handleGradeChange(e.target.value)}>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Learning Area</span>
          <select
            value={selectedAreaId}
            onChange={(e) => {
              setSelectedAreaId(e.target.value);
              setLessonForm((prev) => ({ ...prev, sub_strand_id: "" }));
              setRowForm((prev) => ({ ...prev, sub_strand_id: "" }));
              setProgressSubStrandId("");
            }}
          >
            {filteredAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Academic Year</span>
          <input
            type="number"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Term</span>
          <select value={term} onChange={(e) => setTerm(e.target.value)}>
            <option value="T1">Term 1 (T1)</option>
            <option value="T2">Term 2 (T2)</option>
            <option value="T3">Term 3 (T3)</option>
          </select>
        </label>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[
          { id: "schemes", label: "Schemes of Work" },
          { id: "lessons", label: "Lesson Plans" },
          { id: "row", label: "Records of Work" },
          { id: "progress", label: "Learner Progress" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "8px 14px",
              borderRadius: 6,
              border: "1px solid #ccc",
              fontWeight: activeTab === tab.id ? 700 : 400,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SCHEMES OF WORK */}
      {activeTab === "schemes" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form
            onSubmit={handleCreateScheme}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              padding: 14,
              border: "1px solid #ddd",
              borderRadius: 8,
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Start Date</span>
              <input
                type="date"
                value={schemeForm.start_date}
                onChange={(e) =>
                  setSchemeForm((prev) => ({ ...prev, start_date: e.target.value }))
                }
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>End Date</span>
              <input
                type="date"
                value={schemeForm.end_date}
                onChange={(e) =>
                  setSchemeForm((prev) => ({ ...prev, end_date: e.target.value }))
                }
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Lessons / Week</span>
              <input
                type="number"
                min={1}
                max={15}
                value={schemeForm.lessons_per_week}
                onChange={(e) =>
                  setSchemeForm((prev) => ({ ...prev, lessons_per_week: e.target.value }))
                }
                required
              />
            </label>

            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <button type="submit" disabled={savingScheme}>
                {savingScheme ? "Generating..." : "Generate Scheme"}
              </button>
            </div>
          </form>

          {calendarEvents.length > 0 && (
            <div style={{ fontSize: 13, color: "#444" }}>
              <strong>
                Calendar Breaks ({academicYear} {term}):
              </strong>{" "}
              {calendarEvents
                .filter(
                  (ev) =>
                    Number(ev.academic_year) === Number(academicYear) &&
                    ev.term === term &&
                    ev.blocks_teaching
                )
                .map((ev) => `${ev.title} (${ev.start_date} to ${ev.end_date})`)
                .join(" • ") || "None configured"}
            </div>
          )}

          {schemes.length > 1 && (
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span>Saved Schemes:</span>
              <select
                value={activeScheme?.id || ""}
                onChange={(e) => handleSelectScheme(e.target.value)}
              >
                {schemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} — {s.term} {s.academic_year} ({s.start_date} to {s.end_date})
                  </option>
                ))}
              </select>
            </label>
          )}

          {entries.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table width="100%" cellPadding={8} style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
                    <th>Week</th>
                    <th>Lesson</th>
                    <th>Date</th>
                    <th>Sub-Strand / Break</th>
                    <th>Learning Outcomes</th>
                    <th>Assessment</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr
                      key={entry.id}
                      style={{
                        borderBottom: "1px solid #eee",
                        background: entry.is_holiday_or_break ? "#fef9c3" : "transparent",
                      }}
                    >
                      <td>Wk {entry.week_number}</td>
                      <td>L{entry.lesson_number}</td>
                      <td>{entry.planned_date || "-"}</td>
                      <td>
                        {entry.is_holiday_or_break
                          ? entry.break_label || "School Break / Holiday"
                          : entry.sub_strand_title || entry.sub_strand || "-"}
                      </td>
                      <td>{entry.specific_learning_outcomes || "-"}</td>
                      <td>{entry.assessment_method || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LESSON PLANS */}
      {activeTab === "lessons" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form
            onSubmit={handleCreateLessonPlan}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              padding: 14,
              border: "1px solid #ddd",
              borderRadius: 8,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 12,
              }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span>Sub-Strand</span>
                <select
                  value={lessonForm.sub_strand_id}
                  onChange={(e) => applySubStrandDefaults(e.target.value)}
                >
                  <option value="">Select Sub-Strand</option>
                  {subStrands.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span>Lesson Date</span>
                <input
                  type="date"
                  value={lessonForm.lesson_date}
                  onChange={(e) =>
                    setLessonForm((prev) => ({ ...prev, lesson_date: e.target.value }))
                  }
                  required
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span>Duration (mins)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={lessonForm.duration_minutes}
                  onChange={(e) =>
                    setLessonForm((prev) => ({ ...prev, duration_minutes: e.target.value }))
                  }
                />
              </label>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Specific Learning Objectives</span>
              <textarea
                rows={2}
                value={lessonForm.learning_objectives}
                onChange={(e) =>
                  setLessonForm((prev) => ({ ...prev, learning_objectives: e.target.value }))
                }
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Introduction / Key Inquiry</span>
              <textarea
                rows={2}
                value={lessonForm.introduction}
                onChange={(e) =>
                  setLessonForm((prev) => ({ ...prev, introduction: e.target.value }))
                }
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Lesson Development & Learning Activities</span>
              <textarea
                rows={3}
                value={lessonForm.lesson_development}
                onChange={(e) =>
                  setLessonForm((prev) => ({ ...prev, lesson_development: e.target.value }))
                }
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Conclusion, Reflection & Resources</span>
              <textarea
                rows={2}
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
              <button type="submit" disabled={savingLesson}>
                {savingLesson ? "Saving..." : "Save Lesson Plan"}
              </button>
            </div>
          </form>

          <div>
            <h3>Saved Lesson Plans ({lessonPlans.length})</h3>
            {lessonPlans.map((plan) => (
              <div
                key={plan.id}
                style={{
                  padding: 12,
                  border: "1px solid #e5e7eb",
                  borderRadius: 6,
                  marginBottom: 8,
                }}
              >
                <strong>{plan.lesson_date}</strong> — {plan.learning_objectives}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: RECORDS OF WORK */}
      {activeTab === "row" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form
            onSubmit={handleCreateRecordOfWork}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              padding: 14,
              border: "1px solid #ddd",
              borderRadius: 8,
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Sub-Strand</span>
              <select
                value={rowForm.sub_strand_id}
                onChange={(e) =>
                  setRowForm((prev) => ({ ...prev, sub_strand_id: e.target.value }))
                }
              >
                <option value="">Select Sub-Strand</option>
                {subStrands.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.title}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Date Taught</span>
              <input
                type="date"
                value={rowForm.date_taught}
                onChange={(e) =>
                  setRowForm((prev) => ({ ...prev, date_taught: e.target.value }))
                }
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span>Status</span>
              <select
                value={rowForm.status}
                onChange={(e) => setRowForm((prev) => ({ ...prev, status: e.target.value }))}
              >
                {ROW_STATUSES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>

            <label
              style={{ display: "flex", flexDirection: "column", gap: 4, gridColumn: "1 / -1" }}
            >
              <span>Topic / Work Done</span>
              <input
                type="text"
                value={rowForm.topic_or_work_done}
                onChange={(e) =>
                  setRowForm((prev) => ({ ...prev, topic_or_work_done: e.target.value }))
                }
                required
              />
            </label>

            <label
              style={{ display: "flex", flexDirection: "column", gap: 4, gridColumn: "1 / -1" }}
            >
              <span>Remarks / Reflection</span>
              <input
                type="text"
                value={rowForm.remarks}
                onChange={(e) => setRowForm((prev) => ({ ...prev, remarks: e.target.value }))}
              />
            </label>

            <div>
              <button type="submit" disabled={savingRow}>
                {savingRow ? "Logging..." : "Log Record of Work"}
              </button>
            </div>
          </form>

          <div>
            <h3>Logged Records of Work ({recordsOfWork.length})</h3>
            {recordsOfWork.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: 12,
                  border: "1px solid #e5e7eb",
                  borderRadius: 6,
                  marginBottom: 8,
                }}
              >
                <strong>{item.date_taught}</strong> — {item.topic_or_work_done} [{item.status}]
                {item.remarks ? ` — ${item.remarks}` : ""}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: LEARNER PROGRESS */}
      {activeTab === "progress" && (
        <form
          onSubmit={handleSaveLearnerProgress}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 360 }}>
            <span>Sub-Strand Assessed</span>
            <select
              value={progressSubStrandId}
              onChange={(e) => setProgressSubStrandId(e.target.value)}
            >
              <option value="">General Learning Area / Select Sub-Strand</option>
              {subStrands.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.title}
                </option>
              ))}
            </select>
          </label>

          {students.length === 0 ? (
            <div style={{ padding: 12, border: "1px dashed #ccc", borderRadius: 6 }}>
              No learners loaded for this class yet. Ensure your `/classes/` endpoint includes
              `students` or pass learners into the panel.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table width="100%" cellPadding={8} style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
                    <th>Learner</th>
                    <th>CBC Level</th>
                    <th>Score (%)</th>
                    <th>Teacher Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const draft = progressDrafts[st.id] || {
                      rating_or_level: "ME",
                      score_percent: "",
                      teacher_comment: "",
                    };
                    const displayName =
                      st.full_name ||
                      st.name ||
                      `${st.first_name || ""} ${st.last_name || ""}`.trim() ||
                      st.admission_number ||
                      `Student #${st.id}`;
                    return (
                      <tr key={st.id} style={{ borderBottom: "1px solid #eee" }}>
                        <td>{displayName}</td>
                        <td>
                          <select
                            value={draft.rating_or_level}
                            onChange={(e) =>
                              updateStudentDraft(st.id, "rating_or_level", e.target.value)
                            }
                          >
                            {CBC_RATINGS.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.code} — {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={draft.score_percent}
                            onChange={(e) =>
                              updateStudentDraft(st.id, "score_percent", e.target.value)
                            }
                            style={{ width: 90 }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={draft.teacher_comment}
                            onChange={(e) =>
                              updateStudentDraft(st.id, "teacher_comment", e.target.value)
                            }
                            placeholder="Optional observation..."
                            style={{ width: "100%" }}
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
            <button type="submit" disabled={savingProgress || students.length === 0}>
              {savingProgress ? "Saving Progress..." : "Save Learner Progress"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}