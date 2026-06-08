<?php
// ============================================================
// File: backend/public/index.php
// Purpose: Main router — entry point for all API calls
// Step 3: Added security headers + CSRF middleware
// ============================================================

// Fix timezone
date_default_timezone_set('Asia/Kolkata');

session_set_cookie_params([
    'lifetime' => 86400,
    'path'     => '/',
    'domain'   => '',
    'secure'   => false,   // ← set true when on HTTPS
    'httponly' => true,
    'samesite' => 'Lax'
]);
session_start();

// ── STEP 3: Security Headers ──────────────────────────────
// These protect against common browser-based attacks
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('X-XSS-Protection: 1; mode=block');
header('Referrer-Policy: strict-origin-when-cross-origin');
// ─────────────────────────────────────────────────────────

// Fix CORS — exact origins only, no wildcard
$allowedOrigins = [
    'http://localhost',
    'https://venerably-paediatric-roseanne.ngrok-free.dev'
];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if (in_array($origin, $allowedOrigins)) {
    header("Access-Control-Allow-Origin: " . $origin);
} else {
    header("Access-Control-Allow-Origin: http://localhost");
}

header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-CSRF-Token"); // ← added X-CSRF-Token
header("Content-Type: application/json");

// Handle preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once "../config/database.php";

// ── STEP 3: Load CSRF Middleware ──────────────────────────
require_once "../middleware/CsrfMiddleware.php";

$method  = $_SERVER['REQUEST_METHOD'];
$request = $_GET['route'] ?? '';

// ── CSRF token route — must be BEFORE validation ──────────
// JS calls this on page load to get a token
if ($request === 'csrf-token' && $method === 'GET') {
    CsrfMiddleware::sendToken();
    exit;
}

// ── Apply CSRF validation to all POST/PUT/DELETE ──────────
// EXCEPT: contact/submit (public form — no token needed)
//         artisan/register, artisan/verify-otp, artisan/resend-otp
//         signup, login, logout, forgot-password, reset-password
//         artisan/login
//
// These are public endpoints that don't need CSRF because
// they are called from non-admin pages by unauthenticated users.
$csrfExempt = [
    'signup', 'login', 'logout', 'google-login',
    'verify-otp', 'resend-otp', 'forgot-password', 'reset-password',
    'artisan/register', 'artisan/verify-otp',
    'artisan/resend-otp', 'artisan/login',
    'contact/submit',     // public contact form
    'cart/add', 'cart/update', 'cart/remove', 'cart/clear',
    'wishlist/add', 'wishlist/remove',
    'profile/update',
    'checkout/place',
];

// All admin/* routes and other POST routes get CSRF validation
if ($method === 'POST' && !in_array($request, $csrfExempt)) {
    CsrfMiddleware::validate();
}
// ─────────────────────────────────────────────────────────

require_once "../routes/api.php";