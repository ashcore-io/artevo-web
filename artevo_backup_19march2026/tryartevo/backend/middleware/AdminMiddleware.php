<?php
class AdminMiddleware {
    public static function check() {
        if (!isset($_SESSION['user_id']) || !isset($_SESSION['user_role'])) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            exit();
        }
        if (!in_array($_SESSION['user_role'], ['admin', 'super_admin'])) {
            http_response_code(403);
            echo json_encode(["error" => "Forbidden"]);
            exit();
        }
    }
}