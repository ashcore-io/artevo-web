<?php

class CartController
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
    // GET CART
    // ============================================================
    public function getCart()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $stmt = $this->pdo->prepare(
            "SELECT c.id, c.product_id, c.size, c.quantity,
                    p.name, p.price, p.discount_price,
                    (SELECT pi.image_url FROM product_images pi 
                     WHERE pi.product_id = p.id AND pi.is_primary = 1 
                     LIMIT 1) as image_url
             FROM cart c
             JOIN products p ON c.product_id = p.id
             WHERE c.user_id = ?
             ORDER BY c.created_at DESC"
        );
        $stmt->execute([$_SESSION['user_id']]);
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $total = array_reduce($items, function($sum, $item) {
            $price = $item['discount_price'] ?? $item['price'];
            return $sum + ($price * $item['quantity']);
        }, 0);

        echo json_encode([
            "success" => true,
            "cart"    => $items,
            "total"   => $total,
            "count"   => array_sum(array_column($items, 'quantity'))
        ]);
    }

    // ============================================================
    // ADD TO CART
    // ============================================================
    public function addToCart()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data      = $this->getInput();
        $productId = intval($data['product_id'] ?? 0);
        $size      = trim($data['size'] ?? '');
        $quantity  = intval($data['quantity'] ?? 1);

        if (!$productId) {
            echo json_encode(["error" => "Product ID required"]);
            return;
        }

        // Check if product exists
        $stmt = $this->pdo->prepare("SELECT id, price FROM products WHERE id = ? AND is_active = 1");
        $stmt->execute([$productId]);
        $product = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$product) {
            echo json_encode(["error" => "Product not found"]);
            return;
        }

        // Check if already in cart
        $stmt = $this->pdo->prepare(
            "SELECT id, quantity FROM cart WHERE user_id = ? AND product_id = ? AND size = ?"
        );
        $stmt->execute([$_SESSION['user_id'], $productId, $size]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            // Update quantity
            $stmt = $this->pdo->prepare(
                "UPDATE cart SET quantity = quantity + ? WHERE id = ?"
            );
            $stmt->execute([$quantity, $existing['id']]);
        } else {
            // Insert new
            $stmt = $this->pdo->prepare(
                "INSERT INTO cart (user_id, product_id, size, quantity) VALUES (?, ?, ?, ?)"
            );
            $stmt->execute([$_SESSION['user_id'], $productId, $size, $quantity]);
        }

        // Return updated cart count
        $stmt = $this->pdo->prepare(
            "SELECT SUM(quantity) as count FROM cart WHERE user_id = ?"
        );
        $stmt->execute([$_SESSION['user_id']]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        echo json_encode([
            "success" => true,
            "message" => "Added to cart",
            "count"   => intval($row['count'])
        ]);
    }

    // ============================================================
    // UPDATE QUANTITY
    // ============================================================
    public function updateCart()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data     = $this->getInput();
        $cartId   = intval($data['cart_id'] ?? 0);
        $quantity = intval($data['quantity'] ?? 1);

        if ($quantity < 1) {
            // Remove if quantity is 0
            $stmt = $this->pdo->prepare("DELETE FROM cart WHERE id = ? AND user_id = ?");
            $stmt->execute([$cartId, $_SESSION['user_id']]);
        } else {
            $stmt = $this->pdo->prepare(
                "UPDATE cart SET quantity = ? WHERE id = ? AND user_id = ?"
            );
            $stmt->execute([$quantity, $cartId, $_SESSION['user_id']]);
        }

        echo json_encode(["success" => true]);
    }

    // ============================================================
    // REMOVE FROM CART
    // ============================================================
    public function removeFromCart()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $data   = $this->getInput();
        $cartId = intval($data['cart_id'] ?? 0);

        $stmt = $this->pdo->prepare("DELETE FROM cart WHERE id = ? AND user_id = ?");
        $stmt->execute([$cartId, $_SESSION['user_id']]);

        echo json_encode(["success" => true, "message" => "Removed from cart"]);
    }

    // ============================================================
    // CLEAR CART
    // ============================================================
    public function clearCart()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            return;
        }

        $stmt = $this->pdo->prepare("DELETE FROM cart WHERE user_id = ?");
        $stmt->execute([$_SESSION['user_id']]);

        echo json_encode(["success" => true, "message" => "Cart cleared"]);
    }
}