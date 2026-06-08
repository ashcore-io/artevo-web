<?php

require_once __DIR__ . "/../helpers/artisan-mailer.php";

class AdminController
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    // ============================================================
    // GET STATS
    // ============================================================
    public function getStats()
    {
        $sales            = $this->pdo->query("SELECT COALESCE(SUM(total),0) as t FROM orders WHERE payment_status='paid'")->fetch(PDO::FETCH_ASSOC)['t'];
        $products         = $this->pdo->query("SELECT COUNT(*) as c FROM products")->fetch(PDO::FETCH_ASSOC)['c'];
        $artisans         = $this->pdo->query("SELECT COUNT(*) as c FROM artisans WHERE approval_status='approved'")->fetch(PDO::FETCH_ASSOC)['c'];
        $customers        = $this->pdo->query("SELECT COUNT(*) as c FROM users WHERE role='customer'")->fetch(PDO::FETCH_ASSOC)['c'];
        $total_orders     = $this->pdo->query("SELECT COUNT(*) as c FROM orders")->fetch(PDO::FETCH_ASSOC)['c'];
        $pending_artisans = $this->pdo->query("SELECT COUNT(*) as c FROM artisans WHERE approval_status='pending'")->fetch(PDO::FETCH_ASSOC)['c'];
        $unread_contacts  = $this->pdo->query("SELECT COUNT(*) as c FROM contact_messages WHERE status='new'")->fetch(PDO::FETCH_ASSOC)['c'];

        $recent_orders = $this->pdo->query(
            "SELECT o.id, o.order_number, o.total, o.order_status, o.created_at,
                    u.first_name, u.last_name
             FROM orders o JOIN users u ON o.user_id=u.id
             ORDER BY o.created_at DESC LIMIT 5"
        )->fetchAll(PDO::FETCH_ASSOC);

        $monthly = $this->pdo->query(
            "SELECT DATE_FORMAT(created_at,'%b') as month, COALESCE(SUM(total),0) as total
             FROM orders WHERE payment_status='paid'
             AND created_at >= DATE_SUB(NOW(),INTERVAL 6 MONTH)
             GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY created_at ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            "success"          => true,
            "total_sales"      => $sales,
            "products"         => $products,
            "artisans"         => $artisans,
            "customers"        => $customers,
            "total_orders"     => $total_orders,
            "pending_artisans" => $pending_artisans,
            "unread_contacts"  => $unread_contacts,
            "recent_orders"    => $recent_orders,
            "monthly_sales"    => $monthly
        ]);
    }

    // ============================================================
    // GET PRODUCTS
    // ============================================================
    public function getProducts()
    {
        $rows = $this->pdo->query(
            "SELECT p.id, p.name, p.description, p.price, p.stock_quantity,
                    p.is_active, p.approval_status, p.created_at,
                    COALESCE(a.name, 'Admin') as artisan_name,
                    COALESCE(c.name, '-')     as category_name,
                    (SELECT pi.image_url FROM product_images pi
                     WHERE pi.product_id = p.id LIMIT 1) as primary_image
             FROM products p
             LEFT JOIN artisans   a ON p.artisan_id  = a.id
             LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.approval_status != 'deleted'
             ORDER BY p.created_at DESC"
        )->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["success" => true, "products" => $rows]);
    }

    // ============================================================
    // GET CATEGORIES
    // ============================================================
    public function getCategories()
    {
        $rows = $this->pdo->query("SELECT id, name FROM categories ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(["success" => true, "categories" => $rows]);
    }

    // ============================================================
    // GET APPROVED ARTISANS
    // ============================================================
    public function getApprovedArtisans()
    {
        $rows = $this->pdo->query("SELECT id, name FROM artisans WHERE approval_status='approved' ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(["success" => true, "artisans" => $rows]);
    }

    // ============================================================
    // ADD PRODUCT
    // ============================================================
    public function addProduct()
    {
        try {
            $data        = json_decode(file_get_contents("php://input"), true);
            $name        = trim($data['name']        ?? '');
            $description = trim($data['description'] ?? '');
            $price       = floatval($data['price']   ?? 0);
            $stock       = intval($data['stock']     ?? 0);
            $category_id = intval($data['category_id'] ?? 0);
            $artisan_id  = intval($data['artisan_id']  ?? 0) ?: null;

            if (!$name || !$price || !$category_id) {
                echo json_encode(["error" => "Name, price and category are required"]);
                return;
            }

            $stmt = $this->pdo->prepare(
                "INSERT INTO products (name, description, price, stock_quantity, category_id, artisan_id, is_active, approval_status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 1, 'approved', NOW())"
            );
            $stmt->execute([$name, $description, $price, $stock, $category_id, $artisan_id]);

            echo json_encode(["success" => true, "product_id" => $this->pdo->lastInsertId()]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // UPLOAD PRODUCT IMAGES
    // ============================================================
    public function uploadProductImages()
    {
        try {
            $product_id = intval($_POST['product_id'] ?? 0);
            if (!$product_id) {
                echo json_encode(["error" => "Product ID required"]);
                return;
            }

            if (empty($_FILES['images'])) {
                echo json_encode(["success" => true, "uploaded" => 0, "message" => "No images received"]);
                return;
            }

            $baseDir   = dirname(__DIR__, 2);
            $uploadDir = $baseDir . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'products' . DIRECTORY_SEPARATOR . $product_id . DIRECTORY_SEPARATOR;

            if (!is_dir($uploadDir)) {
                $created = mkdir($uploadDir, 0755, true);
                if (!$created) {
                    echo json_encode(["error" => "Cannot create upload folder. Please create manually: tryartevo/uploads/products/" . $product_id]);
                    return;
                }
            }

            if (!is_writable($uploadDir)) {
                echo json_encode(["error" => "Upload folder is not writable. Right-click uploads folder → uncheck Read-only"]);
                return;
            }

            $allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            $uploaded = 0;
            $skipped = 0;

            $existing = $this->pdo->prepare("SELECT COUNT(*) as c FROM product_images WHERE product_id=?");
            $existing->execute([$product_id]);
            $existingCount = $existing->fetch(PDO::FETCH_ASSOC)['c'];

            $files = $_FILES['images'];
            $count = is_array($files['name']) ? count($files['name']) : 1;

            for ($i = 0; $i < $count; $i++) {
                if (($existingCount + $uploaded) >= 5) break;
                $tmpName = is_array($files['tmp_name']) ? $files['tmp_name'][$i] : $files['tmp_name'];
                $size    = is_array($files['size'])     ? $files['size'][$i]     : $files['size'];
                $error   = is_array($files['error'])    ? $files['error'][$i]    : $files['error'];

                if ($error !== UPLOAD_ERR_OK) {
                    $skipped++;
                    continue;
                }
                if ($size > 2 * 1024 * 1024) {
                    $skipped++;
                    continue;
                }
                if (!is_uploaded_file($tmpName)) {
                    $skipped++;
                    continue;
                }

                $finfo    = finfo_open(FILEINFO_MIME_TYPE);
                $mimeType = finfo_file($finfo, $tmpName);
                finfo_close($finfo);

                if (!in_array($mimeType, $allowedMimes)) {
                    $skipped++;
                    continue;
                }

                $ext      = ($mimeType === 'image/png') ? 'png' : (($mimeType === 'image/webp') ? 'webp' : 'jpg');
                $filename = uniqid('img_') . '_' . time() . '_' . $i . '.' . $ext;
                $destPath = $uploadDir . $filename;

                if (move_uploaded_file($tmpName, $destPath)) {
                    $imageUrl  = 'uploads/products/' . $product_id . '/' . $filename;
                    $isPrimary = ($existingCount + $uploaded === 0) ? 1 : 0;
                    $this->pdo->prepare("INSERT INTO product_images (product_id, image_url, is_primary) VALUES (?, ?, ?)")->execute([$product_id, $imageUrl, $isPrimary]);
                    $uploaded++;
                } else {
                    $skipped++;
                }
            }

            if ($uploaded === 0 && $skipped > 0) {
                echo json_encode(["error" => "Images could not be saved. Check that tryartevo/uploads/ folder exists and is not read-only."]);
                return;
            }

            echo json_encode(["success" => true, "uploaded" => $uploaded, "message" => "$uploaded image(s) uploaded successfully"]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Upload failed: " . $e->getMessage()]);
        }
    }

    // ============================================================
    // DELETE PRODUCT IMAGE
    // ============================================================
    public function deleteProductImage()
    {
        try {
            $data     = json_decode(file_get_contents("php://input"), true);
            $image_id = intval($data['image_id'] ?? 0);
            if (!$image_id) {
                echo json_encode(["error" => "Image ID required"]);
                return;
            }

            $stmt = $this->pdo->prepare("SELECT image_url FROM product_images WHERE id=?");
            $stmt->execute([$image_id]);
            $img = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($img) {
                $fullPath = dirname(__DIR__, 2) . '/' . $img['image_url'];
                if (file_exists($fullPath)) unlink($fullPath);
                $this->pdo->prepare("DELETE FROM product_images WHERE id=?")->execute([$image_id]);
            }

            echo json_encode(["success" => true]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // TOGGLE PRODUCT STATUS
    // ============================================================
   public function toggleProductStatus()
{
    try {
        $data       = json_decode(file_get_contents("php://input"), true);
        $product_id = intval($data['product_id'] ?? 0);
        $is_active  = intval($data['is_active']  ?? 0);
        if (!$product_id) {
            echo json_encode(["error" => "Product ID required"]);
            return;
        }

        // ← FIXED: also update approval_status when activating
        if ($is_active == 1) {
            $this->pdo->prepare("UPDATE products SET is_active=1, approval_status='approved' WHERE id=?")->execute([$product_id]);
        } else {
            $this->pdo->prepare("UPDATE products SET is_active=0 WHERE id=?")->execute([$product_id]);
        }

        echo json_encode(["success" => true]);
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();

        if ($is_active == 1) {
            $this->notifyArtisanProductApproved($product_id);
        }
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["error" => "Something went wrong"]);
    }
}

    // ============================================================
    // DELETE PRODUCT
    // ============================================================
    public function deleteProduct()
    {
        try {
            $data       = json_decode(file_get_contents("php://input"), true);
            $product_id = intval($data['product_id'] ?? 0);
            if (!$product_id) {
                echo json_encode(["error" => "Product ID required"]);
                return;
            }

            $this->pdo->prepare("DELETE FROM product_images WHERE product_id=?")->execute([$product_id]);
            $this->pdo->prepare("DELETE FROM products WHERE id=?")->execute([$product_id]);

            echo json_encode(["success" => true, "message" => "Product deleted"]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong: " . $e->getMessage()]);
        }
    }

    // ============================================================
    // GET ORDERS
    // ============================================================
    public function getOrders()
    {
        try {
            $rows = $this->pdo->query(
                "SELECT o.id, o.order_number,
                        CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')) AS customer_name,
                        COALESCE(u.email, '')  AS customer_email,
                        o.total               AS total_amount,
                        o.order_status        AS status,
                        o.created_at,
                        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
                 FROM orders o
                 LEFT JOIN users u ON o.user_id = u.id
                 ORDER BY o.created_at DESC"
            )->fetchAll(PDO::FETCH_ASSOC);

            $counts = ['all' => 0, 'pending' => 0, 'processing' => 0, 'shipped' => 0, 'delivered' => 0, 'cancelled' => 0];
            foreach ($rows as $r) {
                $counts['all']++;
                $s = strtolower($r['status'] ?? '');
                if (isset($counts[$s])) $counts[$s]++;
            }

            echo json_encode(["success" => true, "orders" => $rows, "counts" => $counts]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Failed to fetch orders: " . $e->getMessage()]);
        }
    }

    // ============================================================
    // GET ORDER DETAIL
    // ============================================================
    public function getOrderDetail()
    {
        try {
            $order_id = intval($_GET['order_id'] ?? 0);
            if (!$order_id) {
                echo json_encode(["error" => "Order ID required"]);
                return;
            }

            $stmt = $this->pdo->prepare(
                "SELECT o.*,
                        CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')) AS customer_name,
                        COALESCE(u.email, '') AS customer_email,
                        COALESCE(u.phone, '') AS customer_phone
                 FROM orders o
                 LEFT JOIN users u ON o.user_id = u.id
                 WHERE o.id = ?"
            );
            $stmt->execute([$order_id]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$order) {
                echo json_encode(["error" => "Order not found"]);
                return;
            }

            $stmt2 = $this->pdo->prepare(
                "SELECT oi.quantity, oi.price,
                        COALESCE(p.name, 'Product') AS product_name,
                        (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = oi.product_id LIMIT 1) AS image_url
                 FROM order_items oi
                 LEFT JOIN products p ON oi.product_id = p.id
                 WHERE oi.order_id = ?"
            );
            $stmt2->execute([$order_id]);
            $items = $stmt2->fetchAll(PDO::FETCH_ASSOC);

            $address = [
                'name'    => trim(($order['shipping_first_name'] ?? '') . ' ' . ($order['shipping_last_name'] ?? '')),
                'line'    => $order['shipping_address'] ?? '',
                'city'    => $order['shipping_city']    ?? '',
                'state'   => $order['shipping_state']   ?? '',
                'pincode' => $order['shipping_pincode'] ?? '',
                'phone'   => $order['shipping_phone']   ?? '',
            ];

            echo json_encode(["success" => true, "order" => $order, "items" => $items, "address" => $address]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Failed to fetch order detail: " . $e->getMessage()]);
        }
    }

    // ============================================================
    // UPDATE ORDER STATUS
    // ============================================================
    public function updateOrderStatus()
    {
        try {
            $data    = json_decode(file_get_contents("php://input"), true);
            $id      = intval($data['order_id'] ?? 0);
            $status  = trim($data['status'] ?? '');
            $allowed = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
            if (!$id || !in_array($status, $allowed)) {
                echo json_encode(["error" => "Invalid request"]);
                return;
            }

            $this->pdo->prepare("UPDATE orders SET order_status=? WHERE id=?")->execute([$status, $id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            $this->sendOrderStatusEmail($id, $status);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // GET USERS
    // ============================================================
    public function getUsers()
    {
        $rows = $this->pdo->query(
            "SELECT u.id, u.first_name, u.last_name, u.email, u.phone,
                    u.is_email_verified, u.status, u.created_at,
                    COUNT(o.id)              as total_orders,
                    COALESCE(SUM(o.total),0) as total_spent
             FROM users u
             LEFT JOIN orders o ON o.user_id = u.id
             WHERE u.role = 'customer'
             GROUP BY u.id
             ORDER BY u.created_at DESC"
        )->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["success" => true, "users" => $rows]);
    }

    // ============================================================
    // GET CUSTOMER DETAIL
    // ============================================================
    public function getCustomerDetail()
    {
        try {
            $user_id = intval($_GET['id'] ?? 0);
            if (!$user_id) {
                echo json_encode(["error" => "User ID required"]);
                return;
            }

            $stmt = $this->pdo->prepare(
                "SELECT u.id, u.first_name, u.last_name, u.email, u.phone,
                        u.is_email_verified, u.status, u.created_at,
                        COUNT(o.id)              as total_orders,
                        COALESCE(SUM(o.total),0) as total_spent
                 FROM users u
                 LEFT JOIN orders o ON o.user_id = u.id
                 WHERE u.id = ? AND u.role = 'customer'
                 GROUP BY u.id"
            );
            $stmt->execute([$user_id]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$user) {
                echo json_encode(["error" => "Customer not found"]);
                return;
            }

            $oStmt = $this->pdo->prepare(
                "SELECT id, order_number, total, order_status, payment_status, created_at
                 FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10"
            );
            $oStmt->execute([$user_id]);
            $orders = $oStmt->fetchAll(PDO::FETCH_ASSOC);

            $addresses = [];
            try {
                $aStmt = $this->pdo->prepare("SELECT * FROM addresses WHERE user_id = ? LIMIT 3");
                $aStmt->execute([$user_id]);
                $addresses = $aStmt->fetchAll(PDO::FETCH_ASSOC);
            } catch (Exception $e) {
                $addresses = [];
            }

            echo json_encode(["success" => true, "user" => $user, "orders" => $orders, "addresses" => $addresses]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // GET ARTISANS
    // ============================================================
    public function getArtisans()
    {
        $rows = $this->pdo->query(
            "SELECT id, name, email, phone, craft_category,
                    approval_status, is_email_verified, created_at
             FROM artisans
             ORDER BY CASE approval_status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END, created_at DESC"
        )->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(["success" => true, "artisans" => $rows]);
    }

    // ============================================================
    // UPDATE ARTISAN STATUS
    // ============================================================
    public function updateArtisanStatus()
    {
        try {
            $data   = json_decode(file_get_contents("php://input"), true);
            $id     = intval($data['artisan_id'] ?? 0);
            $status = trim($data['status'] ?? '');
            if (!$id || !in_array($status, ['approved', 'rejected', 'pending'])) {
                echo json_encode(["error" => "Invalid"]);
                return;
            }

            $this->pdo->prepare("UPDATE artisans SET approval_status=? WHERE id=?")->execute([$status, $id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            $this->sendArtisanApprovalEmail($id, $status);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // BLOCK CUSTOMER
    // ============================================================
    public function blockCustomer()
    {
        try {
            $data       = json_decode(file_get_contents("php://input"), true);
            $user_id    = intval($data['user_id']    ?? 0);
            $is_blocked = intval($data['is_blocked'] ?? 1);
            if (!$user_id) {
                echo json_encode(["error" => "User ID required"]);
                return;
            }

            $status = $is_blocked ? 'blocked' : 'active';
            $this->pdo->prepare("UPDATE users SET status=? WHERE id=?")->execute([$status, $user_id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // GET REVIEWS — STEP 8
    // ============================================================
    public function getReviews()
    {
        try {
            $rows = $this->pdo->query(
                "SELECT r.id, r.rating, r.comment, r.created_at,
                        r.is_flagged, r.admin_reply, r.replied_at,
                        CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')) AS customer_name,
                        u.email AS customer_email,
                        p.name  AS product_name
                 FROM reviews r
                 JOIN users    u ON r.user_id    = u.id
                 JOIN products p ON r.product_id = p.id
                 ORDER BY r.is_flagged DESC, r.created_at DESC
                 LIMIT 200"
            )->fetchAll(PDO::FETCH_ASSOC);

            $counts = [
                'all'     => count($rows),
                'flagged' => count(array_filter($rows, fn($r) => $r['is_flagged'] == 1)),
                'replied' => count(array_filter($rows, fn($r) => !empty($r['admin_reply']))),
            ];

            echo json_encode(["success" => true, "reviews" => $rows, "counts" => $counts]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong: " . $e->getMessage()]);
        }
    }

    // ============================================================
    // FLAG REVIEW — STEP 8
    // ============================================================
    public function flagReview()
    {
        try {
            $data      = json_decode(file_get_contents("php://input"), true);
            $review_id = intval($data['review_id'] ?? 0);
            $flag      = intval($data['flag']      ?? 1);
            if (!$review_id) {
                echo json_encode(["error" => "Review ID required"]);
                return;
            }

            $this->pdo->prepare("UPDATE reviews SET is_flagged=? WHERE id=?")->execute([$flag, $review_id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // DELETE REVIEW — STEP 8
    // ============================================================
    public function deleteReview()
    {
        try {
            $data      = json_decode(file_get_contents("php://input"), true);
            $review_id = intval($data['review_id'] ?? 0);
            if (!$review_id) {
                echo json_encode(["error" => "Review ID required"]);
                return;
            }

            $this->pdo->prepare("DELETE FROM reviews WHERE id=?")->execute([$review_id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // REPLY TO REVIEW — STEP 8
    // ============================================================
    public function replyReview()
    {
        try {
            $data      = json_decode(file_get_contents("php://input"), true);
            $review_id = intval($data['review_id'] ?? 0);
            $reply     = trim($data['reply']       ?? '');
            if (!$review_id || !$reply) {
                echo json_encode(["error" => "Review ID and reply required"]);
                return;
            }

            $this->pdo->prepare("UPDATE reviews SET admin_reply=?, replied_at=NOW() WHERE id=?")->execute([$reply, $review_id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // GET CONTACTS
    // ============================================================
    public function getContacts()
    {
        try {
            $rows = $this->pdo->query(
                "SELECT id, name, email, subject, message, status, admin_reply, replied_at, created_at
                 FROM contact_messages ORDER BY created_at DESC"
            )->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(["success" => true, "messages" => $rows]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // MARK CONTACT READ
    // ============================================================
    public function markContactRead()
    {
        try {
            $data = json_decode(file_get_contents("php://input"), true);
            $id   = intval($data['id'] ?? 0);
            if (!$id) {
                echo json_encode(["error" => "ID required"]);
                return;
            }

            $this->pdo->prepare("UPDATE contact_messages SET status='read' WHERE id=? AND status='new'")->execute([$id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }

    // ============================================================
    // REPLY CONTACT
    // ============================================================
    public function replyContact()
    {
        try {
            $data  = json_decode(file_get_contents("php://input"), true);
            $id    = intval($data['id']    ?? 0);
            $reply = trim($data['reply']   ?? '');
            if (!$id || !$reply) {
                echo json_encode(["error" => "ID and reply required"]);
                return;
            }

            $stmt = $this->pdo->prepare("SELECT name, email, subject FROM contact_messages WHERE id=?");
            $stmt->execute([$id]);
            $msg = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$msg) {
                echo json_encode(["error" => "Not found"]);
                return;
            }

            $this->pdo->prepare("UPDATE contact_messages SET admin_reply=?, status='replied', replied_at=NOW() WHERE id=?")->execute([$reply, $id]);
            echo json_encode(["success" => true]);
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            sendContactAdminReply($msg['email'], $msg['name'], $msg['subject'], $reply);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(["error" => "Something went wrong"]);
        }
    }
    // ============================================================
    // NOTIFY ARTISAN — PRODUCT APPROVED
    // ============================================================
    private function notifyArtisanProductApproved($product_id)
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT p.name, p.artisan_id, a.email, a.name as artisan_name
             FROM products p
             JOIN artisans a ON p.artisan_id = a.id
             WHERE p.id = ?"
            );
            $stmt->execute([$product_id]);
            $p = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$p || !$p['email']) return;

            // Send email to artisan
            sendProductApprovedEmail($p['email'], $p['artisan_name'], $p['name']);

            // Insert notification in DB for artisan dashboard bell
            $this->pdo->prepare(
                "INSERT INTO artisan_notifications
             (artisan_id, type, title, message, is_read, created_at)
             VALUES (?, 'product_approved', 'Product Approved! 🎉',
             CONCAT('Your product \"', ?, '\" is now live on ARTeVO!'), 0, NOW())"
            )->execute([$p['artisan_id'], $p['name']]);
        } catch (Exception $e) {
            error_log("Product approval notify error: " . $e->getMessage());
        }
    }
    // ============================================================
    // PRIVATE HELPERS
    // ============================================================
    private function sendArtisanApprovalEmail($artisan_id, $status)
    {
        try {
            $stmt = $this->pdo->prepare("SELECT email, name FROM artisans WHERE id=?");
            $stmt->execute([$artisan_id]);
            $a = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$a || !$a['email']) return;
            $status === 'approved'
                ? sendArtisanApprovalEmail($a['email'], $a['name'])
                : sendArtisanRejectionEmail($a['email'], $a['name']);
        } catch (Exception $e) {
            error_log("Artisan email error: " . $e->getMessage());
        }
    }

    private function sendOrderStatusEmail($order_id, $new_status)
    {
        try {
            $stmt = $this->pdo->prepare("SELECT o.order_number, u.email, u.first_name FROM orders o JOIN users u ON o.user_id=u.id WHERE o.id=?");
            $stmt->execute([$order_id]);
            $o = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$o || !$o['email']) return;
            sendOrderStatusEmail($o['email'], $o['first_name'], $o['order_number'], $new_status);
        } catch (Exception $e) {
            error_log("Order email error: " . $e->getMessage());
        }
    }
}
