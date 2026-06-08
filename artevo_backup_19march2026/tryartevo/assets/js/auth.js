// ================= BACKEND URL =================
const BACKEND = "/tryartevo/backend/public/index.php";

// ================= GLOBAL STATE =================
let resendCount = 0;
let resendCountdown = 0;
let currentEmail = '';

// ================= PAGE LOAD =================
window.onload = function () {

    // ---- Google Sign-In ----
    if (typeof google !== "undefined" && document.querySelector(".g_id_signin")) {
        google.accounts.id.disableAutoSelect();
        google.accounts.id.initialize({
            client_id: "1039431176739-nl2agqf88rt0hlndjeerudnsj9h49i48.apps.googleusercontent.com",
            callback: handleGoogleLogin,
            auto_select: false,
            cancel_on_tap_outside: true
        });
        google.accounts.id.renderButton(
            document.querySelector(".g_id_signin"),
            { theme: "outline", size: "large", text: "continue_with", shape: "pill", width: 300 }
        );
    }

    // ---- Email Login Button (Login Page) ----
    const mainLoginBtn = document.getElementById("mainLoginBtn");
    if (mainLoginBtn) {
        mainLoginBtn.onclick = loginWithEmailPassword;
    }

    // ---- Password Toggle for Login ----
    const togglePassLogin = document.getElementById("togglePassLogin");
    if (togglePassLogin) {
        togglePassLogin.addEventListener("click", function () {
            togglePasswordVisibility(document.getElementById("emailPassword"), togglePassLogin);
        });
    }

    // ---- Password Strength Meter (Signup Page) ----
    const signupPassword = document.getElementById("signupPassword");
    if (signupPassword) {
        signupPassword.addEventListener("input", updatePasswordStrength);

        // Toggle password visibility
        const togglePass1 = document.getElementById("togglePass1");
        if (togglePass1) {
            togglePass1.addEventListener("click", function () {
                togglePasswordVisibility(signupPassword, togglePass1);
            });
        }
    }

    // ---- Confirm Password Toggle ----
    const signupConfirm = document.getElementById("signupConfirm");
    if (signupConfirm) {
        const togglePass2 = document.getElementById("togglePass2");
        if (togglePass2) {
            togglePass2.addEventListener("click", function () {
                togglePasswordVisibility(signupConfirm, togglePass2);
            });
        }
    }

    // ---- Signup Form ----
    const signupForm = document.getElementById("signupForm");
    if (signupForm) {
        signupForm.addEventListener("submit", handleSignup);
    }

    // ---- OTP Modal Handlers ----
    const otpBoxes = document.querySelectorAll(".otp-box");
    otpBoxes.forEach((box, index) => {
        box.addEventListener("input", function (e) {
            handleOtpInput(e, index, otpBoxes);
        });

        box.addEventListener("keydown", function (e) {
            handleOtpKeydown(e, index, otpBoxes);
        });
    });

    const verifyOtpBtn = document.getElementById("verifyOtpBtn");
    if (verifyOtpBtn) {
        verifyOtpBtn.addEventListener("click", verifyOTP);
    }

    const resendBtn = document.getElementById("resendBtn");
    if (resendBtn) {
        resendBtn.addEventListener("click", resendOTP);
    }

    const closeOtpBtn = document.getElementById("closeOtpBtn");
    if (closeOtpBtn) {
        closeOtpBtn.addEventListener("click", closeOtpModalFn);
    }

    const backToSignup = document.getElementById("backToSignup");
    if (backToSignup) {
        backToSignup.addEventListener("click", closeOtpModalFn);
    }

    // ---- Success toast ----
    if (sessionStorage.getItem("loginSuccess") && window.location.pathname.includes("profile")) {
        const toast = document.getElementById("successToast");
        if (toast) {
            toast.classList.add("show");
            setTimeout(() => toast.classList.remove("show"), 3000);
            sessionStorage.removeItem("loginSuccess");
        }
    }
}; // end window.onload


// ================= HELPERS =================
function showError(elementId, message) {
    const el = document.getElementById(elementId);
    if (el) {
        el.innerHTML = message;
        el.style.display = 'block';
    } else {
        alert(message);
    }
}

function hideError(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.style.display = 'none';
        el.innerHTML = '';
    }
}


// ================= PASSWORD STRENGTH METER =================
function updatePasswordStrength() {
    const password = document.getElementById("signupPassword").value;
    const strengthBar = document.getElementById("strengthBar");
    const strengthText = document.getElementById("strengthText");
    const strengthContainer = document.getElementById("passwordStrength");

    // HIDE if empty, SHOW if typing
    if (password.length === 0) {
        strengthContainer.classList.remove("show");
        return;
    } else {
        strengthContainer.classList.add("show");
    }

    let strength = 0;
    let strengthLabel = "-";
    let barColor = "#e74c3c";  // RED

    // Length check (6+ chars)
    if (password.length >= 6) {
        strength += 25;
    }

    // Uppercase check
    if (/[A-Z]/.test(password)) {
        strength += 25;
    }

    // Number check
    if (/[0-9]/.test(password)) {
        strength += 25;
    }

    // Special character check
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        strength += 25;
    }

    // Set strength level and color
    if (strength <= 25) {
        strengthLabel = "Weak";
        barColor = "#e74c3c";  // RED
    } else if (strength <= 50) {
        strengthLabel = "Medium";
        barColor = "#f39c12";  // YELLOW/ORANGE
    } else if (strength <= 75) {
        strengthLabel = "Hard";
        barColor = "#27ae60";  // GREEN
    } else {
        strengthLabel = "Strong";
        barColor = "#27ae60";  // GREEN
    }

    // Update bar width and color
    strengthBar.style.width = strength + "%";
    strengthBar.style.background = barColor;

    // Update text with color
    strengthText.innerHTML = `Strength: <span style="color: ${barColor};">${strengthLabel}</span>`;
}


// ================= TOGGLE PASSWORD VISIBILITY =================
function togglePasswordVisibility(inputElement, toggleIcon) {
    if (inputElement.type === "password") {
        inputElement.type = "text";
        toggleIcon.classList.remove("fa-eye-slash");
        toggleIcon.classList.add("fa-eye");
    } else {
        inputElement.type = "password";
        toggleIcon.classList.remove("fa-eye");
        toggleIcon.classList.add("fa-eye-slash");
    }
}


// ================= SIGNUP FORM HANDLER =================
async function handleSignup(e) {
    e.preventDefault();

    const firstName = document.getElementById("signupFirstName").value.trim();
    const lastName = document.getElementById("signupLastName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const phone = document.getElementById("signupPhone").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirm = document.getElementById("signupConfirm").value;

    // --- NEW: Get the checkbox element ---
    const termsCheckbox = document.getElementById("termsCheckbox");

    // Validation
    hideError("signupError");

    if (!firstName || !lastName || !email || !phone || !password || !confirm) {
        showError("signupError", "❌ Please fill all fields");
        return;
    }


    if (!termsCheckbox?.checked) {
        showError("signupError", "❌ You must agree to the Terms & Privacy Policy");

        const checkboxWrapper = termsCheckbox?.closest(".custom-checkbox");
        if (checkboxWrapper) {
            checkboxWrapper.style.animation = "shake 0.4s ease";
            setTimeout(() => checkboxWrapper.style.animation = "", 400);
        }

        return;
    }

    if (password.length < 6) {
        showError("signupError", "❌ Password must be at least 6 characters");
        return;
    }

    if (password !== confirm) {
        showError("signupError", "❌ Passwords do not match");
        return;
    }

    const btn = document.querySelector(".auth-btn");
    btn.textContent = "Creating Account...";
    btn.disabled = true;

    try {
        const res = await fetch(BACKEND + "?route=signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                first_name: firstName,
                last_name: lastName,
                email: email,
                phone: phone,
                password: password
            })
        });

        const data = await res.json();

        if (data.success) {
            // Store email for OTP
            currentEmail = email;
            resendCount = 0;

            // Show OTP modal
            showOtpModal();
        } else {
            showError("signupError", "❌ " + (data.error || "Signup failed"));
            btn.textContent = "Create Account";
            btn.disabled = false;
        }
    } catch (err) {
        showError("signupError", "❌ Connection error. Please try again.");
        btn.textContent = "Create Account";
        btn.disabled = false;
    }
}


// ================= OTP MODAL FUNCTIONS =================
function showOtpModal() {

    document.getElementById("signupFormBlock").style.display = "none";
    document.getElementById("otpFormBlock").style.display = "block";

    const otpPage = document.getElementById("otpPage");
    const otpEmail = document.getElementById("otpEmail");

    otpEmail.textContent = currentEmail;
    const userEmailTag = document.getElementById("userEmailTag");
    if (userEmailTag) {
        userEmailTag.innerText = currentEmail;
    }
    otpPage.classList.remove("hidden");

    // Focus first OTP box
    document.querySelector(".otp-box").focus();

    // Reset resend button
    resetResendTimer();
}

function closeOtpModalFn() {
    const otpPage = document.getElementById("otpPage");

    otpPage.classList.add("hidden");

    // Clear OTP boxes
    document.querySelectorAll(".otp-box").forEach(box => {
        box.value = "";
        box.classList.remove("error");
    });

    hideError("otpError");
}



// ================= OTP INPUT HANDLING =================
function handleOtpInput(e, index, boxes) {
    const box = e.target;
    const value = box.value;

    // Only allow digits
    if (!/^\d$/.test(value) && value !== "") {
        box.value = "";
        return;
    }

    // Auto-focus to next box
    if (value && index < boxes.length - 1) {
        boxes[index + 1].focus();
    }

    hideError("otpError");
}

function handleOtpKeydown(e, index, boxes) {
    if (e.key === "Backspace") {
        if (!boxes[index].value && index > 0) {
            boxes[index - 1].focus();
        }
    } else if (e.key === "ArrowLeft" && index > 0) {
        boxes[index - 1].focus();
    } else if (e.key === "ArrowRight" && index < boxes.length - 1) {
        boxes[index + 1].focus();
    }
}


// ================= VERIFY OTP =================
async function verifyOTP() {
    const boxes = document.querySelectorAll(".otp-box");
    const otp = Array.from(boxes).map(box => box.value).join("");

    hideError("otpError");

    if (otp.length !== 6) {
        showError("otpError", "❌ Please enter all 6 digits");
        boxes.forEach(box => box.classList.add("error"));
        return;
    }

    const btn = document.getElementById("verifyOtpBtn");
    btn.textContent = "Verifying...";
    btn.disabled = true;

    try {
        const res = await fetch(BACKEND + "?route=verify-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
                email: currentEmail,
                otp: otp
            })
        });

        const data = await res.json();

        if (data.success) {
            // 1. Target the parent card container
            const otpBlock = document.getElementById("otpFormBlock");

            // 2. Replace the inside of the card with a clean, professional success UI
            otpBlock.innerHTML = `
                <div style="text-align: center; padding: 30px 10px; animation: fadeInSlide 0.5s ease;">
                    <div style="width: 70px; height: 70px; background: #e8f5e9; color: #27ae60; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; border: 2px solid #27ae60;">
                        <i class="fas fa-check" style="font-size: 35px;"></i>
                    </div>
                    <h2 style="color: #3e2723; margin-bottom: 10px; font-size: 22px;">Email Verified!</h2>
                    <p style="color: #666; font-size: 14px; margin-bottom: 25px;">Welcome to ARTeVO. Your account is now active.</p>
                    
                    <div style="display: flex; align-items: center; justify-content: center; gap: 10px; color: #8d6e63;">
                        <div class="loader-tiny" style="width: 18px; height: 18px; border: 2px solid #f3f3f3; border-top: 2px solid #8d6e63; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
                        <span style="font-size: 13px; font-weight: 600;">Redirecting to profile...</span>
                    </div>
                </div>
            `;

            // 3. Smooth redirect after 2.5 seconds
            setTimeout(() => {
                window.location.href = "profile.html";
            }, 2500);

        } else {
            // Keep your existing error logic here
            showError("otpError", "❌ " + (data.error || "Invalid OTP"));
            boxes.forEach(box => box.classList.add("error"));
            btn.textContent = "Verify Email";
            btn.disabled = false;
        }
    } catch (err) {
        showError("otpError", "❌ Connection error");
        btn.textContent = "Verify Email";
        btn.disabled = false;
    }
}


// ================= RESEND OTP =================
async function resendOTP() {
    if (resendCount >= 3) {
        showError("otpError", "❌ Maximum resend attempts reached");
        return;
    }

    // RESEND OTP BUTTON
    const resendBtn = document.getElementById("resendBtn");
    let resendCountdown = 0;


    // ❌ DISABLE BUTTON DURING COOLDOWN
    if (resendCountdown > 0) {
        alert(`Please wait ${resendCountdown} seconds before resending`);
        return;
    }

    const email = document.getElementById("otpEmail").textContent.trim();

    try {
        const res = await fetch("/tryartevo/backend/public/index.php?route=resend-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ email })
        });

        const data = await res.json();

        if (data.success) {
            resendCount++;
            // ✅ START COUNTDOWN TIMER
            resendCountdown = data.cooldown || 60;

            // Update button text
            resendBtn.style.opacity = "0.5";
            resendBtn.style.pointerEvents = "none";

            const originalText = resendBtn.innerText;

            // Countdown
            const timer = setInterval(() => {
                resendCountdown--;
                resendBtn.innerText = `Resend Code (${resendCountdown}s)`;

                if (resendCountdown <= 0) {
                    clearInterval(timer);
                    resendBtn.innerText = originalText;
                    resendBtn.style.opacity = "1";
                    resendBtn.style.pointerEvents = "auto";
                }
            }, 1000);

            // Show success message
            const otpError = document.getElementById("otpError");
            otpError.style.display = "block";
            otpError.style.color = "#27ae60";
            otpError.innerText = "✅ " + data.message;

            setTimeout(() => {
                otpError.style.display = "none";
            }, 3000);

        } else {
            // Show error
            const otpError = document.getElementById("otpError");
            otpError.style.display = "block";
            otpError.style.color = "#e74c3c";
            otpError.innerText = "❌ " + data.error;

            // If wait_seconds provided, start cooldown anyway
            if (data.wait_seconds) {
                resendCooldown = data.wait_seconds;
                resendBtn.style.opacity = "0.5";
                resendBtn.style.pointerEvents = "none";

                const timer = setInterval(() => {
                    resendCooldown--;
                    if (resendCooldown <= 0) {
                        clearInterval(timer);
                        resendBtn.style.opacity = "1";
                        resendBtn.style.pointerEvents = "auto";
                    }
                }, 1000);
            }
        }
    } catch (err) {
        console.error("Resend error:", err);
        const otpError = document.getElementById("otpError");
        otpError.style.display = "block";
        otpError.innerText = "❌ Connection error. Try again.";
    }
}

function resetResendTimer() {
    const resendText = document.getElementById("resendText");
    const resendCountdown = document.getElementById("resendCountdown");

    resendText.style.display = "block";
    resendCountdown.style.display = "none";
    resendCount = 0;

    document.getElementById("resendBtn").disabled = false;
    document.getElementById("resendBtn").textContent = "Resend Code";
}

function startResendCountdown() {
    const resendText = document.getElementById("resendText");
    const resendCountdown = document.getElementById("resendCountdown");
    const countdownSpan = document.getElementById("countdown");
    const resendBtn = document.getElementById("resendBtn");

    resendText.style.display = "none";
    resendCountdown.style.display = "block";

    let timeLeft = 60;

    const interval = setInterval(() => {
        timeLeft--;
        countdownSpan.textContent = timeLeft;

        if (timeLeft <= 0) {
            clearInterval(interval);
            resendText.style.display = "block";
            resendCountdown.style.display = "none";
            resendBtn.disabled = false;
            resendBtn.textContent = "Resend Code";

            if (resendCount < 3) {
                resendBtn.style.display = "inline";
            }
        }
    }, 1000);
}


// ================= EMAIL + PASSWORD LOGIN =================
async function loginWithEmailPassword() {
    const email = document.getElementById("emailInput")?.value.trim() || '';
    const password = document.getElementById("emailPassword")?.value || '';
    const rememberMe = document.getElementById("rememberMe")?.checked || false;

    if (!email || !password) {
        showError('loginError', "❌ Please enter email and password");
        return;
    }

    const btn = document.getElementById("mainLoginBtn");
    if (btn) {
        btn.textContent = "Logging in...";
        btn.disabled = true;
    }

    try {
        const res = await fetch(BACKEND + "?route=login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ email, password, rememberMe })
        });
        const data = await res.json();
         if (data.success) {
            // ✅ Remember Me — save or clear email
            const rememberMeBox = document.getElementById('rememberMe');
            const emailInput    = document.getElementById('emailInput');
            if (rememberMeBox && rememberMeBox.checked) {
                localStorage.setItem('rememberedEmail', emailInput.value);
            } else {
                localStorage.removeItem('rememberedEmail');
            }

            sessionStorage.setItem("loginSuccess", "true");
            if (data.role === 'admin' || data.role === 'super_admin') {
                window.location.href = "/tryartevo/admin/admin.html";
            } else {
                const redirect = sessionStorage.getItem("redirectAfterLogin");
                sessionStorage.removeItem("redirectAfterLogin");
                const safePage = (redirect && !redirect.includes("login") && !redirect.includes("signup"))
                    ? redirect : "profile.html";
                window.location.href = safePage;
            }

        } else if (data.action === "signup") {
            const el = document.getElementById("loginError");
            if (el) {
                el.innerHTML = '❌ No account found. <a href="signup.html" style="color:#8d6e63;">Create Account →</a>';
                el.style.display = "block";
            }
            if (btn) {
                btn.textContent = "Login";
                btn.disabled = false;
            }

        } else {
            showError('loginError', "❌ " + (data.error || "Login failed"));
            if (btn) {
                btn.textContent = "Login";
                btn.disabled = false;
            }
        }
    } catch (err) {
        showError('loginError', "❌ Connection error. Please try again.");
        if (btn) {
            btn.textContent = "Login";
            btn.disabled = false;
        }
    }
}

window.loginWithEmailPassword = loginWithEmailPassword;


// ================= GOOGLE LOGIN =================
async function handleGoogleLogin(response) {
    try {
        const res = await fetch(BACKEND + "?route=google-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ credential: response.credential })
        });
        const data = await res.json();

        if (data.success) {
            sessionStorage.setItem("loginSuccess", "true");
            if (data.role === 'admin' || data.role === 'super_admin') {
                window.location.href = "/tryartevo/admin/admin.html";
            } else {
                const redirect = sessionStorage.getItem("redirectAfterLogin");
                sessionStorage.removeItem("redirectAfterLogin");
                const safePage = (redirect && !redirect.includes("login") && !redirect.includes("signup"))
                    ? redirect : "profile.html";
                window.location.href = safePage;
            }
        } else {
            alert("Google login failed: " + (data.error || "Unknown error"));
        }
    } catch (err) {
        alert("Connection error during Google login.");
        console.error(err);
    }
}

window.handleGoogleLogin = handleGoogleLogin;

