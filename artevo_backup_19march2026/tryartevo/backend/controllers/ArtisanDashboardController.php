<?php
// ══════════════════════════════════════════════════════
// File: backend/controllers/ArtisanDashboardController.php
// Purpose: All artisan dashboard API methods
// Version: 1.0
// ══════════════════════════════════════════════════════

require_once __DIR__ . '/../helpers/artisan-mailer.php';

class ArtisanDashboardController
{
    private $pdo;
    private $artisanId;

    public function __construct($pdo, $artisanId)
    {
        $this->pdo       = $pdo;
        $this->artisanId = (int) $artisanId;
    }

    // ════════════════════════════════════════════════
    // 3a — GET PROFILE
    // ════════════════════════════════════════════════
    public function getProfile()
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT a.id, a.name, a.email, a.phone, a.bio,
                        a.craft_category, a.social_links, a.website,
                        a.profile_photo, a.approval_status,
                        a.is_email_verified, a.created_at
                 FROM artisans a
                 WHERE a.id = ?"
            );
            $stmt->execute([$this->artisanId]);
            $artisan = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$artisan) {
                http_response_code(404);
                echo json_encode(["error" => "Not found"]);
                return;
            }

            // Format member since
            $artisan['member_since'] = date('F Y', strtotime($artisan['created_at']));
            unset($artisan['created_at']);

            // Address
            $aStmt = $this->pdo->prepare(
                "SELECT street_address, locality, city, state, pin_code, landmark
                 FROM artisan_addresses WHERE artisan_id = ? LIMIT 1"
            );
            $aStmt->execute([$this->artisanId]);
            $address = $aStmt->fetch(PDO::FETCH_ASSOC) ?: null;

            // Bank details — masked
            $bStmt = $this->pdo->prepare(
                "SELECT account_holder_name, bank_name, account_number, ifsc_code
                 FROM artisan_bank_details WHERE artisan_id = ? LIMIT 1"
            );
            $bStmt->execute([$this->artisanId]);
            $bank = $bStmt->fetch(PDO::FETCH_ASSOC);
            if ($bank) {
                $accNum = $bank['account_number'] ?? '';
                $bank['account_number_masked'] = strlen($accNum) > 4
                    ? 'XXXXXX' . substr($accNum, -4)
                    : 'XXXXXXXX';
                unset($bank['account_number']);
            }

            echo json_encode([
                "success" => true,
                "artisan" => array_merge($artisan, [
                    "address" => $address,
                    "bank"    => $bank ?: null
                ])
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3b — UPDATE PROFILE
    // ════════════════════════════════════════════════
    public function updateProfile()
    {
        try {
            $data = json_decode(file_get_contents("php://input"), true) ?? [];

            $name          = trim($data['name']          ?? '');
            $phone         = trim($data['phone']         ?? '');
            $bio           = trim($data['bio']           ?? '');
            $craft_category= trim($data['craft_category']?? '');
            $social_links  = trim($data['social_links']  ?? '');
            $website       = trim($data['website']       ?? '');

            if (!$name) {
                echo json_encode(["error" => "Name is required"]);
                return;
            }

            // Sanitize
            $name           = htmlspecialchars($name,          ENT_QUOTES, 'UTF-8');
            $phone          = htmlspecialchars($phone,         ENT_QUOTES, 'UTF-8');
            $bio            = htmlspecialchars($bio,           ENT_QUOTES, 'UTF-8');
            $craft_category = htmlspecialchars($craft_category,ENT_QUOTES, 'UTF-8');
            $social_links   = htmlspecialchars($social_links,  ENT_QUOTES, 'UTF-8');
            $website        = filter_var($website, FILTER_SANITIZE_URL);

            $this->pdo->prepare(
                "UPDATE artisans
                 SET name=?, phone=?, bio=?, craft_category=?,
                     social_links=?, website=?
                 WHERE id=?"
            )->execute([$name, $phone, $bio, $craft_category,
                        $social_links, $website, $this->artisanId]);

            // Update session name
            $_SESSION['artisan_name'] = $name;

            echo json_encode(["success" => true, "message" => "Profile updated successfully"]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3c — UPLOAD PROFILE PHOTO
    // ════════════════════════════════════════════════
    public function uploadProfilePhoto()
    {
        try {
            if (empty($_FILES['photo'])) {
                echo json_encode(["error" => "No photo uploaded"]);
                return;
            }

            $file     = $_FILES['photo'];
            $tmpName  = $file['tmp_name'];
            $size     = $file['size'];
            $error    = $file['error'];

            if ($error !== UPLOAD_ERR_OK) {
                echo json_encode(["error" => "Upload error"]);
                return;
            }

            if ($size > 1 * 1024 * 1024) {
                echo json_encode(["error" => "Photo too large (max 1MB)"]);
                return;
            }

            // Validate MIME
            $finfo    = finfo_open(FILEINFO_MIME_TYPE);
            $mimeType = finfo_file($finfo, $tmpName);
            finfo_close($finfo);

            $allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            if (!in_array($mimeType, $allowed)) {
                echo json_encode(["error" => "Only JPG, PNG or WebP allowed"]);
                return;
            }

            // Upload dir
            $uploadDir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'artisans' . DIRECTORY_SEPARATOR;
            if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);

            $filename  = 'artisan_' . $this->artisanId . '_' . time() . '.jpg';
            $destPath  = $uploadDir . $filename;

            // Delete old photo
            $old = $this->pdo->prepare("SELECT profile_photo FROM artisans WHERE id=?");
            $old->execute([$this->artisanId]);
            $oldPhoto = $old->fetchColumn();
            if ($oldPhoto) {
                $oldPath = dirname(__DIR__, 2) . '/' . ltrim($oldPhoto, '/');
                if (file_exists($oldPath)) @unlink($oldPath);
            }

            if (!move_uploaded_file($tmpName, $destPath)) {
                echo json_encode(["error" => "Could not save photo"]);
                return;
            }

            $photoUrl = 'uploads/artisans/' . $filename;

            $this->pdo->prepare(
                "UPDATE artisans SET profile_photo=? WHERE id=?"
            )->execute([$photoUrl, $this->artisanId]);

            echo json_encode([
                "success"   => true,
                "photo_url" => '/' . $photoUrl
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3d — GET STATS
    // ════════════════════════════════════════════════
    public function getStats()
    {
        try {
            $id = $this->artisanId;

            // Product counts
            $pStmt = $this->pdo->prepare(
                "SELECT
                    COUNT(*) as total,
                    SUM(CASE WHEN is_active=1 AND approval_status='approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN approval_status='pending' THEN 1 ELSE 0 END) as pending,
                    SUM(CASE WHEN approval_status='rejected' THEN 1 ELSE 0 END) as rejected
                 FROM products WHERE artisan_id=?"
            );
            $pStmt->execute([$id]);
            $pCounts = $pStmt->fetch(PDO::FETCH_ASSOC);

            // Order counts
            $oStmt = $this->pdo->prepare(
                "SELECT
                    COUNT(DISTINCT o.id) as total_orders,
                    SUM(CASE WHEN o.order_status IN ('pending','confirmed','processing') THEN 1 ELSE 0 END) as pending_orders,
                    SUM(CASE WHEN o.order_status='delivered' THEN 1 ELSE 0 END) as completed_orders
                 FROM orders o
                 JOIN order_items oi ON oi.order_id = o.id
                 JOIN products p ON oi.product_id = p.id
                 WHERE p.artisan_id=?"
            );
            $oStmt->execute([$id]);
            $oCounts = $oStmt->fetch(PDO::FETCH_ASSOC);

            // Earnings
            $eStmt = $this->pdo->prepare(
                "SELECT
                    COALESCE(SUM(ROUND((oi.quantity * oi.price) * 0.90, 2)), 0) as total_earnings,
                    COALESCE(SUM(CASE WHEN MONTH(o.created_at)=MONTH(NOW())
                        AND YEAR(o.created_at)=YEAR(NOW())
                        THEN ROUND((oi.quantity * oi.price) * 0.90, 2) ELSE 0 END), 0) as this_month
                 FROM order_items oi
                 JOIN orders o ON oi.order_id = o.id
                 JOIN products p ON oi.product_id = p.id
                 WHERE p.artisan_id=? AND o.order_status='delivered'"
            );
            $eStmt->execute([$id]);
            $earnings = $eStmt->fetch(PDO::FETCH_ASSOC);

            // Avg rating
            $rStmt = $this->pdo->prepare(
                "SELECT ROUND(AVG(r.rating), 1) as avg_rating, COUNT(*) as total_reviews
                 FROM reviews r
                 JOIN products p ON r.product_id = p.id
                 WHERE p.artisan_id=?"
            );
            $rStmt->execute([$id]);
            $ratings = $rStmt->fetch(PDO::FETCH_ASSOC);

            // Monthly earnings (last 6 months)
            $mStmt = $this->pdo->prepare(
                "SELECT
                    DATE_FORMAT(o.created_at, '%b %Y') as month,
                    COALESCE(SUM(ROUND((oi.quantity * oi.price) * 0.90, 2)), 0) as earning
                 FROM order_items oi
                 JOIN orders o ON oi.order_id = o.id
                 JOIN products p ON oi.product_id = p.id
                 WHERE p.artisan_id=?
                   AND o.order_status='delivered'
                   AND o.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                 GROUP BY DATE_FORMAT(o.created_at, '%Y-%m')
                 ORDER BY o.created_at ASC"
            );
            $mStmt->execute([$id]);
            $monthly = $mStmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode([
                "success"              => true,
                "total_products"       => (int)($pCounts['total']    ?? 0),
                "approved_products"    => (int)($pCounts['approved'] ?? 0),
                "pending_products"     => (int)($pCounts['pending']  ?? 0),
                "rejected_products"    => (int)($pCounts['rejected'] ?? 0),
                "total_orders"         => (int)($oCounts['total_orders']     ?? 0),
                "pending_orders"       => (int)($oCounts['pending_orders']   ?? 0),
                "completed_orders"     => (int)($oCounts['completed_orders'] ?? 0),
                "total_earnings"       => (float)($earnings['total_earnings'] ?? 0),
                "this_month_earnings"  => (float)($earnings['this_month']     ?? 0),
                "avg_rating"           => (float)($ratings['avg_rating']      ?? 0),
                "total_reviews"        => (int)($ratings['total_reviews']     ?? 0),
                "monthly_earnings"     => $monthly
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3e — GET MY PRODUCTS
    // ════════════════════════════════════════════════
    public function getMyProducts()
    {
        try {
            $status = $_GET['status'] ?? 'all';
            $allowed = ['all', 'pending', 'approved', 'rejected'];
            if (!in_array($status, $allowed)) $status = 'all';

            $where = "p.artisan_id = ?";
            $params = [$this->artisanId];

            if ($status === 'approved') {
                $where .= " AND p.approval_status = 'approved' AND p.is_active = 1";
            } elseif ($status === 'pending') {
                $where .= " AND p.approval_status = 'pending'";
            } elseif ($status === 'rejected') {
                $where .= " AND p.approval_status = 'rejected'";
            }

            $rows = $this->pdo->prepare(
                "SELECT p.id, p.name, p.description, p.price, p.stock_quantity,
                        p.approval_status, p.is_active, p.reject_reason,
                        p.views_count, p.created_at,
                        COALESCE(c.name,'-') as category_name,
                        (SELECT COUNT(*) FROM order_items oi2
                         JOIN orders o2 ON oi2.order_id=o2.id
                         WHERE oi2.product_id=p.id) as total_orders,
                        (SELECT ROUND(AVG(r.rating),1) FROM reviews r
                         WHERE r.product_id=p.id) as avg_rating
                 FROM products p
                 LEFT JOIN categories c ON p.category_id = c.id
                 WHERE $where
                 ORDER BY p.created_at DESC"
            );
            $rows->execute($params);
            $products = $rows->fetchAll(PDO::FETCH_ASSOC);

            // Attach images + sizes
            foreach ($products as &$p) {
                $imgStmt = $this->pdo->prepare(
                    "SELECT id, image_url as path, is_primary
                     FROM product_images WHERE product_id=?
                     ORDER BY is_primary DESC, id ASC"
                );
                $imgStmt->execute([$p['id']]);
                $p['images'] = $imgStmt->fetchAll(PDO::FETCH_ASSOC);
                $p['total_orders'] = (int)($p['total_orders'] ?? 0);
                $p['avg_rating']   = (float)($p['avg_rating']  ?? 0);
            }

            echo json_encode(["success" => true, "products" => $products]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3f — UPLOAD PRODUCT
    // ════════════════════════════════════════════════
    public function uploadProduct()
    {
        try {
            // Rate limit: max 10 products per day
            $countStmt = $this->pdo->prepare(
                "SELECT COUNT(*) FROM products
                 WHERE artisan_id=? AND DATE(created_at)=CURDATE()"
            );
            $countStmt->execute([$this->artisanId]);
            if ($countStmt->fetchColumn() >= 10) {
                echo json_encode(["error" => "Daily product upload limit reached (10/day)"]);
                return;
            }

            // Validate required fields
            $name        = trim($_POST['name']        ?? '');
            $description = trim($_POST['description'] ?? '');
            $price       = floatval($_POST['price']   ?? 0);
            $stock       = intval($_POST['stock_qty'] ?? 0);
            $category_id = intval($_POST['category_id'] ?? 0);

            if (!$name || strlen($name) > 150) {
                echo json_encode(["error" => "Product name required (max 150 chars)"]); return;
            }
            if (!$description || strlen($description) > 2000) {
                echo json_encode(["error" => "Description required (max 2000 chars)"]); return;
            }
            if ($price < 1) {
                echo json_encode(["error" => "Price must be at least ₹1"]); return;
            }
            if ($stock < 0) {
                echo json_encode(["error" => "Stock cannot be negative"]); return;
            }

            // Verify category exists
            $catCheck = $this->pdo->prepare("SELECT id FROM categories WHERE id=?");
            $catCheck->execute([$category_id]);
            if (!$catCheck->fetch()) {
                echo json_encode(["error" => "Invalid category"]); return;
            }

            // Validate images
            if (empty($_FILES['images'])) {
                echo json_encode(["error" => "At least 1 image required"]); return;
            }

            $allowedMimes = ['image/jpeg','image/jpg','image/png','image/webp'];
            $files        = $_FILES['images'];
            $count        = is_array($files['name']) ? count($files['name']) : 1;

            if ($count > 5) {
                echo json_encode(["error" => "Maximum 5 images allowed"]); return;
            }

            // Sanitize text
            $name        = htmlspecialchars($name,        ENT_QUOTES, 'UTF-8');
            $description = htmlspecialchars($description, ENT_QUOTES, 'UTF-8');

            // Begin transaction
            $this->pdo->beginTransaction();

            try {
                // Insert product
                $stmt = $this->pdo->prepare(
                    "INSERT INTO products
                     (name, description, price, stock_quantity, category_id,
                      artisan_id, is_active, approval_status, created_at)
                     VALUES (?,?,?,?,?,?,0,'pending',NOW())"
                );
                $stmt->execute([$name, $description, $price, $stock,
                                $category_id, $this->artisanId]);
                $productId = $this->pdo->lastInsertId();

                // Upload images
                $uploadDir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'uploads'
                           . DIRECTORY_SEPARATOR . 'products'
                           . DIRECTORY_SEPARATOR . $productId
                           . DIRECTORY_SEPARATOR;
                if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);

                $uploaded = 0;
                for ($i = 0; $i < $count; $i++) {
                    $tmpName = is_array($files['tmp_name']) ? $files['tmp_name'][$i] : $files['tmp_name'];
                    $size    = is_array($files['size'])     ? $files['size'][$i]     : $files['size'];
                    $error   = is_array($files['error'])    ? $files['error'][$i]    : $files['error'];

                    if ($error !== UPLOAD_ERR_OK) continue;
                    if ($size > 2 * 1024 * 1024)  continue;
                    if (!is_uploaded_file($tmpName)) continue;

                    $finfo    = finfo_open(FILEINFO_MIME_TYPE);
                    $mimeType = finfo_file($finfo, $tmpName);
                    finfo_close($finfo);

                    if (!in_array($mimeType, $allowedMimes)) continue;

                    $ext      = ($mimeType === 'image/png') ? 'png' : (($mimeType === 'image/webp') ? 'webp' : 'jpg');
                    $filename = uniqid('img_') . '_' . time() . '_' . $i . '.' . $ext;
                    $destPath = $uploadDir . $filename;

                    if (move_uploaded_file($tmpName, $destPath)) {
                        $imageUrl  = 'uploads/products/' . $productId . '/' . $filename;
                        $isPrimary = ($uploaded === 0) ? 1 : 0;
                        $this->pdo->prepare(
                            "INSERT INTO product_images (product_id, image_url, is_primary)
                             VALUES (?,?,?)"
                        )->execute([$productId, $imageUrl, $isPrimary]);
                        $uploaded++;
                    }
                }

                if ($uploaded === 0) {
                    $this->pdo->rollBack();
                    echo json_encode(["error" => "Image upload failed. Check file format and size."]);
                    return;
                }

                // Sizes (optional)
                $sizes = $_POST['sizes'] ?? [];
                if (!empty($sizes) && is_array($sizes)) {
                    foreach ($sizes as $s) {
                        $sizeName = trim($s['size'] ?? '');
                        $modifier = floatval($s['price_modifier'] ?? 0);
                        if ($sizeName) {
                            $this->pdo->prepare(
                                "INSERT INTO product_sizes (product_id, size, price_modifier)
                                 VALUES (?,?,?)"
                            )->execute([$productId, htmlspecialchars($sizeName, ENT_QUOTES, 'UTF-8'), $modifier]);
                        }
                    }
                }

                // Notification for artisan
                $this->pdo->prepare(
                    "INSERT INTO artisan_notifications
                     (artisan_id, type, title, message)
                     VALUES (?,?,?,?)"
                )->execute([
                    $this->artisanId,
                    'product_submitted',
                    'Product Submitted for Review',
                    "Your product '$name' has been submitted and is awaiting admin review. Expected review time: 24-48 hours."
                ]);

                $this->pdo->commit();

                // Email artisan
                $artisanData = $this->pdo->prepare("SELECT email, name FROM artisans WHERE id=?");
                $artisanData->execute([$this->artisanId]);
                $artisan = $artisanData->fetch(PDO::FETCH_ASSOC);
                if ($artisan) {
                    try {
                        sendProductSubmittedEmail($artisan['email'], $artisan['name'], $name);
                    } catch (Exception $e) {
                        error_log('Product submitted email error: ' . $e->getMessage());
                    }
                }

                // Email admin
                try {
                    $adminEmail = 'tryartevo.dev@gmail.com';
                    sendAdminNewProductEmail($adminEmail, $artisan['name'] ?? 'Artisan', $name, $productId);
                } catch (Exception $e) {
                    error_log('Admin product notification email error: ' . $e->getMessage());
                }

                echo json_encode([
                    "success"    => true,
                    "product_id" => $productId,
                    "message"    => "Product submitted for review! You'll be notified once it's approved."
                ]);

            } catch (Exception $e) {
                $this->pdo->rollBack();
                throw $e;
            }
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3g — UPDATE PRODUCT (rejected only)
    // ════════════════════════════════════════════════
    public function updateProduct()
    {
        try {
            $data = json_decode(file_get_contents("php://input"), true) ?? [];

            $productId   = intval($data['product_id']  ?? 0);
            $name        = trim($data['name']           ?? '');
            $description = trim($data['description']    ?? '');
            $price       = floatval($data['price']      ?? 0);
            $stock       = intval($data['stock_qty']    ?? 0);
            $category_id = intval($data['category_id']  ?? 0);

            if (!$productId || !$name || !$price || !$category_id) {
                echo json_encode(["error" => "All fields required"]); return;
            }

            // Security: verify product belongs to this artisan AND is rejected
            $check = $this->pdo->prepare(
                "SELECT id, approval_status FROM products
                 WHERE id=? AND artisan_id=?"
            );
            $check->execute([$productId, $this->artisanId]);
            $product = $check->fetch(PDO::FETCH_ASSOC);

            if (!$product) {
                http_response_code(403);
                echo json_encode(["error" => "Product not found"]); return;
            }

            if ($product['approval_status'] !== 'rejected') {
                echo json_encode(["error" => "Only rejected products can be edited. Wait for pending review to complete."]); return;
            }

            $name        = htmlspecialchars($name,        ENT_QUOTES, 'UTF-8');
            $description = htmlspecialchars($description, ENT_QUOTES, 'UTF-8');

            $this->pdo->prepare(
                "UPDATE products
                 SET name=?, description=?, price=?, stock_quantity=?,
                     category_id=?, approval_status='pending',
                     is_active=0, reject_reason=NULL
                 WHERE id=? AND artisan_id=?"
            )->execute([$name, $description, $price, $stock,
                        $category_id, $productId, $this->artisanId]);

            // Notification
            $this->pdo->prepare(
                "INSERT INTO artisan_notifications (artisan_id, type, title, message)
                 VALUES (?,?,?,?)"
            )->execute([
                $this->artisanId,
                'product_resubmitted',
                'Product Resubmitted',
                "Your product '$name' has been updated and resubmitted for review."
            ]);

            echo json_encode([
                "success" => true,
                "message" => "Product updated and resubmitted for review!"
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3h — GET MY ORDERS (Etsy model — privacy safe)
    // ════════════════════════════════════════════════
    public function getMyOrders()
    {
        try {
            $status  = $_GET['status'] ?? 'all';
            $allowed = ['all','pending','confirmed','processing','shipped','delivered','cancelled'];
            if (!in_array($status, $allowed)) $status = 'all';

            $where  = "p.artisan_id = ?";
            $params = [$this->artisanId];

            if ($status !== 'all') {
                $where  .= " AND o.order_status = ?";
                $params[] = $status;
            }

            $stmt = $this->pdo->prepare(
                "SELECT
                    oi.id                                             AS order_item_id,
                    o.id                                              AS order_id,
                    o.order_number,
                    DATE_FORMAT(o.created_at, '%d %b %Y')            AS order_date,
                    p.name                                            AS product_name,
                    (SELECT pi.image_url FROM product_images pi
                     WHERE pi.product_id = p.id LIMIT 1)             AS product_image,
                    oi.size,
                    oi.quantity,
                    oi.price                                          AS unit_price,
                    (oi.quantity * oi.price)                         AS item_total,
                    ROUND((oi.quantity * oi.price) * 0.90, 2)        AS artisan_earning,
                    ROUND((oi.quantity * oi.price) * 0.10, 2)        AS commission,
                    o.order_status,
                    CONCAT(COALESCE(a.city,''), ', ',
                           COALESCE(a.state,''))                     AS delivery_region
                 FROM order_items oi
                 JOIN orders   o  ON oi.order_id   = o.id
                 JOIN products p  ON oi.product_id = p.id
                 LEFT JOIN addresses a ON a.user_id = o.user_id
                 WHERE $where
                 ORDER BY o.created_at DESC
                 LIMIT 100"
            );
            $stmt->execute($params);
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fix image paths
            foreach ($orders as &$order) {
                if ($order['product_image']) {
                    $img = $order['product_image'];
                    if (!str_starts_with($img, '/') && !str_starts_with($img, 'http')) {
                        $order['product_image'] = '/' . $img;
                    }
                }
            }

            echo json_encode(["success" => true, "orders" => $orders]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3i — GET EARNINGS
    // ════════════════════════════════════════════════
    public function getEarnings()
    {
        try {
            $period = $_GET['period'] ?? 'last6months';
            $allowed = ['thismonth','lastmonth','last3months','last6months','thisyear','all'];
            if (!in_array($period, $allowed)) $period = 'last6months';

            $dateFilter = match($period) {
                'thismonth'   => "AND MONTH(o.created_at)=MONTH(NOW()) AND YEAR(o.created_at)=YEAR(NOW())",
                'lastmonth'   => "AND PERIOD_DIFF(PERIOD(NOW()),PERIOD(o.created_at))=1",
                'last3months' => "AND o.created_at >= DATE_SUB(NOW(), INTERVAL 3 MONTH)",
                'last6months' => "AND o.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)",
                'thisyear'    => "AND YEAR(o.created_at)=YEAR(NOW())",
                default       => ""
            };

            // Summary
            $sStmt = $this->pdo->prepare(
                "SELECT
                    COALESCE(SUM(ROUND((oi.quantity*oi.price)*0.90,2)),0) AS total_earned,
                    COALESCE(SUM(ROUND((oi.quantity*oi.price)*0.10,2)),0) AS commission_paid,
                    COUNT(DISTINCT o.id) AS total_orders,
                    COALESCE(SUM(CASE WHEN o.order_status='delivered'
                        THEN ROUND((oi.quantity*oi.price)*0.90,2) ELSE 0 END),0) AS pending_payout
                 FROM order_items oi
                 JOIN orders o ON oi.order_id=o.id
                 JOIN products p ON oi.product_id=p.id
                 WHERE p.artisan_id=? $dateFilter"
            );
            $sStmt->execute([$this->artisanId]);
            $summary = $sStmt->fetch(PDO::FETCH_ASSOC);

            // Monthly breakdown
            $mStmt = $this->pdo->prepare(
                "SELECT
                    DATE_FORMAT(o.created_at,'%b %Y') AS month,
                    COUNT(DISTINCT o.id) AS orders,
                    COALESCE(SUM(ROUND((oi.quantity*oi.price)*0.90,2)),0) AS earning,
                    COALESCE(SUM(ROUND((oi.quantity*oi.price)*0.10,2)),0) AS commission
                 FROM order_items oi
                 JOIN orders o ON oi.order_id=o.id
                 JOIN products p ON oi.product_id=p.id
                 WHERE p.artisan_id=? $dateFilter
                 GROUP BY DATE_FORMAT(o.created_at,'%Y-%m')
                 ORDER BY o.created_at ASC"
            );
            $mStmt->execute([$this->artisanId]);
            $monthly = $mStmt->fetchAll(PDO::FETCH_ASSOC);

            // Top products
            $tStmt = $this->pdo->prepare(
                "SELECT
                    p.name AS product_name,
                    SUM(oi.quantity) AS total_sold,
                    COALESCE(SUM(ROUND((oi.quantity*oi.price)*0.90,2)),0) AS total_earning
                 FROM order_items oi
                 JOIN orders o ON oi.order_id=o.id
                 JOIN products p ON oi.product_id=p.id
                 WHERE p.artisan_id=? $dateFilter
                 GROUP BY p.id
                 ORDER BY total_earning DESC
                 LIMIT 5"
            );
            $tStmt->execute([$this->artisanId]);
            $topProducts = $tStmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode([
                "success"           => true,
                "period"            => $period,
                "total_earned"      => (float)($summary['total_earned']    ?? 0),
                "commission_paid"   => (float)($summary['commission_paid'] ?? 0),
                "total_orders"      => (int)($summary['total_orders']      ?? 0),
                "pending_payout"    => (float)($summary['pending_payout']  ?? 0),
                "monthly_breakdown" => $monthly,
                "top_products"      => $topProducts
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3j — GET NOTIFICATIONS
    // ════════════════════════════════════════════════
    public function getNotifications()
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT id, type, title, message, is_read, created_at
                 FROM artisan_notifications
                 WHERE artisan_id=?
                 ORDER BY created_at DESC
                 LIMIT 20"
            );
            $stmt->execute([$this->artisanId]);
            $notifications = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $unreadStmt = $this->pdo->prepare(
                "SELECT COUNT(*) FROM artisan_notifications
                 WHERE artisan_id=? AND is_read=0"
            );
            $unreadStmt->execute([$this->artisanId]);
            $unread = (int)$unreadStmt->fetchColumn();

            echo json_encode([
                "success"        => true,
                "unread_count"   => $unread,
                "notifications"  => $notifications
            ]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3k — MARK NOTIFICATION READ
    // ════════════════════════════════════════════════
    public function markNotificationRead()
    {
        try {
            $data     = json_decode(file_get_contents("php://input"), true) ?? [];
            $markAll  = $data['mark_all'] ?? false;
            $notifId  = intval($data['notification_id'] ?? 0);

            if ($markAll) {
                $this->pdo->prepare(
                    "UPDATE artisan_notifications SET is_read=1 WHERE artisan_id=?"
                )->execute([$this->artisanId]);
            } elseif ($notifId) {
                // Security: verify notification belongs to this artisan
                $this->pdo->prepare(
                    "UPDATE artisan_notifications SET is_read=1
                     WHERE id=? AND artisan_id=?"
                )->execute([$notifId, $this->artisanId]);
            } else {
                echo json_encode(["error" => "notification_id or mark_all required"]);
                return;
            }

            echo json_encode(["success" => true]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // 3l — DELETE PRODUCT IMAGE
    // ════════════════════════════════════════════════
    public function deleteProductImage()
    {
        try {
            $data     = json_decode(file_get_contents("php://input"), true) ?? [];
            $imageId  = intval($data['image_id'] ?? 0);

            if (!$imageId) {
                echo json_encode(["error" => "image_id required"]); return;
            }

            // Security: verify image belongs to this artisan's product
            $check = $this->pdo->prepare(
                "SELECT pi.id, pi.image_url, pi.product_id
                 FROM product_images pi
                 JOIN products p ON pi.product_id = p.id
                 WHERE pi.id=? AND p.artisan_id=?"
            );
            $check->execute([$imageId, $this->artisanId]);
            $image = $check->fetch(PDO::FETCH_ASSOC);

            if (!$image) {
                http_response_code(403);
                echo json_encode(["error" => "Image not found"]); return;
            }

            // Cannot delete if only 1 image remains
            $countStmt = $this->pdo->prepare(
                "SELECT COUNT(*) FROM product_images WHERE product_id=?"
            );
            $countStmt->execute([$image['product_id']]);
            if ($countStmt->fetchColumn() <= 1) {
                echo json_encode(["error" => "Cannot delete the last image. Upload another image first."]); return;
            }

            // Delete file
            $fullPath = dirname(__DIR__, 2) . '/' . $image['image_url'];
            if (file_exists($fullPath)) @unlink($fullPath);

            $this->pdo->prepare("DELETE FROM product_images WHERE id=?")->execute([$imageId]);

            echo json_encode(["success" => true]);
        } catch (Exception $e) {
            $this->error($e);
        }
    }

    // ════════════════════════════════════════════════
    // PRIVATE: Error handler
    // ════════════════════════════════════════════════
    private function error(Exception $e): void
    {
        error_log('ArtisanDashboardController error: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(["error" => "Something went wrong. Please try again."]);
    }
}