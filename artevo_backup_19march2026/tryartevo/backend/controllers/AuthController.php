<?php

require_once __DIR__ . "/../helpers/mailer.php";

class AuthController
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    private function getInput()
    {
        return json_decode(file_get_contents("php://input"), true);
    }

    // ============================================================
    // SIGNUP
    // ============================================================
    public function signup()
    {
        $data = $this->getInput();

        $first = trim($data['first_name'] ?? '');
        $last  = trim($data['last_name']  ?? '');
        $email = trim($data['email']      ?? '');
        $phone = trim($data['phone']      ?? '');
        $pass  = $data['password']        ?? '';

        if (!$first || !$email || !$pass) {
            echo json_encode(["error" => "First name, email and password are required"]);
            return;
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(["error" => "Invalid email address"]);
            return;
        }

        if (strlen($pass) < 6) {
            echo json_encode(["error" => "Password must be at least 6 characters"]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            echo json_encode(["error" => "Email already registered. Please login."]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id FROM artisans WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            echo json_encode(["error" => "This email is already registered as an artisan. Please use a different email for customer account."]);
            return;
        }

        $hashed = password_hash($pass, PASSWORD_BCRYPT);

        $stmt = $this->pdo->prepare(
            "INSERT INTO users (first_name, last_name, email, phone, password_hash)
             VALUES (?, ?, ?, ?, ?)"
        );
        $stmt->execute([$first, $last, $email, $phone, $hashed]);
        $userId = $this->pdo->lastInsertId();

        $otp    = str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiry = date("Y-m-d H:i:s", strtotime("+15 minutes"));

        $stmt = $this->pdo->prepare(
            "INSERT INTO email_verifications (user_id, token, expires_at, is_used)
             VALUES (?, ?, ?, 0)"
        );
        $stmt->execute([$userId, $otp, $expiry]);

        sendVerificationEmail($email, $otp);

        echo json_encode([
            "success" => true,
            "message" => "Account created! Please check your email to verify your account."
        ]);
    }

    // ============================================================
    // LOGIN
    // ============================================================
    public function login()
    {
        $data  = $this->getInput();
        $email = trim($data['email']    ?? '');
        $pass  = $data['password']      ?? '';

        if (!$email || !$pass) {
            echo json_encode(["error" => "Email and password are required"]);
            return;
        }

        $ip = $_SERVER['REMOTE_ADDR'];

        // --- Rate limit check ---
        $stmt = $this->pdo->prepare(
            "SELECT attempts, last_attempt FROM login_attempts WHERE ip_address = ?"
        );
        $stmt->execute([$ip]);
        $attemptRow = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($attemptRow) {
            $lastAttempt = strtotime($attemptRow['last_attempt']);
            $diffMinutes = (time() - $lastAttempt) / 60;

            if ($attemptRow['attempts'] >= 5 && $diffMinutes < 15) {
                $waitMinutes = ceil(15 - $diffMinutes);
                echo json_encode([
                    "error" => "Too many failed attempts. Please wait {$waitMinutes} minutes."
                ]);
                return;
            }

            if ($diffMinutes >= 15) {
                $this->pdo->prepare("DELETE FROM login_attempts WHERE ip_address = ?")
                    ->execute([$ip]);
                $attemptRow = null;
            }
        }

        // --- Find user ---
        $stmt = $this->pdo->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            echo json_encode([
                "error"  => "No account found with this email.",
                "action" => "signup"
            ]);
            return;
        }

        // Wrong password
        if (!password_verify($pass, $user['password_hash'])) {
            if ($attemptRow) {
                $this->pdo->prepare(
                    "UPDATE login_attempts SET attempts = attempts + 1, last_attempt = NOW() WHERE ip_address = ?"
                )->execute([$ip]);
            } else {
                $this->pdo->prepare(
                    "INSERT INTO login_attempts (ip_address, attempts, last_attempt) VALUES (?, 1, NOW())"
                )->execute([$ip]);
            }
            echo json_encode(["error" => "Incorrect password. Please try again."]);
            return;
        }

        // ── ✅ BLOCKED ACCOUNT CHECK ──
        if (($user['status'] ?? 'active') === 'blocked') {
            echo json_encode([
                "error" => "Your account has been suspended. Please contact support at artevo.startup@gmail.com"
            ]);
            return;
        }

        // SUCCESS — clear attempts, set session
        $this->pdo->prepare("DELETE FROM login_attempts WHERE ip_address = ?")->execute([$ip]);
        $role = $user['role'] ?? 'customer';

        if ($user['is_email_verified'] == 0 && $role === 'customer') {
            echo json_encode(["error" => "Please verify your email first. Check your inbox for the OTP."]);
            return;
        }

        session_regenerate_id(false);
        $_SESSION['user_id']    = $user['id'];
        $_SESSION['user_email'] = $user['email'];
        $_SESSION['user_name']  = $user['first_name'];
        $_SESSION['user_role']  = $role;

        echo json_encode([
            "success" => true,
            "role"    => $role,
            "user"    => [
                "id"         => $user['id'],
                "first_name" => $user['first_name'],
                "last_name"  => $user['last_name'],
                "email"      => $user['email'],
                "phone"      => $user['phone']
            ]
        ]);
    }

    // ============================================================
    // GOOGLE LOGIN
    // ============================================================
    public function googleLogin()
    {
        $data       = $this->getInput();
        $credential = $data['credential'] ?? '';

        if (!$credential) {
            echo json_encode(["error" => "No Google token received"]);
            return;
        }

        $response = @file_get_contents(
            "https://oauth2.googleapis.com/tokeninfo?id_token=" . urlencode($credential)
        );

        if (!$response) {
            echo json_encode(["error" => "Google verification failed. Check server internet access."]);
            return;
        }

        $payload = json_decode($response, true);

        if (!isset($payload['email'])) {
            echo json_encode(["error" => "Invalid Google token"]);
            return;
        }

        $email     = $payload['email'];
        $firstName = $payload['given_name']  ?? '';
        $lastName  = $payload['family_name'] ?? '';

        if (!$firstName && isset($payload['name'])) {
            $parts     = explode(' ', $payload['name']);
            $firstName = $parts[0] ?? '';
            $lastName  = $parts[1] ?? '';
        }

        $stmt = $this->pdo->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        // ── ✅ BLOCKED CHECK FOR GOOGLE LOGIN ──
        if ($user && ($user['status'] ?? 'active') === 'blocked') {
            echo json_encode([
                "error" => "Your account has been suspended. Please contact support at artevo.startup@gmail.com"
            ]);
            return;
        }

        if (!$user) {
            $stmt = $this->pdo->prepare(
                "INSERT INTO users (first_name, last_name, email, password_hash, is_email_verified)
                 VALUES (?, ?, ?, '', 1)"
            );
            $stmt->execute([$firstName, $lastName, $email]);
            $userId = $this->pdo->lastInsertId();

            $stmt = $this->pdo->prepare("SELECT * FROM users WHERE id = ?");
            $stmt->execute([$userId]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        $role = $user['role'] ?? 'customer';
        session_regenerate_id(false);
        $_SESSION['user_id']    = $user['id'];
        $_SESSION['user_email'] = $user['email'];
        $_SESSION['user_name']  = $user['first_name'];
        $_SESSION['user_role']  = $role;

        echo json_encode([
            "success" => true,
            "role"    => $role,
            "user"    => [
                "id"         => $user['id'],
                "first_name" => $user['first_name'],
                "last_name"  => $user['last_name'],
                "email"      => $user['email'],
                "phone"      => $user['phone'] ?? ''
            ]
        ]);
    }

    // ============================================================
    // EMAIL VERIFICATION (Legacy - Link Based)
    // ============================================================
    public function verifyEmail()
    {
        if (!isset($_GET['token'])) {
            echo "<h2>Invalid link.</h2>";
            return;
        }

        $token = $_GET['token'];

        $stmt = $this->pdo->prepare(
            "SELECT * FROM email_verifications
            WHERE token = ? AND expires_at > NOW() AND is_used = 0"
        );
        $stmt->execute([$token]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            echo "
            <html><body style='font-family:sans-serif;text-align:center;padding:60px;'>
                <h2 style='color:#e74c3c;'>❌ Invalid or Expired Link</h2>
                <p>This link has expired or already been used.</p>
                <p>Please <a href='/tryartevo/signup.html'>sign up again</a>
                or <a href='/tryartevo/login.html'>go to login</a>.</p>
            </body></html>";
            return;
        }

        $this->pdo->prepare("UPDATE users SET is_email_verified = 1 WHERE id = ?")
            ->execute([$record['user_id']]);

        $this->pdo->prepare("UPDATE email_verifications SET is_used = 1 WHERE id = ?")
            ->execute([$record['id']]);

        echo "
        <html><body style='font-family:sans-serif;text-align:center;padding:60px;background:#f9f5f0;'>
            <div style='background:white;max-width:500px;margin:auto;padding:40px;border-radius:12px;
                        box-shadow:0 4px 20px rgba(0,0,0,0.1);'>
                <h1 style='color:#c8a96e;'>ARTeVO</h1>
                <h2 style='color:#27ae60;'>✅ Email Verified!</h2>
                <p>Your account is now active. You can login now.</p>
                <a href='/tryartevo/login.html'
                style='display:inline-block;margin-top:20px;background:#c8a96e;color:white;
                        padding:12px 35px;border-radius:25px;text-decoration:none;font-size:16px;'>
                    Login to ARTeVO
                </a>
            </div>
        </body></html>";
    }

    // ============================================================
    // VERIFY OTP
    // ============================================================
    public function verifyOTP()
    {
        $data  = $this->getInput();
        $email = trim($data['email'] ?? '');
        $otp   = trim($data['otp']   ?? '');

        if (!$email || !$otp) {
            echo json_encode(["error" => "Email and OTP are required"]);
            return;
        }

        if (strlen($otp) !== 6 || !ctype_digit($otp)) {
            echo json_encode(["error" => "Invalid OTP format"]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            echo json_encode(["error" => "User not found"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT * FROM email_verifications
             WHERE user_id = ? AND token = ? AND expires_at > NOW() AND is_used = 0
             ORDER BY id DESC LIMIT 1"
        );
        $stmt->execute([$user['id'], $otp]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            echo json_encode(["error" => "Invalid or expired OTP"]);
            return;
        }

        $this->pdo->prepare("UPDATE users SET is_email_verified = 1 WHERE id = ?")
            ->execute([$user['id']]);

        $this->pdo->prepare("UPDATE email_verifications SET is_used = 1 WHERE id = ?")
            ->execute([$record['id']]);

        session_regenerate_id(false);
        $_SESSION['user_id']    = $user['id'];
        $_SESSION['user_email'] = $email;

        echo json_encode([
            "success" => true,
            "message" => "Email verified successfully!"
        ]);
    }

    // ============================================================
    // RESEND OTP
    // ============================================================
    public function resendOTP()
    {
        $data  = $this->getInput();
        $email = trim($data['email'] ?? '');

        if (!$email) {
            echo json_encode(["error" => "Email is required"]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            echo json_encode(["error" => "User not found"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT last_sent_at, resend_count FROM email_verifications
             WHERE user_id = ? AND is_used = 0
             ORDER BY id DESC LIMIT 1"
        );
        $stmt->execute([$user['id']]);
        $lastRecord = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($lastRecord && $lastRecord['last_sent_at']) {
            $lastSent   = strtotime($lastRecord['last_sent_at']);
            $secondsAgo = time() - $lastSent;
            $cooldown   = 60;

            if ($secondsAgo < $cooldown) {
                $waitSeconds = $cooldown - $secondsAgo;
                echo json_encode([
                    "error"        => "Please wait {$waitSeconds} seconds before resending",
                    "wait_seconds" => $waitSeconds
                ]);
                return;
            }

            if ($lastRecord['resend_count'] >= 3) {
                echo json_encode([
                    "error" => "Maximum resend attempts reached. Try again after 1 hour."
                ]);
                return;
            }
        }

        $otp    = str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiry = date("Y-m-d H:i:s", strtotime("+15 minutes"));

        $this->pdo->prepare(
            "UPDATE email_verifications SET is_used = 1 WHERE user_id = ? AND is_used = 0"
        )->execute([$user['id']]);

        $stmt = $this->pdo->prepare(
            "INSERT INTO email_verifications
             (user_id, token, expires_at, is_used, resend_count, last_sent_at)
             VALUES (?, ?, ?, 0, 1, NOW())"
        );
        $stmt->execute([$user['id'], $otp, $expiry]);

        sendVerificationEmail($email, $otp);

        echo json_encode([
            "success"  => true,
            "message"  => "OTP sent successfully!",
            "cooldown" => 60
        ]);
    }

    // ============================================================
    // ME — Get current logged in user
    // ============================================================
    public function me()
    {
        if (!isset($_SESSION['user_id'])) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT id, first_name, last_name, email, phone,
                    is_email_verified, created_at, role, status
             FROM users WHERE id = ?"
        );
        $stmt->execute([$_SESSION['user_id']]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            http_response_code(401);
            echo json_encode(["error" => "User not found"]);
            return;
        }

        // ── ✅ BLOCK ALREADY LOGGED IN USERS IF THEY GET BLOCKED MID-SESSION ──
        if (($user['status'] ?? 'active') === 'blocked') {
            session_destroy();
            http_response_code(403);
            echo json_encode([
                "error"   => "Your account has been suspended.",
                "blocked" => true
            ]);
            return;
        }

        echo json_encode(["success" => true, "user" => $user]);
    }

    // ============================================================
    // LOGOUT
    // ============================================================
    public function logout()
    {
        $_SESSION = [];

        if (ini_get("session.use_cookies")) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(), '',
                time() - 42000,
                $params["path"],
                $params["domain"],
                $params["secure"],
                $params["httponly"]
            );
        }

        session_destroy();
        echo json_encode(["success" => true, "message" => "Logged out successfully"]);
    }

    // ============================================================
    // FORGOT PASSWORD
    // ============================================================
    public function forgotPassword()
    {
        $data  = $this->getInput();
        $email = trim($data['email'] ?? '');

        if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(['success' => false, 'error' => 'Invalid email address']);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id, first_name FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            echo json_encode(['success' => true]);
            return;
        }

        $token     = bin2hex(random_bytes(32));
        $expiresAt = date('Y-m-d H:i:s', strtotime('+1 hour'));

        $stmt = $this->pdo->prepare("
            INSERT INTO password_resets (email, token, expires_at, created_at)
            VALUES (?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE
                token = VALUES(token),
                expires_at = VALUES(expires_at),
                created_at = NOW()
        ");
        $stmt->execute([$email, $token, $expiresAt]);

        $resetLink = "http://localhost/tryartevo/resetpassword.html?token=" . $token . "&email=" . urlencode($email);
        sendPasswordResetEmail($email, $user['first_name'], $resetLink);

        echo json_encode(['success' => true]);
    }

    // ============================================================
    // RESET PASSWORD
    // ============================================================
    public function resetPassword()
    {
        $data     = $this->getInput();
        $token    = trim($data['token']    ?? '');
        $email    = trim($data['email']    ?? '');
        $password = $data['password']      ?? '';

        if (!$token || !$email || !$password) {
            echo json_encode(['success' => false, 'error' => 'Missing required fields']);
            return;
        }

        if (strlen($password) < 6) {
            echo json_encode(['success' => false, 'error' => 'Password must be at least 6 characters']);
            return;
        }

        $stmt = $this->pdo->prepare("
            SELECT * FROM password_resets
            WHERE token = ? AND email = ? AND expires_at > NOW()
        ");
        $stmt->execute([$token, $email]);
        $reset = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$reset) {
            echo json_encode(['success' => false, 'expired' => true, 'error' => 'Reset link is invalid or expired']);
            return;
        }

        $hashed = password_hash($password, PASSWORD_BCRYPT);
        $this->pdo->prepare("UPDATE users SET password_hash = ? WHERE email = ?")->execute([$hashed, $email]);
        $this->pdo->prepare("DELETE FROM password_resets WHERE email = ?")->execute([$email]);

        echo json_encode(['success' => true, 'message' => 'Password reset successfully']);
    }
}