document.addEventListener("DOMContentLoaded", () => {
  const API_BASE_URL = "https://smart-classroom-production-84acd261.up.railway.app";
  const TOKEN_STORAGE_KEY = "smart_classroom_auth_token";
  const USER_STORAGE_KEY = "smart_classroom_auth_user";
  const ACTIVE_PAGE_STORAGE_KEY = "smart_classroom_active_page";
  // الفصل كله (34 × 8 = 272 سجل) يتحفظ في طلب واحد. السيرفر بيقبل لحد 400
  const ATTENDANCE_BATCH_SIZE = 400;

  const PERIODS = [
    { num: 1, label: "الحصة الأولى", shortLabel: "الحصة 1" },
    { num: 2, label: "الحصة الثانية", shortLabel: "الحصة 2" },
    { num: 3, label: "الحصة الثالثة", shortLabel: "الحصة 3" },
    { num: 4, label: "الحصة الرابعة", shortLabel: "الحصة 4" },
    { num: 5, label: "الحصة الخامسة", shortLabel: "الحصة 5" },
    { num: 6, label: "الحصة السادسة", shortLabel: "الحصة 6" },
    { num: 7, label: "الحصة السابعة", shortLabel: "الحصة 7" },
    { num: 8, label: "الحصة الثامنة", shortLabel: "الحصة 8" }
  ];

  const LOG_SUBTABS = [
    { key: "attendance", label: "الغياب اليومي" },
    { key: "exams_store", label: "مخزن الامتحانات والدرجات" },
    { key: "students_roles", label: "بيانات الطلاب والأدوار" },
    { key: "activity", label: "سجل النشاطات" }
  ];

  const viewedDay = new URLSearchParams(window.location.search).get("attendance_day");
  if (viewedDay) {
    showAttendanceDayViewer(viewedDay);
    return;
  }

  const navButtons = document.querySelectorAll(".nav-btn");
  const pages = document.querySelectorAll(".page");
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const toastContainer = document.getElementById("toastContainer");

  const currentUserBadge = document.getElementById("currentUserBadge");
  const openLoginBtn = document.getElementById("openLoginBtn");
  const openSignupBtn = document.getElementById("openSignupBtn");
  const logoutBtn = document.getElementById("logoutBtn");

  const loginModal = document.getElementById("loginModal");
  const closeLoginModal = document.getElementById("closeLoginModal");
  const loginForm = document.getElementById("loginForm");
  const loginEmailInput = document.getElementById("loginEmailInput");
  const loginPasswordInput = document.getElementById("loginPasswordInput");
  const loginErrorMsg = document.getElementById("loginErrorMsg");

  const signupModal = document.getElementById("signupModal");
  const closeSignupModal = document.getElementById("closeSignupModal");
  const signupForm = document.getElementById("signupForm");
  const signupNameInput = document.getElementById("signupNameInput");
  const signupEmailInput = document.getElementById("signupEmailInput");
  const signupPasswordInput = document.getElementById("signupPasswordInput");
  const signupErrorMsg = document.getElementById("signupErrorMsg");

  const examCreatorBox = document.getElementById("examCreatorBox");
  const createExamForm = document.getElementById("createExamForm");
  const examSubjectSelect = document.getElementById("examSubjectSelect");
  const examTitleInput = document.getElementById("examTitleInput");
  const examDescriptionInput = document.getElementById("examDescriptionInput");
  const addExamQuestionBtn = document.getElementById("addExamQuestionBtn");
  const examDraftQuestionsContainer = document.getElementById("examDraftQuestionsContainer");
  const examsList = document.getElementById("examsList");

  const logsRestrictedBox = document.getElementById("logsRestrictedBox");
  const logsContentBox = document.getElementById("logsContentBox");
  const logsVisibilityCard = document.getElementById("logsVisibilityCard");
  const logsSubtabsBar = document.getElementById("logsSubtabsBar");
  const logsTeacherVisibilityControls = document.getElementById("logsTeacherVisibilityControls");
  const storedExamsArchiveList = document.getElementById("storedExamsArchiveList");
  const storedGradesTableBody = document.getElementById("storedGradesTableBody");
  const studentsRolesOwnerOnlyNote = document.getElementById("studentsRolesOwnerOnlyNote");
  const activityLogsList = document.getElementById("activityLogsList");

  function showToast(message, type = "info") {
    if (!toastContainer || !message) {
      return;
    }

    const item = document.createElement("div");
    item.className = `toast-item ${type}`;
    item.textContent = message;
    toastContainer.appendChild(item);

    setTimeout(() => {
      item.remove();
    }, 3500);
  }

  let authToken = localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  let currentUser = null;

  try {
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    currentUser = rawUser ? JSON.parse(rawUser) : null;
  } catch (_) {
    currentUser = null;
  }

  function isAuthenticated() {
    return Boolean(authToken && currentUser);
  }

  function raiseAuthModalsAboveGate() {
    [loginModal, signupModal].forEach((m) => {
      if (!m) {
        return;
      }

      m.style.zIndex = "10000";
      m.style.position = "fixed";
    });
  }

  function promptLoginRequired(customMsg = "يجب تسجيل الدخول أو إنشاء حساب أولاً لاستخدام المنصة.") {
    showToast(customMsg, "error");

    if (loginErrorMsg) {
      loginErrorMsg.textContent = customMsg;
    }

    if (loginModal) {
      raiseAuthModalsAboveGate();
      loginModal.classList.remove("hidden");
      loginModal.style.display = "flex";
    }
  }

  function ensureAuthGateOverlay() {
    let gateEl = document.getElementById("platformAuthGateOverlay");

    if (gateEl) {
      return gateEl;
    }

    gateEl = document.createElement("div");
    gateEl.id = "platformAuthGateOverlay";
    gateEl.setAttribute("role", "dialog");
    gateEl.setAttribute("aria-modal", "true");
    gateEl.style.cssText = [
      "position: fixed",
      "inset: 0",
      "z-index: 9990",
      "display: flex",
      "align-items: center",
      "justify-content: center",
      "padding: 20px",
      "background: rgba(15, 23, 42, 0.78)",
      "backdrop-filter: blur(6px)"
    ].join(";");

    const card = document.createElement("div");
    card.className = "modal-card";
    card.style.cssText = "max-width: 460px; width: 100%; text-align: center; padding: 28px 24px;";

    card.innerHTML = `
      <h2 style="margin-bottom: 10px;">تسجيل الدخول مطلوب</h2>
      <p class="muted" style="margin-bottom: 20px; line-height: 1.6;">
        لا يمكنك تصفح أو استخدام أي قسم داخل منصة الفصل الذكي قبل تسجيل الدخول أو إنشاء حساب جديد.
      </p>
      <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;">
        <button type="button" id="gateOpenLoginBtn" class="btn btn-primary">تسجيل الدخول</button>
        <button type="button" id="gateOpenSignupBtn" class="btn btn-secondary">إنشاء حساب</button>
      </div>
    `;

    gateEl.appendChild(card);
    document.body.appendChild(gateEl);

    const gateLoginBtn = document.getElementById("gateOpenLoginBtn");
    const gateSignupBtn = document.getElementById("gateOpenSignupBtn");

    if (gateLoginBtn) {
      gateLoginBtn.addEventListener("click", () => {
        if (loginErrorMsg) {
          loginErrorMsg.textContent = "";
        }

        openModal(loginModal);
      });
    }

    if (gateSignupBtn) {
      gateSignupBtn.addEventListener("click", () => {
        if (signupErrorMsg) {
          signupErrorMsg.textContent = "";
        }

        openModal(signupModal);
      });
    }

    return gateEl;
  }

  function syncPlatformAuthGate() {
    const loggedIn = isAuthenticated();
    const gateEl = ensureAuthGateOverlay();

    if (!loggedIn) {
      gateEl.classList.remove("hidden");
      gateEl.style.display = "flex";
      document.body.classList.add("auth-locked");
      document.body.style.overflow = "hidden";
    } else {
      gateEl.classList.add("hidden");
      gateEl.style.display = "none";
      document.body.classList.remove("auth-locked");
      document.body.style.overflow = "";
      closeModal(loginModal);
      closeModal(signupModal);
    }
  }

  document.addEventListener(
    "click",
    (e) => {
      if (isAuthenticated()) {
        return;
      }

      const target = e.target;

      if (!target) {
        return;
      }

      const insideLoginModal = loginModal && loginModal.contains(target);
      const insideSignupModal = signupModal && signupModal.contains(target);
      const isGateTrigger =
        target.id === "openLoginBtn" ||
        target.id === "openSignupBtn" ||
        target.id === "gateOpenLoginBtn" ||
        target.id === "gateOpenSignupBtn" ||
        Boolean(
          target.closest &&
            (target.closest("#openLoginBtn") ||
              target.closest("#openSignupBtn") ||
              target.closest("#gateOpenLoginBtn") ||
              target.closest("#gateOpenSignupBtn"))
        );

      if (insideLoginModal || insideSignupModal || isGateTrigger) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (typeof e.stopImmediatePropagation === "function") {
        e.stopImmediatePropagation();
      }

      promptLoginRequired();
    },
    true
  );

  document.addEventListener(
    "submit",
    (e) => {
      if (isAuthenticated()) {
        return;
      }

      const form = e.target;

      if (form === loginForm || form === signupForm) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (typeof e.stopImmediatePropagation === "function") {
        e.stopImmediatePropagation();
      }

      promptLoginRequired();
    },
    true
  );

  const teacherSubjectsMap = {
    arabic: { subject: "لغة عربية", teacher: "ايمان عزوز", matchKeywords: ["لغة عربية"] },
    english: { subject: "لغة إنجليزية", teacher: "محمد عبد الدايم", matchKeywords: ["لغة انجليزية", "لغة إنجليزية"] },
    science: { subject: "علوم متكاملة", teacher: "بدر شعبان", matchKeywords: ["علوم متكاملة"] },
    philosophy: { subject: "فلسفة ومنطق", teacher: "صفاء صابر", matchKeywords: ["فلسفة"] },
    french: { subject: "لغة فرنسية", teacher: "ريهام طارق", matchKeywords: ["لغة ثانية", "لغة فرنسية"] },
    german: { subject: "لغة ألمانية", teacher: "نعمة حامد", matchKeywords: ["لغة ثانية", "لغة ألمانية"] },
    math: { subject: "رياضيات", teacher: "محمد منصور", matchKeywords: ["رياضيات"], excludeKeywords: ["تربية رياضيات", "تربية رياضية"] },
    history: { subject: "تاريخ", teacher: "احمد عبد الباقي", matchKeywords: ["تاريخ"] },
    programming: { subject: "برمجة", teacher: "غادة أحمد", matchKeywords: ["برمجة"] },
    islamic: { subject: "تربية دينية إسلامية", teacher: "منى", matchKeywords: ["تربية دينية"] },
    christian: { subject: "تربية دينية مسيحية", teacher: "غنية نمر", matchKeywords: ["تربية دينية"] },
    pe: { subject: "تربية رياضية", teacher: "مبروك محمد", matchKeywords: ["تربية رياضيات", "تربية رياضية"] },
    activities: { subject: "أنشطة", teacher: "مشرف الأنشطة", matchKeywords: ["أنشطة"] }
  };

  function getTeacherSlotsFromScheduleTable(teacherKey) {
    const info = teacherSubjectsMap[teacherKey];
    if (!info) return [];

    const rows = document.querySelectorAll("#schedule-page .schedule-table tbody tr");
    const slots = [];

    rows.forEach((row) => {
      const cells = row.querySelectorAll("td");
      if (!cells.length) return;
      const dayName = (row.dataset.day || cells[0].textContent || "").trim();

      for (let periodIdx = 1; periodIdx < cells.length; periodIdx += 1) {
        const cellText = cells[periodIdx].textContent.trim();
        if (!cellText) continue;
        if ((info.excludeKeywords || []).some((kw) => cellText.includes(kw))) continue;
        if ((info.matchKeywords || []).some((kw) => cellText.includes(kw))) {
          const extraNote = cellText === "لغة ثانية" ? " (لغة ثانية)" : "";
          slots.push(`${dayName} — الحصة ${periodIdx}${extraNote}`);
        }
      }
    });

    return slots;
  }

  const teacherModal = document.getElementById("teacherModal");
  const closeTeacherModal = document.getElementById("closeTeacherModal");
  const teacherModalTitle = document.getElementById("teacherModalTitle");
  const teacherModalSubject = document.getElementById("teacherModalSubject");
  const teacherSlotsList = document.getElementById("teacherSlotsList");

  const tempValue = document.getElementById("tempValue");
  const luxValue = document.getElementById("luxValue");
  const presentValue = document.getElementById("presentValue");
  const fanStatusBadge = document.getElementById("fanStatusBadge");
  const lightStatusBadge = document.getElementById("lightStatusBadge");
  const toggleFanBtn = document.getElementById("toggleFanBtn");
  const fanModeBtn = document.getElementById("fanModeBtn");
  const toggleLightBtn = document.getElementById("toggleLightBtn");
  const lightModeBtn = document.getElementById("lightModeBtn");
  const connectionBadge = document.getElementById("connectionBadge");
  const roomControlsGrid = document.getElementById("roomControlsGrid");

  const roomState = {
    temperature: 26,
    brightness: 320,
    fanOn: false,
    lightOn: false,
    fanMode: "auto",
    lightMode: "auto",
    attendanceCount: 34,
    totalStudents: 34
  };

  const studentsData = [
    { id: 1, name: "ابراهيم روماني خليفه غبريال ميخائيل", present: true, escaped: false },
    { id: 2, name: "ادم كريم محمد اسماعيل محمد", present: true, escaped: false },
    { id: 3, name: "احمد ربيعي خلف فتحي حماد", present: true, escaped: false },
    { id: 4, name: "احمد محمود حسن محمد", present: true, escaped: false },
    { id: 5, name: "بدر عبد الفتاح محمد عبد الفتاح محمد", present: true, escaped: false },
    { id: 6, name: "جورج فادي شكري بدروس عطيه", present: true, escaped: false },
    { id: 7, name: "حلمي احمد الدسوقي عزام", present: true, escaped: false },
    { id: 8, name: "حمزه مصطفي عدلي سيد لملوم", present: true, escaped: false },
    { id: 9, name: "روبير سمير ادوارد يوسف اسحق", present: true, escaped: false },
    { id: 10, name: "زياد احمد عبد المجيد عبد المجيد", present: true, escaped: false },
    { id: 11, name: "زياد احمد فهمي موسي موسي", present: true, escaped: false },
    { id: 12, name: "زياد محمد صلاح الشربيني المرسي 👑", present: true, escaped: false },
    { id: 13, name: "عبد الرحمن احمد عبد التواب", present: true, escaped: false },
    { id: 14, name: "عبد الرحمن محمد عبد الرحمن احمد", present: true, escaped: false },
    { id: 15, name: "عبد الله اسماعيل عبد الله اسماعيل البربري", present: true, escaped: false },
    { id: 16, name: "عمار شريف السيد", present: true, escaped: false },
    { id: 17, name: "عمر عبد الرحمن احمد عبد الرحمن احمد زيدان طاحون", present: true, escaped: false },
    { id: 18, name: "عماد الدين عصام سالم عبد المجيد", present: true, escaped: false },
    { id: 19, name: "لؤي ايهاب محمد عبد الحميد", present: true, escaped: false },
    { id: 20, name: "مازن احمد محمد عبد الراضي محمد", present: true, escaped: false },
    { id: 21, name: "محمد احمد كمال عرابي", present: true, escaped: false },
    { id: 22, name: "محمد جابر عبد الله عبد المطلب 👑", present: true, escaped: false },
    { id: 23, name: "محمد محمود محمد عبد العظيم 👑", present: true, escaped: false },
    { id: 24, name: "محمود احمد رجب محمود عبد النبي", present: true, escaped: false },
    { id: 25, name: "مصطفى عبد الرزاق", present: true, escaped: false },
    { id: 26, name: "مصطفي درويش محمد درويش", present: true, escaped: false },
    { id: 27, name: "مصطفي صبري عبد الرحيم ابراهيم", present: true, escaped: false },
    { id: 28, name: "معاذ عمرو محروس حسن سعد", present: true, escaped: false },
    { id: 29, name: "مينا ملاك عادل فخري اسكروس", present: true, escaped: false },
    { id: 30, name: "ياسين احمد خلف ابو الفضل", present: true, escaped: false },
    { id: 31, name: "ياسين عماد عبد عبد الفتاح", present: true, escaped: false },
    { id: 32, name: "يحيى محمود محمد كامل 👑", present: true, escaped: false },
    { id: 33, name: "يوسف صبري دسوقي حسن", present: true, escaped: false },
    { id: 34, name: "يوسف محسن شعبان محمد", present: true, escaped: false }
  ];

  const studentsGrid = document.getElementById("studentsGrid");
  const studentSearchInput = document.getElementById("studentSearchInput");

  const attendanceDayNameLabel = document.getElementById("attendanceDayNameLabel");
  const todayDateLabel = document.getElementById("todayDateLabel");
  const exportAttendanceCsvBtn = document.getElementById("exportAttendanceCsvBtn");
  const markAllPresentBtn = document.getElementById("markAllPresentBtn");
  const saveDailyAttendanceBtn = document.getElementById("saveDailyAttendanceBtn");
  const dailyAttendanceSummary = document.getElementById("dailyAttendanceSummary");
  const periodsAttendanceTbody = document.getElementById("periodsAttendanceTbody");
  const periodsAttendanceTfoot = document.getElementById("periodsAttendanceTfoot");
  const attendanceDaysCardsGrid = document.getElementById("attendanceDaysCardsGrid");

  const ownerStudentsBox = document.getElementById("ownerStudentsBox");
  const ownerAddStudentForm = document.getElementById("ownerAddStudentForm");
  const ownerSeatInput = document.getElementById("ownerSeatInput");
  const ownerStudentNameInput = document.getElementById("ownerStudentNameInput");
  const ownerStudentEmailInput = document.getElementById("ownerStudentEmailInput");
  const ownerDbStudentsList = document.getElementById("ownerDbStudentsList");
  const ownerUsersRoleList = document.getElementById("ownerUsersRoleList");

  let curriculumData = [
    { subject: "لغة عربية", lesson: "الشعر في العصر الأموي - اسم الفاعل وصيغ المبالغة - الاستعارة التصريحية" },
    { subject: "لغة إنجليزية", lesson: "Unit 6: Job Hunting" },
    { subject: "علوم متكاملة", lesson: "الغلاف الجوي ودور العلم في استدامته" },
    { subject: "فلسفة ومنطق", lesson: "الاستدلال غير المباشر (القياس)" },
    { subject: "لغة فرنسية", lesson: "Ma routine quotidienne (Unité 3 - Leçon 4)" },
    { subject: "لغة ألمانية", lesson: "Familie und Freunde" },
    { subject: "رياضيات", lesson: "متباينات الدرجة الثانية - منصفات الزوايا والأجزاء المتناسبة - إيجاد قياس الزاوية من إحدى نسبها المثلثية" },
    { subject: "تاريخ", lesson: "الحياة الثقافية والفكرية" },
    { subject: "برمجة", lesson: "عملية التحسين التكراري والتفكير التصميمي" },
    { subject: "تربية دينية إسلامية", lesson: "الرسول صلى الله عليه وسلم صاحبًا" },
    { subject: "تربية دينية مسيحية", lesson: "المحبة المسيحية وقبول الآخر" },
    { subject: "أنشطة", lesson: "الأنشطة المدرسية والطلابية" }
  ];

  const curriculumGrid = document.getElementById("curriculumGrid");

  const subjectTabs = document.querySelectorAll("#subjectTabs .subject-tab");
  const activeSubjectHeading = document.getElementById("activeSubjectHeading");
  const questionForm = document.getElementById("questionForm");
  const authorInput = document.getElementById("authorInput");
  const questionTitleInput = document.getElementById("questionTitleInput");
  const questionBodyInput = document.getElementById("questionBodyInput");
  const questionsList = document.getElementById("questionsList");

  const questionImageInput = document.getElementById("questionImageInput");
  const questionRecordBtn = document.getElementById("questionRecordBtn");
  const questionAudioFileInput = document.getElementById("questionAudioFileInput");
  const questionRecordStatus = document.getElementById("questionRecordStatus");
  const questionImagePreviewWrap = document.getElementById("questionImagePreviewWrap");
  const questionImagePreview = document.getElementById("questionImagePreview");
  const removeQuestionImageBtn = document.getElementById("removeQuestionImageBtn");
  const questionAudioPreviewWrap = document.getElementById("questionAudioPreviewWrap");
  const questionAudioPreview = document.getElementById("questionAudioPreview");
  const removeQuestionAudioBtn = document.getElementById("removeQuestionAudioBtn");

  let questionPendingImage = "";
  let questionPendingAudio = "";

  let activeSubject = "لغة عربية";
  let forumData = {};

  curriculumData.forEach((item) => {
    forumData[item.subject] = [];
  });

  let examsData = [];
  let pausedExamIds = new Set();
  let lastExamScores = {};
  let examsLoadFailed = false;
  let gradesData = [];
  let logsEntries = [];

  let activeLogSubtab = "attendance";
  let teacherVisibleSubtabs = {
    attendance: false,
    exams_store: true,
    students_roles: false,
    activity: false
  };

  function escapeHTML(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function extractErrorMessage(errData, fallbackText) {
    if (!errData) return fallbackText;
    if (typeof errData.detail === "string") return errData.detail;
    if (Array.isArray(errData.detail)) {
      const messages = errData.detail
        .map((item) => (typeof item === "string" ? item : item?.msg))
        .filter(Boolean);
      if (messages.length > 0) return messages.join(" — ");
    }
    if (typeof errData.message === "string") return errData.message;
    return fallbackText;
  }

  function getCurrentRole() {
    if (!isAuthenticated()) return "";
    return String(currentUser?.role || "").trim().toLowerCase();
  }

  function getRoleLabel(role) {
    const cleanRole = String(role || "").trim().toLowerCase();
    if (cleanRole === "owner") return "مالك النظام (Owner)";
    if (cleanRole === "admin") return "مشرف (Admin)";
    if (cleanRole === "teacher") return "مدرس (Teacher)";
    return "طالب (Student)";
  }

  function isOwnerOrAdmin() {
    if (!isAuthenticated()) return false;
    const role = getCurrentRole();
    return role === "owner" || role === "admin";
  }

  function canControlRoom() { return isAuthenticated() && isOwnerOrAdmin(); }
  function canToggleAttendance() { return isAuthenticated() && isOwnerOrAdmin(); }
  function canReplyForum() {
    if (!isAuthenticated()) return false;
    return ["owner", "admin", "teacher"].includes(getCurrentRole());
  }
  function canDeleteForumItem() { return canReplyForum(); }
  function canCreateExam() {
    if (!isAuthenticated()) return false;
    return ["owner", "teacher"].includes(getCurrentRole());
  }
  function isOwner() { return isAuthenticated() && getCurrentRole() === "owner"; }
  function canTeacherSeeSubtab(subtabKey) { return Boolean(teacherVisibleSubtabs[subtabKey]); }
  function canAccessLogsTab() {
    if (!isAuthenticated()) return false;
    const role = getCurrentRole();
    if (role === "owner" || role === "admin") return true;
    if (role === "teacher") return LOG_SUBTABS.some((st) => Boolean(teacherVisibleSubtabs[st.key]));
    return false;
  }

  function getLocalTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getArabicWeekdayName(isoDateStr) {
    const [y, m, d] = isoDateStr.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("ar-EG", { weekday: "long" });
  }

  function formatArabicFullDate(isoDateStr) {
    const [y, m, d] = isoDateStr.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("ar-EG", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function createEmptyPeriodsGrid() {
    const grid = {};
    PERIODS.forEach((p) => {
      grid[p.num] = {};
      studentsData.forEach((st) => {
        grid[p.num][st.id] = true;
      });
    });
    return grid;
  }

  let currentAttendanceDate = getLocalTodayISO();
  let periodsAttendanceGrid = createEmptyPeriodsGrid();
  let attendanceDaysList = [];
  let attendanceLoadedDate = "";

  function getStudentPeriodStatuses(studentId, periodsGridObj = periodsAttendanceGrid) {
    const statuses = {};
    let wasPresentBefore = false;

    PERIODS.forEach((p) => {
      const isPresent =
        periodsGridObj[p.num]?.[studentId] !== undefined
          ? Boolean(periodsGridObj[p.num][studentId])
          : true;

      if (isPresent) {
        statuses[p.num] = "present";
        wasPresentBefore = true;
      } else {
        statuses[p.num] = wasPresentBefore ? "escaped" : "absent";
      }
    });

    return statuses;
  }

  function setStudents(list) {
    studentsData.splice(0, studentsData.length, ...list
      .map((s) => ({ id: Number(s.seat_number), name: s.full_name, present: true, escaped: false }))
      .sort((a, b) => a.id - b.id));
    document.querySelectorAll(".students-count").forEach((el) => { el.textContent = studentsData.length; });
    roomState.totalStudents = studentsData.length;
    renderStudents(studentSearchInput.value);
  }

  function syncStudentsDataWithDay() {
    studentsData.forEach((st) => {
      const pStatuses = getStudentPeriodStatuses(st.id, periodsAttendanceGrid);
      const hasEscaped = Object.values(pStatuses).some((s) => s === "escaped");
      const hasAbsent = Object.values(pStatuses).some((s) => s === "absent");
      st.escaped = hasEscaped;
      st.present = !hasEscaped && !hasAbsent;
    });
    roomState.attendanceCount = studentsData.filter((s) => s.present).length;
  }

  function updateAttendanceHeaderUI() {
    const dayName = getArabicWeekdayName(currentAttendanceDate);
    if (attendanceDayNameLabel) attendanceDayNameLabel.textContent = dayName;
    if (todayDateLabel) {
      todayDateLabel.textContent = `${formatArabicFullDate(currentAttendanceDate)} (${currentAttendanceDate})`;
    }
  }

  function buildDaySummaryFromPeriodsGrid(dateStr, periodsGridObj) {
    const absentBySeat = new Map();
    const escapedBySeat = new Map();
    const periodsSummary = {};

    const statusesByStudent = {};
    studentsData.forEach((st) => {
      statusesByStudent[st.id] = getStudentPeriodStatuses(st.id, periodsGridObj);
    });

    PERIODS.forEach((p) => {
      const absentInPeriod = [];
      const escapedInPeriod = [];
      let presentInPeriod = 0;

      studentsData.forEach((st) => {
        const status = statusesByStudent[st.id][p.num];
        if (status === "present") {
          presentInPeriod += 1;
        } else if (status === "escaped") {
          escapedInPeriod.push({ seat_number: st.id, full_name: st.name });
          if (!escapedBySeat.has(st.id)) {
            escapedBySeat.set(st.id, { seat_number: st.id, full_name: st.name, periods: [p.num] });
          } else {
            escapedBySeat.get(st.id).periods.push(p.num);
          }
        } else {
          absentInPeriod.push({ seat_number: st.id, full_name: st.name });
          if (!absentBySeat.has(st.id)) {
            absentBySeat.set(st.id, { seat_number: st.id, full_name: st.name, periods: [p.num] });
          } else {
            absentBySeat.get(st.id).periods.push(p.num);
          }
        }
      });

      periodsSummary[String(p.num)] = {
        period_number: p.num,
        total_students: studentsData.length,
        present_count: presentInPeriod,
        absent_count: absentInPeriod.length,
        escaped_count: escapedInPeriod.length,
        absent_names: absentInPeriod.map((x) => x.full_name),
        escaped_names: escapedInPeriod.map((x) => x.full_name),
        absent_students: absentInPeriod,
        escaped_students: escapedInPeriod
      };
    });

    const absentStudents = Array.from(absentBySeat.values()).sort((a, b) => a.seat_number - b.seat_number);
    const escapedStudents = Array.from(escapedBySeat.values()).sort((a, b) => a.seat_number - b.seat_number);

    return {
      date: dateStr,
      total_students: studentsData.length,
      present_count: Math.max(0, studentsData.length - absentStudents.length - escapedStudents.length),
      absent_count: absentStudents.length,
      escaped_count: escapedStudents.length,
      absent_names: absentStudents.map((x) => x.full_name),
      escaped_names: escapedStudents.map((x) => x.full_name),
      absent_students: absentStudents,
      escaped_students: escapedStudents,
      periods: periodsSummary
    };
  }

  function upsertCurrentDayInHistory(dateStr) {
    const entry = buildDaySummaryFromPeriodsGrid(dateStr, periodsAttendanceGrid);
    const idx = attendanceDaysList.findIndex((item) => item.date === dateStr);
    if (idx >= 0) attendanceDaysList[idx] = entry;
    else attendanceDaysList.unshift(entry);
    attendanceDaysList.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function renderAttendanceDaysDivs() {
    if (!attendanceDaysCardsGrid) return;
    upsertCurrentDayInHistory(currentAttendanceDate);
    attendanceDaysCardsGrid.innerHTML = "";

    if (attendanceDaysList.length === 0) {
      attendanceDaysCardsGrid.innerHTML = `<p class="muted">لا توجد أيام مسجلة حتى الآن.</p>`;
      return;
    }

    attendanceDaysList.forEach((dayItem) => {
      const dayWeekday = getArabicWeekdayName(dayItem.date);
      const escapedCount = typeof dayItem.escaped_count === "number"
        ? dayItem.escaped_count
        : (dayItem.escaped_students || dayItem.escaped_names || []).length;

      const dayDiv = document.createElement("div");
      dayDiv.className = "attendance-day-card";
      dayDiv.setAttribute("role", "link");
      dayDiv.setAttribute("tabindex", "0");

      const headerDiv = document.createElement("div");
      headerDiv.className = "attendance-day-header";

      const dateInfoDiv = document.createElement("div");
      dateInfoDiv.className = "attendance-day-date-group";

      const dateTitle = document.createElement("div");
      dateTitle.className = "attendance-day-date";
      dateTitle.textContent = `${dayWeekday} — ${formatArabicFullDate(dayItem.date)} (${dayItem.date})`;

      const subInfo = document.createElement("div");
      subInfo.className = "muted";
      subInfo.style.fontSize = "0.84rem";
      subInfo.textContent = "اضغط لفتح غياب اليوم في تبويب جديد";

      dateInfoDiv.appendChild(dateTitle);
      dateInfoDiv.appendChild(subInfo);

      const totalIssues = dayItem.absent_count + escapedCount;
      const countBadge = document.createElement("span");
      countBadge.className = `absent-count-badge ${totalIssues > 0 ? "has-absent" : "zero-absent"}`;
      countBadge.textContent = `غياب: ${dayItem.absent_count} | هروب: ${escapedCount}`;

      headerDiv.appendChild(dateInfoDiv);
      headerDiv.appendChild(countBadge);
      dayDiv.appendChild(headerDiv);

      const openDay = () => {
        if (!isAuthenticated()) {
          promptLoginRequired();
          return;
        }
        const url = new URL(window.location.href);
        url.search = `?attendance_day=${dayItem.date}`;
        url.hash = "";
        window.open(url.href, "_blank", "noopener");
      };

      dayDiv.addEventListener("click", openDay);
      dayDiv.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDay();
        }
      });

      attendanceDaysCardsGrid.appendChild(dayDiv);
    });
  }

  // تبويب غياب يوم محفوظ: عرض بس، من غير أي أزرار تعديل ومن غير تشغيل باقي التطبيق
  async function showAttendanceDayViewer(isoDate) {
    document.documentElement.setAttribute("data-theme", localStorage.getItem("smart_classroom_theme") || "light");
    const root = document.createElement("main");
    root.id = "attendanceViewer";
    root.style.cssText = "max-width:1100px;margin:0 auto;padding:16px;";
    document.body.replaceChildren(root);
    const showMessage = (message) => {
      root.innerHTML = `<div class="question-card"><p>${escapeHTML(message)}</p></div>`;
    };

    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return showMessage("تاريخ غير صالح.");
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return showMessage("سجل الدخول من الصفحة الرئيسية ثم افتح اليوم مرة أخرى.");
    document.title = `غياب ${isoDate}`;
    showMessage("جاري تحميل الغياب...");

    let data;
    try {
      const res = await fetch(`${API_BASE_URL}/api/attendance/day?date=${isoDate}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      data = await res.json().catch(() => ({}));
      if (res.status === 401) return showMessage("انتهت الجلسة. سجل الدخول من الصفحة الرئيسية ثم افتح اليوم مرة أخرى.");
      if (!res.ok) return showMessage(extractErrorMessage(data, "تعذر تحميل الغياب"));
    } catch (_) {
      return showMessage("تعذر الاتصال بالسيرفر. حدّث الصفحة للمحاولة مرة أخرى.");
    }

    const periodsBySeat = (list) => new Map(list.map((s) => [s.seat_number, new Set(s.periods)]));
    const absent = periodsBySeat(data.absent_students);
    const escaped = periodsBySeat(data.escaped_students);
    const presentByPeriod = PERIODS.map(() => 0);

    const rows = data.students.map((st) => {
      const cells = PERIODS.map((p, i) => {
        let [stateClass, symbol, label] = ["present", "ح", "حاضر"];
        if (escaped.get(st.seat_number)?.has(p.num)) [stateClass, symbol, label] = ["escaped", "ه", "هروب"];
        else if (absent.get(st.seat_number)?.has(p.num)) [stateClass, symbol, label] = ["absent", "غ", "غائب"];
        else presentByPeriod[i] += 1;
        return `<td class="period-cell"><span class="period-mark-btn ${stateClass}" style="display:inline-flex;align-items:center;justify-content:center;cursor:default" title="${p.label} (${label})">${symbol}</span></td>`;
      }).join("");
      return `<tr><td>${Number(st.seat_number)}</td><td class="period-student-name-cell">${escapeHTML(st.full_name)}</td>${cells}</tr>`;
    }).join("");

    root.innerHTML = `
      <div class="section-header">
        <div>
          <h2>غياب ${escapeHTML(formatArabicFullDate(isoDate))}</h2>
          <p class="muted">${isoDate} • الطلاب: ${Number(data.total_students)} • الغياب: ${Number(data.absent_count)} • الهروب: ${Number(data.escaped_count)} • آخر نسخة محفوظة</p>
        </div>
        <span class="badge">للقراءة فقط</span>
      </div>
      <div class="table-wrapper">
        <table class="periods-attendance-table">
          <thead><tr><th>م</th><th>اسم الطالب</th>${PERIODS.map((p) => `<th>${p.shortLabel}</th>`).join("")}</tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr class="period-summary-row"><td></td><td>الحاضرون</td>${presentByPeriod.map((n) => `<td>${n}</td>`).join("")}</tr></tfoot>
        </table>
      </div>`;
  }

  function renderPeriodsSheetTable() {
    if (!periodsAttendanceTbody || !periodsAttendanceTfoot || !dailyAttendanceSummary) return;
    updateAttendanceHeaderUI();

    const allowed = canToggleAttendance();
    periodsAttendanceTbody.innerHTML = "";
    periodsAttendanceTfoot.innerHTML = "";

    const presentCountsByPeriod = {};
    const absentCountsByPeriod = {};
    const escapedCountsByPeriod = {};

    PERIODS.forEach((p) => {
      presentCountsByPeriod[p.num] = 0;
      absentCountsByPeriod[p.num] = 0;
      escapedCountsByPeriod[p.num] = 0;
    });

    studentsData.forEach((student) => {
      const tr = document.createElement("tr");

      const numTd = document.createElement("td");
      numTd.textContent = String(student.id);
      tr.appendChild(numTd);

      const nameTd = document.createElement("td");
      nameTd.className = "period-student-name-cell";
      nameTd.textContent = student.name;
      tr.appendChild(nameTd);

      const studentStatuses = getStudentPeriodStatuses(student.id, periodsAttendanceGrid);

      PERIODS.forEach((p) => {
        const isPresent =
          periodsAttendanceGrid[p.num]?.[student.id] !== undefined
            ? Boolean(periodsAttendanceGrid[p.num][student.id])
            : true;
        const status = studentStatuses[p.num];

        if (status === "present") presentCountsByPeriod[p.num] += 1;
        else if (status === "escaped") escapedCountsByPeriod[p.num] += 1;
        else absentCountsByPeriod[p.num] += 1;

        const cellTd = document.createElement("td");
        cellTd.className = "period-cell";

        const cellBtn = document.createElement("button");
        cellBtn.type = "button";
        cellBtn.disabled = !allowed;

        let symbol = "ح";
        let stateClass = "present";
        let stateLabel = "حاضر";
        if (status === "escaped") { symbol = "ه"; stateClass = "escaped"; stateLabel = "هروب"; }
        else if (status === "absent") { symbol = "غ"; stateClass = "absent"; stateLabel = "غائب"; }

        cellBtn.className = `period-mark-btn ${stateClass}`;
        cellBtn.title = `${student.name} — ${p.label} (${stateLabel})`;
        cellBtn.textContent = symbol;

        cellBtn.addEventListener("click", () => {
          if (!canToggleAttendance()) return;
          periodsAttendanceGrid[p.num][student.id] = !isPresent;
          syncStudentsDataWithDay();
          renderRoomState();
          renderPeriodsSheetTable();
          renderAttendanceDaysDivs();
        });

        cellTd.appendChild(cellBtn);
        tr.appendChild(cellTd);
      });

      periodsAttendanceTbody.appendChild(tr);
    });

    const footerRowsSpec = [
      { label: "حاضر", getVal: (pNum) => presentCountsByPeriod[pNum] },
      { label: "غائب", getVal: (pNum) => absentCountsByPeriod[pNum] },
      { label: "هروب (ه)", getVal: (pNum) => escapedCountsByPeriod[pNum] },
      { label: "الجملة", getVal: () => studentsData.length }
    ];

    footerRowsSpec.forEach((spec) => {
      const ftr = document.createElement("tr");
      ftr.className = "period-summary-row";

      const labelTd = document.createElement("td");
      labelTd.colSpan = 2;
      labelTd.className = "period-summary-label";
      labelTd.textContent = spec.label;
      ftr.appendChild(labelTd);

      PERIODS.forEach((p) => {
        const valTd = document.createElement("td");
        valTd.className = "period-summary-val";
        valTd.textContent = String(spec.getVal(p.num));
        ftr.appendChild(valTd);
      });

      periodsAttendanceTfoot.appendChild(ftr);
    });

    const daySummary = buildDaySummaryFromPeriodsGrid(currentAttendanceDate, periodsAttendanceGrid);
    const absentText = daySummary.absent_names.length > 0 ? `الغائبون: ${daySummary.absent_names.join("، ")}` : "لا يوجد غياب اليوم";
    const escapedText = daySummary.escaped_names.length > 0 ? ` | الهاربون (ه): ${daySummary.escaped_names.join("، ")}` : "";

    dailyAttendanceSummary.innerHTML = `
      <span>إجمالي الطلاب: <strong>${studentsData.length}</strong> | غائبون: <strong>${daySummary.absent_count}</strong> | هروب (ه): <strong>${daySummary.escaped_count}</strong></span>
      <span class="muted">${escapeHTML(absentText + escapedText)}</span>
    `;
  }

  // ملف xlsx هو zip فيه ملفات XML؛ بنكتبه بإيدينا (من غير ضغط) عشان منحتاجش مكتبة خارجية
  function buildZip(files) {
    const encoder = new TextEncoder();
    const crcTable = Array.from({ length: 256 }, (_, n) => {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      return c >>> 0;
    });
    const crc32 = (bytes) => (bytes.reduce((c, byte) => crcTable[(c ^ byte) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
    const record = (size, fields) => {
      const view = new DataView(new ArrayBuffer(size));
      fields.forEach(([offset, value, width]) => (width === 4 ? view.setUint32(offset, value, true) : view.setUint16(offset, value, true)));
      return new Uint8Array(view.buffer);
    };
    const parts = [];
    const directory = [];
    let offset = 0;
    Object.entries(files).forEach(([path, text]) => {
      const name = encoder.encode(path);
      const data = encoder.encode(text);
      const crc = crc32(data);
      const local = record(30, [[0, 0x04034b50, 4], [4, 20, 2], [12, 33, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2]]);
      parts.push(local, name, data);
      directory.push(record(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [14, 33, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [42, offset, 4]]), name);
      offset += local.length + name.length + data.length;
    });
    const count = Object.keys(files).length;
    const size = directory.reduce((sum, part) => sum + part.length, 0);
    const end = record(22, [[0, 0x06054b50, 4], [8, count, 2], [10, count, 2], [12, size, 4], [16, offset, 4]]);
    return new Blob([...parts, ...directory, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  function buildAttendanceWorkbook(title, rows, summaryRows) {
    const xml = (value) => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const columns = "ABCDEFGHIJ";
    // أرقام التنسيق: 1 عنوان، 2 رأس الجدول، 3 خلية، 4 اسم، 5 حاضر، 6 غائب، 7 هروب، 8 إجمالي
    const markStyle = { "ح": 5, "غ": 6, "ه": 7 };
    const cell = (value, column, row, style) => (typeof value === "number"
      ? `<c r="${columns[column]}${row}" s="${style}"><v>${value}</v></c>`
      : `<c r="${columns[column]}${row}" s="${style}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`);
    const [header, ...body] = rows;
    const all = [
      [title, ...Array(header.length - 1).fill("")].map((v) => [v, 1]),
      header.map((v) => [v, 2]),
      ...body.map((r) => r.map((v, i) => [v, i === 0 ? 3 : i === 1 ? 4 : markStyle[v] || 3])),
      ...summaryRows.map((r) => r.map((v) => [v, 8]))
    ];
    const sheetRows = all.map((r, i) => `<row r="${i + 1}" ht="${i === 0 ? 28 : 20}" customHeight="1">${r.map(([v, s], c) => cell(v, c, i + 1, s)).join("")}</row>`).join("");
    const summaryStart = rows.length + 2;
    const merges = [`A1:${columns[header.length - 1]}1`, ...summaryRows.map((_, i) => `A${summaryStart + i}:B${summaryStart + i}`)];

    const font = (extra = "", color = "FF000000") => `<font>${extra}<sz val="12"/><color rgb="${color}"/><name val="Arial"/></font>`;
    const fill = (color) => `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/></patternFill></fill>`;
    const xf = (fontId, fillId, align = "center") => `<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" readingOrder="2"/></xf>`;
    const side = (name) => `<${name} style="thin"><color rgb="FFBFC5CF"/></${name}>`;
    const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";

    return buildZip({
      "[Content_Types].xml": `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
      "_rels/.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `${head}<workbook ${main} xmlns:r="${rel}"><sheets><sheet name="الغياب" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'الغياب'!$1:$2</definedName></definedNames></workbook>`,
      "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": `${head}<styleSheet ${main}><fonts count="6">${font()}${font("<b/>")}${font("<b/>", "FFFFFFFF")}${font("<b/>", "FF15803D")}${font("<b/>", "FFB91C1C")}${font("<b/>", "FFB45309")}</fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FF1D4ED8")}${fill("FFDCFCE7")}${fill("FFFEE2E2")}${fill("FFFFEDD5")}${fill("FFEEF2F7")}</fills><borders count="2"><border/><border>${side("left")}${side("right")}${side("top")}${side("bottom")}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9"><xf/>${xf(1, 0)}${xf(2, 2)}${xf(0, 0)}${xf(0, 0, "right")}${xf(3, 3)}${xf(4, 4)}${xf(5, 5)}${xf(1, 6)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      "xl/worksheets/sheet1.xml": `${head}<worksheet ${main}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/><col min="3" max="${header.length}" width="11" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="portrait" fitToHeight="0"/></worksheet>`
    });
  }

  function exportTodayAttendanceToExcel() {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    const rows = [["م", "اسم الطالب", ...PERIODS.map((p) => p.shortLabel)]];
    studentsData.forEach((st) => {
      const statuses = getStudentPeriodStatuses(st.id, periodsAttendanceGrid);
      const cells = PERIODS.map((p) => (statuses[p.num] === "escaped" ? "ه" : statuses[p.num] === "absent" ? "غ" : "ح"));
      rows.push([Number(st.id), st.name, ...cells]);
    });
    const summaryRows = [["حاضر", "ح"], ["غائب", "غ"], ["هروب", "ه"]].map(([label, mark]) =>
      [label, "", ...PERIODS.map((_, i) => rows.slice(1).filter((r) => r[i + 2] === mark).length)]);

    const title = `كشف غياب يوم ${getArabicWeekdayName(currentAttendanceDate)} ${currentAttendanceDate}`;
    const url = URL.createObjectURL(buildAttendanceWorkbook(title, rows, summaryRows));
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance_${currentAttendanceDate}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("تم تنزيل ملف الغياب Excel بنجاح", "success");
  }

  if (exportAttendanceCsvBtn) {
    exportAttendanceCsvBtn.addEventListener("click", exportTodayAttendanceToExcel);
  }

  function saveAuthSession(token, user) {
    authToken = token || "";
    currentUser = user || null;

    if (authToken) localStorage.setItem(TOKEN_STORAGE_KEY, authToken);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);

    if (currentUser) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(currentUser));
    else localStorage.removeItem(USER_STORAGE_KEY);

    syncPlatformAuthGate();
  }

  function authHeaders(extra = {}) {
    const headers = { ...extra };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }

  function switchLogSubtab(subtabKey) {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    activeLogSubtab = subtabKey;
    if (logsSubtabsBar) {
      logsSubtabsBar.querySelectorAll(".subject-tab").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.logSubtab === subtabKey);
      });
    }

    LOG_SUBTABS.forEach((st) => {
      const panel = document.getElementById(`log-subpanel-${st.key}`);
      if (panel) panel.classList.toggle("hidden", st.key !== subtabKey);
    });

    if (subtabKey === "attendance") {
      renderPeriodsSheetTable();
      renderAttendanceDaysDivs();
    } else if (subtabKey === "exams_store") {
      renderStoredExamsAndGrades();
    } else if (subtabKey === "students_roles") {
      renderStudentsRolesPanelVisibility();
      if (isOwner()) {
        loadOwnerDbStudents();
        loadOwnerUsers();
      }
    } else if (subtabKey === "activity") {
      renderActivityLogsList();
    }
  }

  function updateLogsNavVisibility() {
    const hasAccess = canAccessLogsTab();
    const logsNavBtn = document.querySelector('.nav-btn[data-page="logs-page"]');
    if (logsNavBtn) logsNavBtn.classList.toggle("hidden", !hasAccess);
    if (logsRestrictedBox) logsRestrictedBox.classList.toggle("hidden", hasAccess);
    if (logsContentBox) logsContentBox.classList.toggle("hidden", !hasAccess);
    if (!hasAccess && document.getElementById("logs-page")?.classList.contains("active")) {
      activatePage("schedule-page", true);
    }
    return hasAccess;
  }

  function applyLogsSubtabsVisibility() {
    if (!isAuthenticated()) return;
    const role = getCurrentRole();
    const staffAdmin = role === "owner" || role === "admin";
    const allowedKeys = [];

    if (logsSubtabsBar) {
      logsSubtabsBar.querySelectorAll(".subject-tab").forEach((btn) => {
        const key = btn.dataset.logSubtab;
        const allowed = staffAdmin || (role === "teacher" && canTeacherSeeSubtab(key));
        btn.classList.toggle("hidden", !allowed);
        if (allowed) allowedKeys.push(key);
      });
    }

    if (allowedKeys.length > 0 && !allowedKeys.includes(activeLogSubtab)) {
      switchLogSubtab(allowedKeys[0]);
    } else if (allowedKeys.includes(activeLogSubtab)) {
      switchLogSubtab(activeLogSubtab);
    } else {
      LOG_SUBTABS.forEach((st) => document.getElementById(`log-subpanel-${st.key}`)?.classList.add("hidden"));
    }
  }

  function renderStudentsRolesPanelVisibility() {
    const ownerFlag = isOwner();
    if (ownerStudentsBox) ownerStudentsBox.classList.toggle("hidden", !ownerFlag);
    if (studentsRolesOwnerOnlyNote) studentsRolesOwnerOnlyNote.classList.toggle("hidden", ownerFlag);
  }

  function renderLogsTeacherVisibilityControls() {
    if (!logsTeacherVisibilityControls || !logsVisibilityCard) return;
    const canManage = isOwnerOrAdmin();
    logsVisibilityCard.classList.toggle("hidden", !canManage);
    if (!canManage) {
      logsTeacherVisibilityControls.innerHTML = "";
      return;
    }

    logsTeacherVisibilityControls.innerHTML = "";
    LOG_SUBTABS.forEach((st) => {
      const isVisible = Boolean(teacherVisibleSubtabs[st.key]);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn ${isVisible ? "btn-primary" : "btn-secondary"} btn-sm`;
      btn.textContent = `${st.label} للمدرس: ${isVisible ? "ظاهر" : "مخفي"}`;

      btn.addEventListener("click", async () => {
        if (!isAuthenticated() || !isOwnerOrAdmin()) return;
        teacherVisibleSubtabs = { ...teacherVisibleSubtabs, [st.key]: !isVisible };
        renderLogsTeacherVisibilityControls();
        applyRolePermissionsUI();

        try {
          const res = await fetch(`${API_BASE_URL}/api/logs/subtabs`, {
            method: "PUT",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ teacher_visible: teacherVisibleSubtabs })
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.teacher_visible) {
            teacherVisibleSubtabs = { ...teacherVisibleSubtabs, ...data.teacher_visible };
            renderLogsTeacherVisibilityControls();
            applyRolePermissionsUI();
            loadLogsDataFromBackend();
            showToast("تم تحديث إعدادات ظهور التبويبات للمدرسين", "success");
          }
        } catch (_) {}
      });

      logsTeacherVisibilityControls.appendChild(btn);
    });
  }

  function renderStoredExamsAndGrades() {
    if (storedExamsArchiveList) {
      storedExamsArchiveList.innerHTML = "";
      if (!isAuthenticated() || !Array.isArray(examsData) || examsData.length === 0) {
        storedExamsArchiveList.innerHTML = `<p class="muted">لا توجد امتحانات مخزنة حتى الآن.</p>`;
      } else {
        examsData.forEach((ex) => {
          const questions = Array.isArray(ex.questions) ? ex.questions : [];
          const createdText = ex.created_at ? new Date(ex.created_at).toLocaleString("ar-EG") : "--";
          const questionsSummary = questions
            .map((q, idx) => {
              const answerText = q.type === "essay"
                ? `مقالي (${Number(q.points) || 1} درجة)${q.model_answer ? ` — <strong>الإجابة النموذجية: ${escapeHTML(q.model_answer)}</strong>` : ""}`
                : `<strong>الإجابة الصحيحة: ${escapeHTML(Array.isArray(q.options) ? q.options[q.correct_index] || "" : "")}</strong>`;
              return `<div class="essay-text" style="margin-top: 6px; font-size: 0.9rem;">${idx + 1}. ${escapeHTML(q.question_text)} — ${answerText}</div>`;
            })
            .join("");

          const itemDiv = document.createElement("div");
          itemDiv.className = "reply-item";
          itemDiv.innerHTML = `
            <div class="reply-author" style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span>${escapeHTML(ex.title || "")} — <span class="muted">${escapeHTML(ex.subject || "")}</span></span>
              <span class="muted" style="font-size: 0.82rem;">بواسطة: ${escapeHTML(ex.created_by || "مدرس")} • ${escapeHTML(createdText)}</span>
            </div>
            ${ex.description ? `<div class="muted">${escapeHTML(ex.description)}</div>` : ""}
            <div>${questionsSummary}</div>
          `;
          storedExamsArchiveList.appendChild(itemDiv);
        });
      }
    }

    if (storedGradesTableBody) {
      storedGradesTableBody.innerHTML = "";
      if (!isAuthenticated() || !Array.isArray(gradesData) || gradesData.length === 0) {
        storedGradesTableBody.innerHTML = `<tr><td colspan="5" class="muted">لا توجد درجات مسجلة بعد.</td></tr>`;
      } else {
        gradesData.forEach((g) => {
          const dt = g.submitted_at ? new Date(g.submitted_at).toLocaleString("ar-EG") : "--";
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${escapeHTML(g.student_name || "طالب")}</td>
            <td>${escapeHTML(g.subject || "")}</td>
            <td>${escapeHTML(g.exam_title || "")}</td>
            <td><strong>${escapeHTML(g.score)} / ${escapeHTML(g.total)}</strong></td>
            <td>${escapeHTML(dt)}</td>
          `;
          storedGradesTableBody.appendChild(tr);
          if (Array.isArray(g.essays) && g.essays.length) appendEssayReview(g, tr);
        });
      }
    }
  }

  // اللوحة المفتوحة واللي المدرس كتبه فيها بيفضلوا حتى لو الجدول اترسم تاني
  const openEssayReviews = new Set();
  const essayMarkDrafts = {};

  function appendEssayReview(grade, row) {
    const canGrade = canCreateExam();
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = `btn btn-sm essay-review-btn ${grade.pending ? "btn-primary" : "btn-secondary"}`;
    toggle.style.marginInlineStart = "8px";
    toggle.textContent = !canGrade ? "عرض المقالي" : grade.pending ? "صحّح المقالي" : "تعديل التصحيح";
    row.cells[3].appendChild(toggle);

    const panelRow = document.createElement("tr");
    panelRow.className = "essay-review-row";
    panelRow.classList.toggle("hidden", !openEssayReviews.has(grade.id));
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.style.whiteSpace = "normal";
    const form = document.createElement("form");
    form.innerHTML = grade.essays.map((essay, i) => {
      const value = essayMarkDrafts[grade.id]?.[i] ?? essay.awarded ?? "";
      return `
        <div class="reply-item essay-text" style="text-align:right;margin-bottom:10px;"><strong>${escapeHTML(essay.question)}</strong>
<span class="muted">إجابة الطالب:</span> ${essay.answer ? escapeHTML(essay.answer) : "لم يجب"}${essay.model_answer ? `
<span class="muted">الإجابة النموذجية:</span> ${escapeHTML(essay.model_answer)}` : ""}
<label>الدرجة من ${Number(essay.points)}: <input type="number" class="input-field essay-mark" style="width:90px;margin:0;" min="0" max="${Number(essay.points)}" step="1" value="${escapeHTML(value)}" ${canGrade ? "required" : "disabled"} /></label></div>`;
    }).join("") + (canGrade ? `<button type="submit" class="btn btn-primary btn-sm">حفظ التصحيح</button>` : "");
    cell.appendChild(form);
    panelRow.appendChild(cell);
    storedGradesTableBody.appendChild(panelRow);

    toggle.addEventListener("click", () => {
      const hidden = panelRow.classList.toggle("hidden");
      if (hidden) openEssayReviews.delete(grade.id);
      else openEssayReviews.add(grade.id);
    });
    form.addEventListener("input", () => {
      essayMarkDrafts[grade.id] = Array.from(form.querySelectorAll(".essay-mark"), (input) => input.value);
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const marks = Array.from(form.querySelectorAll(".essay-mark"), (input) => Number(input.value));
      try {
        const res = await fetch(`${API_BASE_URL}/api/grades/${grade.id}/essays`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ marks })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر حفظ التصحيح"), "error");
          return;
        }
        delete essayMarkDrafts[grade.id];
        openEssayReviews.delete(grade.id);
        showToast(`تم حفظ التصحيح: ${data.score} من ${data.total}`, "success");
        loadLogsDataFromBackend();
      } catch (_) {
        showToast("تعذر الاتصال بالسيرفر", "error");
      }
    });
  }

  function renderActivityLogsList() {
    if (!activityLogsList) return;
    activityLogsList.innerHTML = "";
    if (!isAuthenticated() || !Array.isArray(logsEntries) || logsEntries.length === 0) {
      activityLogsList.innerHTML = `<p class="muted">لا توجد نشاطات مسجلة حتى الآن.</p>`;
      return;
    }

    logsEntries.forEach((entry) => {
      const dt = entry.created_at ? new Date(entry.created_at).toLocaleString("ar-EG") : "--";
      const div = document.createElement("div");
      div.className = "reply-item";
      div.innerHTML = `
        <div class="reply-author">${escapeHTML(entry.actor || "النظام")} <span class="muted">(${escapeHTML(entry.action || "")})</span></div>
        <div>${escapeHTML(entry.details || "")}</div>
        <div class="muted" style="font-size: 0.8rem;">${escapeHTML(dt)}</div>
      `;
      activityLogsList.appendChild(div);
    });
  }

  async function loadLogsDataFromBackend() {
    if (!isAuthenticated() || !authToken || !canAccessLogsTab()) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/logs`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      if (data.teacher_visible && typeof data.teacher_visible === "object") {
        teacherVisibleSubtabs = { ...teacherVisibleSubtabs, ...data.teacher_visible };
      }
      if (Array.isArray(data.grades)) gradesData = data.grades;
      if (Array.isArray(data.exams)) examsData = data.exams;
      if (Array.isArray(data.logs)) logsEntries = data.logs;
      updateLogsNavVisibility();

      renderLogsTeacherVisibilityControls();
      renderStoredExamsAndGrades();
      renderActivityLogsList();
      applyLogsSubtabsVisibility();
    } catch (_) {}
  }

  if (logsSubtabsBar) {
    logsSubtabsBar.querySelectorAll(".subject-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isAuthenticated()) {
          promptLoginRequired();
          return;
        }
        const key = btn.dataset.logSubtab;
        if (key) switchLogSubtab(key);
      });
    });
  }

  function compressImageFileToDataURL(file, maxSide = 1280, quality = 0.8) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("فشل قراءة الصورة"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("ملف الصورة غير صالح"));
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > maxSide || height > maxSide) {
            if (width >= height) {
              height = Math.round((height * maxSide) / width);
              width = maxSide;
            } else {
              width = Math.round((width * maxSide) / height);
              height = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readBlobAsDataURL(blob, maxBytes = 3_200_000) {
    return new Promise((resolve, reject) => {
      if (!blob) return reject(new Error("لا يوجد ملف صوتي"));
      if (blob.size > maxBytes) return reject(new Error("حجم الملف الصوتي كبير جداً (الحد الأقصى 3 ميجابايت)"));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("فشل قراءة الملف الصوتي"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(blob);
    });
  }

  function formatSeconds(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function createVoiceRecorderController({ recordBtn, statusEl, onRecorded }) {
    let mediaRecorder = null;
    let mediaStream = null;
    let audioChunks = [];
    let timerInterval = null;
    let secondsElapsed = 0;

    function stopStreamTracks() {
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
        mediaStream = null;
      }
    }

    function resetRecordingUI() {
      clearInterval(timerInterval);
      timerInterval = null;
      secondsElapsed = 0;
      if (recordBtn) {
        recordBtn.textContent = "تسجيل فويس";
        recordBtn.classList.remove("recording-active");
      }
      if (statusEl) {
        statusEl.textContent = "";
        statusEl.classList.add("hidden");
      }
    }

    async function toggleRecording() {
      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast("المتصفح لا يدعم تسجيل الصوت المباشر.", "error");
        return;
      }
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) audioChunks.push(event.data);
        };
        mediaRecorder.onstop = async () => {
          const mimeType = mediaRecorder?.mimeType || "audio/webm";
          const audioBlob = new Blob(audioChunks, { type: mimeType });
          stopStreamTracks();
          resetRecordingUI();
          try {
            const dataUrl = await readBlobAsDataURL(audioBlob);
            onRecorded(dataUrl);
          } catch (err) {
            showToast(err.message || "تعذر حفظ التسجيل الصوتي", "error");
          }
        };
        mediaRecorder.start();
        secondsElapsed = 0;
        if (recordBtn) {
          recordBtn.textContent = "إيقاف التسجيل";
          recordBtn.classList.add("recording-active");
        }
        if (statusEl) {
          statusEl.textContent = `جاري التسجيل... ${formatSeconds(secondsElapsed)}`;
          statusEl.classList.remove("hidden");
        }
        timerInterval = setInterval(() => {
          secondsElapsed += 1;
          if (statusEl) statusEl.textContent = `جاري التسجيل... ${formatSeconds(secondsElapsed)}`;
          if (secondsElapsed >= 90 && mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
        }, 1000);
      } catch (_) {
        stopStreamTracks();
        resetRecordingUI();
        showToast("تعذر الوصول إلى المايكروفون.", "error");
      }
    }

    if (recordBtn) recordBtn.addEventListener("click", toggleRecording);
    return {
      cancelIfRecording() {
        if (mediaRecorder && mediaRecorder.state === "recording") {
          mediaRecorder.ondataavailable = null;
          mediaRecorder.onstop = null;
          mediaRecorder.stop();
        }
        stopStreamTracks();
        resetRecordingUI();
      }
    };
  }

  function updateQuestionMediaPreviews() {
    if (questionImagePreviewWrap && questionImagePreview) {
      if (questionPendingImage) {
        questionImagePreview.src = questionPendingImage;
        questionImagePreviewWrap.classList.remove("hidden");
      } else {
        questionImagePreview.removeAttribute("src");
        questionImagePreviewWrap.classList.add("hidden");
      }
    }
    if (questionAudioPreviewWrap && questionAudioPreview) {
      if (questionPendingAudio) {
        questionAudioPreview.src = questionPendingAudio;
        questionAudioPreviewWrap.classList.remove("hidden");
      } else {
        questionAudioPreview.removeAttribute("src");
        questionAudioPreviewWrap.classList.add("hidden");
      }
    }
  }

  const questionRecorder = createVoiceRecorderController({
    recordBtn: questionRecordBtn,
    statusEl: questionRecordStatus,
    onRecorded: (audioDataUrl) => {
      questionPendingAudio = audioDataUrl;
      updateQuestionMediaPreviews();
    }
  });

  if (questionImageInput) {
    questionImageInput.addEventListener("change", async (e) => {
      if (!isAuthenticated()) { questionImageInput.value = ""; promptLoginRequired(); return; }
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        questionPendingImage = await compressImageFileToDataURL(file);
        updateQuestionMediaPreviews();
      } catch (err) {
        showToast(err.message || "تعذر تحميل الصورة", "error");
      } finally {
        questionImageInput.value = "";
      }
    });
  }

  if (questionAudioFileInput) {
    questionAudioFileInput.addEventListener("change", async (e) => {
      if (!isAuthenticated()) { questionAudioFileInput.value = ""; promptLoginRequired(); return; }
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        questionPendingAudio = await readBlobAsDataURL(file);
        updateQuestionMediaPreviews();
      } catch (err) {
        showToast(err.message || "تعذر تحميل الملف الصوتي", "error");
      } finally {
        questionAudioFileInput.value = "";
      }
    });
  }

  if (removeQuestionImageBtn) {
    removeQuestionImageBtn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      questionPendingImage = "";
      updateQuestionMediaPreviews();
    });
  }

  if (removeQuestionAudioBtn) {
    removeQuestionAudioBtn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      questionPendingAudio = "";
      updateQuestionMediaPreviews();
    });
  }

  function buildAllPeriodRecordsPayload() {
    const records = [];
    PERIODS.forEach((p) => {
      const pMap = periodsAttendanceGrid[p.num] || {};
      studentsData.forEach((st) => {
        records.push({
          seat_number: st.id,
          period_number: p.num,
          is_present: pMap[st.id] !== undefined ? Boolean(pMap[st.id]) : true
        });
      });
    });
    return records;
  }

  async function saveAttendanceRecordsInBatches(dateStr, records) {
    let lastData = null;

    for (let i = 0; i < records.length; i += ATTENDANCE_BATCH_SIZE) {
      const chunk = records.slice(i, i + ATTENDANCE_BATCH_SIZE);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25_000);

      try {
        const res = await fetch(`${API_BASE_URL}/api/attendance/daily`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            attendance_date: dateStr,
            period_number: chunk[0]?.period_number || 1,
            records: chunk
          }),
          signal: controller.signal
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(extractErrorMessage(data, `تعذر حفظ الغياب (HTTP ${res.status})`));
        }
        lastData = data;
      } catch (err) {
        if (err?.name === "AbortError") {
          throw new Error("انتهت مهلة الاتصال بالسيرفر (Timeout) أثناء حفظ الغياب");
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    return lastData;
  }

  // يوم جديد = جدول فاضي ثم تحميل المحفوظ من السيرفر. مفيش أي كتابة على السيرفر هنا
  function checkDayRolloverAndSync() {
    if (!isAuthenticated()) return false;
    const today = getLocalTodayISO();
    if (currentAttendanceDate === today) return false;

    currentAttendanceDate = today;
    periodsAttendanceGrid = createEmptyPeriodsGrid();
    syncStudentsDataWithDay();
    renderRoomState();
    renderPeriodsSheetTable();
    renderAttendanceDaysDivs();
    syncWithBackend();
    return true;
  }

  setInterval(() => {
    checkDayRolloverAndSync();
  }, 30_000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && isAuthenticated()) {
      checkDayRolloverAndSync();
    }
  });

  if (markAllPresentBtn) {
    markAllPresentBtn.addEventListener("click", () => {
      if (!canToggleAttendance()) return;
      periodsAttendanceGrid = createEmptyPeriodsGrid();
      syncStudentsDataWithDay();
      renderRoomState();
      renderPeriodsSheetTable();
      renderAttendanceDaysDivs();
    });
  }

  if (saveDailyAttendanceBtn) {
    saveDailyAttendanceBtn.addEventListener("click", async () => {
      if (!canToggleAttendance()) return;

      if (checkDayRolloverAndSync()) {
        showToast("بدأ يوم جديد. راجع الغياب ثم اضغط حفظ مرة أخرى.", "info");
        return;
      }
      if (attendanceLoadedDate !== currentAttendanceDate) {
        showToast("لم يتم تحميل غياب اليوم من السيرفر، حدّث الصفحة قبل الحفظ.", "error");
        return;
      }
      saveDailyAttendanceBtn.disabled = true;
      const originalText = saveDailyAttendanceBtn.textContent;
      saveDailyAttendanceBtn.textContent = "جاري الحفظ...";

      try {
        const data = await saveAttendanceRecordsInBatches(
          currentAttendanceDate,
          buildAllPeriodRecordsPayload()
        );

        if (data && Array.isArray(data.days)) {
          attendanceDaysList = data.days;
        }
        if (data && data.room && typeof data.room.attendance_count === "number") {
          roomState.attendanceCount = data.room.attendance_count;
          renderRoomState();
        }

        renderAttendanceDaysDivs();
        loadLogsDataFromBackend();
        showToast(`تم حفظ غياب يوم ${currentAttendanceDate} بنجاح.`, "success");
      } catch (err) {
        console.error("Save attendance error:", err);
        showToast(err?.message || "تعذر الاتصال بالسيرفر أثناء حفظ الغياب", "error");
      } finally {
        saveDailyAttendanceBtn.textContent = originalText;
        saveDailyAttendanceBtn.disabled = false;
      }
    });
  }

  function applyRolePermissionsUI() {
    const loggedIn = isAuthenticated();
    if (loggedIn && currentUser) {
      currentUserBadge.textContent = `${currentUser.full_name} • ${getRoleLabel(currentUser.role)}`;
      currentUserBadge.classList.remove("hidden");
      openLoginBtn.classList.add("hidden");
      openSignupBtn.classList.add("hidden");
      logoutBtn.classList.remove("hidden");
      if (authorInput) authorInput.value = currentUser.full_name;
    } else {
      saveAuthSession("", null);
      currentUserBadge.textContent = "";
      currentUserBadge.classList.add("hidden");
      openLoginBtn.classList.remove("hidden");
      openSignupBtn.classList.remove("hidden");
      logoutBtn.classList.add("hidden");
    }

    syncPlatformAuthGate();

    const roomAllowed = canControlRoom();
    if (roomControlsGrid) roomControlsGrid.classList.toggle("hidden", !roomAllowed);
    toggleFanBtn.disabled = !roomAllowed;
    fanModeBtn.disabled = !roomAllowed;
    toggleLightBtn.disabled = !roomAllowed;
    lightModeBtn.disabled = !roomAllowed;

    if (markAllPresentBtn) markAllPresentBtn.classList.toggle("hidden", !canToggleAttendance());
    if (saveDailyAttendanceBtn) saveDailyAttendanceBtn.classList.toggle("hidden", !canToggleAttendance());
    if (examCreatorBox) examCreatorBox.classList.toggle("hidden", !canCreateExam());

    const hasLogsAccess = updateLogsNavVisibility();

    renderStudentsRolesPanelVisibility();

    if (loggedIn && hasLogsAccess) {
      renderLogsTeacherVisibilityControls();
      applyLogsSubtabsVisibility();
      loadLogsDataFromBackend();
    }
    if (loggedIn && isOwner()) {
      loadOwnerDbStudents();
      loadOwnerUsers();
    }

    renderPeriodsSheetTable();
    renderAttendanceDaysDivs();
    renderQuestions();
    renderExams();
    renderStoredExamsAndGrades();
    renderActivityLogsList();
    if (loggedIn) loadSummaries();
  }

  // ===================== الملخصات =====================
  // السيرفر بيحدد: 50 ميجا لو الـ Bucket متوصل، و5 لو لسه
  let maxSummaryBytes = 5 * 1024 * 1024;
  let directUpload = false;
  const summaryMaxSize = document.getElementById("summaryMaxSize");
  const summaryForm = document.getElementById("summaryForm");
  const summarySubjectSelect = document.getElementById("summarySubjectSelect");
  const summaryTitleInput = document.getElementById("summaryTitleInput");
  const summaryFilesInput = document.getElementById("summaryFilesInput");
  const summarySubmitBtn = document.getElementById("summarySubmitBtn");
  const summaryFilterSelect = document.getElementById("summaryFilterSelect");
  const summariesList = document.getElementById("summariesList");
  let summariesData = null;
  let summariesFailed = false;

  summaryFilterSelect.add(new Option("كل المواد", ""));
  curriculumData.forEach(({ subject }) => {
    summarySubjectSelect.add(new Option(subject, subject));
    summaryFilterSelect.add(new Option(subject, subject));
  });

  function formatFileSize(bytes) {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} ميجابايت` : `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
  }

  async function loadSummaries() {
    if (!isAuthenticated()) return;
    renderSummaries();
    try {
      const res = await fetch(`${API_BASE_URL}/api/summaries`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Bad response");
      const payload = await res.json();
      summariesData = payload.summaries;
      directUpload = Boolean(payload.direct_upload);
      maxSummaryBytes = payload.max_bytes || maxSummaryBytes;
      summaryMaxSize.textContent = Math.round(maxSummaryBytes / 1024 / 1024);
      summariesFailed = false;
    } catch (_) {
      summariesFailed = true;
    }
    renderSummaries();
  }

  function renderSummaries() {
    const note = (text) => { summariesList.innerHTML = `<div class="question-card"><p class="muted">${text}</p></div>`; };
    if (!summariesData) {
      note(summariesFailed ? "تعذر تحميل الملخصات. تأكد من الاتصال وافتح التاب مرة أخرى." : "جاري التحميل...");
      return;
    }
    const subject = summaryFilterSelect.value;
    const visible = summariesData.filter((item) => !subject || item.subject === subject);
    if (!visible.length) { note("لا توجد ملخصات حتى الآن."); return; }

    summariesList.innerHTML = "";
    visible.forEach((item) => {
      const card = document.createElement("article");
      card.className = "question-card";
      const created = item.created_at ? new Date(item.created_at).toLocaleDateString("ar-EG") : "";
      card.innerHTML = `
        <div class="question-meta">
          <span>المادة: <strong>${escapeHTML(item.subject)}</strong> • ${escapeHTML(item.author)}</span>
          <span class="badge">${item.content_type === "application/pdf" ? "PDF" : "صورة"}</span>
        </div>
        <h3 class="question-title essay-text"><bdi>${escapeHTML(item.title)}</bdi></h3>
        <p class="muted essay-text" style="font-size:0.85rem;"><bdi>${escapeHTML(item.filename)}</bdi> • ${formatFileSize(item.size)} • ${escapeHTML(created)}</p>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm open-summary-btn">فتح الملف</button>
          ${item.can_delete ? `<button type="button" class="btn btn-secondary btn-sm delete-summary-btn">حذف</button>` : ""}
        </div>
      `;
      card.querySelector(".open-summary-btn").addEventListener("click", () => openSummary(item));
      card.querySelector(".delete-summary-btn")?.addEventListener("click", () => deleteSummary(item));
      summariesList.appendChild(card);
    });
  }

  async function openSummary(item) {
    // التاب لازم تتفتح مع الضغطة نفسها، وإلا المتصفح بيمنعها
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/summaries/${item.id}/link`, { method: "POST", headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, "تعذر فتح الملف"));
      const url = data.url || `${API_BASE_URL}${data.path}`;
      if (tab) tab.location.replace(url);
      else window.location.assign(url);
    } catch (err) {
      tab?.close();
      showToast(err instanceof TypeError ? "تعذر الاتصال بالسيرفر" : err.message, "error");
    }
  }

  async function deleteSummary(item) {
    if (!window.confirm(`حذف الملخص «${item.title}»؟`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/summaries/${item.id}`, { method: "DELETE", headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { showToast(extractErrorMessage(data, "تعذر حذف الملف"), "error"); return; }
      summariesData = data.summaries;
      renderSummaries();
      showToast("تم حذف الملخص", "info");
    } catch (_) {
      showToast("تعذر الاتصال بالسيرفر", "error");
    }
  }

  // الصور الكبيرة (صور الموبايل) بتتصغر تلقائي، والـ PDF بيترفع زي ما هو
  function readSummaryFile(file) {
    if (file.size <= maxSummaryBytes) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("فشل قراءة الملف"));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });
    }
    if (file.type.startsWith("image/")) return compressImageFileToDataURL(file, 2400, 0.85);
    return Promise.reject(new Error(`الملف «${file.name}» أكبر من 5 ميجابايت`));
  }

  async function postSummaryJSON(path, body, fallback) {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(extractErrorMessage(data, fallback));
    return data;
  }

  // XHR بدل fetch عشان نقدر نعرض نسبة الرفع للملفات الكبيرة
  function sendToBucket(url, fields, file, onProgress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      Object.entries(fields).forEach(([name, value]) => form.append(name, value));
      form.append("file", file);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.floor((e.loaded / e.total) * 100)); };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("التخزين رفض الملف. حاول تاني")));
      xhr.onerror = () => reject(new Error("الرفع فشل. تأكد من النت وحاول تاني"));
      xhr.send(form);
    });
  }

  async function uploadSummary(file, details, onProgress) {
    if (!directUpload) {
      return postSummaryJSON("/api/summaries", { ...details, data: await readSummaryFile(file) }, "تعذر رفع الملف");
    }
    if (file.size > maxSummaryBytes) throw new Error(`الملف «${file.name}» أكبر من 50 ميجابايت`);
    const type = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
    const upload = await postSummaryJSON("/api/summaries/upload", { ...details, content_type: type, size: file.size }, "تعذر رفع الملف");
    try {
      await sendToBucket(upload.url, upload.fields, file, onProgress);
    } catch (err) {
      // نمسح السجل الناقص عشان ميتحسبش من مساحة الطالب
      await fetch(`${API_BASE_URL}/api/summaries/${upload.id}`, { method: "DELETE", headers: authHeaders() }).catch(() => {});
      throw err;
    }
    return postSummaryJSON(`/api/summaries/${upload.id}/complete`, null, "تعذر تأكيد الرفع");
  }

  summaryFilterSelect.addEventListener("change", renderSummaries);
  summaryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    const files = Array.from(summaryFilesInput.files);
    const title = summaryTitleInput.value.trim();
    if (!title || !files.length) { showToast("اكتب العنوان واختر ملف", "error"); return; }

    summarySubmitBtn.disabled = true;
    let done = 0;
    try {
      for (const file of files) {
        const label = `جاري الرفع ${done + 1} من ${files.length}`;
        summarySubmitBtn.textContent = `${label}...`;
        const details = {
          subject: summarySubjectSelect.value,
          title: files.length > 1 ? `${title.slice(0, 190)} (${done + 1})` : title,
          filename: file.name
        };
        const data = await uploadSummary(file, details, (percent) => {
          summarySubmitBtn.textContent = `${label} (${percent}%)`;
        });
        summariesData = data.summaries;
        done += 1;
      }
      summaryForm.reset();
      summaryFilterSelect.value = "";
      showToast("تم رفع الملخص", "success");
    } catch (err) {
      const message = err instanceof TypeError ? "تعذر الاتصال بالسيرفر" : err.message;
      // لو جزء من الملفات اترفع، نسيب الفورم زي ما هي ونقول كام واحد وصل
      showToast(done ? `اترفع ${done} من ${files.length}. ${message}` : message, "error");
    } finally {
      summarySubmitBtn.disabled = false;
      summarySubmitBtn.textContent = "رفع الملخص";
      renderSummaries();
    }
  });

  async function loadOwnerDbStudents() {
    if (!isOwner() || !ownerDbStudentsList) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/students`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.students) ? data.students : [];
      ownerDbStudentsList.innerHTML = "";
      if (list.length === 0) {
        ownerDbStudentsList.innerHTML = `<li class="muted">لا توجد سجلات طلاب إضافية في قاعدة البيانات بعد.</li>`;
        return;
      }
      list.forEach((st) => {
        const li = document.createElement("li");
        li.textContent = `#${st.seat_number} — ${st.full_name}${st.email ? ` (${st.email})` : ""}`;
        ownerDbStudentsList.appendChild(li);
      });
    } catch (_) {}
  }

  async function loadOwnerUsers() {
    if (!isOwner() || !ownerUsersRoleList) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/owner/users`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const users = Array.isArray(data.users) ? data.users : [];
      ownerUsersRoleList.innerHTML = "";

      users.forEach((u) => {
        const li = document.createElement("li");
        li.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;";
        const infoSpan = document.createElement("span");
        infoSpan.textContent = `${u.full_name} (${u.email}) — الدور الحالي: ${getRoleLabel(u.role)}`;

        const controlsDiv = document.createElement("div");
        controlsDiv.style.cssText = "display:flex;gap:8px;align-items:center;";

        const select = document.createElement("select");
        select.className = "input-field";
        select.style.cssText = "width:auto;margin-bottom:0;";
        ["student", "teacher", "admin", "owner"].forEach((roleVal) => {
          const opt = document.createElement("option");
          opt.value = roleVal;
          opt.textContent = roleVal;
          if (String(u.role || "").trim().toLowerCase() === roleVal) opt.selected = true;
          select.appendChild(opt);
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary";
        saveBtn.textContent = "حفظ الدور";
        saveBtn.addEventListener("click", async () => {
          if (!isOwner()) return;
          try {
            const patchRes = await fetch(`${API_BASE_URL}/api/owner/users/${u.id}/role`, {
              method: "PATCH",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ role: select.value })
            });
            const patchData = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
              showToast(extractErrorMessage(patchData, "تعذر تحديث الدور"), "error");
              return;
            }
            showToast("تم تحديث دور المستخدم بنجاح", "success");
            if (currentUser && currentUser.id === u.id && patchData.user) {
              saveAuthSession(authToken, patchData.user);
              applyRolePermissionsUI();
            } else {
              loadOwnerUsers();
            }
          } catch (_) {
            showToast("تعذر الاتصال بالسيرفر", "error");
          }
        });

        controlsDiv.appendChild(select);
        controlsDiv.appendChild(saveBtn);
        li.appendChild(infoSpan);
        li.appendChild(controlsDiv);
        ownerUsersRoleList.appendChild(li);
      });
    } catch (_) {}
  }

  async function verifyExistingSession() {
    if (!authToken) {
      applyRolePermissionsUI();
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/me`, { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        saveAuthSession("", null);
      } else if (res.ok) {
        const data = await res.json();
        if (data && data.user) saveAuthSession(authToken, data.user);
      }
    } catch (_) {
      // مشكلة شبكة مؤقتة: نسيب الجلسة زي ما هي
    }
    applyRolePermissionsUI();
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    if (!isAuthenticated() && modalEl !== loginModal && modalEl !== signupModal) {
      promptLoginRequired();
      return;
    }
    if (modalEl === loginModal || modalEl === signupModal) {
      raiseAuthModalsAboveGate();
      modalEl.style.display = "flex";
    }
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add("hidden");
    if (modalEl === loginModal || modalEl === signupModal) modalEl.style.display = "none";
  }

  openLoginBtn.addEventListener("click", () => { loginErrorMsg.textContent = ""; openModal(loginModal); });
  closeLoginModal.addEventListener("click", () => closeModal(loginModal));
  openSignupBtn.addEventListener("click", () => { signupErrorMsg.textContent = ""; openModal(signupModal); });
  closeSignupModal.addEventListener("click", () => closeModal(signupModal));

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginErrorMsg.textContent = "";
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmailInput.value.trim(), password: loginPasswordInput.value })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        loginErrorMsg.textContent = extractErrorMessage(data, "بيانات الدخول غير صحيحة");
        return;
      }
      saveAuthSession(data.access_token, data.user);
      loginForm.reset();
      closeModal(loginModal);
      applyRolePermissionsUI();
      syncWithBackend();
      showToast("تم تسجيل الدخول بنجاح", "success");
    } catch (_) {
      loginErrorMsg.textContent = "تعذر الاتصال بالسيرفر";
    }
  });

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    signupErrorMsg.textContent = "";
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: signupNameInput.value.trim(),
          email: signupEmailInput.value.trim(),
          password: signupPasswordInput.value
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        signupErrorMsg.textContent = extractErrorMessage(data, "تعذر إنشاء الحساب");
        return;
      }
      saveAuthSession(data.access_token, data.user);
      signupForm.reset();
      closeModal(signupModal);
      applyRolePermissionsUI();
      syncWithBackend();
      showToast("تم إنشاء الحساب بنجاح", "success");
    } catch (_) {
      signupErrorMsg.textContent = "تعذر الاتصال بالسيرفر";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, { method: "POST", headers: authHeaders() });
    } catch (_) {}
    saveAuthSession("", null);
    // إعادة التحميل بتمسح بيانات المستخدم السابق من الذاكرة (درجاته، السجلات، ...)
    localStorage.removeItem(ACTIVE_PAGE_STORAGE_KEY);
    window.location.reload();
  });

  if (ownerAddStudentForm) {
    ownerAddStudentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isOwner()) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/students`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            seat_number: Number(ownerSeatInput.value),
            full_name: ownerStudentNameInput.value.trim(),
            email: ownerStudentEmailInput.value.trim() || null,
            is_present: true
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر إضافة الطالب"), "error");
          return;
        }
        ownerAddStudentForm.reset();
        if (data.student) {
          setStudents([...studentsData.map((st) => ({ seat_number: st.id, full_name: st.name })), data.student]);
          syncStudentsDataWithDay();
          renderRoomState();
          renderPeriodsSheetTable();
        }
        loadOwnerDbStudents();
        showToast("تمت إضافة الطالب بنجاح", "success");
      } catch (_) {
        showToast("تعذر الاتصال بالسيرفر", "error");
      }
    });
  }

  const examDurationInput = document.getElementById("examDurationInput");

  function createDraftQuestionBlock(index, type = "mcq") {
    const block = document.createElement("div");
    block.className = "question-card draft-exam-question";
    block.style.marginBottom = "12px";
    block.dataset.type = type;
    const essayFields = `
      <label>درجة السؤال</label>
      <input type="number" class="input-field draft-q-points" min="1" max="100" step="1" value="5" style="width:120px;" required />
      <label>الإجابة النموذجية (اختياري، بتظهر للمدرس بس)</label>
      <textarea class="input-field draft-q-model" rows="3" style="margin-bottom:0;"></textarea>
    `;
    const mcqFields = `
      <div class="cards-grid two-col">
        <div><label>الاختيار 1</label><input type="text" class="input-field draft-q-opt" placeholder="الاختيار الأول" required /></div>
        <div><label>الاختيار 2</label><input type="text" class="input-field draft-q-opt" placeholder="الاختيار الثاني" required /></div>
        <div><label>الاختيار 3</label><input type="text" class="input-field draft-q-opt" placeholder="الاختيار الثالث (اختياري)" /></div>
        <div><label>الاختيار 4</label><input type="text" class="input-field draft-q-opt" placeholder="الاختيار الرابع (اختياري)" /></div>
      </div>
      <label>رقم الإجابة الصحيحة</label>
      <select class="input-field draft-q-correct" style="width:auto;margin-bottom:0;">
        <option value="0">الاختيار 1</option>
        <option value="1">الاختيار 2</option>
        <option value="2">الاختيار 3</option>
        <option value="3">الاختيار 4</option>
      </select>
    `;
    block.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
        <strong>${type === "essay" ? "سؤال مقالي" : "سؤال"} #${index}</strong>
        <button type="button" class="btn btn-secondary btn-sm remove-draft-q-btn">حذف السؤال</button>
      </div>
      <label>نص السؤال</label>
      <input type="text" class="input-field draft-q-text" placeholder="اكتب نص السؤال هنا..." required />
      ${type === "essay" ? essayFields : mcqFields}
    `;
    const removeBtn = block.querySelector(".remove-draft-q-btn");
    if (removeBtn) {
      removeBtn.addEventListener("click", () => {
        if (!isAuthenticated()) { promptLoginRequired(); return; }
        if (!examDraftQuestionsContainer || examDraftQuestionsContainer.children.length <= 1) {
          showToast("يجب أن يحتوي الامتحان على سؤال واحد على الأقل", "error");
          return;
        }
        block.remove();
        refreshDraftQuestionNumbers();
      });
    }
    return block;
  }

  function refreshDraftQuestionNumbers() {
    if (!examDraftQuestionsContainer) return;
    Array.from(examDraftQuestionsContainer.children).forEach((child, idx) => {
      const labelEl = child.querySelector("strong");
      if (labelEl) labelEl.textContent = `${child.dataset.type === "essay" ? "سؤال مقالي" : "سؤال"} #${idx + 1}`;
    });
  }

  function initExamDraftForm() {
    if (!examDraftQuestionsContainer) return;
    examDraftQuestionsContainer.innerHTML = "";
    examDraftQuestionsContainer.appendChild(createDraftQuestionBlock(1));
  }

  if (addExamQuestionBtn && examDraftQuestionsContainer) {
    addExamQuestionBtn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      examDraftQuestionsContainer.appendChild(createDraftQuestionBlock(examDraftQuestionsContainer.children.length + 1));
    });
  }

  const addEssayQuestionBtn = document.getElementById("addEssayQuestionBtn");
  if (addEssayQuestionBtn && examDraftQuestionsContainer) {
    addEssayQuestionBtn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      // لو أول سؤال لسه فاضي، السؤال المقالي ياخد مكانه
      const only = examDraftQuestionsContainer.children.length === 1 ? examDraftQuestionsContainer.firstElementChild : null;
      if (only && only.dataset.type === "mcq" && Array.from(only.querySelectorAll("input")).every((input) => !input.value.trim())) only.remove();
      examDraftQuestionsContainer.appendChild(createDraftQuestionBlock(examDraftQuestionsContainer.children.length + 1, "essay"));
    });
  }

  if (createExamForm) {
    createExamForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      if (!canCreateExam()) { showToast("إضافة الامتحانات متاحة لرتبة Owner والمدرس فقط", "error"); return; }

      const subject = examSubjectSelect ? examSubjectSelect.value : "لغة عربية";
      const title = examTitleInput ? examTitleInput.value.trim() : "";
      const description = examDescriptionInput ? examDescriptionInput.value.trim() : "";
      if (!title) { showToast("اكتب عنوان الامتحان", "error"); return; }

      const questionBlocks = examDraftQuestionsContainer
        ? Array.from(examDraftQuestionsContainer.querySelectorAll(".draft-exam-question"))
        : [];
      const questionsPayload = [];

      for (let i = 0; i < questionBlocks.length; i += 1) {
        const block = questionBlocks[i];
        const qText = (block.querySelector(".draft-q-text")?.value || "").trim();
        if (block.dataset.type === "essay") {
          const points = Number(block.querySelector(".draft-q-points")?.value);
          if (!qText || !Number.isInteger(points) || points < 1 || points > 100) {
            showToast(`تأكد من نص السؤال #${i + 1} ودرجته (من 1 إلى 100)`, "error");
            return;
          }
          const modelAnswer = (block.querySelector(".draft-q-model")?.value || "").trim();
          questionsPayload.push({ type: "essay", question_text: qText, points, model_answer: modelAnswer || null });
          continue;
        }
        const inputs = Array.from(block.querySelectorAll(".draft-q-opt")).map((inp) => inp.value.trim());
        const options = inputs.filter(Boolean);
        const rawCorrectIndex = Number(block.querySelector(".draft-q-correct")?.value || 0);
        if (!qText || options.length < 2) {
          showToast(`تأكد من كتابة نص السؤال #${i + 1} واختيارين على الأقل`, "error");
          return;
        }
        if (!inputs[rawCorrectIndex]) {
          showToast(`السؤال #${i + 1}: الاختيار المحدد كإجابة صحيحة فارغ`, "error");
          return;
        }
        questionsPayload.push({
          question_text: qText,
          options,
          // ترتيب الإجابة الصحيحة بعد حذف الخانات الفاضية
          correct_index: inputs.slice(0, rawCorrectIndex).filter(Boolean).length
        });
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/exams`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            subject,
            title,
            description: description || null,
            duration_minutes: Number(examDurationInput?.value) || 30,
            questions: questionsPayload
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر نشر الامتحان"), "error");
          return;
        }
        if (Array.isArray(data.exams)) examsData = data.exams;
        else if (data.exam) examsData.unshift(data.exam);

        if (examTitleInput) examTitleInput.value = "";
        if (examDescriptionInput) examDescriptionInput.value = "";
        if (examDurationInput) examDurationInput.value = "30";
        initExamDraftForm();
        renderExams();
        renderStoredExamsAndGrades();
        loadLogsDataFromBackend();
        showToast("تم نشر الامتحان بنجاح", "success");
      } catch (_) {
        showToast("تعذر الاتصال بالسيرفر أثناء نشر الامتحان", "error");
      }
    });
  }

  const examSessionsById = {};
  const examPlayerState = { exam: null, session: null, currentIndex: 0 };
  const OPTION_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"];

  const examPlayerModal = document.getElementById("examPlayerModal");
  const examPlayerTitle = document.getElementById("examPlayerTitle");
  const examPlayerMeta = document.getElementById("examPlayerMeta");
  const examTimerBadge = document.getElementById("examTimerBadge");
  const examProgressFill = document.getElementById("examProgressFill");
  const examStatusBar = document.getElementById("examQuestionStatusBar");
  const examQuestionText = document.getElementById("examCurrentQuestionText");
  const examOptionsList = document.getElementById("examCurrentOptionsList");
  const examNavigatorGrid = document.getElementById("examNavigatorGrid");
  const examPrevBtn = document.getElementById("examPrevBtn");
  const examNextBtn = document.getElementById("examNextBtn");
  const examSubmitBtn = document.getElementById("examSubmitBtn");
  const examPauseBtn = document.getElementById("examPauseBtn");
  const examRetakeBtn = document.getElementById("examRetakeBtn");
  const examResumeModal = document.getElementById("examResumeModal");
  const examResumeText = document.getElementById("examResumeText");
  const examResumeContinueBtn = document.getElementById("examResumeContinueBtn");
  const examResumeRestartBtn = document.getElementById("examResumeRestartBtn");
  let examOpening = false;
  let pendingResume = null;

  function updateExamTimer() {
    const { session } = examPlayerState;
    if (!session) return;
    const running = Boolean(session.deadline && !session.result);
    examTimerBadge.classList.toggle("hidden", !running);
    if (!running) return;

    const secondsLeft = Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000));
    examTimerBadge.textContent = formatSeconds(secondsLeft);
    if (secondsLeft === 0 && !session.expired && !session.saving) {
      session.expired = true;
      showToast("انتهى وقت الاختبار، جاري تسليم إجاباتك.", "info");
      submitExamPlayerAnswers();
    }
  }

  function renderExamPlayer() {
    const { exam, session } = examPlayerState;
    if (!exam || !session) return;
    const questions = Array.isArray(exam.questions) ? exam.questions : [];
    const idx = Math.max(0, Math.min(examPlayerState.currentIndex, questions.length - 1));
    examPlayerState.currentIndex = idx;

    const question = questions[idx] || {};
    const options = Array.isArray(question.options) ? question.options : [];
    const chosen = session.answers[idx];
    const result = session.result;
    const correct = result ? result.correct[idx] : undefined;
    const locked = Boolean(result || session.expired || session.submitting || session.saving);
    const answeredCount = Object.keys(session.answers).length;
    const essay = question.type === "essay";

    examPlayerTitle.textContent = exam.title || "اختبار";
    examPlayerMeta.textContent =
      `المادة: ${exam.subject || ""} • بواسطة: ${exam.created_by || "مدرس"} • أجبت ${answeredCount} من ${questions.length}` +
      (result ? ` • نتيجتك: ${result.score} من ${result.total}${result.pending ? " (قبل تصحيح المقالي)" : ""}` : "");
    examProgressFill.style.width = `${questions.length ? (answeredCount / questions.length) * 100 : 0}%`;

    examStatusBar.className = "exam-status-banner";
    if (result && essay) {
      examStatusBar.textContent = chosen === undefined ? "لم تتم الإجابة" : "سؤال مقالي: المدرس هو اللي بيصححه";
    } else if (result) {
      const isRight = chosen === correct;
      examStatusBar.classList.add(isRight ? "correct" : "wrong");
      examStatusBar.textContent = isRight ? "إجابة صحيحة" : chosen === undefined ? "لم تتم الإجابة" : "إجابة خاطئة";
    } else {
      examStatusBar.textContent = `السؤال ${idx + 1} من ${questions.length}`;
    }
    examQuestionText.textContent = question.question_text || "";

    examOptionsList.innerHTML = "";
    if (essay) {
      const box = document.createElement("textarea");
      box.className = "input-field essay-answer";
      box.placeholder = "اكتب إجابتك هنا...";
      box.maxLength = 5000;
      box.dir = "auto";
      box.value = chosen ?? "";
      box.disabled = locked;
      box.addEventListener("input", () => {
        if (box.value.trim()) session.answers[idx] = box.value;
        else delete session.answers[idx];
        // من غير إعادة رسم الصفحة عشان المؤشر ميخرجش من مربع الكتابة
        const count = Object.keys(session.answers).length;
        examPlayerMeta.textContent = examPlayerMeta.textContent.replace(/أجبت \d+ من/, `أجبت ${count} من`);
        examProgressFill.style.width = `${(count / questions.length) * 100}%`;
        examNavigatorGrid.children[idx]?.classList.toggle("answered", session.answers[idx] !== undefined);
      });
      examOptionsList.appendChild(box);
    }
    (essay ? [] : options).forEach((optionText, optionIndex) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "exam-option-btn";
      btn.disabled = locked;
      if (result && optionIndex === correct) btn.classList.add("correct");
      else if (result && optionIndex === chosen) btn.classList.add("wrong");
      else if (optionIndex === chosen) btn.classList.add("selected");
      btn.setAttribute("aria-pressed", String(optionIndex === chosen));

      const letter = document.createElement("span");
      letter.className = "exam-option-letter";
      letter.textContent = OPTION_LETTERS[optionIndex] || String(optionIndex + 1);
      const label = document.createElement("span");
      label.textContent = optionText;
      btn.append(letter, label);

      btn.addEventListener("click", () => {
        session.answers[idx] = optionIndex;
        renderExamPlayer();
      });
      examOptionsList.appendChild(btn);
    });

    examNavigatorGrid.innerHTML = "";
    questions.forEach((_, qIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "exam-nav-num";
      if (result && questions[qIdx].type !== "essay" && session.answers[qIdx] !== result.correct[qIdx]) btn.classList.add("wrong");
      else if (session.answers[qIdx] !== undefined) btn.classList.add("answered");
      if (qIdx === idx) btn.classList.add("current");
      btn.textContent = String(qIdx + 1);
      btn.addEventListener("click", () => { examPlayerState.currentIndex = qIdx; renderExamPlayer(); });
      examNavigatorGrid.appendChild(btn);
    });

    examPrevBtn.disabled = idx === 0;
    examNextBtn.disabled = idx >= questions.length - 1;
    examSubmitBtn.classList.toggle("hidden", Boolean(result));
    examSubmitBtn.disabled = session.submitting || session.saving;
    examSubmitBtn.textContent = session.submitting ? "جاري التسليم..." : "تسليم الاختبار";
    examPauseBtn.classList.toggle("hidden", Boolean(result || session.expired));
    examPauseBtn.disabled = session.submitting || session.saving;
    examPauseBtn.textContent = session.saving ? "جاري الحفظ..." : "استكمال لاحقًا";
    examRetakeBtn.classList.toggle("hidden", !result);
    updateExamTimer();
  }

  async function submitExamPlayerAnswers() {
    const { exam, session } = examPlayerState;
    if (!exam || !session || session.result || session.submitting || session.saving || !isAuthenticated()) return;
    const questions = Array.isArray(exam.questions) ? exam.questions : [];

    if (!session.expired) {
      const missing = questions.findIndex((_, i) => session.answers[i] === undefined);
      if (missing >= 0) {
        showToast(`لم تقم بحل السؤال رقم ${missing + 1} بعد`, "error");
        examPlayerState.currentIndex = missing;
        renderExamPlayer();
        return;
      }
    }

    session.submitting = true;
    renderExamPlayer();
    try {
      // التصحيح بيتم على السيرفر، إحنا بنبعت الاختيارات بس
      const res = await fetch(`${API_BASE_URL}/api/grades`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          exam_id: Number(exam.id),
          answers: questions.map((_, i) => session.answers[i] ?? null)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(extractErrorMessage(data, "تعذر تسليم الاختبار"), "error");
        return;
      }
      session.result = { score: data.score, total: data.total, pending: Boolean(data.pending), correct: data.correct_indexes || [] };
      pausedExamIds.delete(String(exam.id));
      lastExamScores[String(exam.id)] = { score: data.score, total: data.total, pending: Boolean(data.pending) };
      showToast(data.pending ? "تم تسليم الاختبار. درجتك النهائية هتظهر بعد تصحيح المقالي." : `درجتك: ${data.score} من ${data.total}`, "success");
      loadLogsDataFromBackend();
    } catch (_) {
      showToast("تعذر الاتصال بالسيرفر. إجاباتك موجودة، اضغط تسليم مرة أخرى.", "error");
    } finally {
      session.submitting = false;
      renderExamPlayer();
      renderExams();
    }
  }

  function showExamPlayer(exam, startIndex = 0) {
    examPlayerState.exam = exam;
    examPlayerState.session = examSessionsById[exam.id];
    examPlayerState.currentIndex = startIndex;
    renderExamPlayer();
    openModal(examPlayerModal);
    renderExams();
  }

  // draft = المحاولة اللي الطالب علّقها، أو null لمحاولة جديدة
  function startExamSession(exam, draft = null) {
    const answers = {};
    (draft?.answers || []).slice(0, exam.questions.length).forEach((value, i) => {
      if (Number.isInteger(value) || (typeof value === "string" && value.trim())) answers[i] = value;
    });
    const fullSeconds = (Number(exam.duration_minutes) || 0) * 60;
    // المؤقت بيكمل من الوقت اللي كان باقي وقت التعليق
    const secondsLeft = Number.isInteger(draft?.seconds_left) ? draft.seconds_left : fullSeconds;
    examSessionsById[exam.id] = {
      answers,
      result: null,
      submitting: false,
      saving: false,
      expired: false,
      deadline: fullSeconds > 0 ? Date.now() + secondsLeft * 1000 : null
    };
    showExamPlayer(exam, draft?.current_index || 0);
  }

  async function openExamPlayer(exam) {
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    if (!Array.isArray(exam.questions) || exam.questions.length === 0) {
      showToast("هذا الاختبار لا يحتوي على أسئلة.", "error");
      return;
    }
    if (examSessionsById[exam.id]) { showExamPlayer(exam); return; }
    if (examOpening) return;

    examOpening = true;
    let draft = null;
    let loaded = false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(`${API_BASE_URL}/api/exams/${exam.id}/draft`, { headers: authHeaders(), signal: controller.signal });
      if (res.ok) {
        draft = (await res.json()).draft;
        loaded = true;
      }
    } catch (_) {}
    clearTimeout(timeoutId);
    examOpening = false;

    // لو فيه محاولة معلّقة ومقدرناش نجيبها، ما نبدأش من الصفر من غير ما الطالب يعرف
    if (!loaded && pausedExamIds.has(String(exam.id))) {
      showToast("تعذر تحميل إجاباتك المحفوظة. تأكد من الاتصال وحاول مرة أخرى.", "error");
      return;
    }
    if (draft) { openExamResumeDialog(exam, draft); return; }
    if (loaded) pausedExamIds.delete(String(exam.id));
    startExamSession(exam);
  }

  function openExamResumeDialog(exam, draft) {
    pendingResume = { exam, draft };
    const answered = draft.answers.filter((value) => Number.isInteger(value) || (typeof value === "string" && value.trim())).length;
    const timeText = Number.isInteger(draft.seconds_left) ? `، والوقت المتبقي ${formatSeconds(draft.seconds_left)}` : "";
    examResumeText.textContent = `${exam.title}: أجبت على ${answered} من ${exam.questions.length}${timeText}.`;
    openModal(examResumeModal);
  }

  function closeExamResumeDialog() {
    pendingResume = null;
    closeModal(examResumeModal);
  }

  async function pauseExamPlayer() {
    const { exam, session } = examPlayerState;
    if (!exam || !session || session.result || session.expired || session.submitting || session.saving) return;
    if (!isAuthenticated()) return;

    const body = {
      answers: exam.questions.map((_, i) => session.answers[i] ?? null),
      current_index: examPlayerState.currentIndex,
      seconds_left: session.deadline ? Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000)) : null
    };
    session.saving = true;
    renderExamPlayer();
    try {
      const res = await fetch(`${API_BASE_URL}/api/exams/${exam.id}/draft`, {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(extractErrorMessage(data, "تعذر حفظ إجاباتك"), "error");
        return;
      }
      pausedExamIds.add(String(exam.id));
      delete examSessionsById[exam.id];
      if (examPlayerState.session === session) {
        examPlayerState.session = null;
        closeModal(examPlayerModal);
      }
      renderExams();
      showToast("تم حفظ إجاباتك. يمكنك استكمال الامتحان لاحقًا.", "success");
    } catch (_) {
      showToast("تعذر الاتصال بالسيرفر. إجاباتك موجودة، حاول مرة أخرى.", "error");
    } finally {
      session.saving = false;
      if (examPlayerState.session === session) renderExamPlayer();
    }
  }

  examResumeContinueBtn.addEventListener("click", () => {
    if (!pendingResume) return;
    const { exam, draft } = pendingResume;
    closeExamResumeDialog();
    startExamSession(exam, draft);
  });

  examResumeRestartBtn.addEventListener("click", async () => {
    if (!pendingResume) return;
    const { exam } = pendingResume;
    examResumeRestartBtn.disabled = true;
    examResumeContinueBtn.disabled = true;
    try {
      const res = await fetch(`${API_BASE_URL}/api/exams/${exam.id}/draft`, { method: "DELETE", headers: authHeaders() });
      if (!res.ok) throw new Error("delete failed");
      pausedExamIds.delete(String(exam.id));
      if (!pendingResume) { renderExams(); return; }
      closeExamResumeDialog();
      startExamSession(exam);
    } catch (_) {
      showToast("تعذر الاتصال بالسيرفر، حاول مرة أخرى.", "error");
    } finally {
      examResumeRestartBtn.disabled = false;
      examResumeContinueBtn.disabled = false;
    }
  });

  document.getElementById("examResumeCancelBtn").addEventListener("click", closeExamResumeDialog);
  examResumeModal.addEventListener("click", (e) => { if (e.target === examResumeModal) closeExamResumeDialog(); });
  examPauseBtn.addEventListener("click", pauseExamPlayer);
  examRetakeBtn.addEventListener("click", () => {
    const { exam, session } = examPlayerState;
    if (!exam || !session?.result) return;
    delete examSessionsById[exam.id];
    examPlayerState.session = null;
    closeModal(examPlayerModal);
    renderExams();
    openExamPlayer(exam);
  });

  examPrevBtn.addEventListener("click", () => { examPlayerState.currentIndex -= 1; renderExamPlayer(); });
  examNextBtn.addEventListener("click", () => { examPlayerState.currentIndex += 1; renderExamPlayer(); });
  examSubmitBtn.addEventListener("click", submitExamPlayerAnswers);
  document.getElementById("closeExamPlayerBtn").addEventListener("click", () => closeModal(examPlayerModal));
  examPlayerModal.addEventListener("click", (e) => { if (e.target === examPlayerModal) closeModal(examPlayerModal); });
  setInterval(updateExamTimer, 1000);

  function renderExams() {
    if (!examsList) return;
    examsList.innerHTML = "";
    if (!isAuthenticated()) {
      examsList.innerHTML = `<div class="question-card"><p class="muted">يجب تسجيل الدخول أو إنشاء حساب لعرض وحل الاختبارات.</p></div>`;
      return;
    }
    if (!Array.isArray(examsData) || examsData.length === 0) {
      const emptyText = examsLoadFailed
        ? "تعذر تحميل الاختبارات من السيرفر. حدّث الصفحة للمحاولة مرة أخرى."
        : "لا توجد اختبارات منشورة حالياً.";
      examsList.innerHTML = `<div class="question-card"><p class="muted">${emptyText}</p></div>`;
      return;
    }
    const canDeleteExam = canCreateExam();
    examsData.forEach((exam) => {
      const card = document.createElement("article");
      card.className = "question-card";
      const questionsCount = Array.isArray(exam.questions) ? exam.questions.length : 0;
      const session = examSessionsById[exam.id];
      const paused = !session && pausedExamIds.has(String(exam.id));
      const lastScore = lastExamScores[String(exam.id)];
      const startLabel = paused ? "استكمال الامتحان" : !session ? "بدء الامتحان" : session.result ? "عرض النتيجة" : "متابعة الامتحان";

      card.innerHTML = `
        <div class="question-meta">
          <span>المادة: <strong>${escapeHTML(exam.subject || "")}</strong> • بواسطة: ${escapeHTML(exam.created_by || "مدرس")}</span>
          <div style="display:flex;gap:8px;align-items:center;">
            ${paused ? `<span class="badge">معلّق</span>` : ""}
            ${lastScore ? `<span class="teacher-badge">${lastScore.pending ? "في انتظار تصحيح المقالي" : `درجتك: ${Number(lastScore.score)}/${Number(lastScore.total)}`}</span>` : ""}
            ${canDeleteExam ? `<button type="button" class="btn btn-secondary btn-sm delete-exam-btn" data-exam-id="${escapeHTML(exam.id)}">حذف</button>` : ""}
          </div>
        </div>
        <h3 class="question-title">${escapeHTML(exam.title || "")}</h3>
        ${exam.description ? `<p class="question-body">${escapeHTML(exam.description)}</p>` : ""}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;flex-wrap:wrap;">
          <span class="muted" style="font-size:0.9rem;">عدد الأسئلة: ${questionsCount}${exam.duration_minutes ? ` • المدة: ${Number(exam.duration_minutes)} دقيقة` : ""}</span>
          <button type="button" class="btn btn-primary start-exam-btn">${startLabel}</button>
        </div>
      `;
      card.querySelector(".start-exam-btn").addEventListener("click", async (e) => {
        const button = e.currentTarget;
        button.disabled = true;
        await openExamPlayer(exam);
        button.disabled = false;
      });
      const deleteBtn = card.querySelector(".delete-exam-btn");
      if (deleteBtn) {
        deleteBtn.addEventListener("click", async () => {
          if (!canCreateExam()) return;
          const backupExams = [...examsData];
          examsData = examsData.filter((item) => String(item.id) !== String(exam.id));
          renderExams();
          renderStoredExamsAndGrades();
          try {
            const res = await fetch(`${API_BASE_URL}/api/exams/${exam.id}`, { method: "DELETE", headers: authHeaders() });
            const data = await res.json().catch(() => ({}));
            if (res.ok && Array.isArray(data.exams)) {
              examsData = data.exams;
              renderExams();
              renderStoredExamsAndGrades();
              loadLogsDataFromBackend();
              showToast("تم حذف الامتحان", "info");
            } else if (!res.ok) {
              examsData = backupExams;
              renderExams();
              renderStoredExamsAndGrades();
              showToast(extractErrorMessage(data, "تعذر حذف الامتحان"), "error");
            }
          } catch (_) {
            examsData = backupExams;
            renderExams();
            renderStoredExamsAndGrades();
            showToast("تعذر الاتصال بالسيرفر", "error");
          }
        });
      }
      examsList.appendChild(card);
    });
  }

  function activatePage(targetId, saveToStorage = true) {
    if (!targetId || !document.getElementById(targetId)) return;
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    navButtons.forEach((b) => b.classList.toggle("active", b.dataset.page === targetId));
    pages.forEach((page) => page.classList.toggle("active", page.id === targetId));
    if (saveToStorage) localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, targetId);
    if (targetId === "summaries-page") loadSummaries();
    if (targetId === "logs-page" && canAccessLogsTab()) {
      renderStudentsRolesPanelVisibility();
      renderLogsTeacherVisibilityControls();
      applyLogsSubtabsVisibility();
      loadLogsDataFromBackend();
    }
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      activatePage(btn.dataset.page, true);
    });
  });

  const rawSavedPageId = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
  const savedPageId = rawSavedPageId === "attendance-page" ? "logs-page" : rawSavedPageId;
  const initialPageId = (savedPageId && document.getElementById(savedPageId) && savedPageId) || document.querySelector(".page.active")?.id || pages[0]?.id;
  if (initialPageId) {
    navButtons.forEach((b) => b.classList.toggle("active", b.dataset.page === initialPageId));
    pages.forEach((page) => page.classList.toggle("active", page.id === initialPageId));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggleBtn.textContent = theme === "dark" ? "الوضع النهاري" : "الوضع الداكن";
    localStorage.setItem("smart_classroom_theme", theme);
  }

  applyTheme(localStorage.getItem("smart_classroom_theme") || "light");
  themeToggleBtn.addEventListener("click", () => {
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  function openTeacherModal(teacherKey) {
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    const info = teacherSubjectsMap[teacherKey];
    if (!info) return;
    const dynamicSlots = getTeacherSlotsFromScheduleTable(teacherKey);
    teacherModalTitle.textContent = `مواعيد الأستاذ/ة ${info.teacher}`;
    teacherModalSubject.textContent = `المادة: ${info.subject}`;
    teacherSlotsList.innerHTML = "";
    if (dynamicSlots.length === 0) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "لا توجد حصص مسجلة حالياً في الجدول.";
      teacherSlotsList.appendChild(li);
    } else {
      dynamicSlots.forEach((slot) => {
        const li = document.createElement("li");
        li.textContent = slot;
        teacherSlotsList.appendChild(li);
      });
    }
    openModal(teacherModal);
  }

  document.querySelectorAll(".view-schedule-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      openTeacherModal(btn.dataset.teacher);
    });
  });

  closeTeacherModal.addEventListener("click", () => closeModal(teacherModal));
  [teacherModal, loginModal, signupModal].forEach((modalEl) => {
    if (!modalEl) return;
    modalEl.addEventListener("click", (e) => { if (e.target === modalEl) closeModal(modalEl); });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal(teacherModal);
      closeModal(loginModal);
      closeModal(signupModal);
      const examPlayerModal = document.getElementById("examPlayerModal");
      if (examPlayerModal) closeModal(examPlayerModal);
      closeExamResumeDialog();
    }
  });

  function modeLabel(mode) {
    if (mode === "on") return "تشغيل يدوي";
    if (mode === "off") return "إيقاف يدوي";
    return "تلقائي";
  }

  function updateAttendanceDisplay() {
    const presentCount = canToggleAttendance()
      ? studentsData.filter((s) => s.present).length
      : roomState.attendanceCount;
    presentValue.textContent = `${presentCount} / ${roomState.totalStudents}`;
  }

  function renderRoomState() {
    tempValue.textContent = `${roomState.temperature}°C`;
    luxValue.textContent = `${roomState.brightness} Lux`;
    updateAttendanceDisplay();

    fanStatusBadge.textContent = roomState.fanOn ? "تعمل" : "متوقفة";
    fanStatusBadge.className = `status-pill ${roomState.fanOn ? "on" : "off"}`;
    fanModeBtn.textContent = `الوضع: ${modeLabel(roomState.fanMode)}`;

    lightStatusBadge.textContent = roomState.lightOn ? "مضاءة" : "مطفأة";
    lightStatusBadge.className = `status-pill ${roomState.lightOn ? "on" : "off"}`;
    lightModeBtn.textContent = `الوضع: ${modeLabel(roomState.lightMode)}`;
  }

  async function pushRoomUpdateToBackend(payload) {
    if (!isAuthenticated() || !canControlRoom()) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/room`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload)
      });
      if (res.ok) connectionBadge.textContent = "متصل بالسيرفر";
    } catch (_) {
      connectionBadge.textContent = "وضع محلي (غير متصل)";
    }
  }

  toggleFanBtn.addEventListener("click", () => {
    if (!canControlRoom()) return;
    roomState.fanOn = !roomState.fanOn;
    roomState.fanMode = roomState.fanOn ? "on" : "off";
    renderRoomState();
    pushRoomUpdateToBackend({ fan_mode: roomState.fanMode });
  });

  fanModeBtn.addEventListener("click", () => {
    if (!canControlRoom()) return;
    const order = ["auto", "on", "off"];
    roomState.fanMode = order[(order.indexOf(roomState.fanMode) + 1) % order.length];
    if (roomState.fanMode === "on") roomState.fanOn = true;
    if (roomState.fanMode === "off") roomState.fanOn = false;
    renderRoomState();
    pushRoomUpdateToBackend({ fan_mode: roomState.fanMode });
  });

  toggleLightBtn.addEventListener("click", () => {
    if (!canControlRoom()) return;
    roomState.lightOn = !roomState.lightOn;
    roomState.lightMode = roomState.lightOn ? "on" : "off";
    renderRoomState();
    pushRoomUpdateToBackend({ light_mode: roomState.lightMode });
  });

  lightModeBtn.addEventListener("click", () => {
    if (!canControlRoom()) return;
    const order = ["auto", "on", "off"];
    roomState.lightMode = order[(order.indexOf(roomState.lightMode) + 1) % order.length];
    if (roomState.lightMode === "on") roomState.lightOn = true;
    if (roomState.lightMode === "off") roomState.lightOn = false;
    renderRoomState();
    pushRoomUpdateToBackend({ light_mode: roomState.lightMode });
  });

  function renderStudents(filterText = "") {
    const clean = filterText.trim().toLowerCase();
    studentsGrid.innerHTML = "";
    const filtered = studentsData.filter((s) => !clean || s.name.toLowerCase().includes(clean) || String(s.id).includes(clean));
    if (filtered.length === 0) {
      studentsGrid.innerHTML = `<p class="muted">لا يوجد طالب مطابق للبحث.</p>`;
      return;
    }
    filtered.forEach((student) => {
      const card = document.createElement("article");
      card.className = "student-card";
      card.innerHTML = `<div class="student-meta"><span class="student-num">#${student.id}</span></div><div class="student-name">${escapeHTML(student.name)}</div>`;
      studentsGrid.appendChild(card);
    });
  }

  studentSearchInput.addEventListener("input", (e) => {
    if (!isAuthenticated()) { e.target.value = ""; promptLoginRequired(); return; }
    renderStudents(e.target.value);
  });

  function renderCurriculum() {
    curriculumGrid.innerHTML = "";
    curriculumData.forEach((item) => {
      const card = document.createElement("article");
      card.className = "curriculum-card";
      card.innerHTML = `<div class="curriculum-subject">${escapeHTML(item.subject)}</div><div class="curriculum-lesson">${escapeHTML(item.lesson)}</div>`;
      curriculumGrid.appendChild(card);
    });
  }

  function renderMediaAttachmentHTML(imageData, audioData) {
    let html = "";
    if (imageData && String(imageData).startsWith("data:image/")) {
      html += `<div class="forum-media-block"><img src="${escapeHTML(imageData)}" class="forum-media-image" alt="صورة مرفقة" loading="lazy" /></div>`;
    }
    if (audioData && String(audioData).startsWith("data:audio/")) {
      html += `<div class="forum-media-block"><audio src="${escapeHTML(audioData)}" class="forum-media-audio" controls preload="none"></audio></div>`;
    }
    return html;
  }

  function renderQuestions() {
    const subject = activeSubject;
    activeSubjectHeading.textContent = `أسئلة مادة: ${subject}`;
    const list = forumData[subject] || [];
    questionsList.innerHTML = "";
    if (!isAuthenticated()) {
      questionsList.innerHTML = `<div class="question-card"><p class="muted">يجب تسجيل الدخول أو إنشاء حساب لعرض أسئلة المنتدى والمشاركة فيها.</p></div>`;
      return;
    }
    if (list.length === 0) {
      questionsList.innerHTML = `<div class="question-card"><p class="muted">لا توجد أسئلة في مادة «${escapeHTML(activeSubject)}» حتى الآن. كن أول من يسأل!</p></div>`;
      return;
    }
    const userCanReply = canReplyForum();
    const userCanDelete = canDeleteForumItem();

    list.forEach((q, qIndex) => {
      const card = document.createElement("article");
      card.className = "question-card";
      const repliesHTML = (q.replies || []).map((r, rIndex) => `
        <div class="reply-item ${r.isTeacher ? "teacher-reply" : ""}">
          <div class="reply-author" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>${escapeHTML(r.author)} ${r.isTeacher ? '<span class="teacher-badge">مدرس</span>' : ""}</span>
            ${userCanDelete ? `<button type="button" class="btn btn-secondary btn-sm delete-reply-btn" data-qindex="${qIndex}" data-rindex="${rIndex}" data-reply-id="${escapeHTML(r.id ?? "")}">حذف</button>` : ""}
          </div>
          ${r.text ? `<div>${escapeHTML(r.text)}</div>` : ""}
          ${renderMediaAttachmentHTML(r.imageData, r.audioData)}
        </div>
      `).join("");

      const replyBoxHTML = userCanReply ? `
        <form class="reply-form reply-form-rich" data-qindex="${qIndex}">
          <div class="reply-input-row">
            <input type="text" class="input-field reply-text-input" placeholder="اكتب ردك على السؤال (أو أرفق صورة / فويس)..." />
            <button type="submit" class="btn btn-secondary">رد</button>
          </div>
          <div class="media-actions-row">
            <label class="btn btn-secondary btn-sm media-file-label">إرفاق صورة<input type="file" accept="image/*" class="reply-image-input hidden" /></label>
            <button type="button" class="btn btn-secondary btn-sm reply-record-btn">تسجيل فويس</button>
            <label class="btn btn-secondary btn-sm media-file-label">ملف صوتي<input type="file" accept="audio/*" class="reply-audio-file-input hidden" /></label>
            <span class="record-status reply-record-status hidden"></span>
          </div>
          <div class="reply-previews-container"></div>
        </form>
      ` : `<p class="muted" style="margin-top:8px;font-size:0.85rem;">الرد على الأسئلة متاح لحسابات المدرسين والإدارة فقط.</p>`;

      card.innerHTML = `
        <div class="question-meta">
          <span>بواسطة: ${escapeHTML(q.author)}</span>
          ${userCanDelete ? `<button type="button" class="btn btn-secondary btn-sm delete-question-btn" data-qindex="${qIndex}" data-question-id="${escapeHTML(q.id ?? "")}">حذف</button>` : ""}
        </div>
        <h3 class="question-title">${escapeHTML(q.title)}</h3>
        ${q.body ? `<p class="question-body">${escapeHTML(q.body)}</p>` : ""}
        ${renderMediaAttachmentHTML(q.imageData, q.audioData)}
        <div class="replies-box">${repliesHTML}</div>
        ${replyBoxHTML}
      `;

      const deleteQuestionBtn = card.querySelector(".delete-question-btn");
      if (deleteQuestionBtn) {
        deleteQuestionBtn.addEventListener("click", async () => {
          if (!canDeleteForumItem()) return;
          const questionId = deleteQuestionBtn.dataset.questionId;
          const backupQuestions = [...(forumData[subject] || [])];
          forumData[subject].splice(qIndex, 1);
          renderQuestions();
          if (questionId) {
            try {
              const res = await fetch(`${API_BASE_URL}/api/forum/questions/${questionId}`, { method: "DELETE", headers: authHeaders() });
              const data = await res.json().catch(() => ({}));
              if (res.ok && Array.isArray(data.questions)) {
                forumData[subject] = data.questions;
                renderQuestions();
                showToast("تم حذف السؤال", "info");
              } else if (!res.ok) {
                forumData[subject] = backupQuestions;
                renderQuestions();
                showToast(extractErrorMessage(data, "تعذر حذف السؤال"), "error");
              }
            } catch (_) {
              forumData[subject] = backupQuestions;
              renderQuestions();
              showToast("تعذر الاتصال بالسيرفر", "error");
            }
          }
        });
      }

      card.querySelectorAll(".delete-reply-btn").forEach((delReplyBtn) => {
        delReplyBtn.addEventListener("click", async () => {
          if (!canDeleteForumItem()) return;
          const rIndex = Number(delReplyBtn.dataset.rindex);
          const replyId = delReplyBtn.dataset.replyId;
          const backupReplies = [...(forumData[subject]?.[qIndex]?.replies || [])];
          if (Array.isArray(forumData[subject]?.[qIndex]?.replies)) {
            forumData[subject][qIndex].replies.splice(rIndex, 1);
            renderQuestions();
          }
          if (replyId) {
            try {
              const res = await fetch(`${API_BASE_URL}/api/forum/replies/${replyId}`, { method: "DELETE", headers: authHeaders() });
              const data = await res.json().catch(() => ({}));
              if (res.ok && Array.isArray(data.questions)) {
                forumData[subject] = data.questions;
                renderQuestions();
                showToast("تم حذف الرد", "info");
              } else if (!res.ok) {
                forumData[subject][qIndex].replies = backupReplies;
                renderQuestions();
                showToast(extractErrorMessage(data, "تعذر حذف الرد"), "error");
              }
            } catch (_) {
              forumData[subject][qIndex].replies = backupReplies;
              renderQuestions();
              showToast("تعذر الاتصال بالسيرفر", "error");
            }
          }
        });
      });

      const replyForm = card.querySelector(".reply-form");
      if (replyForm) {
        let replyPendingImage = "";
        let replyPendingAudio = "";
        const replyImageInput = replyForm.querySelector(".reply-image-input");
        const replyRecordBtn = replyForm.querySelector(".reply-record-btn");
        const replyAudioFileInput = replyForm.querySelector(".reply-audio-file-input");
        const replyRecordStatus = replyForm.querySelector(".reply-record-status");
        const replyPreviewsContainer = replyForm.querySelector(".reply-previews-container");

        function updateReplyMediaPreviews() {
          if (!replyPreviewsContainer) return;
          replyPreviewsContainer.innerHTML = "";
          if (replyPendingImage) {
            const wrap = document.createElement("div");
            wrap.className = "media-preview-wrap";
            const img = document.createElement("img");
            img.src = replyPendingImage;
            img.className = "forum-media-image";
            const rmBtn = document.createElement("button");
            rmBtn.type = "button";
            rmBtn.className = "btn btn-secondary btn-sm";
            rmBtn.textContent = "حذف الصورة";
            rmBtn.addEventListener("click", () => { replyPendingImage = ""; updateReplyMediaPreviews(); });
            wrap.appendChild(img);
            wrap.appendChild(rmBtn);
            replyPreviewsContainer.appendChild(wrap);
          }
          if (replyPendingAudio) {
            const wrap = document.createElement("div");
            wrap.className = "media-preview-wrap";
            const aud = document.createElement("audio");
            aud.src = replyPendingAudio;
            aud.className = "forum-media-audio";
            aud.controls = true;
            const rmBtn = document.createElement("button");
            rmBtn.type = "button";
            rmBtn.className = "btn btn-secondary btn-sm";
            rmBtn.textContent = "حذف الفويس";
            rmBtn.addEventListener("click", () => { replyPendingAudio = ""; updateReplyMediaPreviews(); });
            wrap.appendChild(aud);
            wrap.appendChild(rmBtn);
            replyPreviewsContainer.appendChild(wrap);
          }
        }

        const replyRecorder = createVoiceRecorderController({
          recordBtn: replyRecordBtn,
          statusEl: replyRecordStatus,
          onRecorded: (audioDataUrl) => { replyPendingAudio = audioDataUrl; updateReplyMediaPreviews(); }
        });

        if (replyImageInput) {
          replyImageInput.addEventListener("change", async (ev) => {
            if (!isAuthenticated()) { replyImageInput.value = ""; promptLoginRequired(); return; }
            const file = ev.target.files?.[0];
            if (!file) return;
            try { replyPendingImage = await compressImageFileToDataURL(file); updateReplyMediaPreviews(); }
            catch (err) { showToast(err.message || "تعذر تحميل الصورة", "error"); }
            finally { replyImageInput.value = ""; }
          });
        }

        if (replyAudioFileInput) {
          replyAudioFileInput.addEventListener("change", async (ev) => {
            if (!isAuthenticated()) { replyAudioFileInput.value = ""; promptLoginRequired(); return; }
            const file = ev.target.files?.[0];
            if (!file) return;
            try { replyPendingAudio = await readBlobAsDataURL(file); updateReplyMediaPreviews(); }
            catch (err) { showToast(err.message || "تعذر تحميل الملف الصوتي", "error"); }
            finally { replyAudioFileInput.value = ""; }
          });
        }

        replyForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!isAuthenticated()) { promptLoginRequired(); return; }
          if (!canReplyForum()) return;
          replyRecorder.cancelIfRecording();

          const text = replyForm.querySelector(".reply-text-input").value.trim();
          if (!text && !replyPendingImage && !replyPendingAudio) {
            showToast("اكتب رداً أو أرفق صورة أو تسجيل صوتي.", "error");
            return;
          }

          const submitBtn = replyForm.querySelector('button[type="submit"]');
          submitBtn.disabled = true;
          try {
            const res = await fetch(`${API_BASE_URL}/api/forum/replies`, {
              method: "POST",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({
                subject,
                question_id: q.id,
                question_index: qIndex,
                author: currentUser.full_name,
                is_teacher: true,
                text,
                image_data: replyPendingImage || null,
                audio_data: replyPendingAudio || null
              })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              showToast(extractErrorMessage(data, "تعذر حفظ الرد"), "error");
              return;
            }
            if (Array.isArray(data.questions)) forumData[subject] = data.questions;
            renderQuestions();
            showToast("تم إضافة الرد بنجاح", "success");
          } catch (_) {
            showToast("تعذر الاتصال بالسيرفر أثناء حفظ الرد", "error");
          } finally {
            submitBtn.disabled = false;
          }
        });
      }

      questionsList.appendChild(card);
    });
  }

  subjectTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      if (!isAuthenticated()) { promptLoginRequired(); return; }
      subjectTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeSubject = tab.dataset.subject;
      renderQuestions();
    });
  });

  questionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAuthenticated()) { promptLoginRequired(); return; }
    questionRecorder.cancelIfRecording();

    const subject = activeSubject;
    const title = questionTitleInput.value.trim();
    const body = questionBodyInput.value.trim();
    if (!title) return;
    if (!body && !questionPendingImage && !questionPendingAudio) {
      showToast("اكتب تفاصيل السؤال أو أرفق صورة أو تسجيل صوتي.", "error");
      return;
    }

    // الفورم بيتفضّى بعد نجاح النشر بس، عشان الكلام ميضيعش لو حصل خطأ
    const submitBtn = questionForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const res = await fetch(`${API_BASE_URL}/api/forum/questions`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          subject,
          author: currentUser.full_name,
          title,
          body,
          image_data: questionPendingImage || null,
          audio_data: questionPendingAudio || null
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(extractErrorMessage(data, "تعذر حفظ السؤال"), "error");
        return;
      }
      if (Array.isArray(data.questions)) forumData[subject] = data.questions;
      questionTitleInput.value = "";
      questionBodyInput.value = "";
      questionPendingImage = "";
      questionPendingAudio = "";
      updateQuestionMediaPreviews();
      renderQuestions();
      showToast("تم نشر السؤال بنجاح", "success");
    } catch (_) {
      showToast("تعذر الاتصال بالسيرفر أثناء حفظ السؤال", "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

  async function syncWithBackend() {
    if (!isAuthenticated()) { syncPlatformAuthGate(); return; }

    const todayStr = getLocalTodayISO();

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/state?target_date=${encodeURIComponent(todayStr)}&period_number=1`,
        { headers: authHeaders() }
      );
      if (!res.ok) throw new Error("Bad response");
      const data = await res.json();
      connectionBadge.textContent = "متصل بالسيرفر";

      if (Array.isArray(data.students) && data.students.length > 0) setStudents(data.students);

      if (data.periods_attendance && Object.keys(data.periods_attendance).length > 0) {
        const nextGrid = createEmptyPeriodsGrid();
        Object.keys(data.periods_attendance).forEach((pKey) => {
          const pNum = Number(pKey);
          if (!nextGrid[pNum]) return;
          const absentList = Array.isArray(data.periods_attendance[pKey]?.absent_students) ? data.periods_attendance[pKey].absent_students : [];
          const escapedList = Array.isArray(data.periods_attendance[pKey]?.escaped_students) ? data.periods_attendance[pKey].escaped_students : [];
          const notPresentSet = new Set([
            ...absentList.map((x) => Number(x.seat_number)),
            ...escapedList.map((x) => Number(x.seat_number))
          ]);
          studentsData.forEach((st) => { nextGrid[pNum][st.id] = !notPresentSet.has(st.id); });
        });
        periodsAttendanceGrid = nextGrid;
        attendanceLoadedDate = todayStr;
        syncStudentsDataWithDay();
        renderPeriodsSheetTable();
      } else if (Array.isArray(data.students_attendance)) {
        const attendanceMap = new Map(data.students_attendance.map((item) => [Number(item.seat_number), Boolean(item.is_present)]));
        studentsData.forEach((st) => {
          if (attendanceMap.has(st.id)) {
            st.present = attendanceMap.get(st.id);
            periodsAttendanceGrid[1][st.id] = st.present;
          }
        });
        syncStudentsDataWithDay();
        renderPeriodsSheetTable();
      }

      if (Array.isArray(data.attendance_days)) attendanceDaysList = data.attendance_days;

      if (data.room) {
        if (typeof data.room.temperature === "number") roomState.temperature = data.room.temperature;
        if (typeof data.room.brightness === "number") roomState.brightness = data.room.brightness;
        if (typeof data.room.attendance_count === "number") roomState.attendanceCount = data.room.attendance_count;
        if (typeof data.room.total_students === "number") roomState.totalStudents = data.room.total_students;
        if (data.room.fan_mode) { roomState.fanMode = data.room.fan_mode; roomState.fanOn = data.room.fan_mode === "on"; }
        if (data.room.light_mode) { roomState.lightMode = data.room.light_mode; roomState.lightOn = data.room.light_mode === "on"; }
        renderRoomState();
      }

      if (data.forum && typeof data.forum === "object") {
        forumData = { ...forumData, ...data.forum };
        renderQuestions();
      }

      examsLoadFailed = false;
      if (Array.isArray(data.paused_exam_ids)) pausedExamIds = new Set(data.paused_exam_ids.map(String));
      if (data.my_scores) lastExamScores = data.my_scores;
      if (Array.isArray(data.exams)) {
        examsData = data.exams;
        renderExams();
        renderStoredExamsAndGrades();
      }

      currentAttendanceDate = todayStr;
      updateAttendanceHeaderUI();
      renderAttendanceDaysDivs();

      if (canAccessLogsTab()) applyRolePermissionsUI();
    } catch (_) {
      connectionBadge.textContent = "وضع محلي (غير متصل)";
      examsLoadFailed = true;
      renderExams();
      renderAttendanceDaysDivs();
    }
  }

  initExamDraftForm();
  renderRoomState();
  renderStudents();
  renderCurriculum();
  renderPeriodsSheetTable();
  renderAttendanceDaysDivs();
  renderQuestions();
  renderExams();
  renderStoredExamsAndGrades();
  renderActivityLogsList();
  applyRolePermissionsUI();

  verifyExistingSession().then(() => {
    if (isAuthenticated()) syncWithBackend();
  });
});