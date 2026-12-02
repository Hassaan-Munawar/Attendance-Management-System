/**
 * Monthly Timesheet & Export Reports Module
 * Generates matrix timesheet, CSV exports, Excel spreadsheets, and print views
 * Intelligently adapts to purpose: Staff, Students, or Both
 * Fully supports subject-wise attendance taken by different teachers
 */

document.addEventListener('contextmenu', function(event) {
  event.preventDefault(); 
});

const ReportsModule = {
  currentMonth: new Date().getMonth(), // 0-indexed
  currentYear: new Date().getFullYear(),
  reportType: "staff", // "staff" or "students"
  selectedClassId: "",
  selectedSubjectId: "",
  classes: [],
  subjects: [],

  init() {
    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    this.reportType = (purpose === "students") ? "students" : "staff";
    this.setupEventListeners();
  },

  async loadReports() {
    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    const switcher = document.getElementById("report-type-switcher");
    const studentFilters = document.getElementById("report-student-filters");
    const staffBtn = document.getElementById("btn-report-type-staff");
    const stdBtn = document.getElementById("btn-report-type-students");

    if (purpose === "both") {
      if (switcher) switcher.classList.remove("hidden");
      if (this.reportType === "students") {
        if (studentFilters) studentFilters.classList.remove("hidden");
        if (stdBtn) {
          stdBtn.className = "report-type-btn px-3 py-1.5 rounded-lg text-xs font-bold border transition text-indigo-400 border-indigo-500 bg-slate-800/80";
        }
        if (staffBtn) {
          staffBtn.className = "report-type-btn px-3 py-1.5 rounded-lg text-xs font-bold border transition text-slate-400 border-transparent hover:text-slate-200";
        }
      } else {
        if (studentFilters) studentFilters.classList.add("hidden");
        if (staffBtn) {
          staffBtn.className = "report-type-btn px-3 py-1.5 rounded-lg text-xs font-bold border transition text-indigo-400 border-indigo-500 bg-slate-800/80";
        }
        if (stdBtn) {
          stdBtn.className = "report-type-btn px-3 py-1.5 rounded-lg text-xs font-bold border transition text-slate-400 border-transparent hover:text-slate-200";
        }
      }
    } else if (purpose === "students") {
      this.reportType = "students";
      if (switcher) switcher.classList.add("hidden");
      if (studentFilters) studentFilters.classList.remove("hidden");
    } else {
      this.reportType = "staff";
      if (switcher) switcher.classList.add("hidden");
      if (studentFilters) studentFilters.classList.add("hidden");
    }

    this.populateMonthYearSelectors();
    if (this.reportType === "students") {
      await this.populateStudentFilters();
    }
    await this.renderMonthlyTimesheet();
  },

  populateMonthYearSelectors() {
    const monthSelect = document.getElementById("report-month-select");
    const yearSelect = document.getElementById("report-year-select");

    if (monthSelect) {
      const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      monthSelect.innerHTML = months.map((m, idx) => `<option value="${idx}" ${idx === this.currentMonth ? "selected" : ""}>${m}</option>`).join("");
    }

    if (yearSelect) {
      const curY = new Date().getFullYear();
      yearSelect.innerHTML = `
        <option value="${curY}" ${this.currentYear === curY ? "selected" : ""}>${curY}</option>
        <option value="${curY - 1}" ${this.currentYear === curY - 1 ? "selected" : ""}>${curY - 1}</option>
      `;
    }
  },

  async populateStudentFilters() {
    const classSelect = document.getElementById("report-student-class-select");
    const subjectSelect = document.getElementById("report-student-subject-select");

    if (classSelect) {
      this.classes = await DB.getClasses();
      if (this.classes.length === 0) {
        classSelect.innerHTML = `<option value="" disabled selected class="bg-slate-950 text-slate-400">No classes created</option>`;
        this.selectedClassId = "";
      } else {
        if (!this.selectedClassId || !this.classes.some(c => c.id === this.selectedClassId)) {
          this.selectedClassId = this.classes[0].id;
        }
        let classHtml = this.classes.map(c => `
          <option value="${c.id}" class="bg-slate-950 text-white" ${this.selectedClassId === c.id ? "selected" : ""}>
            ${c.name}${c.section ? " (" + c.section + ")" : ""}
          </option>
        `).join("");
        classSelect.innerHTML = classHtml;
        classSelect.value = this.selectedClassId;
      }
    }

    if (subjectSelect) {
      const classFilter = this.selectedClassId || null;
      this.subjects = await DB.getSubjects(classFilter);
      if (this.subjects.length === 0) {
        subjectSelect.innerHTML = `<option value="" disabled selected class="bg-slate-950 text-slate-400">No subjects for selected class</option>`;
        this.selectedSubjectId = "";
      } else {
        if (!this.selectedSubjectId || !this.subjects.some(s => s.id === this.selectedSubjectId)) {
          this.selectedSubjectId = this.subjects[0].id;
        }
        let subHtml = this.subjects.map(s => {
          const teacher = s.teacher_name ? ` (${s.teacher_name})` : "";
          return `
            <option value="${s.id}" class="bg-slate-950 text-white" ${this.selectedSubjectId === s.id ? "selected" : ""}>
              ${s.name}${s.code ? " [" + s.code + "]" : ""}${teacher}
            </option>
          `;
        }).join("");
        subjectSelect.innerHTML = subHtml;
        subjectSelect.value = this.selectedSubjectId;
      }
    }
  },

  async renderMonthlyTimesheet() {
    const tableHead = document.getElementById("matrix-timesheet-head");
    const tableBody = document.getElementById("matrix-timesheet-body");
    if (!tableHead || !tableBody) return;

    tableBody.innerHTML = `<tr><td colspan="35" class="py-10 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin text-2xl text-indigo-500 mb-2"></i><p>Building monthly timesheet...</p></td></tr>`;

    const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();
    const startStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, "0")}-01`;
    const endStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

    if (this.reportType === "students") {
      // ------------------------------------------
      // STUDENT MONTHLY ATTENDANCE MATRIX (SUBJECT-WISE)
      // ------------------------------------------
      if (!this.selectedClassId || !this.selectedSubjectId) {
        tableHead.innerHTML = `
          <tr class="bg-slate-900 border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            <th class="py-3 px-3 text-left">Timesheet Status</th>
          </tr>
        `;
        tableBody.innerHTML = `
          <tr>
            <td class="py-10 text-center text-slate-400 text-xs">
              <i class="fa-solid fa-circle-exclamation text-amber-400 text-2xl mb-2 block"></i>
              Please select a specific class and subject to display the monthly attendance timesheet.
            </td>
          </tr>
        `;
        return;
      }

      let students = await DB.getStudents();
      students = students.filter(s => s.class_id === this.selectedClassId && s.status !== "inactive");

      const filters = {
        startDate: startStr,
        endDate: endStr,
        classId: this.selectedClassId,
        subjectId: this.selectedSubjectId
      };

      const monthRecords = await DB.getStudentAttendanceReport(filters);

      // Map: studentId -> (dateStr -> array of records)
      const stdRecordMap = new Map();
      monthRecords.forEach(r => {
        if (!stdRecordMap.has(r.student_id)) {
          stdRecordMap.set(r.student_id, new Map());
        }
        const dateMap = stdRecordMap.get(r.student_id);
        if (!dateMap.has(r.date)) {
          dateMap.set(r.date, []);
        }
        dateMap.get(r.date).push(r);
      });

      // 1. Build Table Header
      let headHtml = `
        <tr class="bg-slate-900 border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          <th class="py-3 px-3 text-left sticky left-0 bg-slate-900 z-10 min-w-[200px]">Student / Roll #</th>
      `;

      for (let day = 1; day <= daysInMonth; day++) {
        const dateObj = new Date(this.currentYear, this.currentMonth, day);
        const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
        headHtml += `
          <th class="py-2 px-1 text-center min-w-[28px] ${isWeekend ? 'bg-slate-800/60 text-slate-500' : 'text-slate-300'}">
            <div>${day}</div>
            <div class="text-[9px] font-normal opacity-70">${['S','M','T','W','T','F','S'][dateObj.getDay()]}</div>
          </th>
        `;
      }

      headHtml += `
          <th class="py-3 px-2 text-center text-emerald-400 bg-emerald-500/10 min-w-[40px]" title="Present">P</th>
          <th class="py-3 px-2 text-center text-amber-400 bg-amber-500/10 min-w-[40px]" title="Late">L</th>
          <th class="py-3 px-2 text-center text-rose-400 bg-rose-500/10 min-w-[40px]" title="Absent">A</th>
          <th class="py-3 px-2 text-center text-sky-400 bg-sky-500/10 min-w-[40px]" title="Excused">EX</th>
        </tr>
      `;
      tableHead.innerHTML = headHtml;

      if (students.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="35" class="py-8 text-center text-slate-500 text-xs">No students registered yet matching current filters.</td></tr>`;
        return;
      }

      // 2. Build Table Rows
      let bodyHtml = "";
      students.forEach(std => {
        let pCount = 0, lCount = 0, aCount = 0, exCount = 0;
        const stdLogs = stdRecordMap.get(std.id) || new Map();

        let rowCells = `
          <tr class="border-b border-slate-800/80 hover:bg-slate-800/30 transition-colors text-xs">
            <td class="py-2.5 px-3 sticky left-0 bg-slate-900 z-10 border-r border-slate-800">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs border border-indigo-500/30">
                  ${(std.first_name || 'S').charAt(0)}
                </div>
                <div class="truncate">
                  <div class="font-semibold text-slate-200 truncate">${std.first_name} ${std.last_name || ''}</div>
                  <div class="text-[10px] text-slate-400 font-mono">Roll ${std.roll_number || 'N/A'} • ${std.classes?.name || std.class_name || ''}</div>
                </div>
              </div>
            </td>
        `;

        for (let day = 1; day <= daysInMonth; day++) {
          const dateObj = new Date(this.currentYear, this.currentMonth, day);
          const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
          const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

          if (isWeekend) {
            rowCells += `<td class="py-2 px-1 text-center bg-slate-800/40 text-slate-600 font-mono text-[10px]">W</td>`;
            continue;
          }

          const dayLogs = stdLogs.get(dateStr) || [];
          if (dayLogs.length > 0) {
            dayLogs.forEach(r => {
              if (r.status === "present") pCount++;
              else if (r.status === "late") lCount++;
              else if (r.status === "excused") exCount++;
              else if (r.status === "absent") aCount++;
            });

            if (dayLogs.length === 1) {
              const log = dayLogs[0];
              const subName = log.subjects?.name || log.subject_name || "General";
              const teacher = log.subjects?.teacher_name || log.teacher_name || log.marked_by || "Teacher";
              const tooltip = `${dateStr} • ${subName} (${teacher}): ${log.status.toUpperCase()}${log.remarks ? " - " + log.remarks : ""}`;

              if (log.status === "present") {
                rowCells += `<td class="py-2 px-1 text-center bg-emerald-500/10 text-emerald-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">P</td>`;
              } else if (log.status === "late") {
                rowCells += `<td class="py-2 px-1 text-center bg-amber-500/15 text-amber-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">L</td>`;
              } else if (log.status === "excused") {
                rowCells += `<td class="py-2 px-1 text-center bg-sky-500/15 text-sky-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">EX</td>`;
              } else {
                rowCells += `<td class="py-2 px-1 text-center bg-rose-500/15 text-rose-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">A</td>`;
              }
            } else {
              // Multiple subject attendances recorded on this day
              const tooltip = `${dateStr} (${dayLogs.length} subjects):\n` +
                dayLogs.map(l => `• ${l.subjects?.name || l.subject_name || 'Subject'} (${l.subjects?.teacher_name || l.teacher_name || 'Teacher'}): ${l.status.toUpperCase()}`).join("\n");

              const hasAbsent = dayLogs.some(l => l.status === "absent");
              const hasLate = dayLogs.some(l => l.status === "late");
              const allPresent = dayLogs.every(l => l.status === "present");

              if (allPresent) {
                rowCells += `<td class="py-2 px-1 text-center bg-emerald-500/10 text-emerald-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">P</td>`;
              } else if (hasAbsent) {
                rowCells += `<td class="py-2 px-1 text-center bg-rose-500/15 text-rose-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">A*</td>`;
              } else if (hasLate) {
                rowCells += `<td class="py-2 px-1 text-center bg-amber-500/15 text-amber-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">L*</td>`;
              } else {
                rowCells += `<td class="py-2 px-1 text-center bg-indigo-500/15 text-indigo-400 font-bold text-[11px] cursor-pointer" title="${tooltip}">${dayLogs.length}</td>`;
              }
            }
          } else {
            const isPast = dateObj < new Date();
            if (isPast) {
              rowCells += `<td class="py-2 px-1 text-center text-slate-600 text-[10px]">-</td>`;
            } else {
              rowCells += `<td class="py-2 px-1 text-center text-slate-700 text-[10px] opacity-40">·</td>`;
            }
          }
        }

        rowCells += `
          <td class="py-2 px-2 text-center font-bold text-emerald-400 bg-emerald-500/5 font-mono">${pCount}</td>
          <td class="py-2 px-2 text-center font-bold text-amber-400 bg-amber-500/5 font-mono">${lCount}</td>
          <td class="py-2 px-2 text-center font-bold text-rose-400 bg-rose-500/5 font-mono">${aCount}</td>
          <td class="py-2 px-2 text-center font-bold text-sky-400 bg-sky-500/5 font-mono">${exCount}</td>
        </tr>
        `;

        bodyHtml += rowCells;
      });

      tableBody.innerHTML = bodyHtml;
      return;
    }

    // ------------------------------------------
    // STAFF & ENTERPRISE MONTHLY TIMESHEET
    // ------------------------------------------
    const employees = await DB.getEmployees();
    const monthRecords = await DB.getAttendance({ startDate: startStr, endDate: endStr });

    // Map: employeeId -> (dateStr -> record)
    const empRecordMap = new Map();
    monthRecords.forEach(r => {
      if (!empRecordMap.has(r.employee_id)) {
        empRecordMap.set(r.employee_id, new Map());
      }
      empRecordMap.get(r.employee_id).set(r.date, r);
    });

    // 1. Build Table Header
    let headHtml = `
      <tr class="bg-slate-900 border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
        <th class="py-3 px-3 text-left sticky left-0 bg-slate-900 z-10 min-w-[180px]">Employee</th>
    `;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(this.currentYear, this.currentMonth, day);
      const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
      headHtml += `
        <th class="py-2 px-1 text-center min-w-[28px] ${isWeekend ? 'bg-slate-800/60 text-slate-500' : 'text-slate-300'}">
          <div>${day}</div>
          <div class="text-[9px] font-normal opacity-70">${['S','M','T','W','T','F','S'][dateObj.getDay()]}</div>
        </th>
      `;
    }

    headHtml += `
        <th class="py-3 px-2 text-center text-emerald-400 bg-emerald-500/10 min-w-[40px]" title="Present">P</th>
        <th class="py-3 px-2 text-center text-amber-400 bg-amber-500/10 min-w-[40px]" title="Late">L</th>
        <th class="py-3 px-2 text-center text-rose-400 bg-rose-500/10 min-w-[40px]" title="Absent">A</th>
        <th class="py-3 px-2 text-center text-purple-400 bg-purple-500/10 min-w-[40px]" title="Leave">LV</th>
        <th class="py-3 px-2 text-center text-indigo-400 min-w-[50px]">Hours</th>
      </tr>
    `;
    tableHead.innerHTML = headHtml;

    if (employees.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="35" class="py-8 text-center text-slate-500 text-xs">No employees registered yet in Supabase.</td></tr>`;
      return;
    }

    // 2. Build Table Rows
    let bodyHtml = "";

    employees.forEach(emp => {
      let pCount = 0, lCount = 0, aCount = 0, lvCount = 0, hoursTotal = 0;
      const empLogs = empRecordMap.get(emp.id) || new Map();

      let rowCells = `
        <tr class="border-b border-slate-800/80 hover:bg-slate-800/30 transition-colors text-xs">
          <td class="py-2.5 px-3 sticky left-0 bg-slate-900 z-10 border-r border-slate-800">
            <div class="flex items-center gap-2">
              <img src="${emp.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="w-6 h-6 rounded-full object-cover">
              <div class="truncate">
                <div class="font-semibold text-slate-200 truncate">${emp.first_name} ${emp.last_name ? emp.last_name[0] + '.' : ''}</div>
                <div class="text-[10px] text-slate-400 font-mono">${emp.employee_code}</div>
              </div>
            </div>
          </td>
      `;

      for (let day = 1; day <= daysInMonth; day++) {
        const dateObj = new Date(this.currentYear, this.currentMonth, day);
        const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
        const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

        if (isWeekend) {
          rowCells += `<td class="py-2 px-1 text-center bg-slate-800/40 text-slate-600 font-mono text-[10px]">W</td>`;
          continue;
        }

        const log = empLogs.get(dateStr);
        if (log) {
          hoursTotal += parseFloat(log.total_hours) || 0;
          if (log.status === "present") {
            pCount++;
            rowCells += `<td class="py-2 px-1 text-center bg-emerald-500/10 text-emerald-400 font-bold text-[11px]" title="${dateStr}: Present">P</td>`;
          } else if (log.status === "late") {
            lCount++;
            rowCells += `<td class="py-2 px-1 text-center bg-amber-500/15 text-amber-400 font-bold text-[11px]" title="${dateStr}: Late">L</td>`;
          } else if (log.status === "half_day") {
            pCount++;
            rowCells += `<td class="py-2 px-1 text-center bg-orange-500/15 text-orange-400 font-bold text-[11px]" title="${dateStr}: Half Day">HD</td>`;
          } else if (log.status === "on_leave") {
            lvCount++;
            rowCells += `<td class="py-2 px-1 text-center bg-purple-500/15 text-purple-400 font-bold text-[11px]" title="${dateStr}: Leave">LV</td>`;
          } else {
            aCount++;
            rowCells += `<td class="py-2 px-1 text-center bg-rose-500/15 text-rose-400 font-bold text-[11px]" title="${dateStr}: Absent">A</td>`;
          }
        } else {
          const isPast = dateObj < new Date();
          if (isPast) {
            rowCells += `<td class="py-2 px-1 text-center text-slate-600 text-[10px]">-</td>`;
          } else {
            rowCells += `<td class="py-2 px-1 text-center text-slate-700 text-[10px] opacity-40">·</td>`;
          }
        }
      }

      rowCells += `
        <td class="py-2 px-2 text-center font-bold text-emerald-400 bg-emerald-500/5 font-mono">${pCount}</td>
        <td class="py-2 px-2 text-center font-bold text-amber-400 bg-amber-500/5 font-mono">${lCount}</td>
        <td class="py-2 px-2 text-center font-bold text-rose-400 bg-rose-500/5 font-mono">${aCount}</td>
        <td class="py-2 px-2 text-center font-bold text-purple-400 bg-purple-500/5 font-mono">${lvCount}</td>
        <td class="py-2 px-2 text-center font-bold text-indigo-400 font-mono">${hoursTotal.toFixed(0)}h</td>
      </tr>
      `;

      bodyHtml += rowCells;
    });

    tableBody.innerHTML = bodyHtml;
  },

  // ==========================================
  // EXPORT TO CSV
  // ==========================================
  async exportToCSV() {
    if (this.reportType === "students") {
      if (!this.selectedClassId || !this.selectedSubjectId) {
        Swal.fire({
          icon: "warning",
          title: "Selection Required",
          text: "Please select a specific class and subject before exporting."
        });
        return;
      }

      const filters = {
        classId: this.selectedClassId,
        subjectId: this.selectedSubjectId
      };

      const records = await DB.getStudentAttendanceReport(filters);
      if (records.length === 0) {
        Swal.fire({ icon: "info", title: "No Data", text: "There are no student attendance records matching the selected class and subject." });
        return;
      }

      const headers = ["Roll Number", "Student Name", "Class", "Section", "Subject / Course", "Teacher / Instructor", "Date", "Status", "Marked By", "Remarks"];
      const rows = records.map(r => {
        const std = r.students || {};
        const cls = r.classes || {};
        const sub = r.subjects || {};
        const subName = sub.name || r.subject_name || "General";
        const teacher = sub.teacher_name || r.teacher_name || r.marked_by || "Teacher";

        return [
          `"${std.roll_number || ''}"`,
          `"${std.first_name || ''} ${std.last_name || ''}"`,
          `"${cls.name || ''}"`,
          `"${cls.section || ''}"`,
          `"${subName}"`,
          `"${teacher}"`,
          `"${r.date}"`,
          `"${r.status}"`,
          `"${r.marked_by || ''}"`,
          `"${(r.remarks || '').replace(/"/g, '""')}"`
        ];
      });

      const clsObj = this.classes.find(c => c.id === this.selectedClassId);
      const subObj = this.subjects.find(s => s.id === this.selectedSubjectId);
      const clsName = clsObj ? `_${clsObj.name.replace(/[^a-zA-Z0-9]/g, '_')}` : "";
      const subName = subObj ? `_${subObj.name.replace(/[^a-zA-Z0-9]/g, '_')}` : "";

      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `student_attendance${clsName}${subName}_${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      CONFIG.playSound("success");
      Swal.fire({ icon: "success", title: "Export Complete", text: "Student CSV report downloaded successfully.", timer: 1500, showConfirmButton: false });
      return;
    }

    // Default: Staff / Enterprise
    const records = await DB.getAttendance();
    if (records.length === 0) {
      Swal.fire({ icon: "info", title: "No Data", text: "There are no attendance records to export." });
      return;
    }

    const headers = ["Employee Code", "Employee Name", "Department", "Date", "Clock In", "Clock Out", "Total Hours", "Status", "Notes"];
    const rows = records.map(r => {
      const emp = r.employee || {};
      const clockIn = r.clock_in ? new Date(r.clock_in).toLocaleTimeString() : "";
      const clockOut = r.clock_out ? new Date(r.clock_out).toLocaleTimeString() : "";
      return [
        `"${emp.employee_code || ''}"`,
        `"${emp.first_name || ''} ${emp.last_name || ''}"`,
        `"${emp.department_name || ''}"`,
        `"${r.date}"`,
        `"${clockIn}"`,
        `"${clockOut}"`,
        `"${r.total_hours || 0}"`,
        `"${r.status}"`,
        `"${(r.notes || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `attendance_report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    CONFIG.playSound("success");
    Swal.fire({ icon: "success", title: "Export Complete", text: "CSV file downloaded successfully.", timer: 1500, showConfirmButton: false });
  },

  // ==========================================
  // EXPORT TO EXCEL (.XLSX via SheetJS)
  // ==========================================
  async exportToExcel() {
    if (!window.XLSX) {
      return this.exportToCSV();
    }

    if (this.reportType === "students") {
      if (!this.selectedClassId || !this.selectedSubjectId) {
        Swal.fire({
          icon: "warning",
          title: "Selection Required",
          text: "Please select a specific class and subject before exporting."
        });
        return;
      }

      const filters = {
        classId: this.selectedClassId,
        subjectId: this.selectedSubjectId
      };

      const records = await DB.getStudentAttendanceReport(filters);
      if (records.length === 0) {
        Swal.fire({ icon: "info", title: "No Data", text: "There are no student attendance records matching the selected class and subject." });
        return;
      }

      const data = records.map(r => ({
        "Roll Number": r.students?.roll_number || "N/A",
        "Student Name": `${r.students?.first_name || ""} ${r.students?.last_name || ""}`.trim(),
        "Class": r.classes?.name || "General",
        "Section": r.classes?.section || "",
        "Subject / Course": r.subjects?.name || r.subject_name || "General",
        "Teacher / Instructor": r.subjects?.teacher_name || r.teacher_name || r.marked_by || "Teacher",
        "Date": r.date,
        "Status": (r.status || "").toUpperCase(),
        "Marked By": r.marked_by || "Teacher",
        "Remarks": r.remarks || ""
      }));

      const clsObj = this.classes.find(c => c.id === this.selectedClassId);
      const subObj = this.subjects.find(s => s.id === this.selectedSubjectId);
      const clsName = clsObj ? `_${clsObj.name.replace(/[^a-zA-Z0-9]/g, '_')}` : "";
      const subName = subObj ? `_${subObj.name.replace(/[^a-zA-Z0-9]/g, '_')}` : "";

      const worksheet = XLSX.utils.json_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Student Attendance");
      XLSX.writeFile(workbook, `Student_Attendance${clsName}${subName}_${new Date().toISOString().split("T")[0]}.xlsx`);

      CONFIG.playSound("success");
      Swal.fire({ icon: "success", title: "Export Complete", text: "Excel workbook (.xlsx) downloaded successfully.", timer: 1500, showConfirmButton: false });
      return;
    }

    // Default: Staff / Enterprise
    const records = await DB.getAttendance();
    const data = records.map(r => ({
      "Employee ID": r.employee?.employee_code || "N/A",
      "Full Name": `${r.employee?.first_name || ""} ${r.employee?.last_name || ""}`.trim(),
      "Department": r.employee?.department_name || "General",
      "Date": r.date,
      "Clock In": r.clock_in ? new Date(r.clock_in).toLocaleTimeString() : "",
      "Clock Out": r.clock_out ? new Date(r.clock_out).toLocaleTimeString() : "",
      "Total Hours": r.total_hours || 0,
      "Status": (r.status || "").toUpperCase(),
      "Notes": r.notes || ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance Report");
    XLSX.writeFile(workbook, `Attendance_Master_Report_${new Date().toISOString().split("T")[0]}.xlsx`);

    CONFIG.playSound("success");
    Swal.fire({ icon: "success", title: "Export Complete", text: "Excel workbook (.xlsx) downloaded successfully.", timer: 1500, showConfirmButton: false });
  },

  setupEventListeners() {
    const monthSelect = document.getElementById("report-month-select");
    const yearSelect = document.getElementById("report-year-select");

    if (monthSelect) {
      monthSelect.addEventListener("change", e => {
        this.currentMonth = parseInt(e.target.value, 10);
        this.renderMonthlyTimesheet();
      });
    }

    if (yearSelect) {
      yearSelect.addEventListener("change", e => {
        this.currentYear = parseInt(e.target.value, 10);
        this.renderMonthlyTimesheet();
      });
    }

    // Student Filter: Class
    const classSelect = document.getElementById("report-student-class-select");
    if (classSelect) {
      classSelect.addEventListener("change", async e => {
        this.selectedClassId = e.target.value;
        this.selectedSubjectId = "";
        await this.populateStudentFilters();
        await this.renderMonthlyTimesheet();
      });
    }

    // Student Filter: Subject
    const subjectSelect = document.getElementById("report-student-subject-select");
    if (subjectSelect) {
      subjectSelect.addEventListener("change", async e => {
        this.selectedSubjectId = e.target.value;
        await this.renderMonthlyTimesheet();
      });
    }

    // Report Type Switchers (Staff vs Students)
    const staffBtn = document.getElementById("btn-report-type-staff");
    if (staffBtn) {
      staffBtn.addEventListener("click", () => {
        this.reportType = "staff";
        this.loadReports();
      });
    }

    const stdBtn = document.getElementById("btn-report-type-students");
    if (stdBtn) {
      stdBtn.addEventListener("click", () => {
        this.reportType = "students";
        this.loadReports();
      });
    }

    const btnCsv = document.getElementById("btn-export-csv");
    if (btnCsv) {
      btnCsv.addEventListener("click", () => this.exportToCSV());
    }

    const btnXlsx = document.getElementById("btn-export-xlsx");
    if (btnXlsx) {
      btnXlsx.addEventListener("click", () => this.exportToExcel());
    }

    const btnPrint = document.getElementById("btn-print-timesheet");
    if (btnPrint) {
      btnPrint.addEventListener("click", () => window.print());
    }
  }
};

window.ReportsModule = ReportsModule;
