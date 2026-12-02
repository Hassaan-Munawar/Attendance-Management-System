/**
 * Main Application Orchestrator
 * Controls navigation, Supabase connectivity, database initialization, teacher & student workflows, and view routing
 */

document.addEventListener('contextmenu', function(event) {
  event.preventDefault(); 
});

const App = {
  currentView: "dashboard",

  async init() {
    console.log("Initializing Attendance Management System...");

    // 1. Initialize Configuration & Database (Web Crypto AES-GCM)
    const isConnected = await CONFIG.init();
    if (!isConnected) {
      console.warn("Supabase credentials not configured. Redirecting to welcome & setup page.");
      window.location.replace("welcome.html");
      return;
    }

    await DB.init();

    // 2. Apply and Synchronize System Purpose (Cloud Database Schema Auto-Detection)
    let purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    try {
      const detected = await DB.detectDatabasePurpose();
      if (detected) {
        purpose = detected;
        CONFIG.setPurpose(purpose);
      }
    } catch (e) {
      console.warn("Could not auto-detect purpose on startup:", e);
    }
    this.applySystemPurpose(purpose);

    // 3. Setup Top-bar Connection Badge, Dynamic UI Visibility, and Nav
    this.updateConnectionBadge();
    this.updateConnectionUI();
    this.setupNavigation();
    this.setupSettingsView();

    // 4. Initialize Child Modules
    AttendanceModule.init();
    EmployeeModule.init();
    await StudentModule.init();
    LeaveModule.init();
    ReportsModule.init();

    // 5. Load live Supabase data for staff and students
    await this.refreshAllData();

    // 6. Route to requested hash or dashboard
    const hash = window.location.hash.replace("#", "");
    const validViews = ["dashboard", "dashboard-students", "dashboard-staff", "kiosk", "attendance", "employees", "classroom", "students", "leaves", "reports", "settings"];
    if (hash && validViews.includes(hash)) {
      this.switchView(hash);
    } else {
      this.switchView("dashboard");
    }

    console.log("Attendance Management System ready.");
  },

  async refreshAllData() {
    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";

    if (purpose !== "students") {
      await EmployeeModule.loadEmployees();
      await AttendanceModule.populateEmployeeSelect();
      await AttendanceModule.refreshDailyAttendanceTable();
    }
    if (purpose !== "staff") {
      await StudentModule.refreshData();
    }
    await this.refreshDashboardStats();
  },

  showSetupNotification() {
    const banner = document.getElementById("unconfigured-alert-banner");
    if (banner) banner.classList.remove("hidden");
  },

  hideSetupNotification() {
    const banner = document.getElementById("unconfigured-alert-banner");
    if (banner) banner.classList.add("hidden");
  },

  // ==========================================
  // VIEW ROUTING
  // ==========================================
  switchView(viewName) {
    if (viewName === "dashboard-students") {
      if (window.AnalyticsModule) AnalyticsModule.currentDashboardMode = "students";
      viewName = "dashboard";
    } else if (viewName === "dashboard-staff") {
      if (window.AnalyticsModule) AnalyticsModule.currentDashboardMode = "staff";
      viewName = "dashboard";
    }

    const purpose = CONFIG.getPurpose ? CONFIG.getPurpose() : "both";
    const staffOnlyViews = ["kiosk", "attendance", "employees", "leaves"];
    const studentOnlyViews = ["classroom", "students"];

    if (purpose === "staff" && studentOnlyViews.includes(viewName)) {
      viewName = "dashboard";
    } else if (purpose === "students" && staffOnlyViews.includes(viewName)) {
      viewName = "dashboard";
    }

    this.currentView = viewName;
    window.location.hash = viewName;

    // Toggle navigation buttons
    document.querySelectorAll(".nav-link").forEach(link => {
      if (link.dataset.view === viewName) {
        link.classList.add("bg-indigo-600", "text-white", "shadow-lg", "shadow-indigo-500/20");
        link.classList.remove("text-slate-400", "hover:bg-slate-800", "hover:text-slate-200");
      } else {
        link.classList.remove("bg-indigo-600", "text-white", "shadow-lg", "shadow-indigo-500/20");
        link.classList.add("text-slate-400", "hover:bg-slate-800", "hover:text-slate-200");
      }
    });

    // Toggle content panels
    document.querySelectorAll(".view-section").forEach(section => {
      if (section.id === `view-${viewName}`) {
        section.classList.remove("hidden");
      } else {
        section.classList.add("hidden");
      }
    });

    // View specific hooks
    if (viewName === "dashboard") {
      this.refreshDashboardStats();
    } else if (viewName === "kiosk") {
      AttendanceModule.populateEmployeeSelect();
    } else if (viewName === "attendance") {
      AttendanceModule.refreshDailyAttendanceTable();
    } else if (viewName === "employees") {
      EmployeeModule.loadEmployees();
    } else if (viewName === "classroom") {
      StudentModule.loadClassroomRoster();
    } else if (viewName === "students") {
      StudentModule.renderStudentDirectory();
      StudentModule.renderClassesList();
      StudentModule.renderSubjectsList();
    } else if (viewName === "leaves") {
      LeaveModule.loadLeaves();
    } else if (viewName === "reports") {
      ReportsModule.loadReports();
    } else if (viewName === "settings") {
      this.populateSettingsForm();
      this.updateConnectionUI();
    }

    // Scroll to top of content
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  async refreshDashboardStats() {
    await AnalyticsModule.initCharts();
  },

  updateConnectionBadge() {
    const badge = document.getElementById("header-connection-badge");
    if (!badge) return;

    if (CONFIG.isConfigured()) {
      badge.className = "px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-2 cursor-pointer hover:bg-emerald-500/20 transition";
      badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Supabase Connected`;
    } else {
      badge.className = "px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-2 cursor-pointer hover:bg-amber-500/20 transition";
      badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400"></span> Disconnected (Setup Required)`;
    }
  },

  /**
   * Toggles database credentials card vs setup inputs.
   * If database is connected, Test Connection & Save Database buttons MUST NOT appear.
   */
  updateConnectionUI() {
    const connectedCard = document.getElementById("db-connected-card");
    const setupForm = document.getElementById("db-setup-form");
    const displayUrl = document.getElementById("display-connected-url");
    const displayKey = document.getElementById("display-connected-key");

    if (CONFIG.isConfigured()) {
      // Connected State: Hide setup form & buttons; show secure status card
      if (setupForm) setupForm.classList.add("hidden");
      if (connectedCard) connectedCard.classList.remove("hidden");

      if (displayUrl) displayUrl.textContent = CONFIG.currentUrl;
      if (displayKey) {
        displayKey.textContent = CONFIG.maskKey(CONFIG.currentKey);
        displayKey.dataset.masked = "true";
      }
    } else {
      // Disconnected State: Show setup inputs, test button, and save button
      if (connectedCard) connectedCard.classList.add("hidden");
      if (setupForm) setupForm.classList.remove("hidden");

      const urlInput = document.getElementById("settings-supabase-url");
      const keyInput = document.getElementById("settings-supabase-key");
      if (urlInput) urlInput.value = CONFIG.currentUrl || "";
      if (keyInput) keyInput.value = CONFIG.currentKey || "";
    }
  },

  // ==========================================
  // SYSTEM PURPOSE & WORKSPACE ADAPTATION
  // ==========================================
  applySystemPurpose(purpose = "both") {
    if (CONFIG.setPurpose) {
      CONFIG.setPurpose(purpose);
    }

    const navSectionAcademic = document.getElementById("nav-section-academic");
    const navItemClassroom = document.getElementById("nav-item-classroom");
    const navItemStudents = document.getElementById("nav-item-students");

    const navItemKiosk = document.getElementById("nav-item-kiosk");
    const navItemAttendance = document.getElementById("nav-item-attendance");
    const navItemEmployees = document.getElementById("nav-item-employees");
    const navItemLeaves = document.getElementById("nav-item-leaves");

    const dashboardBtn1 = document.getElementById("dashboard-header-btn-1");
    const dashboardBtn2 = document.getElementById("dashboard-header-btn-2");

    if (purpose === "staff") {
      // Hide academic modules
      if (navSectionAcademic) navSectionAcademic.classList.add("hidden");
      if (navItemClassroom) navItemClassroom.classList.add("hidden");
      if (navItemStudents) navItemStudents.classList.add("hidden");

      // Show staff modules
      if (navItemKiosk) navItemKiosk.classList.remove("hidden");
      if (navItemAttendance) navItemAttendance.classList.remove("hidden");
      if (navItemEmployees) navItemEmployees.classList.remove("hidden");
      if (navItemLeaves) navItemLeaves.classList.remove("hidden");

      this.updateQuickActionButton("kiosk", "Clock In / Out", "fa-stopwatch");

      if (dashboardBtn1) {
        dashboardBtn1.innerHTML = `<i class="fa-solid fa-list-check"></i> <span>Daily Logs</span>`;
        dashboardBtn1.dataset.targetView = "attendance";
      }
      if (dashboardBtn2) {
        dashboardBtn2.innerHTML = `<i class="fa-solid fa-qrcode"></i> <span>Kiosk</span>`;
        dashboardBtn2.dataset.targetView = "kiosk";
      }
    } else if (purpose === "students") {
      // Show academic modules
      if (navSectionAcademic) navSectionAcademic.classList.remove("hidden");
      if (navItemClassroom) navItemClassroom.classList.remove("hidden");
      if (navItemStudents) navItemStudents.classList.remove("hidden");

      // Hide staff modules
      if (navItemKiosk) navItemKiosk.classList.add("hidden");
      if (navItemAttendance) navItemAttendance.classList.add("hidden");
      if (navItemEmployees) navItemEmployees.classList.add("hidden");
      if (navItemLeaves) navItemLeaves.classList.add("hidden");

      this.updateQuickActionButton("classroom", "Roll Call", "fa-chalkboard-user");

      if (dashboardBtn1) {
        dashboardBtn1.innerHTML = `<i class="fa-solid fa-graduation-cap"></i> <span>Students</span>`;
        dashboardBtn1.dataset.targetView = "students";
      }
      if (dashboardBtn2) {
        dashboardBtn2.innerHTML = `<i class="fa-solid fa-chalkboard-user"></i> <span>Roll Call</span>`;
        dashboardBtn2.dataset.targetView = "classroom";
      }
    } else {
      // Both: Show all modules
      if (navSectionAcademic) navSectionAcademic.classList.remove("hidden");
      if (navItemClassroom) navItemClassroom.classList.remove("hidden");
      if (navItemStudents) navItemStudents.classList.remove("hidden");

      if (navItemKiosk) navItemKiosk.classList.remove("hidden");
      if (navItemAttendance) navItemAttendance.classList.remove("hidden");
      if (navItemEmployees) navItemEmployees.classList.remove("hidden");
      if (navItemLeaves) navItemLeaves.classList.remove("hidden");

      this.updateQuickActionButton("kiosk", "Clock In / Out", "fa-stopwatch");

      if (dashboardBtn1) {
        dashboardBtn1.innerHTML = `<i class="fa-solid fa-list-check"></i> <span>Daily Logs</span>`;
        dashboardBtn1.dataset.targetView = "attendance";
      }
      if (dashboardBtn2) {
        dashboardBtn2.innerHTML = `<i class="fa-solid fa-qrcode"></i> <span>Kiosk</span>`;
        dashboardBtn2.dataset.targetView = "kiosk";
      }
    }

    // Sync radio inputs in Settings view
    document.querySelectorAll('input[name="settings-system-purpose"]').forEach(radio => {
      radio.checked = (radio.value === purpose);
    });

    // Synchronize Analytics Module overview mode
    if (window.AnalyticsModule) {
      if (purpose === "students") {
        AnalyticsModule.currentDashboardMode = "students";
      } else if (purpose === "staff") {
        AnalyticsModule.currentDashboardMode = "staff";
      }
      AnalyticsModule.updateDashboardModeUI();
    }

    // Update SQL Schema display in Settings view
    if (window.OnboardingModule && OnboardingModule.SCHEMAS) {
      const schemaDisplay = document.getElementById("schema-code-display");
      if (schemaDisplay && OnboardingModule.SCHEMAS[purpose]) {
        schemaDisplay.textContent = OnboardingModule.SCHEMAS[purpose];
      }
    }
  },

  updateQuickActionButton(targetView, label, iconClass) {
    const textEl = document.getElementById("header-quick-action-text");
    const iconEl = document.getElementById("header-quick-action-icon");
    const btn = document.getElementById("header-quick-action-btn");

    if (textEl) textEl.textContent = label;
    if (iconEl) iconEl.className = `fa-solid ${iconClass}`;
    if (btn) btn.dataset.targetView = targetView;
  },

  triggerQuickAction() {
    const btn = document.getElementById("header-quick-action-btn");
    const targetView = btn?.dataset.targetView || (CONFIG.getPurpose() === "students" ? "classroom" : "kiosk");
    this.switchView(targetView);
  },

  triggerDashboardAction1() {
    const btn = document.getElementById("dashboard-header-btn-1");
    const target = btn?.dataset.targetView || (CONFIG.getPurpose() === "students" ? "students" : "attendance");
    this.switchView(target);
  },

  triggerDashboardAction2() {
    const btn = document.getElementById("dashboard-header-btn-2");
    const target = btn?.dataset.targetView || (CONFIG.getPurpose() === "students" ? "classroom" : "kiosk");
    this.switchView(target);
  },

  // ==========================================
  // SETTINGS & SUPABASE CONNECTIVITY
  // ==========================================
  populateSettingsForm() {
    this.updateConnectionUI();
    this.loadCompanySettings();
  },

  async loadCompanySettings() {
    const settings = await DB.getSettings();
    const nameInput = document.getElementById("settings-company-name");
    const startInput = document.getElementById("settings-work-start");
    const endInput = document.getElementById("settings-work-end");
    const graceInput = document.getElementById("settings-grace-period");

    if (nameInput) nameInput.value = settings.company_name || "Hassaan's AMS";
    if (startInput) startInput.value = (settings.office_start_time || "09:00").substring(0, 5);
    if (endInput) endInput.value = (settings.office_end_time || "18:00").substring(0, 5);
    if (graceInput) graceInput.value = settings.grace_period_minutes ?? 15;
  },

  setupSettingsView() {
    // 1. Password input visibility toggler (Setup form)
    const toggleKeyBtn = document.getElementById("btn-toggle-key-visibility");
    const keyInput = document.getElementById("settings-supabase-key");
    if (toggleKeyBtn && keyInput) {
      toggleKeyBtn.addEventListener("click", () => {
        const isPassword = keyInput.type === "password";
        keyInput.type = isPassword ? "text" : "password";
        toggleKeyBtn.innerHTML = isPassword
          ? `<i class="fa-solid fa-eye-slash text-xs"></i>`
          : `<i class="fa-solid fa-eye text-xs"></i>`;
      });
    }

    // 2. Connected Key unmasking toggler (Connected card)
    const toggleConnectedKeyBtn = document.getElementById("btn-toggle-connected-key");
    const displayKey = document.getElementById("display-connected-key");
    if (toggleConnectedKeyBtn && displayKey) {
      toggleConnectedKeyBtn.addEventListener("click", () => {
        const isMasked = displayKey.dataset.masked === "true";
        if (isMasked) {
          displayKey.textContent = CONFIG.currentKey;
          displayKey.dataset.masked = "false";
          toggleConnectedKeyBtn.innerHTML = `<i class="fa-solid fa-eye-slash text-xs"></i>`;
        } else {
          displayKey.textContent = CONFIG.maskKey(CONFIG.currentKey);
          displayKey.dataset.masked = "true";
          toggleConnectedKeyBtn.innerHTML = `<i class="fa-solid fa-eye text-xs"></i>`;
        }
      });
    }

    // 3. Test Supabase Connection (Only visible when disconnected)
    const testBtn = document.getElementById("btn-test-supabase");
    if (testBtn) {
      testBtn.addEventListener("click", async () => {
        const url = document.getElementById("settings-supabase-url").value.trim();
        const key = document.getElementById("settings-supabase-key").value.trim();

        if (!url || !key) {
          Swal.fire({ icon: "warning", title: "Missing Information", text: "Please enter your Supabase Project URL and Publishable API Key." });
          return;
        }

        testBtn.disabled = true;
        testBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Testing Connection...`;

        const res = await CONFIG.testConnection(url, key);

        testBtn.disabled = false;
        testBtn.innerHTML = `<i class="fa-solid fa-plug mr-2"></i> Test Connection`;

        if (res.securityViolation) {
          CONFIG.playSound("error");
          Swal.fire({
            icon: "error",
            title: "Security Violation",
            html: `<div class="text-left text-xs space-y-2">
              <p><b>Never enter a service_role secret key in frontend applications!</b></p>
              <p>Secret and service-role keys bypass Row Level Security and expose full administrative rights. Please provide your client-side <b>Publishable key</b> from Supabase Dashboard -> Project Settings -> API Keys (or API).</p>
            </div>`,
            confirmButtonColor: "#ef4444"
          });
          return;
        }

        if (res.success) {
          if (res.warning) {
            Swal.fire({
              icon: "warning",
              title: "Connected with Warning",
              text: res.message,
              confirmButtonColor: "#4f46e5"
            });
          } else {
            CONFIG.playSound("success");
            Swal.fire({
              icon: "success",
              title: "Connection Successful!",
              text: "Successfully verified communication with your Supabase database.",
              confirmButtonColor: "#10b981"
            });
          }
        } else {
          CONFIG.playSound("error");
          Swal.fire({
            icon: "error",
            title: "Connection Failed",
            text: res.message,
            confirmButtonColor: "#ef4444"
          });
        }
      });
    }

    // 4. Save Supabase Credentials (Only visible when disconnected)
    const saveDbBtn = document.getElementById("btn-save-db-settings");
    if (saveDbBtn) {
      saveDbBtn.addEventListener("click", async () => {
        const url = document.getElementById("settings-supabase-url").value.trim();
        const key = document.getElementById("settings-supabase-key").value.trim();

        if (!url || !key) {
          Swal.fire({ icon: "warning", title: "Missing Credentials", text: "Both Supabase URL and Publishable Key are required." });
          return;
        }

        saveDbBtn.disabled = true;
        saveDbBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Securing & Connecting...`;

        const result = await CONFIG.saveCredentials(url, key);

        saveDbBtn.disabled = false;
        saveDbBtn.innerHTML = `<i class="fa-solid fa-floppy-disk mr-2"></i> Save & Connect Database`;

        if (result.securityViolation) {
          CONFIG.playSound("error");
          Swal.fire({
            icon: "error",
            title: "Security Alert: service_role Blocked",
            html: `<div class="text-left text-xs space-y-2">
              <p><b>You entered a service_role admin secret key.</b></p>
              <p>To protect your database integrity, frontend client applications are prohibited from using service_role credentials. Row Level Security must be enforced via the client-side <b>Publishable key</b>.</p>
              <p>Please enter your <b>Publishable key</b> from Supabase Project Settings -> API Keys (or API).</p>
            </div>`,
            confirmButtonColor: "#ef4444"
          });
          return;
        }

        if (result.success) {
          try {
            const detected = await DB.detectDatabasePurpose();
            if (detected) {
              CONFIG.setPurpose(detected);
              this.applySystemPurpose(detected);
            }
          } catch (detectErr) {
            console.warn("Could not auto-detect purpose:", detectErr);
          }

          this.updateConnectionBadge();
          this.updateConnectionUI(); // Hides test & save buttons immediately!
          this.hideSetupNotification();
          CONFIG.playSound("success");

          await this.refreshAllData();

          Swal.fire({
            icon: "success",
            title: "Connected & Secured!",
            text: "Your database is now connected. Directing to dashboard...",
            timer: 1800,
            showConfirmButton: false
          });

          // Redirect directly to dashboard as requested!
          this.switchView("dashboard");
        } else {
          CONFIG.playSound("error");
          Swal.fire({ icon: "error", title: "Configuration Error", text: result.message || "Could not initialize Supabase client." });
        }
      });
    }

    // 5. Copy Schema to Clipboard
    const copySchemaBtn = document.getElementById("btn-copy-schema");
    if (copySchemaBtn) {
      copySchemaBtn.addEventListener("click", () => {
        const schemaText = document.getElementById("schema-code-display")?.innerText;
        if (schemaText) {
          navigator.clipboard.writeText(schemaText).then(() => {
            CONFIG.playSound("success");
            copySchemaBtn.innerHTML = `<i class="fa-solid fa-check text-emerald-400 mr-1.5"></i> Copied to Clipboard!`;
            setTimeout(() => {
              copySchemaBtn.innerHTML = `<i class="fa-regular fa-copy mr-1.5"></i> Copy SQL Schema`;
            }, 2500);
            Swal.fire({
              icon: "success",
              title: "Schema Copied!",
              text: "Now paste it in Supabase SQL Editor and click 'Run'.",
              timer: 2000,
              showConfirmButton: false
            });
          }).catch(() => {
            Swal.fire({ icon: "info", title: "Copy Schema", text: "Please manually select and copy the SQL code below." });
          });
        }
      });
    }

    // 6. Disconnect / Clear Credentials (Re-enables setup form with Test & Save buttons)
    const clearBtn = document.getElementById("btn-disconnect-db");
    if (clearBtn) {
      clearBtn.addEventListener("click", async () => {
        const confirm = await Swal.fire({
          title: "Disconnect Supabase?",
          text: "This will remove encrypted credentials from this browser session. The setup buttons will reappear to enter new credentials.",
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Yes, Disconnect",
          confirmButtonColor: "#ef4444"
        });

        if (!confirm.isConfirmed) return;

        CONFIG.clearCredentials();
        this.updateConnectionBadge();
        this.updateConnectionUI();

        Swal.fire({
          icon: "info",
          title: "Disconnected",
          text: "Supabase credentials cleared. Redirecting to welcome & setup...",
          timer: 1200,
          showConfirmButton: false
        });

        setTimeout(() => {
          window.location.replace("welcome.html");
        }, 1100);
      });
    }

    // 7. Save General Company Settings
    const saveCompanyBtn = document.getElementById("btn-save-company-settings");
    if (saveCompanyBtn) {
      saveCompanyBtn.addEventListener("click", async () => {
        if (!CONFIG.isConfigured()) {
          Swal.fire({ icon: "warning", title: "Supabase Not Connected", text: "Please connect your Supabase database first." });
          return;
        }

        const name = document.getElementById("settings-company-name").value.trim();
        const start = document.getElementById("settings-work-start").value;
        const end = document.getElementById("settings-work-end").value;
        const grace = parseInt(document.getElementById("settings-grace-period").value, 10) || 15;

        try {
          await DB.updateSettings({
            company_name: name,
            office_start_time: start + ":00",
            office_end_time: end + ":00",
            grace_period_minutes: grace
          });

          document.querySelectorAll(".company-brand-name").forEach(el => el.textContent = name);

          CONFIG.playSound("success");
          Swal.fire({ icon: "success", title: "Saved!", text: "Organization rules updated in Supabase.", timer: 1500, showConfirmButton: false });
        } catch (err) {
          CONFIG.playSound("error");
          Swal.fire({ icon: "error", title: "Update Failed", text: err.message });
        }
      });
    }

    // 8. Purpose of Use Selector in Settings
    document.querySelectorAll('input[name="settings-system-purpose"]').forEach(radio => {
      radio.addEventListener("change", async (e) => {
        const newPurpose = e.target.value;
        this.applySystemPurpose(newPurpose);
        CONFIG.setPurpose(newPurpose);
        await DB.syncDatabasePurpose(newPurpose);
        if (window.OnboardingModule) {
          OnboardingModule.selectPurpose(newPurpose);
        }
        CONFIG.playSound("success");
        await this.refreshAllData();

        const label = newPurpose === "staff" ? "Only Staff Attendance" : newPurpose === "students" ? "Only Students Attendance" : "Staff & Students Attendance";
        Swal.fire({
          icon: "success",
          title: "Workspace Mode Updated",
          text: `Switched system purpose to "${label}". Active navigation and SQL schema have been tailored.`,
          timer: 2000,
          showConfirmButton: false
        });
      });
    });
  },

  setupNavigation() {
    const sidebar = document.getElementById("app-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");

    const closeMobileSidebar = () => {
      if (sidebar) sidebar.classList.add("-translate-x-full");
      if (backdrop) backdrop.classList.add("hidden");
    };

    const openMobileSidebar = () => {
      if (sidebar) sidebar.classList.remove("-translate-x-full");
      if (backdrop) backdrop.classList.remove("hidden");
    };

    document.querySelectorAll(".nav-link").forEach(link => {
      link.addEventListener("click", e => {
        e.preventDefault();
        const view = link.dataset.view;
        if (view) this.switchView(view);
        // Automatically close sidebar on mobile tap
        if (window.innerWidth < 768) {
          closeMobileSidebar();
        }
      });
    });

    const badge = document.getElementById("header-connection-badge");
    if (badge) {
      badge.addEventListener("click", () => this.switchView("settings"));
    }

    // Mobile sidebar toggle button
    const toggleBtn = document.getElementById("mobile-menu-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        if (sidebar && sidebar.classList.contains("-translate-x-full")) {
          openMobileSidebar();
        } else {
          closeMobileSidebar();
        }
      });
    }

    // Close button inside mobile sidebar
    const mobileCloseBtn = document.getElementById("mobile-menu-close");
    if (mobileCloseBtn) {
      mobileCloseBtn.addEventListener("click", closeMobileSidebar);
    }

    // Click backdrop to dismiss sidebar on mobile
    if (backdrop) {
      backdrop.addEventListener("click", closeMobileSidebar);
    }
  }
};

window.App = App;

document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
