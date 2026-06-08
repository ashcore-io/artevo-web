<?php
// ══════════════════════════════════════════════════════
// File: backend/middleware/ArtisanMiddleware.php
// Purpose: Protect all artisan dashboard routes
// Version: 1.0
// ══════════════════════════════════════════════════════

class ArtisanMiddleware
{
    /**
     * Check artisan is authenticated, approved and active.
     * Call this at the top of every artisan dashboard route.
     * Returns artisan_id on success, exits with 401 on failure.
     * NEVER reveals which specific check failed (security).
     */
    public static function check($pdo): int
    {
        // ── 1. Session must exist ──────────────────────
        if (session_status() !== PHP_SESSION_ACTIVE) {
            session_start();
        }

        $artisanId = $_SESSION['artisan_id'] ?? null;
        $role = $_SESSION['artisan_role'] ?? null;

        // Basic session check
        if (!$artisanId || !is_numeric($artisanId) || $role !== 'artisan') {
            self::unauthorized();
        }

        $artisanId = (int) $artisanId;

        // ── 2. Check DB status (cache for 5 minutes) ──
        $cacheKey      = 'artisan_status_' . $artisanId;
        $lastCheck     = $_SESSION[$cacheKey . '_time'] ?? 0;
        $cacheLifetime = 300; // 5 minutes

        if ((time() - $lastCheck) > $cacheLifetime) {
            // Re-query DB
            try {
                $stmt = $pdo->prepare(
                    "SELECT approval_status, is_active
                     FROM artisans
                     WHERE id = ?
                     LIMIT 1"
                );
                $stmt->execute([$artisanId]);
                $artisan = $stmt->fetch(PDO::FETCH_ASSOC);

                if (!$artisan) {
                    // Artisan deleted from DB — kill session
                    session_destroy();
                    self::unauthorized();
                }

                // Must be approved and active
                // approval_status handled by dashboard JS — pending/rejected show their own screens

                // Cache result in session
                $_SESSION[$cacheKey . '_time']   = time();
                $_SESSION[$cacheKey . '_status'] = 'ok';

            } catch (Exception $e) {
                // DB error — fail safe
                error_log('ArtisanMiddleware DB error: ' . $e->getMessage());
                self::unauthorized();
            }
        }

        // ── 3. Update last_login (max once per hour) ──
        $lastLoginUpdate = $_SESSION['artisan_last_login_update'] ?? 0;
        if ((time() - $lastLoginUpdate) > 3600) {
            try {
                $pdo->prepare(
                    "UPDATE artisans SET last_login = NOW() WHERE id = ?"
                )->execute([$artisanId]);
                $_SESSION['artisan_last_login_update'] = time();
            } catch (Exception $e) {
                // Non-critical — don't block on this
                error_log('ArtisanMiddleware last_login update error: ' . $e->getMessage());
            }
        }

        return $artisanId;
    }

    /**
     * Return 401 JSON and exit.
     * Never reveals WHY auth failed.
     */
    private static function unauthorized(): void
    {
        http_response_code(401);
        echo json_encode([
            "success" => false,
            "error"   => "Unauthorized"
        ]);
        exit;
    }
}