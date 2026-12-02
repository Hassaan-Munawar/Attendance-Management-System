/**
 * Analytics & Data Visualization Module
 * Directly visualizes live Supabase attendance logs with Chart.js
 * Intelligently adapts to purpose: Staff, Students, or Both
 * Fully supports subject-wise attendance overview for students
 */

document.addEventListener('contextmenu', function(event) {
  event.preventDefault(); 
});

const AnalyticsModule = {
  trendChartInstance: null,
  distributionChartInstance: null,
  departmentChartInstance: null,
  selectedDashboardSubjectId: "",
  currentDashboardMode: "staff",
  hasSetupListeners: false,

  getDashboardMode() {
    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    if (purpose === "students") return "students";
    if (purpose === "staff") return "staff";
    return this.currentDashboardMode || "staff";
  },

  async setDashboardMode(mode) {
    this.currentDashboardMode = mode;
    this.updateDashboardModeUI();
    await this.initCharts();
  },

  updateDashboardModeUI() {
    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    const switcher = document.getElementById("dashboard-mode-switcher");
    const btnStaff = document.getElementById("btn-dashboard-mode-staff");
    const btnStudents = document.getElementById("btn-dashboard-mode-students");
    const mode = this.getDashboardMode();

    if (switcher) {
      if (purpose === "both") {
        switcher.classList.remove("hidden");
        if (mode === "staff") {
          btnStaff?.classList.add("bg-indigo-600", "text-white", "shadow-md", "shadow-indigo-600/30");
          btnStaff?.classList.remove("text-slate-400", "hover:text-slate-200");
          btnStudents?.classList.remove("bg-indigo-600", "text-white", "shadow-md", "shadow-indigo-600/30");
          btnStudents?.classList.add("text-slate-400", "hover:text-slate-200");
        } else {
          btnStudents?.classList.add("bg-indigo-600", "text-white", "shadow-md", "shadow-indigo-600/30");
          btnStudents?.classList.remove("text-slate-400", "hover:text-slate-200");
          btnStaff?.classList.remove("bg-indigo-600", "text-white", "shadow-md", "shadow-indigo-600/30");
          btnStaff?.classList.add("text-slate-400", "hover:text-slate-200");
        }
      } else {
        switcher.classList.add("hidden");
      }
    }

    // Toggle Subject Dropdown container visibility based on mode
    const subjectFilterContainer = document.getElementById("dashboard-student-subject-filter-container");
    if (subjectFilterContainer) {
      if (mode === "students") {
        subjectFilterContainer.classList.remove("hidden");
      } else {
        subjectFilterContainer.classList.add("hidden");
      }
    }

    // Update Action Buttons 1 & 2
    const btn1 = document.getElementById("dashboard-header-btn-1");
    const btn2 = document.getElementById("dashboard-header-btn-2");
    if (mode === "students") {
      if (btn1) {
        btn1.innerHTML = `<i class="fa-solid fa-graduation-cap"></i> <span>Students</span>`;
        btn1.dataset.targetView = "students";
      }
      if (btn2) {
        btn2.innerHTML = `<i class="fa-solid fa-chalkboard-user"></i> <span>Roll Call</span>`;
        btn2.dataset.targetView = "classroom";
      }
    } else {
      if (btn1) {
        btn1.innerHTML = `<i class="fa-solid fa-list-check"></i> <span>Daily Logs</span>`;
        btn1.dataset.targetView = "attendance";
      }
      if (btn2) {
        btn2.innerHTML = `<i class="fa-solid fa-qrcode"></i> <span>Kiosk</span>`;
        btn2.dataset.targetView = "kiosk";
      }
    }
  },

  async initCharts() {
    this.setupEventListeners();
    this.updateDashboardModeUI();
    await this.populateDashboardSubjectFilter();
    await this.renderDashboardKPIs();
    await this.renderAttendanceTrendsChart();
    await this.renderDistributionChart();
    await this.renderDepartmentChart();
    await this.renderSubjectOverviewCards();
  },

  setupEventListeners() {
    if (this.hasSetupListeners) return;
    const filter = document.getElementById("dashboard-student-subject-filter");
    if (filter) {
      filter.addEventListener("change", async (e) => {
        this.selectedDashboardSubjectId = e.target.value;
        await this.renderDashboardKPIs();
        await this.renderAttendanceTrendsChart();
        await this.renderDistributionChart();
      });
    }

    const btnStaff = document.getElementById("btn-dashboard-mode-staff");
    if (btnStaff) {
      btnStaff.addEventListener("click", () => this.setDashboardMode("staff"));
    }

    const btnStudents = document.getElementById("btn-dashboard-mode-students");
    if (btnStudents) {
      btnStudents.addEventListener("click", () => this.setDashboardMode("students"));
    }

    this.hasSetupListeners = true;
  },

  async populateDashboardSubjectFilter() {
    const container = document.getElementById("dashboard-student-subject-filter-container");
    const select = document.getElementById("dashboard-student-subject-filter");
    const mode = this.getDashboardMode();

    if (!select || !container) return;

    if (mode === "staff") {
      container.classList.add("hidden");
      return;
    }

    container.classList.remove("hidden");
    const subjects = await DB.getSubjects();
    if (subjects.length === 0) {
      select.innerHTML = `<option value="" disabled selected class="bg-slate-950 text-slate-400">No subjects created yet</option>`;
      this.selectedDashboardSubjectId = "";
      return;
    }

    // Default to first subject if not set or if set to "all" or invalid
    if (!this.selectedDashboardSubjectId || this.selectedDashboardSubjectId === "all" || !subjects.some(s => s.id === this.selectedDashboardSubjectId)) {
      this.selectedDashboardSubjectId = subjects[0].id;
    }

    // Notice: NO "All Subjects (Combined)" option anywhere!
    let html = subjects.map(s => {
      const teacher = s.teacher_name ? ` - ${s.teacher_name}` : "";
      const code = s.code ? ` [${s.code}]` : "";
      return `<option value="${s.id}" class="bg-slate-950 text-white" ${this.selectedDashboardSubjectId === s.id ? 'selected' : ''}>${s.name}${code}${teacher}</option>`;
    }).join("");
    select.innerHTML = html;
    select.value = this.selectedDashboardSubjectId;
  },

  async renderDashboardKPIs() {
    const mode = this.getDashboardMode();
    const today = new Date().toISOString().split("T")[0];

    const elTotalStaff = document.getElementById("kpi-total-staff");
    const elPresent = document.getElementById("kpi-present-today");
    const elLate = document.getElementById("kpi-late-today");
    const elLeaves = document.getElementById("kpi-leaves-today");
    const elRate = document.getElementById("kpi-attendance-rate");
    const elRateBar = document.getElementById("kpi-attendance-bar");
    const subtitle = document.getElementById("dashboard-subtitle");
    const feedTitle = document.getElementById("dashboard-feed-title");

    const kpiTotalLabel = document.getElementById("kpi-total-staff-label") || elTotalStaff?.closest(".glass-panel")?.querySelector("p");
    const kpiTotalSub = document.getElementById("kpi-total-staff-sub");
    const kpiTotalIcon = document.getElementById("kpi-total-staff-icon");

    const kpiLeaveLabel = document.getElementById("kpi-leaves-today-label") || elLeaves?.closest(".glass-panel")?.querySelector("p");
    const kpiLeaveSub = document.getElementById("kpi-leaves-today-sub");
    const kpiLateSub = document.getElementById("kpi-late-today-sub");

    if (mode === "students") {
      // ------------------------------------------
      // STUDENT ATTENDANCE DASHBOARD METRICS
      // ------------------------------------------
      if (subtitle) subtitle.textContent = "Live subject-wise student attendance and classroom metrics";
      if (feedTitle) feedTitle.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span><span>Today's Student Roll-Calls</span>`;

      const subjects = await DB.getSubjects();
      if (!this.selectedDashboardSubjectId || this.selectedDashboardSubjectId === "all" || !subjects.some(s => s.id === this.selectedDashboardSubjectId)) {
        if (subjects.length > 0) {
          this.selectedDashboardSubjectId = subjects[0].id;
        } else {
          this.selectedDashboardSubjectId = "";
        }
      }

      const select = document.getElementById("dashboard-student-subject-filter");
      if (select && this.selectedDashboardSubjectId && select.value !== this.selectedDashboardSubjectId) {
        select.value = this.selectedDashboardSubjectId;
      }

      const curSubject = subjects.find(s => s.id === this.selectedDashboardSubjectId);
      const allStudents = await DB.getStudents();
      const activeStudents = allStudents.filter(s => s.status !== "inactive");

      // Calculate total students of this specified subject only!
      let subjectStudents = [];
      let subjectRecords = [];

      if (this.selectedDashboardSubjectId) {
        subjectRecords = await DB.getStudentAttendanceReport({ subjectId: this.selectedDashboardSubjectId });
        const recordStudentIds = new Set(subjectRecords.map(r => r.student_id));

        if (curSubject?.class_id) {
          // If subject is linked to a class, active students in that class belong to this subject,
          // plus any students who have roll-call records under this subject
          subjectStudents = activeStudents.filter(s => s.class_id === curSubject.class_id || recordStudentIds.has(s.id));
        } else {
          // General / unlinked subject:
          if (recordStudentIds.size > 0) {
            subjectStudents = activeStudents.filter(s => recordStudentIds.has(s.id));
          } else {
            subjectStudents = activeStudents;
          }
        }
      }

      const totalSubjectStudents = subjectStudents.length;
      const subjectName = curSubject ? curSubject.name : "Subject";
      const teacherName = curSubject?.teacher_name ? ` • ${curSubject.teacher_name}` : "";

      // Total Students Heading and Subtitle
      if (kpiTotalLabel) kpiTotalLabel.textContent = curSubject ? `Total Students (${curSubject.name})` : "Total Students";
      if (kpiTotalIcon) kpiTotalIcon.className = "fa-solid fa-graduation-cap";
      if (kpiTotalSub) {
        const clsBadge = curSubject?.classes?.name ? ` [${curSubject.classes.name}${curSubject.classes.section ? ' (' + curSubject.classes.section + ')' : ''}]` : '';
        kpiTotalSub.innerHTML = curSubject
          ? `<span class="text-indigo-400 font-semibold mr-1.5"><i class="fa-solid fa-book-open"></i> Subject:</span> ${curSubject.name}${clsBadge}${teacherName}`
          : `<span class="text-indigo-400 font-semibold mr-1.5"><i class="fa-solid fa-graduation-cap"></i> Profiles:</span> Active in Database`;
      }

      // Today's records for this specified subject
      const todayRecords = subjectRecords.filter(r => r.date === today);
      const presentList = todayRecords.filter(a => a.status === "present" || a.status === "late");
      const lateList = todayRecords.filter(a => a.status === "late");
      const absentList = todayRecords.filter(a => a.status === "absent" || a.status === "excused");

      // Denominator is the total students of that specified subject
      const denominator = Math.max(totalSubjectStudents, todayRecords.length, 1);
      const rate = todayRecords.length > 0 ? Math.round((presentList.length / denominator) * 100) : 0;

      if (kpiLeaveLabel) kpiLeaveLabel.textContent = "Absent / Excused";
      if (kpiLateSub) {
        kpiLateSub.innerHTML = `<span class="text-amber-400 font-semibold mr-1.5"><i class="fa-solid fa-clock"></i> Roll Call:</span> Marked Late Today`;
      }
      if (kpiLeaveSub) {
        kpiLeaveSub.innerHTML = `<span class="text-purple-400 font-semibold mr-1.5"><i class="fa-solid fa-user-xmark"></i> Status:</span> ${todayRecords.length > 0 ? 'Recorded in Roll Call' : 'No roll-call today'}`;
      }

      if (elTotalStaff) elTotalStaff.textContent = totalSubjectStudents;
      if (elPresent) elPresent.textContent = presentList.length;
      if (elLate) elLate.textContent = lateList.length;
      if (elLeaves) elLeaves.textContent = absentList.length;
      if (elRate) elRate.textContent = `${rate}%`;
      if (elRateBar) elRateBar.style.width = `${rate}%`;

      this.renderStudentActivityFeed(todayRecords);
      return;
    }

    // ------------------------------------------
    // STAFF & ENTERPRISE DASHBOARD METRICS
    // ------------------------------------------
    if (subtitle) subtitle.textContent = "Live workforce attendance and punctuality metrics";
    if (feedTitle) feedTitle.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span><span>Today's Clock Activity</span>`;

    if (kpiTotalLabel) kpiTotalLabel.textContent = "Total Staff";
    if (kpiTotalIcon) kpiTotalIcon.className = "fa-solid fa-users";
    if (kpiTotalSub) {
      kpiTotalSub.innerHTML = `<span class="text-indigo-400 font-semibold mr-1.5"><i class="fa-solid fa-id-badge"></i> Profiles:</span> Active in Database`;
    }

    if (kpiLeaveLabel) kpiLeaveLabel.textContent = "Approved Leave";
    if (kpiLateSub) {
      kpiLateSub.innerHTML = `<span class="text-amber-400 font-semibold mr-1.5"><i class="fa-solid fa-triangle-exclamation"></i> Shift:</span> Exceeded Grace`;
    }
    if (kpiLeaveSub) {
      kpiLeaveSub.innerHTML = `<span class="text-purple-400 font-semibold mr-1.5"><i class="fa-solid fa-plane-departure"></i> Vacation:</span> Authorized Absence`;
    }

    const employees = await DB.getEmployees();
    const activeEmployees = employees.filter(e => e.status !== "inactive");
    const totalStaff = activeEmployees.length;

    const todayAttendance = await DB.getAttendance({ date: today });

    const presentList = todayAttendance.filter(a => a.status === "present" || a.status === "late" || a.status === "half_day");
    const lateList = todayAttendance.filter(a => a.status === "late");
    const leaveList = todayAttendance.filter(a => a.status === "on_leave");

    const rate = totalStaff > 0 ? Math.round((presentList.length / totalStaff) * 100) : 0;

    if (elTotalStaff) elTotalStaff.textContent = totalStaff;
    if (elPresent) elPresent.textContent = presentList.length;
    if (elLate) elLate.textContent = lateList.length;
    if (elLeaves) elLeaves.textContent = leaveList.length;
    if (elRate) elRate.textContent = `${rate}%`;
    if (elRateBar) elRateBar.style.width = `${rate}%`;

    this.renderActivityFeed(todayAttendance);
  },

  renderActivityFeed(todayRecords) {
    const feed = document.getElementById("dashboard-activity-feed");
    if (!feed) return;

    const recentPunches = todayRecords
      .filter(r => r.clock_in)
      .sort((a, b) => new Date(b.clock_in) - new Date(a.clock_in))
      .slice(0, 6);

    if (recentPunches.length === 0) {
      feed.innerHTML = `
        <div class="py-6 text-center text-slate-500 text-xs">
          <i class="fa-regular fa-clock text-2xl mb-1 opacity-40"></i>
          <p>No punches recorded yet today</p>
        </div>
      `;
      return;
    }

    feed.innerHTML = recentPunches.map(r => {
      const emp = r.employee || {};
      const timeStr = new Date(r.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const isLate = r.status === "late";

      return `
        <div class="flex items-center justify-between py-2 border-b border-slate-800/80 text-xs last:border-0">
          <div class="flex items-center gap-2.5">
            <img src="${emp.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}"
                 class="w-7 h-7 rounded-full object-cover border border-slate-700">
            <div>
              <div class="font-semibold text-slate-200">${emp.first_name || 'Staff'} ${emp.last_name || ''}</div>
              <div class="text-[10px] text-slate-400">${emp.department_name || 'Department'}</div>
            </div>
          </div>
          <div class="text-right">
            <span class="font-mono font-medium text-slate-300">${timeStr}</span>
            <span class="block text-[10px] uppercase font-bold ${isLate ? 'text-amber-400' : 'text-emerald-400'}">${r.status}</span>
          </div>
        </div>
      `;
    }).join("");
  },

  renderStudentActivityFeed(todayRecords) {
    const feed = document.getElementById("dashboard-activity-feed");
    if (!feed) return;

    const recent = [...todayRecords].slice(0, 6);

    if (recent.length === 0) {
      feed.innerHTML = `
        <div class="py-6 text-center text-slate-500 text-xs">
          <i class="fa-solid fa-chalkboard-user text-2xl mb-1 opacity-40"></i>
          <p>No student roll-calls recorded today</p>
        </div>
      `;
      return;
    }

    feed.innerHTML = recent.map(r => {
      const std = r.students || {};
      const cls = r.classes || {};
      const subName = r.subjects?.name || r.subject_name || "";
      const teacher = r.subjects?.teacher_name || r.teacher_name || r.marked_by || "";
      const isLate = r.status === "late";
      const isAbsent = r.status === "absent";
      const isExcused = r.status === "excused";
      const statusColor = isLate ? 'text-amber-400' : (isAbsent || isExcused) ? 'text-rose-400' : 'text-emerald-400';

      return `
        <div class="flex items-center justify-between py-2 border-b border-slate-800/80 text-xs last:border-0">
          <div class="flex items-center gap-2.5">
            <div class="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs border border-indigo-500/30">
              ${(std.first_name || 'S').charAt(0)}
            </div>
            <div>
              <div class="font-semibold text-slate-200">${std.first_name || 'Student'} ${std.last_name || ''}</div>
              <div class="text-[10px] text-slate-400">
                ${cls.name || 'Class'}${subName ? ' • <span class="text-indigo-400 font-medium">' + subName + '</span>' : ''} • Roll ${std.roll_number || 'N/A'}
              </div>
            </div>
          </div>
          <div class="text-right">
            <span class="block text-[10px] uppercase font-bold ${statusColor}">${r.status}</span>
            ${teacher ? `<span class="block text-[9px] text-slate-500">By ${teacher}</span>` : ''}
          </div>
        </div>
      `;
    }).join("");
  },

  // ==========================================
  // 10-DAY ATTENDANCE TREND CHART
  // ==========================================
  async renderAttendanceTrendsChart() {
    const ctx = document.getElementById("attendanceTrendChart");
    if (!ctx) return;

    if (this.trendChartInstance) {
      this.trendChartInstance.destroy();
    }

    const mode = this.getDashboardMode();

    // Group records by last 10 work days
    const daysMap = new Map();
    const today = new Date();

    for (let i = 9; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      if (d.getDay() !== 0 && d.getDay() !== 6) { // skip weekends
        const dStr = d.toISOString().split("T")[0];
        const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        daysMap.set(dStr, { label, present: 0, late: 0, absent: 0 });
      }
    }

    if (mode === "students") {
      const startStr = Array.from(daysMap.keys())[0] || today.toISOString().split("T")[0];
      const endStr = today.toISOString().split("T")[0];
      const filters = { startDate: startStr, endDate: endStr };
      if (this.selectedDashboardSubjectId) {
        filters.subjectId = this.selectedDashboardSubjectId;
      }
      const records = await DB.getStudentAttendanceReport(filters);

      records.forEach(r => {
        if (daysMap.has(r.date)) {
          const item = daysMap.get(r.date);
          if (r.status === "present") item.present++;
          else if (r.status === "late") item.late++;
          else if (r.status === "absent" || r.status === "excused") item.absent++;
        }
      });
    } else {
      const allRecords = await DB.getAttendance();
      allRecords.forEach(r => {
        if (daysMap.has(r.date)) {
          const item = daysMap.get(r.date);
          if (r.status === "present") item.present++;
          else if (r.status === "late") item.late++;
          else if (r.status === "absent") item.absent++;
        }
      });
    }

    const labels = Array.from(daysMap.values()).map(v => v.label);
    const presentData = Array.from(daysMap.values()).map(v => v.present);
    const lateData = Array.from(daysMap.values()).map(v => v.late);
    const absentData = Array.from(daysMap.values()).map(v => v.absent);

    this.trendChartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Present (On-Time)",
            data: presentData,
            backgroundColor: "#10b981",
            borderRadius: 6,
            barPercentage: 0.7,
            categoryPercentage: 0.7
          },
          {
            label: "Late Arrivals",
            data: lateData,
            backgroundColor: "#f59e0b",
            borderRadius: 6,
            barPercentage: 0.7,
            categoryPercentage: 0.7
          },
          {
            label: "Absent",
            data: absentData,
            backgroundColor: "#f43f5e",
            borderRadius: 6,
            barPercentage: 0.7,
            categoryPercentage: 0.7
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "top",
            labels: { color: "#94a3b8", font: { size: 11, family: "Plus Jakarta Sans, sans-serif" }, usePointStyle: true, boxWidth: 8 }
          },
          tooltip: {
            backgroundColor: "#1e293b",
            titleColor: "#f1f5f9",
            bodyColor: "#cbd5e1",
            borderColor: "#334155",
            borderWidth: 1,
            padding: 10
          }
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: "#64748b", font: { size: 11 } }
          },
          y: {
            stacked: true,
            grid: { color: "#1e293b" },
            ticks: { color: "#64748b", stepSize: 1, font: { size: 11 } }
          }
        }
      }
    });
  },

  // ==========================================
  // STATUS DISTRIBUTION (DOUGHNUT)
  // ==========================================
  async renderDistributionChart() {
    const ctx = document.getElementById("attendanceDistributionChart");
    if (!ctx) return;

    if (this.distributionChartInstance) {
      this.distributionChartInstance.destroy();
    }

    const mode = this.getDashboardMode();
    const today = new Date().toISOString().split("T")[0];

    if (mode === "students") {
      const filters = { startDate: today, endDate: today };
      if (this.selectedDashboardSubjectId) {
        filters.subjectId = this.selectedDashboardSubjectId;
      }
      const todayRecords = await DB.getStudentAttendanceReport(filters);
      let present = 0, late = 0, absent = 0, excused = 0;

      todayRecords.forEach(r => {
        if (r.status === "present") present++;
        else if (r.status === "late") late++;
        else if (r.status === "absent") absent++;
        else if (r.status === "excused") excused++;
      });

      const totalPunches = present + late + absent + excused;

      this.distributionChartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
          labels: ["Present", "Late", "Absent", "Excused"],
          datasets: [{
            data: totalPunches > 0 ? [present, late, absent, excused] : [0, 0, 0, 0],
            backgroundColor: ["#10b981", "#f59e0b", "#ef4444", "#38bdf8"],
            borderColor: "#0f172a",
            borderWidth: 3,
            hoverOffset: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "74%",
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: "#94a3b8", font: { size: 11 }, usePointStyle: true, boxWidth: 8, padding: 12 }
            },
            tooltip: {
              backgroundColor: "#1e293b",
              titleColor: "#f1f5f9",
              bodyColor: "#cbd5e1"
            }
          }
        }
      });
      return;
    }

    // Staff or Both (when in staff mode)
    const todayRecords = await DB.getAttendance({ date: today });
    let present = 0, late = 0, halfDay = 0, absent = 0, leave = 0;

    todayRecords.forEach(r => {
      if (r.status === "present") present++;
      else if (r.status === "late") late++;
      else if (r.status === "half_day") halfDay++;
      else if (r.status === "absent") absent++;
      else if (r.status === "on_leave") leave++;
    });

    const totalPunches = present + late + halfDay + absent + leave;

    this.distributionChartInstance = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["On Time", "Late", "Half Day", "Absent", "Leave"],
        datasets: [{
          data: totalPunches > 0 ? [present, late, halfDay, absent, leave] : [0, 0, 0, 0, 0],
          backgroundColor: ["#10b981", "#f59e0b", "#f97316", "#ef4444", "#a855f7"],
          borderColor: "#0f172a",
          borderWidth: 3,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "74%",
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: "#94a3b8", font: { size: 11 }, usePointStyle: true, boxWidth: 8, padding: 12 }
          },
          tooltip: {
            backgroundColor: "#1e293b",
            titleColor: "#f1f5f9",
            bodyColor: "#cbd5e1"
          }
        }
      }
    });
  },

  // ==========================================
  // SUBJECT / DEPARTMENT PERFORMANCE BARS
  // ==========================================
  async renderDepartmentChart() {
    const ctx = document.getElementById("departmentAttendanceChart");
    if (!ctx) return;

    if (this.departmentChartInstance) {
      this.departmentChartInstance.destroy();
    }

    const mode = this.getDashboardMode();

    if (mode === "students") {
      const titleEl = document.getElementById("overview-breakdown-title");
      const subEl = document.getElementById("overview-breakdown-sub");
      if (titleEl) titleEl.textContent = "Subject Attendance Performance Overview";
      if (subEl) subEl.textContent = "Overall attendance compliance rate grouped by each subject / course";

      const subjects = await DB.getSubjects();
      const allRecords = await DB.getStudentAttendanceReport();

      if (subjects.length === 0) {
        const classes = await DB.getClasses();
        const classStats = classes.map(cls => {
          const clsRecords = allRecords.filter(r => r.class_id === cls.id);
          const total = clsRecords.length;
          const present = clsRecords.filter(r => r.status === "present" || r.status === "late").length;
          const rate = total > 0 ? Math.round((present / total) * 100) : 0;
          return { name: cls.name + (cls.section ? ` (${cls.section})` : ""), rate };
        });

        this.departmentChartInstance = new Chart(ctx, {
          type: "bar",
          data: {
            labels: classStats.map(c => c.name),
            datasets: [{
              label: "Attendance Rate %",
              data: classStats.map(c => c.rate),
              backgroundColor: "#10b981",
              borderRadius: 6,
              barPercentage: 0.6
            }]
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (item) => ` ${item.raw}% attendance compliance` } }
            },
            scales: {
              x: { min: 0, max: 100, grid: { color: "#1e293b" }, ticks: { color: "#64748b", callback: v => `${v}%` } },
              y: { grid: { display: false }, ticks: { color: "#94a3b8" } }
            }
          }
        });
        return;
      }

      // Group by subject!
      const subjectStats = subjects.map(sub => {
        const subRecords = allRecords.filter(r => r.subject_id === sub.id || (r.subject_name && r.subject_name.toLowerCase() === sub.name.toLowerCase()));
        const total = subRecords.length;
        const present = subRecords.filter(r => r.status === "present" || r.status === "late").length;
        const rate = total > 0 ? Math.round((present / total) * 100) : 0;
        const teacherTag = sub.teacher_name ? ` (${sub.teacher_name})` : "";
        return {
          id: sub.id,
          name: `${sub.name}${teacherTag}`,
          shortName: sub.name,
          teacher: sub.teacher_name || "Teacher",
          total,
          present,
          rate
        };
      });

      this.departmentChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
          labels: subjectStats.map(s => s.name),
          datasets: [{
            label: "Subject Attendance Rate %",
            data: subjectStats.map(s => s.rate),
            backgroundColor: subjectStats.map(s => s.rate >= 80 ? "#10b981" : s.rate >= 60 ? "#f59e0b" : "#ef4444"),
            borderRadius: 6,
            barPercentage: 0.6
          }]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (item) => ` ${item.raw}% compliance (${subjectStats[item.dataIndex].present}/${subjectStats[item.dataIndex].total} logs)`
              }
            }
          },
          scales: {
            x: {
              min: 0,
              max: 100,
              grid: { color: "#1e293b" },
              ticks: { color: "#64748b", callback: v => `${v}%`, font: { size: 10 } }
            },
            y: {
              grid: { display: false },
              ticks: { color: "#cbd5e1", font: { size: 11, weight: "500" } }
            }
          }
        }
      });
      return;
    }

    // Staff mode (or Both in staff mode)
    const titleEl = document.getElementById("overview-breakdown-title");
    const subEl = document.getElementById("overview-breakdown-sub");
    if (titleEl) titleEl.textContent = "Department Compliance Performance";
    if (subEl) subEl.textContent = "Attendance rate grouped by organizational division";

    const depts = await DB.getDepartments();
    const employees = await DB.getEmployees();
    const allAttendance = await DB.getAttendance();

    const deptStats = depts.map(dept => {
      const deptEmps = employees.filter(e => e.department_id === dept.id);
      const empIds = new Set(deptEmps.map(e => e.id));
      const deptRecords = allAttendance.filter(a => empIds.has(a.employee_id));

      const total = deptRecords.length;
      const present = deptRecords.filter(a => a.status === "present" || a.status === "late").length;
      const rate = total > 0 ? Math.round((present / total) * 100) : 0;

      return { name: dept.name, rate };
    });

    this.departmentChartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: deptStats.map(d => d.name),
        datasets: [{
          label: "Attendance Rate %",
          data: deptStats.map(d => d.rate),
          backgroundColor: "#6366f1",
          borderRadius: 6,
          barPercentage: 0.6
        }]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => ` ${item.raw}% attendance compliance`
            }
          }
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            grid: { color: "#1e293b" },
            ticks: { color: "#64748b", callback: v => `${v}%` }
          },
          y: {
            grid: { display: false },
            ticks: { color: "#94a3b8" }
          }
        }
      }
    });
  },

  // ==========================================
  // SUBJECT-WISE ATTENDANCE OVERVIEW CARDS
  // ==========================================
  async renderSubjectOverviewCards() {
    const section = document.getElementById("dashboard-subject-overview-section");
    const container = document.getElementById("dashboard-subject-cards-container");
    const mode = this.getDashboardMode();

    if (!section || !container) return;

    if (mode === "staff") {
      section.classList.add("hidden");
      return;
    }

    section.classList.remove("hidden");

    const subjects = await DB.getSubjects();
    if (subjects.length === 0) {
      container.innerHTML = `
        <div class="col-span-full p-6 text-center border border-dashed border-slate-800 rounded-2xl bg-slate-900/30">
          <i class="fa-solid fa-book-open text-3xl text-slate-600 mb-2 block"></i>
          <p class="text-xs text-slate-400">No subjects / courses registered yet.</p>
          <button onclick="StudentModule.openAddSubjectModal()" class="mt-2 text-xs text-indigo-400 hover:text-indigo-300 font-semibold underline">
            + Create First Subject
          </button>
        </div>
      `;
      return;
    }

    const allRecords = await DB.getStudentAttendanceReport();
    const today = new Date().toISOString().split("T")[0];

    container.innerHTML = subjects.map(sub => {
      const subRecords = allRecords.filter(r => r.subject_id === sub.id || (r.subject_name && r.subject_name.toLowerCase() === sub.name.toLowerCase()));
      const totalMarks = subRecords.length;
      const present = subRecords.filter(r => r.status === "present" || r.status === "late").length;
      const late = subRecords.filter(r => r.status === "late").length;
      const absent = subRecords.filter(r => r.status === "absent").length;
      const rate = totalMarks > 0 ? Math.round((present / totalMarks) * 100) : 0;

      // Today's attendance for this subject
      const todaySubRecords = subRecords.filter(r => r.date === today);
      const todayCount = todaySubRecords.length;
      const todayP = todaySubRecords.filter(r => r.status === "present" || r.status === "late").length;

      const rateColor = rate >= 80 ? "text-emerald-400" : rate >= 60 ? "text-amber-400" : "text-rose-400";
      const barColor = rate >= 80 ? "bg-emerald-500" : rate >= 60 ? "bg-amber-500" : "bg-rose-500";
      const clsName = sub.classes ? `${sub.classes.name}${sub.classes.section ? " (" + sub.classes.section + ")" : ""}` : "All Classes";

      return `
        <div class="glass-panel p-4 rounded-2xl border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between gap-3 bg-slate-900/40">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <h4 class="font-bold text-sm text-white">${sub.name}</h4>
                <div class="flex items-center gap-2 mt-1">
                  ${sub.code ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/30">${sub.code}</span>` : ""}
                  <span class="text-[11px] text-slate-400 flex items-center gap-1">
                    <i class="fa-solid fa-school text-slate-500 text-[10px]"></i> ${clsName}
                  </span>
                </div>
              </div>
              <div class="text-right">
                <span class="text-base font-extrabold ${rateColor} font-mono">${rate}%</span>
                <span class="block text-[9px] uppercase tracking-wider text-slate-500">Compliance</span>
              </div>
            </div>

            <!-- Rate Bar -->
            <div class="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div class="${barColor} h-full rounded-full transition-all duration-500" style="width: ${rate}%"></div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-center text-xs">
              <div class="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/60">
                <span class="block text-[10px] text-slate-400">Present</span>
                <span class="font-bold text-emerald-400 font-mono">${present}</span>
              </div>
              <div class="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/60">
                <span class="block text-[10px] text-slate-400">Late</span>
                <span class="font-bold text-amber-400 font-mono">${late}</span>
              </div>
              <div class="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/60">
                <span class="block text-[10px] text-slate-400">Absent</span>
                <span class="font-bold text-rose-400 font-mono">${absent}</span>
              </div>
            </div>

            <!-- Teacher Info -->
            <div class="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
              <span class="flex items-center gap-1.5 truncate">
                <i class="fa-solid fa-chalkboard-user text-indigo-400"></i>
                <strong class="text-slate-200 truncate">${sub.teacher_name || "Unassigned"}</strong>
              </span>
              <span class="text-[10px] font-mono text-slate-500 flex-shrink-0">
                ${todayCount > 0 ? `<span class="text-emerald-400">Today: ${todayP}/${todayCount}</span>` : 'No roll-call today'}
              </span>
            </div>
          </div>

          <div class="pt-2 border-t border-slate-800/60 flex items-center gap-2">
            <button onclick="StudentModule.selectSubjectForRollCall('${sub.id}', '${sub.class_id || ""}')"
                    class="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 transition flex items-center justify-center gap-1.5 active:scale-95">
              <i class="fa-solid fa-clipboard-user text-[11px]"></i> <span>Take Attendance</span>
            </button>
            <button onclick="AnalyticsModule.filterDashboardBySubject('${sub.id}')"
                    class="py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition active:scale-95"
                    title="Filter dashboard overview by this subject">
              <i class="fa-solid fa-filter text-[11px]"></i>
            </button>
          </div>
        </div>
      `;
    }).join("");
  },

  async filterDashboardBySubject(subjectId) {
    this.currentDashboardMode = "students";
    this.selectedDashboardSubjectId = subjectId;
    this.updateDashboardModeUI();
    await this.populateDashboardSubjectFilter();
    const filter = document.getElementById("dashboard-student-subject-filter");
    if (filter) filter.value = subjectId;
    await this.renderDashboardKPIs();
    await this.renderAttendanceTrendsChart();
    await this.renderDistributionChart();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

window.AnalyticsModule = AnalyticsModule;
