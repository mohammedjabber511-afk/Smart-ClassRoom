document.addEventListener("DOMContentLoaded", () => {
  const API_BASE_URL = "https://smart-classroom-production-84acd261.up.railway.app";
  const TOKEN_STORAGE_KEY = "smart_classroom_auth_token";
  const USER_STORAGE_KEY = "smart_classroom_auth_user";
  const ACTIVE_PAGE_STORAGE_KEY = "smart_classroom_active_page";
  const LAST_ATTENDANCE_DATE_KEY = "smart_classroom_last_attendance_date";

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
    arabic: {
      subject: "لغة عربية",
      teacher: "ايمان عزوز",
      matchKeywords: ["لغة عربية"]
    },
    english: {
      subject: "لغة إنجليزية",
      teacher: "محمد عبد الدايم",
      matchKeywords: ["لغة انجليزية", "لغة إنجليزية"]
    },
    science: {
      subject: "علوم متكاملة",
      teacher: "بدر شعبان",
      matchKeywords: ["علوم متكاملة"]
    },
    philosophy: {
      subject: "فلسفة ومنطق",
      teacher: "صفاء صابر",
      matchKeywords: ["فلسفة"]
    },
    french: {
      subject: "لغة فرنسية",
      teacher: "ريهام طارق",
      matchKeywords: ["لغة ثانية", "لغة فرنسية"]
    },
    german: {
      subject: "لغة ألمانية",
      teacher: "نعمة حامد",
      matchKeywords: ["لغة ثانية", "لغة ألمانية"]
    },
    math: {
      subject: "رياضيات",
      teacher: "محمد منصور",
      matchKeywords: ["رياضيات"],
      excludeKeywords: ["تربية رياضيات", "تربية رياضية"]
    },
    history: {
      subject: "تاريخ",
      teacher: "احمد عبد الباقي",
      matchKeywords: ["تاريخ"]
    },
    programming: {
      subject: "برمجة",
      teacher: "غادة أحمد",
      matchKeywords: ["برمجة"]
    },
    islamic: {
      subject: "تربية دينية إسلامية",
      teacher: "منى",
      matchKeywords: ["تربية دينية"]
    },
    christian: {
      subject: "تربية دينية مسيحية",
      teacher: "غنية نمر",
      matchKeywords: ["تربية دينية"]
    },
    pe: {
      subject: "تربية رياضية",
      teacher: "مبروك محمد",
      matchKeywords: ["تربية رياضيات", "تربية رياضية"]
    },
    activities: {
      subject: "أنشطة",
      teacher: "مشرف الأنشطة",
      matchKeywords: ["أنشطة"]
    }
  };

  function getTeacherSlotsFromScheduleTable(teacherKey) {
    const info = teacherSubjectsMap[teacherKey];

    if (!info) {
      return [];
    }

    const rows = document.querySelectorAll(".schedule-table tbody tr");
    const slots = [];

    rows.forEach((row) => {
      const cells = row.querySelectorAll("td");

      if (!cells.length) {
        return;
      }

      const dayName = (row.dataset.day || cells[0].textContent || "").trim();

      for (let periodIdx = 1; periodIdx < cells.length; periodIdx += 1) {
        const cellText = cells[periodIdx].textContent.trim();

        if (!cellText) {
          continue;
        }

        const isExcluded = (info.excludeKeywords || []).some((kw) =>
          cellText.includes(kw)
        );

        if (isExcluded) {
          continue;
        }

        const isMatched = (info.matchKeywords || []).some((kw) =>
          cellText.includes(kw)
        );

        if (isMatched) {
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
    { subject: "لغة عربية", lesson: "الأدب في العصر الأموي - اسم المفعول - البطل الحر - المحسنات البديعية" },
    { subject: "لغة إنجليزية", lesson: "Unit 5 L.1" },
    { subject: "علوم متكاملة", lesson: "التفاعلات الكيميائية في الغلاف الجوي" },
    { subject: "فلسفة ومنطق", lesson: "الموقف الفلسفي - مربع ارسطو" },
    { subject: "لغة فرنسية", lesson: "(Unité 2 - Leçon 3)" },
    { subject: "لغة ألمانية", lesson: "Familie und Freunde" },
    { subject: "رياضيات", lesson: "اشارة الدالة - الزوايا المنتسبة - تطبيقات التشابه في الدائرة" },
    { subject: "تاريخ", lesson: "الحياة الادارية والسياسية في مصر الفرعونية" },
    { subject: "برمجة", lesson: "الدوائر المنطقية" },
    { subject: "تربية دينية إسلامية", lesson: "الرسول صلى الله عليه وسلم زوجا" },
    { subject: "تربية دينية مسيحية", lesson: "المحبة المسيحية وقبول الآخر" },
    { subject: "أنشطة", lesson: "الأنشطة المدرسية والطلابية" }
  ];

  const curriculumGrid = document.getElementById("curriculumGrid");

  const subjectTabs = document.querySelectorAll(".subject-tab");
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
  let gradesData = [];
  let logsEntries = [];
  const examAttemptsById = {};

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
    if (!errData) {
      return fallbackText;
    }

    if (typeof errData.detail === "string") {
      return errData.detail;
    }

    if (Array.isArray(errData.detail)) {
      const messages = errData.detail
        .map((item) => (typeof item === "string" ? item : item?.msg))
        .filter(Boolean);

      if (messages.length > 0) {
        return messages.join(" — ");
      }
    }

    if (typeof errData.message === "string") {
      return errData.message;
    }

    return fallbackText;
  }

  function getCurrentRole() {
    if (!isAuthenticated()) {
      return "";
    }

    return String(currentUser?.role || "").trim().toLowerCase();
  }

  function getRoleLabel(role) {
    const cleanRole = String(role || "").trim().toLowerCase();

    if (cleanRole === "owner") {
      return "مالك النظام (Owner)";
    }

    if (cleanRole === "admin") {
      return "مشرف (Admin)";
    }

    if (cleanRole === "teacher") {
      return "مدرس (Teacher)";
    }

    return "طالب (Student)";
  }

  function isOwnerOrAdmin() {
    if (!isAuthenticated()) {
      return false;
    }

    const role = getCurrentRole();
    return role === "owner" || role === "admin";
  }

  function canControlRoom() {
    return isAuthenticated() && isOwnerOrAdmin();
  }

  function canToggleAttendance() {
    return isAuthenticated() && isOwnerOrAdmin();
  }

  function canReplyForum() {
    if (!isAuthenticated()) {
      return false;
    }

    const role = getCurrentRole();
    return role === "owner" || role === "admin" || role === "teacher";
  }

  function canDeleteForumItem() {
    if (!isAuthenticated()) {
      return false;
    }

    const role = getCurrentRole();
    return role === "owner" || role === "admin" || role === "teacher";
  }

  function canCreateExam() {
    if (!isAuthenticated()) {
      return false;
    }

    const role = getCurrentRole();
    return role === "owner" || role === "teacher";
  }

  function isOwner() {
    return isAuthenticated() && getCurrentRole() === "owner";
  }

  function canTeacherSeeSubtab(subtabKey) {
    return Boolean(teacherVisibleSubtabs[subtabKey]);
  }

  function canAccessLogsTab() {
    if (!isAuthenticated()) {
      return false;
    }

    const role = getCurrentRole();

    if (role === "owner" || role === "admin") {
      return true;
    }

    if (role === "teacher") {
      return LOG_SUBTABS.some((st) => Boolean(teacherVisibleSubtabs[st.key]));
    }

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
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString("ar-EG", { weekday: "long" });
  }

  function formatArabicFullDate(isoDateStr) {
    const [y, m, d] = isoDateStr.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString("ar-EG", {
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
  const expandedAttendanceDays = new Set();

  function getStudentPeriodStatuses(studentId, periodsGridObj = periodsAttendanceGrid) {
    const statuses = {};
    let wasPresentBefore = false;

    PERIODS.forEach((p) => {
      const isPresent = periodsGridObj[p.num]?.[studentId] !== undefined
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

    if (attendanceDayNameLabel) {
      attendanceDayNameLabel.textContent = dayName;
    }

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
            escapedBySeat.set(st.id, {
              seat_number: st.id,
              full_name: st.name,
              periods: [p.num]
            });
          } else {
            escapedBySeat.get(st.id).periods.push(p.num);
          }
        } else {
          absentInPeriod.push({ seat_number: st.id, full_name: st.name });

          if (!absentBySeat.has(st.id)) {
            absentBySeat.set(st.id, {
              seat_number: st.id,
              full_name: st.name,
              periods: [p.num]
            });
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

    if (idx >= 0) {
      attendanceDaysList[idx] = entry;
    } else {
      attendanceDaysList.unshift(entry);
    }

    attendanceDaysList.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function renderAttendanceDaysDivs() {
    if (!attendanceDaysCardsGrid) {
      return;
    }

    upsertCurrentDayInHistory(currentAttendanceDate);
    attendanceDaysCardsGrid.innerHTML = "";

    if (attendanceDaysList.length === 0) {
      attendanceDaysCardsGrid.innerHTML = `<p class="muted">لا توجد أيام مسجلة حتى الآن.</p>`;
      return;
    }

    attendanceDaysList.forEach((dayItem) => {
      const isExpanded = expandedAttendanceDays.has(dayItem.date);
      const dayWeekday = getArabicWeekdayName(dayItem.date);

      const absentList = Array.isArray(dayItem.absent_students)
        ? dayItem.absent_students
        : (dayItem.absent_names || []).map((name, idx) => ({
            seat_number: idx + 1,
            full_name: name,
            periods: []
          }));

      const escapedList = Array.isArray(dayItem.escaped_students)
        ? dayItem.escaped_students
        : (dayItem.escaped_names || []).map((name, idx) => ({
            seat_number: idx + 1,
            full_name: name,
            periods: []
          }));

      const escapedCount = typeof dayItem.escaped_count === "number"
        ? dayItem.escaped_count
        : escapedList.length;

      const dayDiv = document.createElement("div");
      dayDiv.className = `attendance-day-card ${isExpanded ? "expanded" : ""}`;
      dayDiv.setAttribute("role", "button");
      dayDiv.setAttribute("tabindex", "0");
      dayDiv.setAttribute("aria-expanded", String(isExpanded));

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
      subInfo.textContent = isExpanded
        ? "اضغط لإخفاء قائمة الغياب والهروب"
        : "اضغط لعرض قائمة الغياب والهروب";

      dateInfoDiv.appendChild(dateTitle);
      dateInfoDiv.appendChild(subInfo);

      const totalIssues = dayItem.absent_count + escapedCount;
      const countBadge = document.createElement("span");
      countBadge.className = `absent-count-badge ${totalIssues > 0 ? "has-absent" : "zero-absent"}`;
      countBadge.textContent = `غياب: ${dayItem.absent_count} | هروب: ${escapedCount}`;

      headerDiv.appendChild(dateInfoDiv);
      headerDiv.appendChild(countBadge);
      dayDiv.appendChild(headerDiv);

      const listContainer = document.createElement("div");
      listContainer.className = `attendance-day-list ${isExpanded ? "" : "hidden"}`;

      if (absentList.length === 0 && escapedList.length === 0) {
        const emptyMsg = document.createElement("p");
        emptyMsg.className = "muted";
        emptyMsg.textContent = "لا يوجد غياب أو هروب في هذا اليوم.";
        listContainer.appendChild(emptyMsg);
      } else {
        if (absentList.length > 0) {
          const absHeading = document.createElement("p");
          absHeading.className = "muted";
          absHeading.style.fontSize = "0.85rem";
          absHeading.style.marginBottom = "6px";
          absHeading.textContent = "الغياب:";
          listContainer.appendChild(absHeading);

          const ul = document.createElement("ul");
          ul.className = "absent-students-list";

          absentList.forEach((st) => {
            const periodText =
              Array.isArray(st.periods) && st.periods.length > 0
                ? ` (الحصص: ${st.periods.join("، ")})`
                : "";
            const li = document.createElement("li");
            li.className = "absent-student-item";
            li.innerHTML = `<span class="student-num">#${escapeHTML(st.seat_number)}</span> <span>${escapeHTML(st.full_name)}${escapeHTML(periodText)}</span>`;
            ul.appendChild(li);
          });

          listContainer.appendChild(ul);
        }

        if (escapedList.length > 0) {
          const escHeading = document.createElement("p");
          escHeading.className = "muted";
          escHeading.style.fontSize = "0.85rem";
          escHeading.style.marginTop = absentList.length > 0 ? "10px" : "0";
          escHeading.style.marginBottom = "6px";
          escHeading.textContent = "الهروب (ه):";
          listContainer.appendChild(escHeading);

          const escUl = document.createElement("ul");
          escUl.className = "absent-students-list";

          escapedList.forEach((st) => {
            const periodText =
              Array.isArray(st.periods) && st.periods.length > 0
                ? ` (الحصص: ${st.periods.join("، ")})`
                : "";
            const li = document.createElement("li");
            li.className = "absent-student-item";
            li.innerHTML = `<span class="attendance-tag escaped">ه</span> <span>${escapeHTML(st.full_name)}${escapeHTML(periodText)}</span>`;
            escUl.appendChild(li);
          });

          listContainer.appendChild(escUl);
        }
      }

      dayDiv.appendChild(listContainer);

      const toggleDayExpansion = () => {
        if (!isAuthenticated()) {
          promptLoginRequired();
          return;
        }

        if (expandedAttendanceDays.has(dayItem.date)) {
          expandedAttendanceDays.delete(dayItem.date);
        } else {
          expandedAttendanceDays.add(dayItem.date);
        }

        renderAttendanceDaysDivs();
      };

      dayDiv.addEventListener("click", toggleDayExpansion);
      dayDiv.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleDayExpansion();
        }
      });

      attendanceDaysCardsGrid.appendChild(dayDiv);
    });
  }

  function renderPeriodsSheetTable() {
    if (!periodsAttendanceTbody || !periodsAttendanceTfoot || !dailyAttendanceSummary) {
      return;
    }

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
        const isPresent = periodsAttendanceGrid[p.num]?.[student.id] !== undefined
          ? Boolean(periodsAttendanceGrid[p.num][student.id])
          : true;
        const status = studentStatuses[p.num];

        if (status === "present") {
          presentCountsByPeriod[p.num] += 1;
        } else if (status === "escaped") {
          escapedCountsByPeriod[p.num] += 1;
        } else {
          absentCountsByPeriod[p.num] += 1;
        }

        const cellTd = document.createElement("td");
        cellTd.className = "period-cell";

        const cellBtn = document.createElement("button");
        cellBtn.type = "button";
        cellBtn.disabled = !allowed;

        let symbol = "ح";
        let stateClass = "present";
        let stateLabel = "حاضر";

        if (status === "escaped") {
          symbol = "ه";
          stateClass = "escaped";
          stateLabel = "هروب";
        } else if (status === "absent") {
          symbol = "غ";
          stateClass = "absent";
          stateLabel = "غائب";
        }

        cellBtn.className = `period-mark-btn ${stateClass}`;
        cellBtn.title = `${student.name} — ${p.label} (${stateLabel})`;
        cellBtn.textContent = symbol;

        cellBtn.addEventListener("click", () => {
          if (!canToggleAttendance()) {
            return;
          }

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
    const absentText =
      daySummary.absent_names.length > 0
        ? `الغائبون: ${daySummary.absent_names.join("، ")}`
        : "لا يوجد غياب اليوم";
    const escapedText =
      daySummary.escaped_names.length > 0
        ? ` | الهاربون (ه): ${daySummary.escaped_names.join("، ")}`
        : "";

    dailyAttendanceSummary.innerHTML = `
      <span>إجمالي الطلاب: <strong>${studentsData.length}</strong> | غائبون: <strong>${daySummary.absent_count}</strong> | هروب (ه): <strong>${daySummary.escaped_count}</strong></span>
      <span class="muted">${escapeHTML(absentText + escapedText)}</span>
    `;
  }

  function exportTodayAttendanceToCSV() {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    const headers = ["م", "اسم الطالب", ...PERIODS.map((p) => p.shortLabel)];
    const rows = [headers];

    studentsData.forEach((st) => {
      const statuses = getStudentPeriodStatuses(st.id, periodsAttendanceGrid);
      const cells = PERIODS.map((p) => {
        if (statuses[p.num] === "escaped") {
          return "ه";
        }

        if (statuses[p.num] === "absent") {
          return "غ";
        }

        return "ح";
      });

      rows.push([String(st.id), st.name, ...cells]);
    });

    const csvContent =
      "\uFEFF" +
      rows
        .map((row) =>
          row.map((val) => `"${String(val).replaceAll('"', '""')}"`).join(",")
        )
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance_${currentAttendanceDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("تم تصدير ملف الغياب CSV بنجاح", "success");
  }

  if (exportAttendanceCsvBtn) {
    exportAttendanceCsvBtn.addEventListener("click", exportTodayAttendanceToCSV);
  }

  function saveAuthSession(token, user) {
    authToken = token || "";
    currentUser = user || null;

    if (authToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, authToken);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }

    if (currentUser) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(currentUser));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }

    syncPlatformAuthGate();
  }

  function authHeaders(extra = {}) {
    const headers = { ...extra };

    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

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

      if (panel) {
        panel.classList.toggle("hidden", st.key !== subtabKey);
      }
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

  function applyLogsSubtabsVisibility() {
    if (!isAuthenticated()) {
      return;
    }

    const role = getCurrentRole();
    const staffAdmin = role === "owner" || role === "admin";
    const allowedKeys = [];

    if (logsSubtabsBar) {
      logsSubtabsBar.querySelectorAll(".subject-tab").forEach((btn) => {
        const key = btn.dataset.logSubtab;
        const allowed = staffAdmin || (role === "teacher" && canTeacherSeeSubtab(key));
        btn.classList.toggle("hidden", !allowed);

        if (allowed) {
          allowedKeys.push(key);
        }
      });
    }

    if (allowedKeys.length > 0 && !allowedKeys.includes(activeLogSubtab)) {
      switchLogSubtab(allowedKeys[0]);
    } else if (allowedKeys.includes(activeLogSubtab)) {
      switchLogSubtab(activeLogSubtab);
    }
  }

  function renderStudentsRolesPanelVisibility() {
    const ownerFlag = isOwner();

    if (ownerStudentsBox) {
      ownerStudentsBox.classList.toggle("hidden", !ownerFlag);
    }

    if (studentsRolesOwnerOnlyNote) {
      studentsRolesOwnerOnlyNote.classList.toggle("hidden", ownerFlag);
    }
  }

  function renderLogsTeacherVisibilityControls() {
    if (!logsTeacherVisibilityControls || !logsVisibilityCard) {
      return;
    }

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
        if (!isAuthenticated() || !isOwnerOrAdmin()) {
          return;
        }

        teacherVisibleSubtabs = {
          ...teacherVisibleSubtabs,
          [st.key]: !isVisible
        };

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
          const createdText = ex.created_at
            ? new Date(ex.created_at).toLocaleString("ar-EG")
            : "--";

          const questionsSummary = questions
            .map((q, idx) => {
              const correctOpt = Array.isArray(q.options) ? q.options[q.correct_index] || "" : "";
              return `<div style="margin-top: 6px; font-size: 0.9rem;">${idx + 1}. ${escapeHTML(q.question_text)} — <strong>الإجابة الصحيحة: ${escapeHTML(correctOpt)}</strong></div>`;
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
          const dt = g.submitted_at
            ? new Date(g.submitted_at).toLocaleString("ar-EG")
            : "--";
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${escapeHTML(g.student_name || "طالب")}</td>
            <td>${escapeHTML(g.subject || "")}</td>
            <td>${escapeHTML(g.exam_title || "")}</td>
            <td><strong>${escapeHTML(g.score)} / ${escapeHTML(g.total)}</strong></td>
            <td>${escapeHTML(dt)}</td>
          `;
          storedGradesTableBody.appendChild(tr);
        });
      }
    }
  }

  function renderActivityLogsList() {
    if (!activityLogsList) {
      return;
    }

    activityLogsList.innerHTML = "";

    if (!isAuthenticated() || !Array.isArray(logsEntries) || logsEntries.length === 0) {
      activityLogsList.innerHTML = `<p class="muted">لا توجد نشاطات مسجلة حتى الآن.</p>`;
      return;
    }

    logsEntries.forEach((entry) => {
      const dt = entry.created_at
        ? new Date(entry.created_at).toLocaleString("ar-EG")
        : "--";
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
    if (!isAuthenticated() || !authToken || !canAccessLogsTab()) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/logs`, {
        headers: authHeaders()
      });

      if (!res.ok) {
        return;
      }

      const data = await res.json();

      if (data.teacher_visible && typeof data.teacher_visible === "object") {
        teacherVisibleSubtabs = { ...teacherVisibleSubtabs, ...data.teacher_visible };
      }

      if (Array.isArray(data.grades)) {
        gradesData = data.grades;
      }

      if (Array.isArray(data.exams)) {
        examsData = data.exams;
      }

      if (Array.isArray(data.logs)) {
        logsEntries = data.logs;
      }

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

        if (key) {
          switchLogSubtab(key);
        }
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
      if (!blob) {
        reject(new Error("لا يوجد ملف صوتي"));
        return;
      }

      if (blob.size > maxBytes) {
        reject(new Error("حجم الملف الصوتي كبير جداً (الحد الأقصى 3 ميجابايت)"));
        return;
      }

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
        showToast("المتصفح لا يدعم تسجيل الصوت المباشر. يمكنك رفع ملف صوتي بدلاً من ذلك.", "error");
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(mediaStream);

        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunks.push(event.data);
          }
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

          if (statusEl) {
            statusEl.textContent = `جاري التسجيل... ${formatSeconds(secondsElapsed)}`;
          }

          if (secondsElapsed >= 90 && mediaRecorder && mediaRecorder.state === "recording") {
            mediaRecorder.stop();
          }
        }, 1000);
      } catch (_) {
        stopStreamTracks();
        resetRecordingUI();
        showToast("تعذر الوصول إلى المايكروفون. تأكد من السماح بإذن المايكروفون في المتصفح.", "error");
      }
    }

    if (recordBtn) {
      recordBtn.addEventListener("click", toggleRecording);
    }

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
      if (!isAuthenticated()) {
        questionImageInput.value = "";
        promptLoginRequired();
        return;
      }

      const file = e.target.files?.[0];

      if (!file) {
        return;
      }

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
      if (!isAuthenticated()) {
        questionAudioFileInput.value = "";
        promptLoginRequired();
        return;
      }

      const file = e.target.files?.[0];

      if (!file) {
        return;
      }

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
      if (!isAuthenticated()) {
        return;
      }

      questionPendingImage = "";
      updateQuestionMediaPreviews();
    });
  }

  if (removeQuestionAudioBtn) {
    removeQuestionAudioBtn.addEventListener("click", () => {
      if (!isAuthenticated()) {
        return;
      }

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

  async function resetAllStudentsPresentForNewDay(dateStr) {
    if (!isAuthenticated()) {
      return;
    }

    currentAttendanceDate = dateStr;
    localStorage.setItem(LAST_ATTENDANCE_DATE_KEY, dateStr);
    periodsAttendanceGrid = createEmptyPeriodsGrid();
    syncStudentsDataWithDay();

    renderRoomState();
    renderPeriodsSheetTable();
    renderAttendanceDaysDivs();

    if (canToggleAttendance() && authToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/attendance/daily`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            attendance_date: dateStr,
            period_number: 1,
            records: buildAllPeriodRecordsPayload()
          })
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok && Array.isArray(data.days)) {
          attendanceDaysList = data.days;
          renderAttendanceDaysDivs();
        }
      } catch (_) {}
    }
  }

  function checkDayRolloverAndSync() {
    if (!isAuthenticated()) {
      return;
    }

    const actualToday = getLocalTodayISO();
    const savedLastDate = localStorage.getItem(LAST_ATTENDANCE_DATE_KEY);

    if (!savedLastDate) {
      localStorage.setItem(LAST_ATTENDANCE_DATE_KEY, actualToday);
      currentAttendanceDate = actualToday;
      updateAttendanceHeaderUI();
      return;
    }

    if (savedLastDate !== actualToday) {
      resetAllStudentsPresentForNewDay(actualToday);
    } else {
      currentAttendanceDate = actualToday;
      updateAttendanceHeaderUI();
    }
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
      if (!canToggleAttendance()) {
        return;
      }

      periodsAttendanceGrid = createEmptyPeriodsGrid();
      syncStudentsDataWithDay();
      renderRoomState();
      renderPeriodsSheetTable();
      renderAttendanceDaysDivs();
    });
  }

  if (saveDailyAttendanceBtn) {
    saveDailyAttendanceBtn.addEventListener("click", async () => {
      if (!canToggleAttendance()) {
        return;
      }

      checkDayRolloverAndSync();
      saveDailyAttendanceBtn.disabled = true;

      try {
        const res = await fetch(`${API_BASE_URL}/api/attendance/daily`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            attendance_date: currentAttendanceDate,
            period_number: 1,
            records: buildAllPeriodRecordsPayload()
          })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر حفظ غياب اليوم"), "error");
          return;
        }

        localStorage.setItem(LAST_ATTENDANCE_DATE_KEY, currentAttendanceDate);

        if (Array.isArray(data.days)) {
          attendanceDaysList = data.days;
        }

        if (data.room && typeof data.room.attendance_count === "number") {
          roomState.attendanceCount = data.room.attendance_count;
          renderRoomState();
        }

        renderAttendanceDaysDivs();
        loadLogsDataFromBackend();
        showToast(`تم حفظ غياب يوم ${currentAttendanceDate} بنجاح.`, "success");
      } catch (_) {
        showToast("تعذر الاتصال بالسيرفر أثناء حفظ الغياب", "error");
      } finally {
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

      if (authorInput && !authorInput.value.trim()) {
        authorInput.value = currentUser.full_name;
      }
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

    if (roomControlsGrid) {
      roomControlsGrid.classList.toggle("hidden", !roomAllowed);
    }

    toggleFanBtn.disabled = !roomAllowed;
    fanModeBtn.disabled = !roomAllowed;
    toggleLightBtn.disabled = !roomAllowed;
    lightModeBtn.disabled = !roomAllowed;

    if (markAllPresentBtn) {
      markAllPresentBtn.classList.toggle("hidden", !canToggleAttendance());
    }

    if (saveDailyAttendanceBtn) {
      saveDailyAttendanceBtn.classList.toggle("hidden", !canToggleAttendance());
    }

    if (examCreatorBox) {
      examCreatorBox.classList.toggle("hidden", !canCreateExam());
    }

    const logsNavBtn = document.querySelector('.nav-btn[data-page="logs-page"]');
    const hasLogsAccess = canAccessLogsTab();

    if (logsNavBtn) {
      logsNavBtn.classList.toggle("hidden", !hasLogsAccess);
    }

    if (logsRestrictedBox) {
      logsRestrictedBox.classList.toggle("hidden", hasLogsAccess);
    }

    if (logsContentBox) {
      logsContentBox.classList.toggle("hidden", !hasLogsAccess);
    }

    if (!hasLogsAccess && document.getElementById("logs-page")?.classList.contains("active")) {
      activatePage("schedule-page", true);
    }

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
  }

  async function loadOwnerDbStudents() {
    if (!isOwner() || !ownerDbStudentsList) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/students`, {
        headers: authHeaders()
      });

      if (!res.ok) {
        return;
      }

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
    if (!isOwner() || !ownerUsersRoleList) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/owner/users`, {
        headers: authHeaders()
      });

      if (!res.ok) {
        return;
      }

      const data = await res.json();
      const users = Array.isArray(data.users) ? data.users : [];
      ownerUsersRoleList.innerHTML = "";

      users.forEach((u) => {
        const li = document.createElement("li");
        li.style.display = "flex";
        li.style.justifyContent = "space-between";
        li.style.alignItems = "center";
        li.style.gap = "10px";
        li.style.flexWrap = "wrap";

        const infoSpan = document.createElement("span");
        infoSpan.textContent = `${u.full_name} (${u.email}) — الدور الحالي: ${getRoleLabel(u.role)}`;

        const controlsDiv = document.createElement("div");
        controlsDiv.style.display = "flex";
        controlsDiv.style.gap = "8px";
        controlsDiv.style.alignItems = "center";

        const select = document.createElement("select");
        select.className = "input-field";
        select.style.width = "auto";
        select.style.marginBottom = "0";

        ["student", "teacher", "admin", "owner"].forEach((roleVal) => {
          const opt = document.createElement("option");
          opt.value = roleVal;
          opt.textContent = roleVal;

          if (String(u.role || "").trim().toLowerCase() === roleVal) {
            opt.selected = true;
          }

          select.appendChild(opt);
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary";
        saveBtn.textContent = "حفظ الدور";

        saveBtn.addEventListener("click", async () => {
          if (!isOwner()) {
            return;
          }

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
      const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
        headers: authHeaders()
      });

      if (!res.ok) {
        saveAuthSession("", null);
        applyRolePermissionsUI();
        return;
      }

      const data = await res.json();

      if (data && data.user) {
        saveAuthSession(authToken, data.user);
      } else {
        saveAuthSession("", null);
      }
    } catch (_) {
      saveAuthSession("", null);
    }

    applyRolePermissionsUI();
  }

  function openModal(modalEl) {
    if (!modalEl) {
      return;
    }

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
    if (!modalEl) {
      return;
    }

    modalEl.classList.add("hidden");

    if (modalEl === loginModal || modalEl === signupModal) {
      modalEl.style.display = "none";
    }
  }

  openLoginBtn.addEventListener("click", () => {
    loginErrorMsg.textContent = "";
    openModal(loginModal);
  });

  closeLoginModal.addEventListener("click", () => {
    closeModal(loginModal);
  });

  openSignupBtn.addEventListener("click", () => {
    signupErrorMsg.textContent = "";
    openModal(signupModal);
  });

  closeSignupModal.addEventListener("click", () => {
    closeModal(signupModal);
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginErrorMsg.textContent = "";

    const email = loginEmailInput.value.trim();
    const password = loginPasswordInput.value;

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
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

    const full_name = signupNameInput.value.trim();
    const email = signupEmailInput.value.trim();
    const password = signupPasswordInput.value;

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name, email, password })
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
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        headers: authHeaders()
      });
    } catch (_) {}

    stopExamTimer();
    saveAuthSession("", null);
    applyRolePermissionsUI();
    showToast("تم تسجيل الخروج. يجب تسجيل الدخول لاستخدام المنصة.", "info");
  });

  if (ownerAddStudentForm) {
    ownerAddStudentForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      if (!isOwner()) {
        return;
      }

      const seat_number = Number(ownerSeatInput.value);
      const full_name = ownerStudentNameInput.value.trim();
      const email = ownerStudentEmailInput.value.trim();

      try {
        const res = await fetch(`${API_BASE_URL}/api/students`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            seat_number,
            full_name,
            email: email || null,
            is_present: true
          })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر إضافة الطالب"), "error");
          return;
        }

        ownerAddStudentForm.reset();
        loadOwnerDbStudents();
        showToast("تمت إضافة الطالب بنجاح", "success");
      } catch (_) {
        showToast("تعذر الاتصال بالسيرفر", "error");
      }
    });
  }

  function createDraftQuestionBlock(index) {
    const block = document.createElement("div");
    block.className = "question-card draft-exam-question";
    block.style.marginBottom = "12px";

    block.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
        <strong>سؤال #${index}</strong>
        <button type="button" class="btn btn-secondary btn-sm remove-draft-q-btn">حذف السؤال</button>
      </div>

      <label>نص السؤال</label>
      <input type="text" class="input-field draft-q-text" placeholder="اكتب نص السؤال هنا..." required />

      <div class="cards-grid two-col">
        <div>
          <label>الاختيار 1</label>
          <input type="text" class="input-field draft-q-opt" placeholder="الاختيار الأول" required />
        </div>
        <div>
          <label>الاختيار 2</label>
          <input type="text" class="input-field draft-q-opt" placeholder="الاختيار الثاني" required />
        </div>
        <div>
          <label>الاختيار 3</label>
          <input type="text" class="input-field draft-q-opt" placeholder="الاختيار الثالث (اختياري)" />
        </div>
        <div>
          <label>الاختيار 4</label>
          <input type="text" class="input-field draft-q-opt" placeholder="الاختيار الرابع (اختياري)" />
        </div>
      </div>

      <label>رقم الإجابة الصحيحة</label>
      <select class="input-field draft-q-correct" style="width: auto; margin-bottom: 0;">
        <option value="0">الاختيار 1</option>
        <option value="1">الاختيار 2</option>
        <option value="2">الاختيار 3</option>
        <option value="3">الاختيار 4</option>
      </select>
    `;

    const removeBtn = block.querySelector(".remove-draft-q-btn");

    if (removeBtn) {
      removeBtn.addEventListener("click", () => {
        if (!isAuthenticated()) {
          promptLoginRequired();
          return;
        }

        if (!examDraftQuestionsContainer) {
          return;
        }

        if (examDraftQuestionsContainer.children.length <= 1) {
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
    if (!examDraftQuestionsContainer) {
      return;
    }

    Array.from(examDraftQuestionsContainer.children).forEach((child, idx) => {
      const labelEl = child.querySelector("strong");

      if (labelEl) {
        labelEl.textContent = `سؤال #${idx + 1}`;
      }
    });
  }

  function initExamDraftForm() {
    if (!examDraftQuestionsContainer) {
      return;
    }

    examDraftQuestionsContainer.innerHTML = "";
    examDraftQuestionsContainer.appendChild(createDraftQuestionBlock(1));
  }

  if (addExamQuestionBtn && examDraftQuestionsContainer) {
    addExamQuestionBtn.addEventListener("click", () => {
      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }

      const nextNum = examDraftQuestionsContainer.children.length + 1;
      examDraftQuestionsContainer.appendChild(createDraftQuestionBlock(nextNum));
    });
  }

  if (createExamForm) {
    createExamForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }

      if (!canCreateExam()) {
        showToast("إضافة الامتحانات متاحة لرتبة Owner والمدرس فقط", "error");
        return;
      }

      const subject = examSubjectSelect ? examSubjectSelect.value : "لغة عربية";
      const title = examTitleInput ? examTitleInput.value.trim() : "";
      const description = examDescriptionInput ? examDescriptionInput.value.trim() : "";

      if (!title) {
        showToast("اكتب عنوان الامتحان", "error");
        return;
      }

      const questionBlocks = examDraftQuestionsContainer
        ? Array.from(examDraftQuestionsContainer.querySelectorAll(".draft-exam-question"))
        : [];

      const questionsPayload = [];

      for (let i = 0; i < questionBlocks.length; i += 1) {
        const block = questionBlocks[i];
        const qText = (block.querySelector(".draft-q-text")?.value || "").trim();
        const optInputs = Array.from(block.querySelectorAll(".draft-q-opt"));
        const options = optInputs.map((inp) => inp.value.trim()).filter(Boolean);
        const rawCorrectIndex = Number(block.querySelector(".draft-q-correct")?.value || 0);

        if (!qText || options.length < 2) {
          showToast(`تأكد من كتابة نص السؤال #${i + 1} واختيارين على الأقل`, "error");
          return;
        }

        const safeCorrectIndex = rawCorrectIndex >= 0 && rawCorrectIndex < options.length
          ? rawCorrectIndex
          : 0;

        questionsPayload.push({
          question_text: qText,
          options,
          correct_index: safeCorrectIndex
        });
      }

      if (questionsPayload.length === 0) {
        showToast("أضف سؤالاً واحداً على الأقل", "error");
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/exams`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            subject,
            title,
            description: description || null,
            questions: questionsPayload
          })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          showToast(extractErrorMessage(data, "تعذر نشر الامتحان"), "error");
          return;
        }

        if (Array.isArray(data.exams)) {
          examsData = data.exams;
        } else if (data.exam) {
          examsData.unshift(data.exam);
        }

        if (examTitleInput) {
          examTitleInput.value = "";
        }

        if (examDescriptionInput) {
          examDescriptionInput.value = "";
        }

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

  // =========================================================
  // مشغّل الامتحان (متوافق مع #examPlayerModal في index.html)
  // =========================================================
  const examPlayerState = {
    exam: null,
    currentIndex: 0,
    answers: {},
    submittedResult: null,
    timerId: null,
    secondsLeft: 0
  };

  function stopExamTimer() {
    if (examPlayerState.timerId) {
      clearInterval(examPlayerState.timerId);
      examPlayerState.timerId = null;
    }
  }

  function formatExamTimer(totalSeconds) {
    const safe = Math.max(0, Number(totalSeconds) || 0);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function startExamTimer(durationMinutes) {
    stopExamTimer();
    const mins = Number(durationMinutes) > 0 ? Number(durationMinutes) : 30;
    examPlayerState.secondsLeft = mins * 60;

    const badge = document.getElementById("examTimerBadge");

    if (badge) {
      badge.textContent = formatExamTimer(examPlayerState.secondsLeft);
    }

    examPlayerState.timerId = setInterval(() => {
      if (examPlayerState.submittedResult) {
        stopExamTimer();
        return;
      }

      examPlayerState.secondsLeft -= 1;

      if (badge) {
        badge.textContent = formatExamTimer(examPlayerState.secondsLeft);
      }

      if (examPlayerState.secondsLeft <= 0) {
        stopExamTimer();
        submitExamPlayerAnswers({ forceSubmit: true });
      }
    }, 1000);
  }

  function renderExamPlayer() {
    const exam = examPlayerState.exam;
    const modal = document.getElementById("examPlayerModal");

    if (!exam || !modal) {
      return;
    }

    const questions = Array.isArray(exam.questions) ? exam.questions : [];
    const idx = Math.max(0, Math.min(examPlayerState.currentIndex, Math.max(0, questions.length - 1)));
    examPlayerState.currentIndex = idx;

    const titleEl = document.getElementById("examPlayerTitle");
    const metaEl = document.getElementById("examPlayerMeta");
    const progressFill = document.getElementById("examProgressFill");
    const statusBar = document.getElementById("examQuestionStatusBar");
    const qTextEl = document.getElementById("examCurrentQuestionText");
    const explanationBox = document.getElementById("examExplanationBox");
    const explanationText = document.getElementById("examExplanationText");
    const optionsList = document.getElementById("examCurrentOptionsList");
    const navGrid = document.getElementById("examNavigatorGrid");

    if (titleEl) {
      titleEl.textContent = exam.title || "اختبار";
    }

    if (metaEl) {
      metaEl.textContent = `المادة: ${exam.subject || ""} • بواسطة: ${exam.created_by || "مدرس"} • عدد الأسئلة: ${questions.length}`;
    }

    const answeredCount = Object.keys(examPlayerState.answers).filter(
      (k) => examPlayerState.answers[k] !== undefined
    ).length;

    if (progressFill) {
      const pct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
      progressFill.style.width = `${pct}%`;
    }

    if (navGrid) {
      navGrid.innerHTML = "";

      questions.forEach((qItem, qIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "exam-nav-num";

        const isCurrent = qIdx === idx;
        const selected = examPlayerState.answers[qIdx];
        const isAnswered = selected !== undefined;

        if (examPlayerState.submittedResult) {
          const isWrong = Number(selected) !== Number(qItem.correct_index);

          if (isWrong) {
            btn.classList.add("wrong");
          } else {
            btn.classList.add("answered");
          }
        } else if (isAnswered) {
          btn.classList.add("answered");
        }

        if (isCurrent) {
          btn.classList.add("current");
        }

        btn.textContent = String(qIdx + 1);
        btn.addEventListener("click", () => {
          examPlayerState.currentIndex = qIdx;
          renderExamPlayer();
        });

        navGrid.appendChild(btn);
      });
    }

    const q = questions[idx];

    if (!q) {
      if (qTextEl) {
        qTextEl.textContent = "لا توجد أسئلة في هذا الاختبار.";
      }

      if (optionsList) {
        optionsList.innerHTML = "";
      }

      return;
    }

    const selectedOpt = examPlayerState.answers[idx];
    const isSubmitted = Boolean(examPlayerState.submittedResult);

    if (statusBar) {
      statusBar.className = "exam-status-banner";

      if (isSubmitted) {
        const isCorrect = Number(selectedOpt) === Number(q.correct_index);
        statusBar.classList.add(isCorrect ? "correct" : "wrong");
        statusBar.textContent = isCorrect
          ? `السؤال ${idx + 1} من ${questions.length} — إجابة صحيحة`
          : `السؤال ${idx + 1} من ${questions.length} — إجابة خاطئة`;
      } else {
        statusBar.textContent =
          selectedOpt !== undefined
            ? `السؤال ${idx + 1} من ${questions.length} — تمت الإجابة`
            : `السؤال ${idx + 1} من ${questions.length} — لم تتم الإجابة`;
      }
    }

    if (qTextEl) {
      qTextEl.textContent = `${idx + 1}. ${q.question_text || ""}`;
    }

    if (explanationBox && explanationText) {
      const exp = q.explanation || q.rationale || "";

      if (isSubmitted && exp) {
        explanationText.textContent = exp;
        explanationBox.classList.remove("hidden");
      } else {
        explanationText.textContent = "";
        explanationBox.classList.add("hidden");
      }
    }

    if (optionsList) {
      optionsList.innerHTML = "";
      const opts = Array.isArray(q.options) ? q.options : [];
      const letters = ["أ", "ب", "ج", "د", "هـ"];

      opts.forEach((optText, oIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "exam-option-btn";

        if (Number(selectedOpt) === oIdx) {
          btn.classList.add("selected");
        }

        if (isSubmitted) {
          if (Number(q.correct_index) === oIdx) {
            btn.classList.add("correct");
          } else if (Number(selectedOpt) === oIdx) {
            btn.classList.add("wrong");
          }
        }

        btn.innerHTML = `
          <span class="exam-option-letter">${letters[oIdx] || oIdx + 1}</span>
          <span>${escapeHTML(optText)}</span>
        `;

        btn.addEventListener("click", () => {
          if (examPlayerState.submittedResult) {
            return;
          }

          examPlayerState.answers[idx] = oIdx;
          renderExamPlayer();
        });

        optionsList.appendChild(btn);
      });
    }

    const prevBtn = document.getElementById("examPrevBtn");
    const nextBtn = document.getElementById("examNextBtn");
    const submitBtn = document.getElementById("examSubmitBtn");

    if (prevBtn) {
      prevBtn.disabled = idx === 0;
    }

    if (nextBtn) {
      nextBtn.disabled = idx >= questions.length - 1;
    }

    if (submitBtn) {
      submitBtn.disabled = isSubmitted;
      submitBtn.textContent = isSubmitted
        ? `تم التسليم (${examPlayerState.submittedResult.score}/${examPlayerState.submittedResult.total})`
        : "تسليم الاختبار";
    }
  }

  async function submitExamPlayerAnswers({ forceSubmit = false } = {}) {
    const exam = examPlayerState.exam;

    if (!exam || !isAuthenticated() || examPlayerState.submittedResult) {
      return;
    }

    const questions = Array.isArray(exam.questions) ? exam.questions : [];

    if (!forceSubmit) {
      for (let i = 0; i < questions.length; i += 1) {
        if (examPlayerState.answers[i] === undefined) {
          showToast(`لم تقم بحل السؤال رقم ${i + 1} بعد`, "error");
          examPlayerState.currentIndex = i;
          renderExamPlayer();
          return;
        }
      }
    }

    stopExamTimer();

    let score = 0;

    questions.forEach((q, i) => {
      if (Number(examPlayerState.answers[i]) === Number(q.correct_index)) {
        score += 1;
      }
    });

    const attempt = {
      score,
      total: questions.length,
      answers: { ...examPlayerState.answers }
    };

    examAttemptsById[exam.id] = attempt;
    examPlayerState.submittedResult = attempt;
    renderExamPlayer();
    renderExams();
    showToast(`درجتك: ${score} من ${questions.length}`, "success");

    try {
      const res = await fetch(`${API_BASE_URL}/api/grades`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          exam_id: Number(exam.id),
          exam_title: exam.title || "",
          subject: exam.subject || "",
          student_name: currentUser?.full_name || "طالب",
          score,
          total: questions.length
        })
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && Array.isArray(data.grades)) {
        gradesData = data.grades;
        renderStoredExamsAndGrades();
      }
    } catch (_) {}
  }

  function bindExamPlayerControlsOnce() {
    const modal = document.getElementById("examPlayerModal");

    if (!modal || modal.dataset.bound === "true") {
      return;
    }

    modal.dataset.bound = "true";

    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        stopExamTimer();
        closeModal(modal);
      }
    });

    document.getElementById("closeExamPlayerBtn")?.addEventListener("click", () => {
      stopExamTimer();
      closeModal(modal);
    });

    document.getElementById("examPrevBtn")?.addEventListener("click", () => {
      if (examPlayerState.currentIndex > 0) {
        examPlayerState.currentIndex -= 1;
        renderExamPlayer();
      }
    });

    document.getElementById("examNextBtn")?.addEventListener("click", () => {
      const total = examPlayerState.exam?.questions?.length || 0;

      if (examPlayerState.currentIndex < total - 1) {
        examPlayerState.currentIndex += 1;
        renderExamPlayer();
      }
    });

    document.getElementById("examSubmitBtn")?.addEventListener("click", () => {
      submitExamPlayerAnswers();
    });
  }

  function openExamPlayer(exam) {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    const modal = document.getElementById("examPlayerModal");

    if (!modal) {
      showToast("نافذة الامتحان غير موجودة في الصفحة", "error");
      return;
    }

    bindExamPlayerControlsOnce();

    const saved = examAttemptsById[exam.id];
    examPlayerState.exam = exam;
    examPlayerState.currentIndex = 0;
    examPlayerState.answers = saved?.answers ? { ...saved.answers } : {};
    examPlayerState.submittedResult = saved
      ? { score: saved.score, total: saved.total }
      : null;

    modal.style.zIndex = "10000";
    renderExamPlayer();
    openModal(modal);

    if (!examPlayerState.submittedResult) {
      startExamTimer(exam.duration_minutes || exam.duration || 30);
    } else {
      stopExamTimer();
      const badge = document.getElementById("examTimerBadge");

      if (badge) {
        badge.textContent = "مكتمل";
      }
    }
  }

  function renderExams() {
    if (!examsList) {
      return;
    }

    examsList.innerHTML = "";

    if (!isAuthenticated()) {
      examsList.innerHTML = `
        <div class="question-card">
          <p class="muted">يجب تسجيل الدخول أو إنشاء حساب لعرض وحل الاختبارات.</p>
        </div>
      `;
      return;
    }

    if (!Array.isArray(examsData) || examsData.length === 0) {
      examsList.innerHTML = `
        <div class="question-card">
          <p class="muted">لا توجد اختبارات منشورة حالياً.</p>
        </div>
      `;
      return;
    }

    const canDeleteExam = canCreateExam();

    examsData.forEach((exam) => {
      const card = document.createElement("article");
      card.className = "exam-card";

      const questionsCount = Array.isArray(exam.questions) ? exam.questions.length : 0;
      const durationMins = Number(exam.duration_minutes || exam.duration || 30);
      const savedAttempt = examAttemptsById[exam.id] || null;

      card.innerHTML = `
        <div class="exam-card-banner">
          <div class="exam-card-icon">📝</div>
        </div>
        <div class="exam-card-body">
          <div class="exam-card-type">${escapeHTML(exam.subject || "اختبار")}</div>
          <h3 class="exam-card-title">${escapeHTML(exam.title || "")}</h3>
          ${exam.description ? `<p class="exam-card-desc">${escapeHTML(exam.description)}</p>` : ""}
          <div class="exam-stats-row">
            <div class="exam-stat-box">
              <span class="muted">الأسئلة</span>
              <strong>${questionsCount}</strong>
            </div>
            <div class="exam-stat-box">
              <span class="muted">المدة</span>
              <strong>${durationMins} د</strong>
            </div>
          </div>
          ${savedAttempt ? `<div class="teacher-badge" style="text-align:center;">درجتك: ${savedAttempt.score}/${savedAttempt.total}</div>` : ""}
          <div style="display:flex; gap:8px; margin-top:auto;">
            <button type="button" class="btn exam-enter-btn start-exam-btn">بدء الامتحان</button>
            ${canDeleteExam ? `<button type="button" class="btn btn-secondary btn-sm delete-exam-btn" data-exam-id="${escapeHTML(exam.id)}">حذف</button>` : ""}
          </div>
        </div>
      `;

      card.querySelector(".start-exam-btn").addEventListener("click", () => {
        openExamPlayer(exam);
      });

      const deleteBtn = card.querySelector(".delete-exam-btn");

      if (deleteBtn) {
        deleteBtn.addEventListener("click", async () => {
          if (!canCreateExam()) {
            return;
          }

          const backupExams = [...examsData];
          examsData = examsData.filter((item) => String(item.id) !== String(exam.id));
          renderExams();
          renderStoredExamsAndGrades();

          try {
            const res = await fetch(`${API_BASE_URL}/api/exams/${exam.id}`, {
              method: "DELETE",
              headers: authHeaders()
            });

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
    if (!targetId || !document.getElementById(targetId)) {
      return;
    }

    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    navButtons.forEach((b) => {
      b.classList.toggle("active", b.dataset.page === targetId);
    });

    pages.forEach((page) => {
      page.classList.toggle("active", page.id === targetId);
    });

    if (saveToStorage) {
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, targetId);
    }

    if (targetId === "logs-page" && canAccessLogsTab()) {
      renderStudentsRolesPanelVisibility();
      renderLogsTeacherVisibilityControls();
      applyLogsSubtabsVisibility();
      loadLogsDataFromBackend();
    }
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }

      activatePage(btn.dataset.page, true);
    });
  });

  const rawSavedPageId = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
  const savedPageId = rawSavedPageId === "attendance-page" ? "logs-page" : rawSavedPageId;
  const initialPageId =
    (savedPageId && document.getElementById(savedPageId) && savedPageId) ||
    document.querySelector(".page.active")?.id ||
    pages[0]?.id;

  if (initialPageId) {
    navButtons.forEach((b) => {
      b.classList.toggle("active", b.dataset.page === initialPageId);
    });

    pages.forEach((page) => {
      page.classList.toggle("active", page.id === initialPageId);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggleBtn.textContent = theme === "dark" ? "الوضع النهاري" : "الوضع الداكن";
    localStorage.setItem("smart_classroom_theme", theme);
  }

  const savedTheme = localStorage.getItem("smart_classroom_theme") || "light";
  applyTheme(savedTheme);

  themeToggleBtn.addEventListener("click", () => {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  function openTeacherModal(teacherKey) {
    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    const info = teacherSubjectsMap[teacherKey];

    if (!info) {
      return;
    }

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
      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }

      openTeacherModal(btn.dataset.teacher);
    });
  });

  closeTeacherModal.addEventListener("click", () => {
    closeModal(teacherModal);
  });

  [teacherModal, loginModal, signupModal].forEach((modalEl) => {
    if (!modalEl) {
      return;
    }

    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) {
        closeModal(modalEl);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal(teacherModal);
      closeModal(loginModal);
      closeModal(signupModal);

      const examPlayerModal = document.getElementById("examPlayerModal");

      if (examPlayerModal) {
        stopExamTimer();
        closeModal(examPlayerModal);
      }
    }
  });

  function modeLabel(mode) {
    if (mode === "on") {
      return "تشغيل يدوي";
    }

    if (mode === "off") {
      return "إيقاف يدوي";
    }

    return "تلقائي";
  }

  function updateAttendanceDisplay() {
    const localPresentCount = studentsData.filter((s) => s.present).length;
    presentValue.textContent = `${localPresentCount} / ${roomState.totalStudents}`;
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
    if (!isAuthenticated() || !canControlRoom()) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/room`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        connectionBadge.textContent = "متصل بالسيرفر";
      }
    } catch (_) {
      connectionBadge.textContent = "وضع محلي (غير متصل)";
    }
  }

  toggleFanBtn.addEventListener("click", () => {
    if (!canControlRoom()) {
      return;
    }

    roomState.fanOn = !roomState.fanOn;
    roomState.fanMode = roomState.fanOn ? "on" : "off";
    renderRoomState();
    pushRoomUpdateToBackend({ fan_mode: roomState.fanMode });
  });

  fanModeBtn.addEventListener("click", () => {
    if (!canControlRoom()) {
      return;
    }

    const order = ["auto", "on", "off"];
    const next = order[(order.indexOf(roomState.fanMode) + 1) % order.length];
    roomState.fanMode = next;

    if (next === "on") {
      roomState.fanOn = true;
    }

    if (next === "off") {
      roomState.fanOn = false;
    }

    renderRoomState();
    pushRoomUpdateToBackend({ fan_mode: roomState.fanMode });
  });

  toggleLightBtn.addEventListener("click", () => {
    if (!canControlRoom()) {
      return;
    }

    roomState.lightOn = !roomState.lightOn;
    roomState.lightMode = roomState.lightOn ? "on" : "off";
    renderRoomState();
    pushRoomUpdateToBackend({ light_mode: roomState.lightMode });
  });

  lightModeBtn.addEventListener("click", () => {
    if (!canControlRoom()) {
      return;
    }

    const order = ["auto", "on", "off"];
    const next = order[(order.indexOf(roomState.lightMode) + 1) % order.length];
    roomState.lightMode = next;

    if (next === "on") {
      roomState.lightOn = true;
    }

    if (next === "off") {
      roomState.lightOn = false;
    }

    renderRoomState();
    pushRoomUpdateToBackend({ light_mode: roomState.lightMode });
  });

  function renderStudents(filterText = "") {
    const clean = filterText.trim().toLowerCase();
    studentsGrid.innerHTML = "";

    const filtered = studentsData.filter((student) => {
      if (!clean) {
        return true;
      }

      return (
        student.name.toLowerCase().includes(clean) ||
        String(student.id).includes(clean)
      );
    });

    if (filtered.length === 0) {
      studentsGrid.innerHTML = `<p class="muted">لا يوجد طالب مطابق للبحث.</p>`;
      return;
    }

    filtered.forEach((student) => {
      const card = document.createElement("article");
      card.className = "student-card";

      const metaDiv = document.createElement("div");
      metaDiv.className = "student-meta";

      const numSpan = document.createElement("span");
      numSpan.className = "student-num";
      numSpan.textContent = `#${student.id}`;
      metaDiv.appendChild(numSpan);

      const nameDiv = document.createElement("div");
      nameDiv.className = "student-name";
      nameDiv.textContent = student.name;

      card.appendChild(metaDiv);
      card.appendChild(nameDiv);
      studentsGrid.appendChild(card);
    });
  }

  studentSearchInput.addEventListener("input", (e) => {
    if (!isAuthenticated()) {
      e.target.value = "";
      promptLoginRequired();
      return;
    }

    renderStudents(e.target.value);
  });

  function renderCurriculum() {
    curriculumGrid.innerHTML = "";

    curriculumData.forEach((item) => {
      const card = document.createElement("article");
      card.className = "curriculum-card";
      card.innerHTML = `
        <div class="curriculum-subject">${item.subject}</div>
        <div class="curriculum-lesson">${item.lesson}</div>
      `;
      curriculumGrid.appendChild(card);
    });
  }

  function renderMediaAttachmentHTML(imageData, audioData) {
    let html = "";

    if (imageData && String(imageData).startsWith("data:image/")) {
      html += `
        <div class="forum-media-block">
          <img src="${imageData}" class="forum-media-image" alt="صورة مرفقة" loading="lazy" />
        </div>
      `;
    }

    if (audioData && String(audioData).startsWith("data:audio/")) {
      html += `
        <div class="forum-media-block">
          <audio src="${audioData}" class="forum-media-audio" controls preload="none"></audio>
        </div>
      `;
    }

    return html;
  }

  function renderQuestions() {
    activeSubjectHeading.textContent = `أسئلة مادة: ${activeSubject}`;
    const list = forumData[activeSubject] || [];
    questionsList.innerHTML = "";

    if (!isAuthenticated()) {
      questionsList.innerHTML = `
        <div class="question-card">
          <p class="muted">يجب تسجيل الدخول أو إنشاء حساب لعرض أسئلة المنتدى والمشاركة فيها.</p>
        </div>
      `;
      return;
    }

    if (list.length === 0) {
      questionsList.innerHTML = `
        <div class="question-card">
          <p class="muted">لا توجد أسئلة في مادة «${escapeHTML(activeSubject)}» حتى الآن. كن أول من يسأل!</p>
        </div>
      `;
      return;
    }

    const userCanReply = canReplyForum();
    const userCanDelete = canDeleteForumItem();

    list.forEach((q, qIndex) => {
      const card = document.createElement("article");
      card.className = "question-card";

      const repliesHTML = (q.replies || [])
        .map(
          (r, rIndex) => `
          <div class="reply-item ${r.isTeacher ? "teacher-reply" : ""}">
            <div class="reply-author" style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
              <span>${escapeHTML(r.author)} ${r.isTeacher ? '<span class="teacher-badge">مدرس</span>' : ""}</span>
              ${
                userCanDelete
                  ? `<button type="button" class="btn btn-secondary btn-sm delete-reply-btn" data-qindex="${qIndex}" data-rindex="${rIndex}" data-reply-id="${r.id ?? ""}">حذف</button>`
                  : ""
              }
            </div>
            ${r.text ? `<div>${escapeHTML(r.text)}</div>` : ""}
            ${renderMediaAttachmentHTML(r.imageData, r.audioData)}
          </div>
        `
        )
        .join("");

      const replyBoxHTML = userCanReply
        ? `
          <form class="reply-form reply-form-rich" data-qindex="${qIndex}">
            <div class="reply-input-row">
              <input
                type="text"
                class="input-field reply-text-input"
                placeholder="اكتب ردك على السؤال (أو أرفق صورة / فويس)..."
              />
              <button type="submit" class="btn btn-secondary">رد</button>
            </div>
            <div class="media-actions-row">
              <label class="btn btn-secondary btn-sm media-file-label">
                إرفاق صورة
                <input type="file" accept="image/*" class="reply-image-input hidden" />
              </label>
              <button type="button" class="btn btn-secondary btn-sm reply-record-btn">تسجيل فويس</button>
              <label class="btn btn-secondary btn-sm media-file-label">
                ملف صوتي
                <input type="file" accept="audio/*" class="reply-audio-file-input hidden" />
              </label>
              <span class="record-status reply-record-status hidden"></span>
            </div>
            <div class="reply-previews-container"></div>
          </form>
        `
        : `<p class="muted" style="margin-top: 8px; font-size: 0.85rem;">الرد على الأسئلة متاح لحسابات المدرسين والإدارة فقط.</p>`;

      card.innerHTML = `
        <div class="question-meta">
          <span>بواسطة: ${escapeHTML(q.author)}</span>
          ${
            userCanDelete
              ? `<button type="button" class="btn btn-secondary btn-sm delete-question-btn" data-qindex="${qIndex}" data-question-id="${q.id ?? ""}">حذف</button>`
              : ""
          }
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
          if (!canDeleteForumItem()) {
            return;
          }

          const questionId = deleteQuestionBtn.dataset.questionId;
          const backupQuestions = [...(forumData[activeSubject] || [])];

          forumData[activeSubject].splice(qIndex, 1);
          renderQuestions();

          if (questionId) {
            try {
              const res = await fetch(`${API_BASE_URL}/api/forum/questions/${questionId}`, {
                method: "DELETE",
                headers: authHeaders()
              });

              const data = await res.json().catch(() => ({}));

              if (res.ok && Array.isArray(data.questions)) {
                forumData[activeSubject] = data.questions;
                renderQuestions();
                showToast("تم حذف السؤال", "info");
              } else if (!res.ok) {
                forumData[activeSubject] = backupQuestions;
                renderQuestions();
                showToast(extractErrorMessage(data, "تعذر حذف السؤال"), "error");
              }
            } catch (_) {
              forumData[activeSubject] = backupQuestions;
              renderQuestions();
              showToast("تعذر الاتصال بالسيرفر", "error");
            }
          }
        });
      }

      card.querySelectorAll(".delete-reply-btn").forEach((delReplyBtn) => {
        delReplyBtn.addEventListener("click", async () => {
          if (!canDeleteForumItem()) {
            return;
          }

          const rIndex = Number(delReplyBtn.dataset.rindex);
          const replyId = delReplyBtn.dataset.replyId;
          const backupReplies = [...(forumData[activeSubject]?.[qIndex]?.replies || [])];

          if (Array.isArray(forumData[activeSubject]?.[qIndex]?.replies)) {
            forumData[activeSubject][qIndex].replies.splice(rIndex, 1);
            renderQuestions();
          }

          if (replyId) {
            try {
              const res = await fetch(`${API_BASE_URL}/api/forum/replies/${replyId}`, {
                method: "DELETE",
                headers: authHeaders()
              });

              const data = await res.json().catch(() => ({}));

              if (res.ok && Array.isArray(data.questions)) {
                forumData[activeSubject] = data.questions;
                renderQuestions();
                showToast("تم حذف الرد", "info");
              } else if (!res.ok) {
                forumData[activeSubject][qIndex].replies = backupReplies;
                renderQuestions();
                showToast(extractErrorMessage(data, "تعذر حذف الرد"), "error");
              }
            } catch (_) {
              forumData[activeSubject][qIndex].replies = backupReplies;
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
          if (!replyPreviewsContainer) {
            return;
          }

          replyPreviewsContainer.innerHTML = "";

          if (replyPendingImage) {
            const wrap = document.createElement("div");
            wrap.className = "media-preview-wrap";

            const img = document.createElement("img");
            img.src = replyPendingImage;
            img.className = "forum-media-image";
            img.alt = "معاينة صورة الرد";

            const rmBtn = document.createElement("button");
            rmBtn.type = "button";
            rmBtn.className = "btn btn-secondary btn-sm";
            rmBtn.textContent = "حذف الصورة";
            rmBtn.addEventListener("click", () => {
              replyPendingImage = "";
              updateReplyMediaPreviews();
            });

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
            rmBtn.addEventListener("click", () => {
              replyPendingAudio = "";
              updateReplyMediaPreviews();
            });

            wrap.appendChild(aud);
            wrap.appendChild(rmBtn);
            replyPreviewsContainer.appendChild(wrap);
          }
        }

        const replyRecorder = createVoiceRecorderController({
          recordBtn: replyRecordBtn,
          statusEl: replyRecordStatus,
          onRecorded: (audioDataUrl) => {
            replyPendingAudio = audioDataUrl;
            updateReplyMediaPreviews();
          }
        });

        if (replyImageInput) {
          replyImageInput.addEventListener("change", async (ev) => {
            if (!isAuthenticated()) {
              replyImageInput.value = "";
              promptLoginRequired();
              return;
            }

            const file = ev.target.files?.[0];

            if (!file) {
              return;
            }

            try {
              replyPendingImage = await compressImageFileToDataURL(file);
              updateReplyMediaPreviews();
            } catch (err) {
              showToast(err.message || "تعذر تحميل الصورة", "error");
            } finally {
              replyImageInput.value = "";
            }
          });
        }

        if (replyAudioFileInput) {
          replyAudioFileInput.addEventListener("change", async (ev) => {
            if (!isAuthenticated()) {
              replyAudioFileInput.value = "";
              promptLoginRequired();
              return;
            }

            const file = ev.target.files?.[0];

            if (!file) {
              return;
            }

            try {
              replyPendingAudio = await readBlobAsDataURL(file);
              updateReplyMediaPreviews();
            } catch (err) {
              showToast(err.message || "تعذر تحميل الملف الصوتي", "error");
            } finally {
              replyAudioFileInput.value = "";
            }
          });
        }

        replyForm.addEventListener("submit", async (e) => {
          e.preventDefault();

          if (!isAuthenticated()) {
            promptLoginRequired();
            return;
          }

          if (!canReplyForum()) {
            return;
          }

          replyRecorder.cancelIfRecording();

          const textInput = replyForm.querySelector(".reply-text-input");
          const text = textInput.value.trim();
          const imageToSend = replyPendingImage;
          const audioToSend = replyPendingAudio;

          if (!text && !imageToSend && !audioToSend) {
            showToast("اكتب رداً أو أرفق صورة أو تسجيل صوتي.", "error");
            return;
          }

          const author = currentUser.full_name;
          const isTeacher = true;

          if (!Array.isArray(forumData[activeSubject])) {
            forumData[activeSubject] = [];
          }

          if (!Array.isArray(forumData[activeSubject][qIndex].replies)) {
            forumData[activeSubject][qIndex].replies = [];
          }

          const backupReplies = [...forumData[activeSubject][qIndex].replies];

          forumData[activeSubject][qIndex].replies.push({
            author,
            isTeacher,
            text,
            imageData: imageToSend || null,
            audioData: audioToSend || null
          });

          renderQuestions();

          try {
            const res = await fetch(`${API_BASE_URL}/api/forum/replies`, {
              method: "POST",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({
                subject: activeSubject,
                question_index: qIndex,
                author,
                is_teacher: isTeacher,
                text,
                image_data: imageToSend || null,
                audio_data: audioToSend || null
              })
            });

            const data = await res.json().catch(() => ({}));

            if (res.ok && Array.isArray(data.questions)) {
              forumData[activeSubject] = data.questions;
              renderQuestions();
              showToast("تم إضافة الرد بنجاح", "success");
            } else if (!res.ok) {
              forumData[activeSubject][qIndex].replies = backupReplies;
              renderQuestions();
              showToast(extractErrorMessage(data, "تعذر حفظ الرد"), "error");
            }
          } catch (_) {
            forumData[activeSubject][qIndex].replies = backupReplies;
            renderQuestions();
            showToast("تعذر الاتصال بالسيرفر أثناء حفظ الرد", "error");
          }
        });
      }

      questionsList.appendChild(card);
    });
  }

  subjectTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      if (!isAuthenticated()) {
        promptLoginRequired();
        return;
      }

      subjectTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeSubject = tab.dataset.subject;
      renderQuestions();
    });
  });

  questionForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (!isAuthenticated()) {
      promptLoginRequired();
      return;
    }

    questionRecorder.cancelIfRecording();

    const author = currentUser.full_name;
    const title = questionTitleInput.value.trim();
    const body = questionBodyInput.value.trim();
    const imageToSend = questionPendingImage;
    const audioToSend = questionPendingAudio;

    if (!title) {
      return;
    }

    if (!body && !imageToSend && !audioToSend) {
      showToast("اكتب تفاصيل السؤال أو أرفق صورة أو تسجيل صوتي.", "error");
      return;
    }

    if (!Array.isArray(forumData[activeSubject])) {
      forumData[activeSubject] = [];
    }

    const backupQuestions = [...forumData[activeSubject]];

    forumData[activeSubject].push({
      author,
      title,
      body,
      imageData: imageToSend || null,
      audioData: audioToSend || null,
      replies: []
    });

    questionTitleInput.value = "";
    questionBodyInput.value = "";
    questionPendingImage = "";
    questionPendingAudio = "";
    updateQuestionMediaPreviews();
    renderQuestions();

    try {
      const res = await fetch(`${API_BASE_URL}/api/forum/questions`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          subject: activeSubject,
          author,
          title,
          body,
          image_data: imageToSend || null,
          audio_data: audioToSend || null
        })
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && Array.isArray(data.questions)) {
        forumData[activeSubject] = data.questions;
        renderQuestions();
        showToast("تم نشر السؤال بنجاح", "success");
      } else if (!res.ok) {
        forumData[activeSubject] = backupQuestions;
        renderQuestions();
        showToast(extractErrorMessage(data, "تعذر حفظ السؤال"), "error");
      }
    } catch (_) {
      forumData[activeSubject] = backupQuestions;
      renderQuestions();
      showToast("تعذر الاتصال بالسيرفر أثناء حفظ السؤال", "error");
    }
  });

  async function syncWithBackend() {
    if (!isAuthenticated()) {
      syncPlatformAuthGate();
      return;
    }

    const todayStr = getLocalTodayISO();
    const savedLastDate = localStorage.getItem(LAST_ATTENDANCE_DATE_KEY);
    const isNewDay = Boolean(savedLastDate && savedLastDate !== todayStr);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/state?target_date=${encodeURIComponent(todayStr)}&period_number=1`,
        { headers: authHeaders() }
      );

      if (!res.ok) {
        throw new Error("Bad response");
      }

      const data = await res.json();
      connectionBadge.textContent = "متصل بالسيرفر";

      if (data.periods_attendance && typeof data.periods_attendance === "object") {
        const nextGrid = createEmptyPeriodsGrid();

        Object.keys(data.periods_attendance).forEach((pKey) => {
          const pNum = Number(pKey);

          if (!nextGrid[pNum]) {
            return;
          }

          const absentList = Array.isArray(data.periods_attendance[pKey]?.absent_students)
            ? data.periods_attendance[pKey].absent_students
            : [];
          const escapedList = Array.isArray(data.periods_attendance[pKey]?.escaped_students)
            ? data.periods_attendance[pKey].escaped_students
            : [];

          const notPresentSet = new Set([
            ...absentList.map((x) => Number(x.seat_number)),
            ...escapedList.map((x) => Number(x.seat_number))
          ]);

          studentsData.forEach((st) => {
            nextGrid[pNum][st.id] = !notPresentSet.has(st.id);
          });
        });

        periodsAttendanceGrid = nextGrid;
        syncStudentsDataWithDay();
        renderPeriodsSheetTable();
      } else if (Array.isArray(data.students_attendance)) {
        const attendanceMap = new Map(
          data.students_attendance.map((item) => [Number(item.seat_number), Boolean(item.is_present)])
        );

        studentsData.forEach((st) => {
          if (attendanceMap.has(st.id)) {
            st.present = attendanceMap.get(st.id);
            periodsAttendanceGrid[1][st.id] = st.present;
          }
        });

        syncStudentsDataWithDay();
        renderPeriodsSheetTable();
      }

      if (Array.isArray(data.attendance_days)) {
        attendanceDaysList = data.attendance_days;
      }

      if (data.room) {
        if (typeof data.room.temperature === "number") {
          roomState.temperature = data.room.temperature;
        }

        if (typeof data.room.brightness === "number") {
          roomState.brightness = data.room.brightness;
        }

        if (typeof data.room.attendance_count === "number") {
          roomState.attendanceCount = data.room.attendance_count;
        }

        if (typeof data.room.total_students === "number") {
          roomState.totalStudents = data.room.total_students;
        }

        if (data.room.fan_mode) {
          roomState.fanMode = data.room.fan_mode;
          roomState.fanOn = data.room.fan_mode === "on";
        }

        if (data.room.light_mode) {
          roomState.lightMode = data.room.light_mode;
          roomState.lightOn = data.room.light_mode === "on";
        }

        renderRoomState();
      }

      if (data.forum && typeof data.forum === "object") {
        forumData = { ...forumData, ...data.forum };
        renderQuestions();
      }

      if (Array.isArray(data.exams)) {
        examsData = data.exams;
        renderExams();
        renderStoredExamsAndGrades();
      }

      localStorage.setItem(LAST_ATTENDANCE_DATE_KEY, todayStr);
      currentAttendanceDate = todayStr;
      updateAttendanceHeaderUI();
      renderAttendanceDaysDivs();

      if (isNewDay && canToggleAttendance()) {
        resetAllStudentsPresentForNewDay(todayStr);
      }

      if (canAccessLogsTab()) {
        applyRolePermissionsUI();
      }
    } catch (_) {
      connectionBadge.textContent = "وضع محلي (غير متصل)";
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
    if (isAuthenticated()) {
      checkDayRolloverAndSync();
      syncWithBackend();
    }
  });
});
