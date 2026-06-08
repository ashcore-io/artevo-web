<?php
// ============================================================
// File: backend/middleware/CsrfMiddleware.php
// Purpose: CSRF token generation and validation
// ============================================================

class CsrfMiddleware
{
    // ── Generate token and store in session ──
    public static function getToken(): string
    {
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    // ── Validate token on POST/PUT/DELETE requests ──
    public static function validate(): void
{
    $method = $_SERVER['REQUEST_METHOD'];

    // Only check state-changing requests
    if (!in_array($method, ['POST', 'PUT', 'DELETE'])) {
        return;
    }

    // ← ADD THIS — Skip CSRF for artisan routes (protected by ArtisanMiddleware session)
    $request = $_GET['route'] ?? '';
    if (strpos($request, 'artisan/') === 0) {
        return;
    }

    // Read token from header (sent by JS fetch)
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    // Also allow token in JSON body as fallback
    if (empty($token)) {
        $body = json_decode(file_get_contents('php://input'), true);
        $token = $body['csrf_token'] ?? '';
    }

    $sessionToken = $_SESSION['csrf_token'] ?? '';

    // Validate — use hash_equals to prevent timing attacks
    if (empty($token) || empty($sessionToken) || !hash_equals($sessionToken, $token)) {
        http_response_code(403);
        echo json_encode([
            'error'   => 'Invalid or missing CSRF token',
            'code'    => 403
        ]);
        exit;
    }
}
    // ── Expose token via GET route ──
    public static function sendToken(): void
    {
        echo json_encode([
            'success' => true,
            'token'   => self::getToken()
        ]);
    }
}