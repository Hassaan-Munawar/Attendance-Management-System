/**
 * Supabase Database Service Layer
 * All operations communicate directly and exclusively with Supabase Cloud Database.
 * Supports Institutional Staff/Teachers, Classroom Student Attendance, Departments, and Shifts.
 */

document.addEventListener('contextmenu', function(event) {
  event.preventDefault(); 
});

const DB = {
  async init() {
    await CONFIG.init();
  },

  checkClient() {
    if (!CONFIG.client) {
      throw new Error("Supabase is not connected. Please enter your Supabase URL and Publishable Key in Settings.");
    }
  },

  // ==========================================
  // DEPARTMENTS
  // ==========================================
  async getDepartments() {
    if (!CONFIG.client) return [];
    try {
      const { data, error } = await CONFIG.client
        .from("departments")
        .select("*")
        .order("name", { ascending: true });

      if (error) {
        console.error("Supabase getDepartments error:", error.message);
        return [];
      }
      return data || [];
    } catch (e) {
      console.error("Failed to fetch departments:", e);
      return [];
    }
  },

  async addDepartment(departmentData) {
    this.checkClient();
    const { data, error } = await CONFIG.client
      .from("departments")
      .insert([departmentData])
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteDepartment(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("departments")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // SHIFTS
  // ==========================================
  async getShifts() {
    if (!CONFIG.client) return [];
    try {
      const { data, error } = await CONFIG.client
        .from("shifts")
        .select("*")
        .order("name", { ascending: true });

      if (error) {
        console.error("Supabase getShifts error:", error.message);
        return [];
      }
      return data || [];
    } catch (e) {
      console.error("Failed to fetch shifts:", e);
      return [];
    }
  },

  async addShift(shiftData) {
    this.checkClient();
    const { data, error } = await CONFIG.client
      .from("shifts")
      .insert([shiftData])
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteShift(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("shifts")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // EMPLOYEES / TEACHERS / STAFF
  // ==========================================
  async getEmployees() {
    if (!CONFIG.client) return [];
    try {
      const { data, error } = await CONFIG.client
        .from("employees")
        .select("*, departments(name, code), shifts(name, start_time, end_time)")
        .order("first_name", { ascending: true });

      if (error) {
        console.error("Supabase getEmployees error:", error.message);
        return [];
      }

      return (data || []).map(emp => ({
        ...emp,
        department_name: emp.departments?.name || "Unassigned",
        department_code: emp.departments?.code || "GEN",
        shift_name: emp.shifts?.name || "Standard Shift",
        shift_start: emp.shifts?.start_time || "09:00:00",
        shift_end: emp.shifts?.end_time || "18:00:00"
      }));
    } catch (e) {
      console.error("Failed to fetch employees:", e);
      return [];
    }
  },

  async getEmployeeById(id) {
    if (!CONFIG.client) return null;
    try {
      const { data, error } = await CONFIG.client
        .from("employees")
        .select("*, departments(name, code), shifts(name, start_time, end_time)")
        .or(`id.eq.${id},employee_code.ilike.${id}`)
        .limit(1);

      if (error || !data || data.length === 0) return null;

      const emp = data[0];
      return {
        ...emp,
        department_name: emp.departments?.name || "Unassigned",
        department_code: emp.departments?.code || "GEN",
        shift_name: emp.shifts?.name || "Standard Shift",
        shift_start: emp.shifts?.start_time || "09:00:00",
        shift_end: emp.shifts?.end_time || "18:00:00"
      };
    } catch (e) {
      console.error("Failed to fetch employee by id:", e);
      return null;
    }
  },

  async addEmployee(employeeData) {
    this.checkClient();
    const supaData = { ...employeeData };
    delete supaData.id;

    // Sanitize foreign keys if empty string
    if (!supaData.department_id) delete supaData.department_id;
    if (!supaData.shift_id) delete supaData.shift_id;

    const { data, error } = await CONFIG.client
      .from("employees")
      .insert([supaData])
      .select("*, departments(name, code), shifts(name, start_time, end_time)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async updateEmployee(id, updates) {
    this.checkClient();
    const supaData = { ...updates };
    delete supaData.id;

    if (!supaData.department_id) supaData.department_id = null;
    if (!supaData.shift_id) supaData.shift_id = null;

    const { data, error } = await CONFIG.client
      .from("employees")
      .update(supaData)
      .eq("id", id)
      .select("*, departments(name, code), shifts(name, start_time, end_time)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteEmployee(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("employees")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // STAFF ATTENDANCE (No Location)
  // ==========================================
  async getAttendance(filters = {}) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("attendance")
        .select("*, employees(*, departments(name, code))")
        .order("date", { ascending: false });

      if (filters.date) query = query.eq("date", filters.date);
      if (filters.startDate) query = query.gte("date", filters.startDate);
      if (filters.endDate) query = query.lte("date", filters.endDate);
      if (filters.employeeId) query = query.eq("employee_id", filters.employeeId);
      if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);

      const { data, error } = await query;
      if (error) {
        console.error("Supabase getAttendance error:", error.message);
        return [];
      }

      let records = (data || []).map(r => ({
        ...r,
        employee: r.employees ? {
          ...r.employees,
          department_name: r.employees.departments?.name || "Unassigned"
        } : null
      }));

      if (filters.departmentId && filters.departmentId !== "all") {
        records = records.filter(r => r.employee && r.employee.department_id === filters.departmentId);
      }

      return records;
    } catch (e) {
      console.error("Failed to fetch attendance:", e);
      return [];
    }
  },

  async getTodayAttendance() {
    const today = new Date().toISOString().split("T")[0];
    return this.getAttendance({ date: today });
  },

  async getAttendanceForEmployeeToday(employeeId) {
    if (!CONFIG.client) return null;
    const today = new Date().toISOString().split("T")[0];
    try {
      const { data, error } = await CONFIG.client
        .from("attendance")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("date", today)
        .limit(1);

      if (error || !data || data.length === 0) return null;
      return data[0];
    } catch (e) {
      return null;
    }
  },

  async clockIn({ employeeId, verificationPhoto, notes = "" }) {
    this.checkClient();
    const today = new Date().toISOString().split("T")[0];
    const now = new Date();

    const settings = await this.getSettings();
    let graceMinutes = settings?.grace_period_minutes ?? 15;
    let workStartHour = 9;
    let workStartMinute = 0;

    if (settings?.office_start_time) {
      const parts = settings.office_start_time.split(":");
      workStartHour = parseInt(parts[0], 10) || 9;
      workStartMinute = parseInt(parts[1], 10) || 0;
    }

    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();
    const thresholdMinutes = (workStartHour * 60 + workStartMinute) + graceMinutes;

    let status = "present";
    if (currentTotalMinutes > thresholdMinutes) {
      status = "late";
    }

    const attendanceRecord = {
      employee_id: employeeId,
      date: today,
      clock_in: now.toISOString(),
      clock_out: null,
      break_minutes: 0,
      total_hours: 0,
      status: status,
      verification_photo: verificationPhoto || null,
      notes: notes || (status === "late" ? "Late clock-in recorded" : "Kiosk punch-in"),
      is_regularized: false
    };

    const { data, error } = await CONFIG.client
      .from("attendance")
      .upsert([attendanceRecord], { onConflict: "employee_id,date" })
      .select();

    if (error) throw new Error(error.message);
    return { success: true, record: data[0] };
  },

  async clockOut({ employeeId, notes = "" }) {
    this.checkClient();
    const today = new Date().toISOString().split("T")[0];
    const now = new Date();

    const { data: existingList, error: fetchErr } = await CONFIG.client
      .from("attendance")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("date", today);

    if (fetchErr || !existingList || existingList.length === 0) {
      return { success: false, message: "No Clock-In record found for today. Please clock in first!" };
    }

    const existing = existingList[0];
    if (!existing.clock_in) {
      return { success: false, message: "Clock-In timestamp missing. Cannot calculate shift duration." };
    }

    const clockIn = new Date(existing.clock_in);
    const diffMs = now - clockIn;
    const totalHours = Math.max(0, parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2)));

    const updatedNotes = notes ? (existing.notes ? existing.notes + " | " + notes : notes) : existing.notes;

    const { data, error } = await CONFIG.client
      .from("attendance")
      .update({
        clock_out: now.toISOString(),
        total_hours: totalHours,
        notes: updatedNotes
      })
      .eq("id", existing.id)
      .select();

    if (error) throw new Error(error.message);
    return { success: true, record: data[0] };
  },

  async updateAttendance(id, updates) {
    this.checkClient();
    const { data, error } = await CONFIG.client
      .from("attendance")
      .update({ ...updates, is_regularized: true })
      .eq("id", id)
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  // ==========================================
  // CLASSES / CLASSROOMS (FOR TEACHERS)
  // ==========================================
  async getClasses() {
    if (!CONFIG.client) return [];
    try {
      const { data, error } = await CONFIG.client
        .from("classes")
        .select("*")
        .order("name", { ascending: true });

      if (error) {
        console.error("Supabase getClasses error:", error.message);
        return [];
      }
      return data || [];
    } catch (e) {
      console.error("Failed to fetch classes:", e);
      return [];
    }
  },

  async addClass(classData) {
    this.checkClient();
    const supaData = { ...classData };
    delete supaData.id;

    const { data, error } = await CONFIG.client
      .from("classes")
      .insert([supaData])
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async updateClass(id, updates) {
    this.checkClient();
    const supaData = { ...updates };
    delete supaData.id;

    const { data, error } = await CONFIG.client
      .from("classes")
      .update(supaData)
      .eq("id", id)
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteClass(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("classes")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // SUBJECTS / COURSES (FOR TEACHERS)
  // ==========================================
  async getSubjects(classId = null) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("subjects")
        .select("*, classes(name, section)")
        .order("name", { ascending: true });

      if (classId && classId !== "all") {
        query = query.or(`class_id.eq.${classId},class_id.is.null`);
      }

      const { data, error } = await query;
      if (error) {
        console.warn("Supabase getSubjects warning:", error.message);
        return [];
      }
      return data || [];
    } catch (e) {
      console.warn("Failed to fetch subjects:", e);
      return [];
    }
  },

  async addSubject(subjectData) {
    this.checkClient();
    const supaData = { ...subjectData };
    delete supaData.id;
    if (!supaData.class_id) supaData.class_id = null;

    const { data, error } = await CONFIG.client
      .from("subjects")
      .insert([supaData])
      .select("*, classes(name, section)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async updateSubject(id, updates) {
    this.checkClient();
    const supaData = { ...updates };
    delete supaData.id;
    if (!supaData.class_id) supaData.class_id = null;

    const { data, error } = await CONFIG.client
      .from("subjects")
      .update(supaData)
      .eq("id", id)
      .select("*, classes(name, section)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteSubject(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("subjects")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // STUDENTS DIRECTORY
  // ==========================================
  async getStudents(classId = null) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("students")
        .select("*, classes(name, section, room_number, teacher_name)")
        .order("roll_number", { ascending: true });

      if (classId && classId !== "all") {
        query = query.eq("class_id", classId);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Supabase getStudents error:", error.message);
        return [];
      }

      return (data || []).map(std => ({
        ...std,
        class_name: std.classes ? `${std.classes.name}${std.classes.section ? " - " + std.classes.section : ""}` : "Unassigned",
        class_teacher: std.classes?.teacher_name || "Unassigned"
      }));
    } catch (e) {
      console.error("Failed to fetch students:", e);
      return [];
    }
  },

  async addStudent(studentData) {
    this.checkClient();
    const supaData = { ...studentData };
    delete supaData.id;
    if (!supaData.class_id) delete supaData.class_id;

    const { data, error } = await CONFIG.client
      .from("students")
      .insert([supaData])
      .select("*, classes(name, section)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async updateStudent(id, updates) {
    this.checkClient();
    const supaData = { ...updates };
    delete supaData.id;
    if (!supaData.class_id) supaData.class_id = null;

    const { data, error } = await CONFIG.client
      .from("students")
      .update(supaData)
      .eq("id", id)
      .select("*, classes(name, section)");

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async deleteStudent(id) {
    this.checkClient();
    const { error } = await CONFIG.client
      .from("students")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
    return true;
  },

  // ==========================================
  // STUDENT ATTENDANCE (TEACHER ROLL-CALL - SUBJECT WISE)
  // ==========================================
  async getStudentAttendance(classId, date, subjectId = null) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("student_attendance")
        .select("*, students(*), subjects(*)")
        .eq("date", date);

      if (classId) {
        query = query.eq("class_id", classId);
      }
      if (subjectId) {
        query = query.eq("subject_id", subjectId);
      }

      const { data, error } = await query;
      if (error) {
        // Fallback without subjects join if subject_id column / relation doesn't exist yet
        let fallbackQuery = CONFIG.client
          .from("student_attendance")
          .select("*, students(*)")
          .eq("date", date);
        if (classId) fallbackQuery = fallbackQuery.eq("class_id", classId);
        const { data: fbData, error: fbError } = await fallbackQuery;
        if (fbError) {
          console.error("Supabase getStudentAttendance error:", fbError.message);
          return [];
        }
        return fbData || [];
      }
      return data || [];
    } catch (e) {
      console.error("Failed to fetch student attendance:", e);
      return [];
    }
  },

  /**
   * Save / Upsert Classroom Attendance Records in Batch (Subject Wise)
   */
  async saveClassAttendance(attendanceList) {
    this.checkClient();
    if (!attendanceList || attendanceList.length === 0) {
      return { success: true, count: 0 };
    }

    const hasSubject = attendanceList.some(r => r.subject_id);
    const primaryConflict = hasSubject ? "student_id,class_id,subject_id,date" : "student_id,class_id,date";

    try {
      const { data, error } = await CONFIG.client
        .from("student_attendance")
        .upsert(attendanceList, { onConflict: primaryConflict })
        .select();

      if (error) {
        // Fallback if schema doesn't have the new composite constraint yet
        console.warn("Primary upsert conflict target failed, attempting fallback:", error.message);
        const fallbackConflict = hasSubject ? "student_id,class_id,date" : "student_id,class_id,subject_id,date";
        const { data: fbData, error: fbErr } = await CONFIG.client
          .from("student_attendance")
          .upsert(attendanceList, { onConflict: fallbackConflict })
          .select();

        if (fbErr) throw new Error(fbErr.message);
        return { success: true, count: fbData ? fbData.length : attendanceList.length };
      }

      return { success: true, count: data ? data.length : attendanceList.length };
    } catch (err) {
      throw new Error(err.message);
    }
  },

  async getStudentAttendanceReport(filters = {}) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("student_attendance")
        .select("*, students(*), classes(*), subjects(*)")
        .order("date", { ascending: false });

      if (filters.classId && filters.classId !== "all") {
        query = query.eq("class_id", filters.classId);
      }
      if (filters.subjectId && filters.subjectId !== "all") {
        query = query.eq("subject_id", filters.subjectId);
      }
      if (filters.startDate) {
        query = query.gte("date", filters.startDate);
      }
      if (filters.endDate) {
        query = query.lte("date", filters.endDate);
      }

      const { data, error } = await query;
      if (error) {
        // Fallback query if subjects join is not available
        let fallbackQuery = CONFIG.client
          .from("student_attendance")
          .select("*, students(*), classes(*)")
          .order("date", { ascending: false });

        if (filters.classId && filters.classId !== "all") {
          fallbackQuery = fallbackQuery.eq("class_id", filters.classId);
        }
        if (filters.subjectId && filters.subjectId !== "all") {
          fallbackQuery = fallbackQuery.eq("subject_id", filters.subjectId);
        }
        if (filters.startDate) fallbackQuery = fallbackQuery.gte("date", filters.startDate);
        if (filters.endDate) fallbackQuery = fallbackQuery.lte("date", filters.endDate);

        const { data: fbData, error: fbErr } = await fallbackQuery;
        if (fbErr) {
          console.error("Supabase getStudentAttendanceReport fallback error:", fbErr.message);
          return [];
        }
        return fbData || [];
      }
      return data || [];
    } catch (e) {
      console.error("Failed to fetch student attendance report:", e);
      return [];
    }
  },

  // ==========================================
  // LEAVE REQUESTS
  // ==========================================
  async getLeaveRequests(filters = {}) {
    if (!CONFIG.client) return [];
    try {
      let query = CONFIG.client
        .from("leave_requests")
        .select("*, employees(*, departments(name, code))")
        .order("created_at", { ascending: false });

      if (filters.status && filters.status !== "all") {
        query = query.eq("status", filters.status);
      }
      if (filters.employeeId) {
        query = query.eq("employee_id", filters.employeeId);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Supabase getLeaveRequests error:", error.message);
        return [];
      }

      return (data || []).map(r => ({
        ...r,
        employee: r.employees ? {
          ...r.employees,
          department_name: r.employees.departments?.name || "Unassigned"
        } : null
      }));
    } catch (e) {
      console.error("Failed to fetch leave requests:", e);
      return [];
    }
  },

  async submitLeaveRequest(request) {
    this.checkClient();
    const supaData = { ...request, status: "pending" };
    delete supaData.id;

    const { data, error } = await CONFIG.client
      .from("leave_requests")
      .insert([supaData])
      .select();

    if (error) throw new Error(error.message);
    return data && data[0] ? data[0] : null;
  },

  async updateLeaveStatus(id, status, adminComment = "") {
    this.checkClient();
    const { data, error } = await CONFIG.client
      .from("leave_requests")
      .update({
        status,
        admin_comment: adminComment,
        reviewed_at: new Date().toISOString()
      })
      .eq("id", id)
      .select();

    if (error) throw new Error(error.message);
    const leave = data && data[0] ? data[0] : null;

    if (leave && status === "approved") {
      try {
        const start = new Date(leave.start_date);
        const end = new Date(leave.end_date);
        const cur = new Date(start);

        while (cur <= end) {
          const dateStr = cur.toISOString().split("T")[0];
          const day = cur.getDay();
          if (day !== 0 && day !== 6) {
            await CONFIG.client.from("attendance").upsert([{
              employee_id: leave.employee_id,
              date: dateStr,
              clock_in: null,
              clock_out: null,
              break_minutes: 0,
              total_hours: 0,
              status: "on_leave",
              notes: `Approved Leave (${leave.leave_type})`
            }], { onConflict: "employee_id,date" });
          }
          cur.setDate(cur.getDate() + 1);
        }
      } catch (leaveSyncErr) {
        console.warn("Could not auto-generate attendance on leave approval:", leaveSyncErr);
      }
    }

    return leave;
  },

  // ==========================================
  // SETTINGS
  // ==========================================
  async getSettings() {
    if (!CONFIG.client) {
      return {
        company_name: "My Organization",
        office_start_time: "09:00:00",
        office_end_time: "18:00:00",
        grace_period_minutes: 15
      };
    }

    try {
      const { data, error } = await CONFIG.client
        .from("organization_settings")
        .select("*")
        .limit(1);

      if (!error && data && data.length > 0) return data[0];
      return {
        company_name: "My Organization",
        office_start_time: "09:00:00",
        office_end_time: "18:00:00",
        grace_period_minutes: 15
      };
    } catch (e) {
      return {
        company_name: "My Organization",
        office_start_time: "09:00:00",
        office_end_time: "18:00:00",
        grace_period_minutes: 15
      };
    }
  },

  async updateSettings(newSettings) {
    this.checkClient();
    const { data: existing } = await CONFIG.client.from("organization_settings").select("id").limit(1);

    let error;
    if (existing && existing.length > 0) {
      const res = await CONFIG.client
        .from("organization_settings")
        .update({ ...newSettings, updated_at: new Date().toISOString() })
        .eq("id", existing[0].id);
      error = res.error;
    } else {
      const res = await CONFIG.client
        .from("organization_settings")
        .insert([{ ...newSettings, updated_at: new Date().toISOString() }]);
      error = res.error;
    }

    if (error) throw new Error(error.message);
    return newSettings;
  },

  /**
   * Intelligently auto-detects the system purpose from the connected Supabase database.
   * 1. Inspects organization_settings.system_type ('students', 'corporate'/'staff', 'academic'/'both')
   * 2. If indeterminate, introspects table existence (students vs employees)
   */
  async detectDatabasePurpose() {
    if (!CONFIG.client) return null;
    try {
      // 1. Check organization_settings table for explicit system_type
      const { data: settingsData, error: settingsError } = await CONFIG.client
        .from("organization_settings")
        .select("system_type")
        .limit(1);

      if (!settingsError && settingsData && settingsData.length > 0 && settingsData[0].system_type) {
        const st = String(settingsData[0].system_type).toLowerCase().trim();
        if (st === "students" || st === "student") return "students";
        if (st === "corporate" || st === "staff" || st === "employee" || st === "employees") return "staff";
        if (st === "academic" || st === "both") return "both";
      }

      // 2. Introspect table existence via safe limit(1) queries
      const [studentsRes, employeesRes] = await Promise.all([
        CONFIG.client.from("students").select("id").limit(1),
        CONFIG.client.from("employees").select("id").limit(1)
      ]);

      const hasStudents = !studentsRes.error;
      const hasEmployees = !employeesRes.error;

      if (hasStudents && !hasEmployees) {
        return "students";
      }
      if (hasEmployees && !hasStudents) {
        return "staff";
      }
      if (hasStudents && hasEmployees) {
        return "both";
      }
    } catch (e) {
      console.warn("Could not auto-detect database purpose:", e);
    }
    return null;
  },

  /**
   * Syncs the chosen purpose back into organization_settings in Supabase
   * so other devices/sessions accessing this project will automatically detect it.
   */
  async syncDatabasePurpose(purpose) {
    if (!CONFIG.client || !purpose) return;
    try {
      const systemType = purpose === "staff" ? "corporate" : purpose === "students" ? "students" : "academic";
      const { data: existing } = await CONFIG.client.from("organization_settings").select("id").limit(1);
      if (existing && existing.length > 0) {
        await CONFIG.client
          .from("organization_settings")
          .update({ system_type: systemType, updated_at: new Date().toISOString() })
          .eq("id", existing[0].id);
      } else {
        await CONFIG.client
          .from("organization_settings")
          .insert([{ system_type: systemType, company_name: "My Organization", updated_at: new Date().toISOString() }]);
      }
    } catch (e) {
      console.warn("Could not sync purpose to organization_settings:", e);
    }
  }
};

window.DB = DB;
