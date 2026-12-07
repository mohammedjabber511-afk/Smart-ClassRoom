document.addEventListener("DOMContentLoaded", () => {
  const API_BASE_URL = "https://smart-classroom-production-84acd261.up.railway.app";
  const TOKEN_STORAGE_KEY = "smart_classroom_auth_token";
  const USER_STORAGE_KEY = "smart_classroom_auth_user";
  const ACTIVE_PAGE_STORAGE_KEY = "smart_classroom_active_page";

  const navButtons = document.querySelectorAll(".nav-btn");
  const pages = document.querySelectorAll(".page");
  const themeToggleBtn = document.getElementById("themeToggleBtn");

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

  const teacherSchedules = {
    arabic: {
      subject: "لغة عربية",
      teacher: "ايمان عزوز",
      slots: [
        "الأحد — الحصة 7",
        "الثلاثاء — الحصة 2",
        "الثلاثاء — الحصة 4",
        "الأربعاء — الحصة 1",
        "الخميس — الحصة 3"
      ]
    },
    english: {
      subject: "لغة إنجليزية",
      teacher: "محمد عبد الدايم",
      slots: [
        "الأحد — الحصة 5",
        "الأحد — الحصة 8",
        "الاثنين — الحصة 3",
        "الخميس — الحصة 5"
      ]
    },
    science: {
      subject: "علوم متكاملة",
      teacher: "بدر",
      slots: [
        "الاثنين — الحصة 1",
        "الثلاثاء — الحصة 1",
        "الثلاثاء — الحصة 6",
        "الأربعاء — الحصة 2",
        "الخميس — الحصة 7"
      ]
    },
    philosophy: {
      subject: "فلسفة ومنطق",
      teacher: "صفاء",
      slots: [
        "الأحد — الحصة 4",
        "الأربعاء — الحصة 7",
        "الخميس — الحصة 1",
        "الخميس — الحصة 2"
      ]
    },
    french: {
      subject: "لغة فرنسية",
      teacher: "ريهام",
      slots: [
        "الأحد — الحصة 3 (لغة ثانية)",
        "الأربعاء — الحصة 6 (لغة ثانية)"
      ]
    },
    german: {
      subject: "لغة ألمانية",
      teacher: "نعمة",
      slots: [
        "الأحد — الحصة 3 (لغة ثانية)",
        "الأربعاء — الحصة 6 (لغة ثانية)"
      ]
    },
    math: {
      subject: "رياضيات",
      teacher: "محمد منصور",
      slots: [
        "الأحد — الحصة 6",
        "الثلاثاء — الحصة 3",
        "الأربعاء — الحصة 3",
        "الخميس — الحصة 6"
      ]
    },
    history: {
      subject: "تاريخ",
      teacher: "احمد عبد الباقي",
      slots: [
        "الأحد — الحصة 2",
        "الاثنين — الحصة 6",
        "الثلاثاء — الحصة 7",
        "الأربعاء — الحصة 4"
      ]
    },
    programming: {
      subject: "برمجة",
      teacher: "غادة",
      slots: [
        "الأحد — الحصة 1",
        "الاثنين — الحصة 2",
        "الاثنين — الحصة 7",
        "الأربعاء — الحصة 5"
      ]
    },
    islamic: {
      subject: "تربية دينية إسلامية",
      teacher: "منى",
      slots: [
        "الاثنين — الحصة 4",
        "الاثنين — الحصة 5"
      ]
    },
    christian: {
      subject: "تربية دينية مسيحية",
      teacher: "غنية نمر",
      slots: [
        "الاثنين — الحصة 4",
        "الاثنين — الحصة 5"
      ]
    },
    pe: {
      subject: "تربية رياضية",
      teacher: "مبروك محمد",
      slots: [
        "الخميس — الحصة 4"
      ]
    }
  };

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
    { id: 1, name: "ابراهيم روماني خليفه غبريال ميخائيل", present: true },
    { id: 2, name: "ادم كريم محمد اسماعيل محمد", present: true },
    { id: 3, name: "احمد ربيعي خلف فتحي حماد", present: true },
    { id: 4, name: "احمد محمود حسن محمد", present: true },
    { id: 5, name: "بدر عبد الفتاح محمد عبد الفتاح محمد", present: true },
    { id: 6, name: "جورج فادي شكري بدروس عطيه", present: true },
    { id: 7, name: "حلمي احمد الدسوقي عزام", present: true },
    { id: 8, name: "حمزه مصطفي عدلي سيد لملوم", present: true },
    { id: 9, name: "روبير سمير ادوارد يوسف اسحق", present: true },
    { id: 10, name: "زياد احمد عبد المجيد عبد المجيد", present: true },
    { id: 11, name: "زياد احمد فهمي موسي موسي", present: true },
    { id: 12, name: "زياد محمد صلاح الشربيني المرسي 👑", present: true },
    { id: 13, name: "عبد الرحمن احمد عبد التواب", present: true },
    { id: 14, name: "عبد الرحمن محمد عبد الرحمن احمد", present: true },
    { id: 15, name: "عبد الله اسماعيل عبد الله اسماعيل البربري", present: true },
    { id: 16, name: "عمار شريف السيد", present: true },
    { id: 17, name: "عمر عبد الرحمن احمد عبد الرحمن احمد زيدان طاحون", present: true },
    { id: 18, name: "عماد الدين عصام سالم عبد المجيد", present: true },
    { id: 19, name: "لؤي ايهاب محمد عبد الحميد", present: true },
    { id: 20, name: "مازن احمد محمد عبد الراضي محمد", present: true },
    { id: 21, name: "محمد احمد كمال عرابي", present: true },
    { id: 22, name: "محمد جابر عبد الله عبد المطلب 👑", present: true },
    { id: 23, name: "محمد محمود محمد عبد العظيم 👑", present: true },
    { id: 24, name: "محمود احمد رجب محمود عبد النبي", present: true },
    { id: 25, name: "مصطفى عبد الرزاق", present: true },
    { id: 26, name: "مصطفي درويش محمد درويش", present: true },
    { id: 27, name: "مصطفي صبري عبد الرحيم ابراهيم", present: true },
    { id: 28, name: "معاذ عمرو محروس حسن سعد", present: true },
    { id: 29, name: "مينا ملاك عادل فخري اسكروس", present: true },
    { id: 30, name: "ياسين احمد خلف ابو الفضل", present: true },
    { id: 31, name: "ياسين عماد عبد عبد الفتاح", present: true },
    { id: 32, name: "يحي محمود محمد كامل", present: true },
    { id: 33, name: "يوسف صبري دسوقي حسن", present: true },
    { id: 34, name: "يوسف محسن شعبان محمد", present: true }
  ];

  const studentsGrid = document.getElementById("studentsGrid");
  const studentSearchInput = document.getElementById("studentSearchInput");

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
    { subject: "تربية دينية مسيحية", lesson: "المحبة المسيحية وقبول الآخر" }
  ];

  const curriculumGrid = document.getElementById("curriculumGrid");

  const subjectTabs = document.querySelectorAll(".subject-tab");
  const activeSubjectHeading = document.getElementById("activeSubjectHeading");
  const questionForm = document.getElementById("questionForm");
  const authorInput = document.getElementById("authorInput");
  const questionTitleInput = document.getElementById("questionTitleInput");
  const questionBodyInput = document.getElementById("questionBodyInput");
  const questionsList = document.getElementById("questionsList");

  let activeSubject = "لغة عربية";
  let forumData = {};
  curriculumData.forEach((item) => {
    forumData[item.subject] = [];
  });

  let authToken = localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  let currentUser = null;
  try {
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    currentUser = rawUser ? JSON.parse(rawUser) : null;
  } catch (_) {
    currentUser = null;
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

  function getRoleLabel(role) {
    if (role === "owner") return "مالك النظام (Owner)";
    if (role === "admin") return "مشرف (Admin)";
    if (role === "teacher") return "مدرس (Teacher)";
    return "طالب (Student)";
  }

  function canControlRoom() {
    return Boolean(currentUser && (currentUser.role === "owner" || currentUser.role === "admin"));
  }

  function canToggleAttendance() {
    return Boolean(currentUser && (currentUser.role === "owner" || currentUser.role === "admin"));
  }

  function canReplyForum() {
    return Boolean(
      currentUser &&
        (currentUser.role === "owner" || currentUser.role === "admin" || currentUser.role === "teacher")
    );
  }

  function isOwner() {
    return Boolean(currentUser && currentUser.role === "owner");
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
  }

  function authHeaders(extra = {}) {
    const headers = { ...extra };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }

  function applyRolePermissionsUI() {
    if (currentUser) {
      currentUserBadge.textContent = `${currentUser.full_name} • ${getRoleLabel(currentUser.role)}`;
      currentUserBadge.classList.remove("hidden");
      openLoginBtn.classList.add("hidden");
      openSignupBtn.classList.add("hidden");
      logoutBtn.classList.remove("hidden");
      if (authorInput && !authorInput.value.trim()) {
        authorInput.value = currentUser.full_name;
      }
    } else {
      currentUserBadge.textContent = "";
      currentUserBadge.classList.add("hidden");
      openLoginBtn.classList.remove("hidden");
      openSignupBtn.classList.remove("hidden");
      logoutBtn.classList.add("hidden");
    }

    const roomAllowed = canControlRoom();
    if (roomControlsGrid) {
      roomControlsGrid.classList.toggle("hidden", !roomAllowed);
    }
    toggleFanBtn.disabled = !roomAllowed;
    fanModeBtn.disabled = !roomAllowed;
    toggleLightBtn.disabled = !roomAllowed;
    lightModeBtn.disabled = !roomAllowed;

    if (ownerStudentsBox) {
      ownerStudentsBox.classList.toggle("hidden", !isOwner());
    }

    if (isOwner()) {
      loadOwnerDbStudents();
      loadOwnerUsers();
    }

    renderStudents(studentSearchInput ? studentSearchInput.value : "");
    renderQuestions();
  }

  async function loadOwnerDbStudents() {
    if (!isOwner() || !ownerDbStudentsList) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/students`, {
        headers: authHeaders()
      });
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
        li.textContent = `#${st.seat_number} — ${st.full_name} (${st.is_present ? "حاضر" : "غائب"})${st.email ? ` — ${st.email}` : ""}`;
        ownerDbStudentsList.appendChild(li);
      });
    } catch (_) {}
  }

  async function loadOwnerUsers() {
    if (!isOwner() || !ownerUsersRoleList) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/owner/users`, {
        headers: authHeaders()
      });
      if (!res.ok) return;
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
          if (u.role === roleVal) opt.selected = true;
          select.appendChild(opt);
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary";
        saveBtn.textContent = "حفظ الدور";
        saveBtn.addEventListener("click", async () => {
          try {
            const patchRes = await fetch(`${API_BASE_URL}/api/owner/users/${u.id}/role`, {
              method: "PATCH",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ role: select.value })
            });
            const patchData = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
              alert(extractErrorMessage(patchData, "تعذر تحديث الدور"));
              return;
            }
            if (currentUser && currentUser.id === u.id && patchData.user) {
              saveAuthSession(authToken, patchData.user);
              applyRolePermissionsUI();
            } else {
              loadOwnerUsers();
            }
          } catch (_) {
            alert("تعذر الاتصال بالسيرفر أثناء تحديث الدور");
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
      }
    } catch (_) {}
    applyRolePermissionsUI();
  }

  function openModal(modalEl) {
    if (modalEl) modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    if (modalEl) modalEl.classList.add("hidden");
  }

  openLoginBtn.addEventListener("click", () => {
    loginErrorMsg.textContent = "";
    openModal(loginModal);
  });

  closeLoginModal.addEventListener("click", () => closeModal(loginModal));

  openSignupBtn.addEventListener("click", () => {
    signupErrorMsg.textContent = "";
    openModal(signupModal);
  });

  closeSignupModal.addEventListener("click", () => closeModal(signupModal));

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
    } catch (_) {
      loginErrorMsg.textContent = "تعذر الاتصال بخادم تسجيل الدخول";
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
    } catch (_) {
      signupErrorMsg.textContent = "تعذر الاتصال بخادم إنشاء الحساب";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        headers: authHeaders()
      });
    } catch (_) {}
    saveAuthSession("", null);
    applyRolePermissionsUI();
  });

  if (ownerAddStudentForm) {
    ownerAddStudentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isOwner()) return;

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
          alert(extractErrorMessage(data, "تعذر إضافة الطالب"));
          return;
        }
        ownerAddStudentForm.reset();
        loadOwnerDbStudents();
      } catch (_) {
        alert("تعذر الاتصال بالسيرفر");
      }
    });
  }

  function activatePage(targetId, saveToStorage = true) {
    if (!targetId || !document.getElementById(targetId)) return;

    navButtons.forEach((b) => {
      b.classList.toggle("active", b.dataset.page === targetId);
    });

    pages.forEach((page) => {
      page.classList.toggle("active", page.id === targetId);
    });

    if (saveToStorage) {
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, targetId);
    }
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activatePage(btn.dataset.page, true);
    });
  });

  const savedPageId = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
  const initialPageId =
    (savedPageId && document.getElementById(savedPageId) && savedPageId) ||
    document.querySelector(".page.active")?.id ||
    pages[0]?.id;

  if (initialPageId) {
    activatePage(initialPageId, false);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggleBtn.textContent = theme === "dark" ? "الوضع النهاري" : "الوضع الداكن";
    localStorage.setItem("smart_classroom_theme", theme);
  }

  const savedTheme = localStorage.getItem("smart_classroom_theme") || "light";
  applyTheme(savedTheme);

  themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  function openTeacherModal(teacherKey) {
    const info = teacherSchedules[teacherKey];
    if (!info) return;

    teacherModalTitle.textContent = `مواعيد الأستاذ/ة ${info.teacher}`;
    teacherModalSubject.textContent = `المادة: ${info.subject}`;
    teacherSlotsList.innerHTML = "";

    info.slots.forEach((slot) => {
      const li = document.createElement("li");
      li.textContent = slot;
      teacherSlotsList.appendChild(li);
    });

    openModal(teacherModal);
  }

  document.querySelectorAll(".view-schedule-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      openTeacherModal(btn.dataset.teacher);
    });
  });

  closeTeacherModal.addEventListener("click", () => closeModal(teacherModal));

  [teacherModal, loginModal, signupModal].forEach((modalEl) => {
    if (!modalEl) return;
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
    }
  });

  function modeLabel(mode) {
    if (mode === "on") return "تشغيل يدوي";
    if (mode === "off") return "إيقاف يدوي";
    return "تلقائي";
  }

  function updateAttendanceDisplay() {
    const localPresentCount = studentsData.filter((s) => s.present).length;
    const displayCount =
      typeof roomState.attendanceCount === "number" ? roomState.attendanceCount : localPresentCount;
    presentValue.textContent = `${displayCount} / ${roomState.totalStudents}`;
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
    if (!canControlRoom()) {
      alert("التحكم في حالة الفصل متاح للـ Owner والـ Admin فقط");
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
    if (!canControlRoom()) return;
    roomState.fanOn = !roomState.fanOn;
    roomState.fanMode = roomState.fanOn ? "on" : "off";
    renderRoomState();
    pushRoomUpdateToBackend({ fan_mode: roomState.fanMode });
  });

  fanModeBtn.addEventListener("click", () => {
    if (!canControlRoom()) return;
    const order = ["auto", "on", "off"];
    const next = order[(order.indexOf(roomState.fanMode) + 1) % order.length];
    roomState.fanMode = next;
    if (next === "on") roomState.fanOn = true;
    if (next === "off") roomState.fanOn = false;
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
    const next = order[(order.indexOf(roomState.lightMode) + 1) % order.length];
    roomState.lightMode = next;
    if (next === "on") roomState.lightOn = true;
    if (next === "off") roomState.lightOn = false;
    renderRoomState();
    pushRoomUpdateToBackend({ light_mode: roomState.lightMode });
  });

  async function toggleStudentAttendance(student, buttonEl) {
    if (!canToggleAttendance()) return;

    const previousPresent = student.present;
    const previousCount = roomState.attendanceCount;
    const nextPresent = !student.present;

    student.present = nextPresent;
    roomState.attendanceCount = studentsData.filter((s) => s.present).length;
    renderStudents(studentSearchInput ? studentSearchInput.value : "");
    renderRoomState();

    if (buttonEl) buttonEl.disabled = true;

    try {
      const res = await fetch(`${API_BASE_URL}/api/students/${student.id}/attendance`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ is_present: nextPresent })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        student.present = previousPresent;
        roomState.attendanceCount = previousCount;
        renderStudents(studentSearchInput ? studentSearchInput.value : "");
        renderRoomState();
        alert(extractErrorMessage(data, "تعذر تحديث حالة حضور الطالب"));
        return;
      }

      if (data.student && typeof data.student.is_present === "boolean") {
        student.present = data.student.is_present;
      }
      if (data.room && typeof data.room.attendance_count === "number") {
        roomState.attendanceCount = data.room.attendance_count;
      }
      if (data.room && typeof data.room.total_students === "number") {
        roomState.totalStudents = data.room.total_students;
      }
      connectionBadge.textContent = "متصل بالسيرفر";
      renderStudents(studentSearchInput ? studentSearchInput.value : "");
      renderRoomState();
      if (isOwner()) {
        loadOwnerDbStudents();
      }
    } catch (_) {
      student.present = previousPresent;
      roomState.attendanceCount = previousCount;
      connectionBadge.textContent = "وضع محلي (غير متصل)";
      renderStudents(studentSearchInput ? studentSearchInput.value : "");
      renderRoomState();
      alert("تعذر الاتصال بالسيرفر لتحديث الحضور");
    } finally {
      if (buttonEl) buttonEl.disabled = false;
    }
  }

  function renderStudents(filterText = "") {
    const clean = filterText.trim().toLowerCase();
    studentsGrid.innerHTML = "";

    const filtered = studentsData.filter((student) => {
      if (!clean) return true;
      return (
        student.name.toLowerCase().includes(clean) ||
        String(student.id).includes(clean)
      );
    });

    if (filtered.length === 0) {
      studentsGrid.innerHTML = `<p class="muted">لا يوجد طالب مطابق للبحث.</p>`;
      return;
    }

    const allowToggle = canToggleAttendance();

    filtered.forEach((student) => {
      const card = document.createElement("article");
      card.className = "student-card";

      const metaDiv = document.createElement("div");
      metaDiv.className = "student-meta";

      const numSpan = document.createElement("span");
      numSpan.className = "student-num";
      numSpan.textContent = `#${student.id}`;

      const tagSpan = document.createElement("span");
      tagSpan.className = `attendance-tag ${student.present ? "present" : "absent"}`;
      tagSpan.textContent = student.present ? "حاضر" : "غائب";

      metaDiv.appendChild(numSpan);
      metaDiv.appendChild(tagSpan);

      const nameDiv = document.createElement("div");
      nameDiv.className = "student-name";
      nameDiv.textContent = student.name;

      card.appendChild(metaDiv);
      card.appendChild(nameDiv);

      if (allowToggle) {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = `btn ${student.present ? "btn-secondary" : "btn-primary"}`;
        toggleBtn.style.marginTop = "10px";
        toggleBtn.style.padding = "6px 10px";
        toggleBtn.style.fontSize = "0.85rem";
        toggleBtn.textContent = student.present ? "تحديد كغائب" : "تحديد كحاضر";
        toggleBtn.addEventListener("click", () => toggleStudentAttendance(student, toggleBtn));
        card.appendChild(toggleBtn);
      }

      studentsGrid.appendChild(card);
    });

    updateAttendanceDisplay();
  }

  studentSearchInput.addEventListener("input", (e) => {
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

  function escapeHTML(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function renderQuestions() {
    activeSubjectHeading.textContent = `أسئلة مادة: ${activeSubject}`;
    const list = forumData[activeSubject] || [];
    questionsList.innerHTML = "";

    if (list.length === 0) {
      questionsList.innerHTML = `
        <div class="question-card">
          <p class="muted">لا توجد أسئلة في مادة «${escapeHTML(activeSubject)}» حتى الآن. كن أول من يسأل!</p>
        </div>
      `;
      return;
    }

    const userCanReply = canReplyForum();

    list.forEach((q, qIndex) => {
      const card = document.createElement("article");
      card.className = "question-card";

      const repliesHTML = (q.replies || [])
        .map(
          (r) => `
          <div class="reply-item ${r.isTeacher ? "teacher-reply" : ""}">
            <div class="reply-author">${escapeHTML(r.author)} ${r.isTeacher ? "• مدرس" : ""}</div>
            <div>${escapeHTML(r.text)}</div>
          </div>
        `
        )
        .join("");

      const replyBoxHTML = userCanReply
        ? `
          <form class="reply-form" data-qindex="${qIndex}">
            <input
              type="text"
              class="input-field reply-text-input"
              placeholder="اكتب ردك على السؤال..."
              required
            />
            <button type="submit" class="btn btn-secondary">رد</button>
          </form>
        `
        : `<p class="muted" style="margin-top: 8px; font-size: 0.85rem;">الرد على الأسئلة متاح لحسابات المدرسين والإدارة فقط.</p>`;

      card.innerHTML = `
        <div class="question-header">
          <h3 class="question-title">${escapeHTML(q.title)}</h3>
          <span class="question-author">بواسطة: ${escapeHTML(q.author)}</span>
        </div>
        <p class="question-body">${escapeHTML(q.body)}</p>
        <div class="replies-list">${repliesHTML}</div>
        ${replyBoxHTML}
      `;

      const replyForm = card.querySelector(".reply-form");
      if (replyForm) {
        replyForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!canReplyForum()) return;

          const textInput = replyForm.querySelector(".reply-text-input");
          const text = textInput.value.trim();
          if (!text) return;

          const author = currentUser.full_name;
          const isTeacher = true;

          if (!Array.isArray(forumData[activeSubject])) {
            forumData[activeSubject] = [];
          }
          if (!Array.isArray(forumData[activeSubject][qIndex].replies)) {
            forumData[activeSubject][qIndex].replies = [];
          }

          forumData[activeSubject][qIndex].replies.push({
            author,
            isTeacher,
            text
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
                text
              })
            });
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data.questions)) {
                forumData[activeSubject] = data.questions;
                renderQuestions();
              }
            }
          } catch (_) {}
        });
      }

      questionsList.appendChild(card);
    });
  }

  subjectTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      subjectTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeSubject = tab.dataset.subject;
      renderQuestions();
    });
  });

  questionForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const author =
      (currentUser && currentUser.full_name) ||
      authorInput.value.trim() ||
      "طالب";
    const title = questionTitleInput.value.trim();
    const body = questionBodyInput.value.trim();

    if (!title || !body) return;

    if (!Array.isArray(forumData[activeSubject])) {
      forumData[activeSubject] = [];
    }

    forumData[activeSubject].unshift({
      author,
      title,
      body,
      replies: []
    });

    questionTitleInput.value = "";
    questionBodyInput.value = "";
    renderQuestions();

    try {
      const res = await fetch(`${API_BASE_URL}/api/forum/questions`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          subject: activeSubject,
          author,
          title,
          body
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.questions)) {
          forumData[activeSubject] = data.questions;
          renderQuestions();
        }
      }
    } catch (_) {}
  });

  async function syncWithBackend() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/state`);
      if (!res.ok) throw new Error("Bad response");
      const data = await res.json();

      connectionBadge.textContent = "متصل بالسيرفر";

      if (Array.isArray(data.students_attendance)) {
        const attendanceMap = new Map(
          data.students_attendance.map((item) => [Number(item.seat_number), Boolean(item.is_present)])
        );
        studentsData.forEach((st) => {
          if (attendanceMap.has(st.id)) {
            st.present = attendanceMap.get(st.id);
          }
        });
        renderStudents(studentSearchInput ? studentSearchInput.value : "");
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
    } catch (_) {
      connectionBadge.textContent = "وضع محلي (غير متصل)";
    }
  }

  renderRoomState();
  renderStudents();
  renderCurriculum();
  renderQuestions();
  applyRolePermissionsUI();
  verifyExistingSession();
  syncWithBackend();
});
