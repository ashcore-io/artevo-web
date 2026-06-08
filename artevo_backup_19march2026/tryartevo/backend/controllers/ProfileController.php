<?php

class ProfileController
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

    private function isLoggedIn()
    {
        return isset($_SESSION['user_id']);
    }

    // ============================================================
    // UPDATE PROFILE
    // ============================================================
    public function update()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data = $this->getInput();

        $firstName = trim($data['first_name'] ?? '');
        $lastName  = trim($data['last_name']  ?? '');
        $phone     = trim($data['phone']      ?? '');

        if (!$firstName) {
            echo json_encode(["error" => "First name is required"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "UPDATE users SET first_name = ?, last_name = ?, phone = ?
             WHERE id = ?"
        );
        $stmt->execute([$firstName, $lastName, $phone, $_SESSION['user_id']]);

        // Update session name
        $_SESSION['user_name'] = $firstName;

        echo json_encode([
            "success" => true,
            "message" => "Profile updated successfully"
        ]);
    }

    // ============================================================
    // GET WISHLIST
    // ============================================================
    public function getWishlist()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT w.product_id, p.name, p.price, p.discount_price,
                    (SELECT pi.image_url FROM product_images pi 
                     WHERE pi.product_id = p.id AND pi.is_primary = 1 
                     LIMIT 1) as image_url
             FROM wishlist w
             JOIN products p ON w.product_id = p.id
             WHERE w.user_id = ?
             ORDER BY w.created_at DESC"
        );
        $stmt->execute([$_SESSION['user_id']]);
        $wishlist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["success" => true, "wishlist" => $wishlist]);
    }

    // ============================================================
    // ADD TO WISHLIST
    // ============================================================
    public function addWishlist()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data      = $this->getInput();
        $productId = $data['product_id'] ?? 0;

        if (!$productId) {
            echo json_encode(["error" => "Product ID required"]);
            return;
        }

        // INSERT IGNORE handles duplicates
        $stmt = $this->pdo->prepare(
            "INSERT IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)"
        );
        $stmt->execute([$_SESSION['user_id'], $productId]);

        echo json_encode(["success" => true, "wishlisted" => true]);
    }

    // ============================================================
    // REMOVE FROM WISHLIST
    // ============================================================
    public function removeWishlist()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data      = $this->getInput();
        $productId = $data['product_id'] ?? 0;

        $stmt = $this->pdo->prepare(
            "DELETE FROM wishlist WHERE user_id = ? AND product_id = ?"
        );
        $stmt->execute([$_SESSION['user_id'], $productId]);

        echo json_encode(["success" => true, "wishlisted" => false]);
    }

    // ============================================================
    // GET ORDERS
    // ============================================================
    public function getOrders()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT id, order_number, subtotal, shipping, tax, total,
                    payment_status, order_status, created_at
             FROM orders
             WHERE user_id = ?
             ORDER BY created_at DESC"
        );
        $stmt->execute([$_SESSION['user_id']]);
        $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["success" => true, "orders" => $orders]);
    }
}
