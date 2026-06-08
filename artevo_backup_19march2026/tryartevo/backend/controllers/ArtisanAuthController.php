<?php

require_once __DIR__ . "/../helpers/artisan-mailer.php";

class ArtisanAuthController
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
    // REGISTER
    // ============================================================
    public function register()
    {
        $data = $this->getInput();

        $name         = trim($data['name']                 ?? '');
        $email        = trim($data['email']                ?? '');
        $phone        = trim($data['phone']                ?? '');
        $pass         = $data['password']                  ?? '';
        $bio          = trim($data['bio']                  ?? '');
        $social_links = trim($data['social_links']         ?? '');
        $website      = trim($data['website']              ?? '');
        $pin_code     = trim($data['pin_code']             ?? '');
        $locality     = trim($data['locality']             ?? '');
        $street       = trim($data['street_address']       ?? '');
        $city         = trim($data['city']                 ?? '');
        $state        = trim($data['state']                ?? '');
        $landmark     = trim($data['landmark']             ?? '');
        $acc_holder   = trim($data['account_holder_name']  ?? '');
        $bank_name    = trim($data['bank_name']            ?? '');
        $acc_number   = trim($data['account_number']       ?? '');
        $ifsc         = trim($data['ifsc_code']            ?? '');

        // Required field check
        if (
            !$name || !$email || !$phone || !$pass || !$pin_code || !$locality ||
            !$street || !$city || !$state || !$acc_holder || !$bank_name || !$acc_number || !$ifsc
        ) {
            echo json_encode(["error" => "All required fields must be filled."]);
            return;
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(["error" => "Invalid email address."]);
            return;
        }

        if (strlen($pass) < 8) {
            echo json_encode(["error" => "Password must be at least 8 characters."]);
            return;
        }

        // Duplicate email check
        $stmt = $this->pdo->prepare("SELECT id FROM artisans WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            echo json_encode(["error" => "This email is already registered as an artisan."]);
            return;
        }
        // ✅ CHECK 2: Check if email exists in users table (customers)
        $stmt = $this->pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            echo json_encode(["error" => "This email is already registered as a customer. Please use a different email for artisan account."]);
            return;
        }

        $hashed   = password_hash($pass, PASSWORD_BCRYPT);
        $location = $city . ', ' . $state;

        // Insert artisan
        $stmt = $this->pdo->prepare(
            "INSERT INTO artisans (name, email, phone, password_hash, bio, location,
             craft_category, approval_status, is_email_verified)
             VALUES (?, ?, ?, ?, ?, ?, 'General', 'pending', 0)"
        );
        $stmt->execute([$name, $email, $phone, $hashed, $bio, $location]);
        $artisanId = $this->pdo->lastInsertId();

        // Insert address
        $stmt = $this->pdo->prepare(
            "INSERT INTO artisan_addresses (artisan_id, pin_code, locality, street_address, city, state, landmark)
             VALUES (?, ?, ?, ?, ?, ?, ?)"
        );
        $stmt->execute([$artisanId, $pin_code, $locality, $street, $city, $state, $landmark]);

        // Insert bank details
        $stmt = $this->pdo->prepare(
            "INSERT INTO artisan_bank_details (artisan_id, account_holder_name, bank_name, account_number, ifsc_code)
             VALUES (?, ?, ?, ?, ?)"
        );
        $stmt->execute([$artisanId, $acc_holder, $bank_name, $acc_number, $ifsc]);

        // Generate OTP
        $otp    = str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiry = date("Y-m-d H:i:s", strtotime("+15 minutes"));

        $stmt = $this->pdo->prepare(
            "INSERT INTO artisan_verifications (artisan_id, token, expires_at, is_used)
             VALUES (?, ?, ?, 0)"
        );
        $stmt->execute([$artisanId, $otp, $expiry]);

        sendArtisanOTPEmail($email, $name, $otp);

        echo json_encode([
            "success" => true,
            "message" => "Registration successful! OTP sent to your email."
        ]);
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
            echo json_encode(["error" => "Email and OTP are required."]);
            return;
        }

        if (strlen($otp) !== 6 || !ctype_digit($otp)) {
            echo json_encode(["error" => "Invalid OTP format."]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id, name FROM artisans WHERE email = ?");
        $stmt->execute([$email]);
        $artisan = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$artisan) {
            echo json_encode(["error" => "Artisan not found."]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT * FROM artisan_verifications
             WHERE artisan_id = ? AND token = ? AND expires_at > NOW() AND is_used = 0
             ORDER BY id DESC LIMIT 1"
        );
        $stmt->execute([$artisan['id'], $otp]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            echo json_encode(["error" => "Invalid or expired OTP."]);
            return;
        }

        // Mark verified
        $this->pdo->prepare("UPDATE artisans SET is_email_verified = 1 WHERE id = ?")
            ->execute([$artisan['id']]);

        // Mark OTP used
        $this->pdo->prepare("UPDATE artisan_verifications SET is_used = 1 WHERE id = ?")
            ->execute([$record['id']]);

        // Send both emails
        sendArtisanWelcomeEmail($email, $artisan['name']);
        sendArtisanVerifiedEmail($email, $artisan['name']);

        echo json_encode([
            "success" => true,
            "message" => "Email verified successfully! Pending admin approval."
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
            echo json_encode(["error" => "Email is required."]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT id, name FROM artisans WHERE email = ?");
        $stmt->execute([$email]);
        $artisan = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$artisan) {
            echo json_encode(["error" => "Artisan not found."]);
            return;
        }

        // Cooldown check
        $stmt = $this->pdo->prepare(
            "SELECT last_sent_at, resend_count FROM artisan_verifications
             WHERE artisan_id = ? AND is_used = 0
             ORDER BY id DESC LIMIT 1"
        );
        $stmt->execute([$artisan['id']]);
        $last = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($last && $last['last_sent_at']) {
            $secondsAgo = time() - strtotime($last['last_sent_at']);
            if ($secondsAgo < 60) {
                $wait = 60 - $secondsAgo;
                echo json_encode(["error" => "Please wait {$wait} seconds before resending.", "wait_seconds" => $wait]);
                return;
            }
            if ($last['resend_count'] >= 3) {
                echo json_encode(["error" => "Maximum resend attempts reached. Try again after 1 hour."]);
                return;
            }
        }

        // Invalidate old OTP
        $this->pdo->prepare("UPDATE artisan_verifications SET is_used = 1 WHERE artisan_id = ? AND is_used = 0")
            ->execute([$artisan['id']]);

        // New OTP
        $otp    = str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiry = date("Y-m-d H:i:s", strtotime("+15 minutes"));

        $stmt = $this->pdo->prepare(
            "INSERT INTO artisan_verifications (artisan_id, token, expires_at, is_used, resend_count, last_sent_at)
             VALUES (?, ?, ?, 0, 1, NOW())"
        );
        $stmt->execute([$artisan['id'], $otp, $expiry]);

        sendArtisanOTPEmail($email, $artisan['name'], $otp);

        echo json_encode(["success" => true, "message" => "OTP resent successfully!", "cooldown" => 60]);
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
            echo json_encode(["error" => "Email and password are required."]);
            return;
        }

        $stmt = $this->pdo->prepare("SELECT * FROM artisans WHERE email = ?");
        $stmt->execute([$email]);
        $artisan = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$artisan) {
            echo json_encode(["error" => "No artisan account found with this email."]);
            return;
        }

        if (empty($artisan['password_hash'])) {
            echo json_encode(["error" => "Password not set. Please register first."]);
            return;
        }

        if (!$artisan['is_email_verified']) {
            echo json_encode(["error" => "Please verify your email first. Check your inbox for the OTP."]);
            return;
        }

        if (!password_verify($pass, $artisan['password_hash'])) {
            echo json_encode(["error" => "Incorrect password. Please try again."]);
            return;
        }

        $status = $artisan['approval_status'];

        if ($status === 'pending') {
            echo json_encode(["success" => true, "approval_status" => "pending"]);
            return;
        }

        if ($status === 'rejected') {
            echo json_encode(["success" => true, "approval_status" => "rejected"]);
            return;
        }

        // Approved — set session
        session_regenerate_id(false);
        $_SESSION['artisan_id']    = $artisan['id'];
        $_SESSION['artisan_email'] = $artisan['email'];
        $_SESSION['artisan_name']  = $artisan['name'];
        $_SESSION['artisan_role']  = 'artisan';

        echo json_encode([
            "success"         => true,
            "approval_status" => "approved",
            "artisan"         => [
                "id"    => $artisan['id'],
                "name"  => $artisan['name'],
                "email" => $artisan['email'],
                "phone" => $artisan['phone']
            ]
        ]);
    }
}
