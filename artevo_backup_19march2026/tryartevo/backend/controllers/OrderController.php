<?php
// ============================================================
// FILE: /tryartevo/backend/controllers/OrderController.php
// ============================================================

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

class OrderController
{
    private $pdo;

    private $smtpEmail    = 'artevo.startup@gmail.com';
    private $smtpPassword = 'sigkeryauszlvkbb';
    private $smtpName     = 'ARTeVO';

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    private function isLoggedIn()
    {
        return isset($_SESSION['user_id']);
    }

    private function userId()
    {
        return $_SESSION['user_id'];
    }

    private function getInput()
    {
        return json_decode(file_get_contents('php://input'), true) ?? [];
    }

    // ============================================================
    // HELPER — Calculate totals from cart (BACKEND ONLY)
    // ============================================================
    private function calculateTotals()
    {
        $stmt = $this->pdo->prepare("
            SELECT c.quantity, c.size,
                   p.id as product_id, p.name, p.price,
                   p.discount_price, p.stock_quantity, p.is_active,
                   (SELECT pi.image_url FROM product_images pi
                    WHERE pi.product_id = p.id AND pi.is_primary = 1
                    LIMIT 1) as image_url
            FROM cart c
            JOIN products p ON c.product_id = p.id
            WHERE c.user_id = ?
        ");
        $stmt->execute([$this->userId()]);
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (empty($items)) return null;

        $subtotal = 0;
        foreach ($items as $item) {
            $price     = $item['discount_price'] ?: $item['price'];
            $subtotal += $price * $item['quantity'];
        }

        $shipping = $subtotal >= 999 ? 0 : 99;
        $tax      = round($subtotal * 0.18, 2);
        $total    = $subtotal + $shipping + $tax;

        return compact('items', 'subtotal', 'shipping', 'tax', 'total');
    }

    // ============================================================
    // 1. GET CHECKOUT DATA
    // ============================================================
    public function getCheckoutData()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        $calc = $this->calculateTotals();

        if (!$calc) {
            echo json_encode(['success' => false, 'error' => 'Cart is empty']);
            return;
        }

        $cartItems = [];
        foreach ($calc['items'] as $item) {
            $price = $item['discount_price'] ?: $item['price'];
            $cartItems[] = [
                'product_id' => $item['product_id'],
                'name'       => $item['name'],
                'price'      => $price,
                'quantity'   => $item['quantity'],
                'size'       => $item['size'],
                'image_url'  => $item['image_url'],
                'subtotal'   => $price * $item['quantity']
            ];
        }

        $addrStmt = $this->pdo->prepare("
            SELECT * FROM addresses
            WHERE user_id = ? AND is_default = 1
            LIMIT 1
        ");
        $addrStmt->execute([$this->userId()]);
        $savedAddress = $addrStmt->fetch(PDO::FETCH_ASSOC);

        echo json_encode([
            'success'       => true,
            'cart_items'    => $cartItems,
            'subtotal'      => $calc['subtotal'],
            'shipping'      => $calc['shipping'],
            'tax'           => $calc['tax'],
            'total'         => $calc['total'],
            'saved_address' => $savedAddress ?: null
        ]);
    }

    // ============================================================
    // 2. PLACE SIMULATED ORDER
    // ============================================================
    public function placeSimulatedOrder()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        // ── ✅ BLOCKED ACCOUNT CHECK — prevents blocked users from ordering ──
        $checkUser = $this->pdo->prepare("SELECT status FROM users WHERE id = ?");
        $checkUser->execute([$this->userId()]);
        $userStatus = $checkUser->fetchColumn();
        if ($userStatus === 'blocked') {
            http_response_code(403);
            echo json_encode([
                'success' => false,
                'error'   => 'Your account has been suspended. You cannot place orders. Contact artevo.startup@gmail.com'
            ]);
            return;
        }

        $data = $this->getInput();

        // ── Validate address fields ──
        $required = ['first_name', 'last_name', 'address', 'city', 'state', 'pincode', 'phone', 'email'];
        foreach ($required as $field) {
            if (empty(trim($data[$field] ?? ''))) {
                echo json_encode(['success' => false, 'error' => "Missing field: $field"]);
                return;
            }
        }

        $paymentMethod = $data['payment_method'] ?? 'cod';
        $cardLast4     = $paymentMethod === 'card' ? substr(preg_replace('/\D/', '', $data['card_last4'] ?? ''), -4) : null;

        // ── Recalculate totals in backend ──
        $calc = $this->calculateTotals();
        if (!$calc) {
            echo json_encode(['success' => false, 'error' => 'Cart is empty']);
            return;
        }

        // ── Validate stock ──
        foreach ($calc['items'] as $item) {
            if (!$item['is_active']) {
                echo json_encode(['success' => false, 'error' => "Product '{$item['name']}' is no longer available"]);
                return;
            }
            if ($item['stock_quantity'] < $item['quantity']) {
                echo json_encode(['success' => false, 'error' => "Insufficient stock for '{$item['name']}'"]);
                return;
            }
        }

        // ── Generate order number ──
        $orderNumber = 'ART' . date('Ymd') . rand(1000, 9999);

        // ── Determine payment status ──
        $paymentStatus = ($paymentMethod === 'cod') ? 'pending' : 'paid';

        // ── Sanitize address fields ──
        $firstName = htmlspecialchars(trim($data['first_name']));
        $lastName  = htmlspecialchars(trim($data['last_name']));
        $address   = htmlspecialchars(trim($data['address']));
        $city      = htmlspecialchars(trim($data['city']));
        $state     = htmlspecialchars(trim($data['state']));
        $pincode   = htmlspecialchars(trim($data['pincode']));
        $phone     = htmlspecialchars(trim($data['phone']));
        $email     = filter_var(trim($data['email']), FILTER_SANITIZE_EMAIL);

        try {
            $this->pdo->beginTransaction();

            // ── Insert order ──
            $stmt = $this->pdo->prepare("
                INSERT INTO orders (
                    user_id, order_number, subtotal, shipping, tax, total,
                    payment_status, order_status, payment_method,
                    shipping_first_name, shipping_last_name, shipping_address,
                    shipping_city, shipping_state, shipping_pincode,
                    shipping_phone, shipping_email, created_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?,
                    ?, 'confirmed', ?,
                    ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, NOW()
                )
            ");
            $stmt->execute([
                $this->userId(),
                $orderNumber,
                $calc['subtotal'],
                $calc['shipping'],
                $calc['tax'],
                $calc['total'],
                $paymentStatus,
                $paymentMethod,
                $firstName,
                $lastName,
                $address,
                $city,
                $state,
                $pincode,
                $phone,
                $email
            ]);
            $orderId = $this->pdo->lastInsertId();

            // ── Insert order items ──
            $itemStmt = $this->pdo->prepare("
                INSERT INTO order_items (order_id, product_id, size, quantity, price)
                VALUES (?, ?, ?, ?, ?)
            ");
            foreach ($calc['items'] as $item) {
                $price = $item['discount_price'] ?: $item['price'];
                $itemStmt->execute([$orderId, $item['product_id'], $item['size'], $item['quantity'], $price]);
            }

            // ── Save address if not exists ──
            $checkAddr = $this->pdo->prepare("
                SELECT id FROM addresses
                WHERE user_id = ? AND address_line = ? AND pincode = ?
                LIMIT 1
            ");
            $checkAddr->execute([$this->userId(), $address, $pincode]);
            if (!$checkAddr->fetch()) {
                $this->pdo->prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?")->execute([$this->userId()]);
                $addrInsert = $this->pdo->prepare("
                    INSERT INTO addresses (user_id, first_name, last_name, address_line, city, state, pincode, phone, is_default)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                ");
                $addrInsert->execute([$this->userId(), $firstName, $lastName, $address, $city, $state, $pincode, $phone]);
            }

            // ── Clear cart ──
            $this->pdo->prepare("DELETE FROM cart WHERE user_id = ?")->execute([$this->userId()]);

            $this->pdo->commit();

            // ── Send confirmation email ──
            $this->sendConfirmationEmail($email, $firstName, $orderNumber, $orderId, $calc, $data);

            echo json_encode([
                'success'      => true,
                'order_number' => $orderNumber,
                'order_id'     => $orderId
            ]);
        } catch (Exception $e) {
            $this->pdo->rollBack();
            echo json_encode(['success' => false, 'error' => 'Order failed. Please try again.']);
        }
    }

    // ============================================================
    // 3. GET ORDER SUCCESS DATA
    // ============================================================
    public function getOrderSuccess()
    {
        if (!$this->isLoggedIn()) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        $orderId = intval($_GET['order_id'] ?? 0);
        if (!$orderId) {
            echo json_encode(['success' => false, 'error' => 'Invalid order']);
            return;
        }

        $stmt = $this->pdo->prepare("
            SELECT * FROM orders WHERE id = ? AND user_id = ?
        ");
        $stmt->execute([$orderId, $this->userId()]);
        $order = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$order) {
            echo json_encode(['success' => false, 'error' => 'Order not found']);
            return;
        }

        $itemStmt = $this->pdo->prepare("
            SELECT oi.*, p.name, p.description,
                   (SELECT pi.image_url FROM product_images pi
                    WHERE pi.product_id = p.id AND pi.is_primary = 1
                    LIMIT 1) as image_url
            FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = ?
        ");
        $itemStmt->execute([$orderId]);
        $items = $itemStmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'success' => true,
            'order'   => $order,
            'items'   => $items
        ]);
    }

    // ============================================================
    // 4. SEND CONFIRMATION EMAIL
    // ============================================================
    private function sendConfirmationEmail($toEmail, $firstName, $orderNumber, $orderId, $calc, $addressData)
    {
        $itemRows = '';
        foreach ($calc['items'] as $item) {
            $price    = $item['discount_price'] ?: $item['price'];
            $imgUrl   = $item['image_url'] ?? '';
            $itemRows .= "
            <tr>
                <td style='padding:10px;border-bottom:1px solid #f0e8e0;'>
                    " . ($imgUrl ? "<img src='http://localhost{$imgUrl}' width='60' style='border-radius:6px;'>" : '') . "
                </td>
                <td style='padding:10px;border-bottom:1px solid #f0e8e0;'>
                    <strong>{$item['name']}</strong><br>
                    <small style='color:#888;'>Size: {$item['size']} | Qty: {$item['quantity']}</small>
                </td>
                <td style='padding:10px;border-bottom:1px solid #f0e8e0;text-align:right;font-weight:600;color:#8d6e63;'>
                    ₹" . number_format($price * $item['quantity'], 2) . "
                </td>
            </tr>";
        }

        $shippingDisplay = $calc['shipping'] == 0 ? 'FREE' : '₹' . number_format($calc['shipping'], 2);

        $htmlBody = "
        <!DOCTYPE html>
        <html>
        <head><meta charset='UTF-8'></head>
        <body style='margin:0;padding:0;background:#f8f4f0;font-family:Segoe UI,sans-serif;'>
            <div style='max-width:600px;margin:0 auto;background:white;border-radius:12px;overflow:hidden;'>
                <div style='background:#8d6e63;padding:30px;text-align:center;'>
                    <h1 style='color:white;margin:0;font-size:32px;letter-spacing:2px;'>ARTeVO</h1>
                    <p style='color:#f0e8e0;margin:6px 0 0;font-size:14px;'>From Tradition to Transformation</p>
                </div>
                <div style='padding:30px;text-align:center;background:#f9f6f3;border-bottom:1px solid #f0e8e0;'>
                    <div style='font-size:48px;'>✅</div>
                    <h2 style='color:#3e2723;margin:10px 0 4px;'>Order Confirmed!</h2>
                    <p style='color:#666;margin:0;'>Thank you <strong>{$firstName}</strong>! Your order has been placed successfully.</p>
                    <div style='display:inline-block;background:#8d6e63;color:white;padding:8px 20px;border-radius:20px;margin-top:12px;font-weight:600;font-size:16px;'>
                        {$orderNumber}
                    </div>
                </div>
                <div style='padding:24px;'>
                    <h3 style='color:#3e2723;margin:0 0 16px;border-bottom:2px solid #f0e8e0;padding-bottom:8px;'>Order Details</h3>
                    <table width='100%' cellpadding='0' cellspacing='0'>
                        <thead>
                            <tr style='background:#f9f6f3;'>
                                <th style='padding:10px;text-align:left;color:#888;font-size:12px;'>IMAGE</th>
                                <th style='padding:10px;text-align:left;color:#888;font-size:12px;'>PRODUCT</th>
                                <th style='padding:10px;text-align:right;color:#888;font-size:12px;'>PRICE</th>
                            </tr>
                        </thead>
                        <tbody>{$itemRows}</tbody>
                    </table>
                </div>
                <div style='padding:0 24px 24px;'>
                    <table width='100%' cellpadding='0' cellspacing='0'>
                        <tr>
                            <td style='padding:6px 0;color:#666;'>Subtotal</td>
                            <td style='padding:6px 0;text-align:right;'>₹" . number_format($calc['subtotal'], 2) . "</td>
                        </tr>
                        <tr>
                            <td style='padding:6px 0;color:#666;'>Shipping</td>
                            <td style='padding:6px 0;text-align:right;'>{$shippingDisplay}</td>
                        </tr>
                        <tr>
                            <td style='padding:6px 0;color:#666;'>GST (18%)</td>
                            <td style='padding:6px 0;text-align:right;'>₹" . number_format($calc['tax'], 2) . "</td>
                        </tr>
                        <tr style='border-top:2px solid #f0e8e0;'>
                            <td style='padding:10px 0;font-weight:700;font-size:16px;color:#3e2723;'>Total</td>
                            <td style='padding:10px 0;text-align:right;font-weight:700;font-size:16px;color:#8d6e63;'>₹" . number_format($calc['total'], 2) . "</td>
                        </tr>
                    </table>
                </div>
                <div style='padding:0 24px 24px;'>
                    <h3 style='color:#3e2723;margin:0 0 12px;border-bottom:2px solid #f0e8e0;padding-bottom:8px;'>Delivery Address</h3>
                    <p style='color:#555;margin:0;line-height:1.8;'>
                        <strong>{$addressData['first_name']} {$addressData['last_name']}</strong><br>
                        {$addressData['address']}<br>
                        {$addressData['city']}, {$addressData['state']} - {$addressData['pincode']}<br>
                        📱 {$addressData['phone']}
                    </p>
                    <p style='color:#888;margin:12px 0 0;font-size:13px;'>
                        📦 <strong>Expected Delivery: 3-5 Business Days</strong>
                    </p>
                </div>
                <div style='padding:0 24px 30px;text-align:center;'>
                    <a href='http://localhost/tryartevo/profile.html?panel=orders'
                       style='display:inline-block;background:#8d6e63;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;'>
                        Track Your Order
                    </a>
                </div>
                <div style='background:#3e2723;padding:20px;text-align:center;'>
                    <p style='color:#f0e8e0;margin:0;font-size:13px;'>artevo.startup@gmail.com | Maharashtra, India</p>
                    <p style='color:#a1887f;margin:6px 0 0;font-size:12px;'>© 2026 ARTeVO. All Rights Reserved.</p>
                </div>
            </div>
        </body>
        </html>";

        try {
            $mail = new PHPMailer(true);
            $mail->isSMTP();
            $mail->Host       = 'smtp.gmail.com';
            $mail->SMTPAuth   = true;
            $mail->Username   = $this->smtpEmail;
            $mail->Password   = $this->smtpPassword;
            $mail->SMTPSecure = 'tls';
            $mail->Port       = 587;

            $mail->setFrom($this->smtpEmail, $this->smtpName);
            $mail->addAddress($toEmail, $firstName);
            $mail->isHTML(true);
            $mail->Subject = "Order Confirmed! #{$orderNumber} — ARTeVO 🎉";
            $mail->Body    = $htmlBody;
            $mail->send();
        } catch (\Exception $e) {
            error_log("Email failed: " . $e->getMessage());
        }
    }
}