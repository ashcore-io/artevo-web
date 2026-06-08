<?php
// ══════════════════════════════════════════════════════
// File: backend/routes/api.php
// Version: 2.1 — ArtisanMiddleware + public categories
// ══════════════════════════════════════════════════════

require_once "../controllers/AuthController.php";
require_once "../controllers/ProfileController.php";
require_once "../controllers/CartController.php";
require_once "../controllers/ArtisanAuthController.php";
require_once "../controllers/OrderController.php";

$method  = $_SERVER['REQUEST_METHOD'];
$request = $_GET['route'] ?? '';

$auth        = new AuthController($pdo);
$profile     = new ProfileController($pdo);
$cart        = new CartController($pdo);
$artisanAuth = new ArtisanAuthController($pdo);
$order       = new OrderController($pdo);

// ===================== AUTH =====================
if ($request === "signup" && $method === "POST") {
    $auth->signup();
} elseif ($request === "login" && $method === "POST") {
    $auth->login();
} elseif ($request === "google-login" && $method === "POST") {
    $auth->googleLogin();
} elseif ($request === "logout" && $method === "POST") {
    $auth->logout();
} elseif ($request === "me" && $method === "GET") {
    $auth->me();
} elseif ($request === "verify-email" && $method === "GET") {
    header_remove("Content-Type");
    header("Content-Type: text/html");
    $auth->verifyEmail();
} elseif ($request === "verify-otp"     && $method === "POST") { $auth->verifyOTP(); }
elseif  ($request === "resend-otp"      && $method === "POST") { $auth->resendOTP(); }
elseif  ($request === "forgot-password" && $method === "POST") { $auth->forgotPassword(); }
elseif  ($request === "reset-password"  && $method === "POST") { $auth->resetPassword(); }

// ===================== PROFILE =====================
elseif ($request === "profile/update"  && $method === "POST")  { $profile->update(); }
elseif ($request === "wishlist"        && $method === "GET")   { $profile->getWishlist(); }
elseif ($request === "wishlist/add"    && $method === "POST")  { $profile->addWishlist(); }
elseif ($request === "wishlist/remove" && $method === "DELETE"){ $profile->removeWishlist(); }
elseif ($request === "orders"          && $method === "GET")   { $profile->getOrders(); }

// ===================== CART =====================
elseif ($request === "cart"        && $method === "GET")  { $cart->getCart(); }
elseif ($request === "cart/add"    && $method === "POST") { $cart->addToCart(); }
elseif ($request === "cart/update" && $method === "POST") { $cart->updateCart(); }
elseif ($request === "cart/remove" && $method === "POST") { $cart->removeFromCart(); }
elseif ($request === "cart/clear"  && $method === "POST") { $cart->clearCart(); }

// ===================== CHECKOUT =====================
elseif ($request === "checkout/data"  && $method === "GET")  { $order->getCheckoutData(); }
elseif ($request === "checkout/place" && $method === "POST") { $order->placeSimulatedOrder(); }
elseif ($request === "order/success"  && $method === "GET")  { $order->getOrderSuccess(); }

// ===================== PUBLIC: CATEGORIES =====================
// Accessible by artisan dashboard upload form (no auth needed)
elseif ($request === "categories" && $method === "GET") {
    $rows = $pdo->query("SELECT id, name FROM categories ORDER BY name ASC")->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(["success" => true, "categories" => $rows]);

// ===================== PUBLIC: PRODUCT DETAIL =====================
} elseif ($request === "product/detail" && $method === "GET") {
    $id = intval($_GET['id'] ?? 0);
    if (!$id) { echo json_encode(["error" => "Product ID required"]); exit; }

    $stmt = $pdo->prepare(
        "SELECT p.id, p.name, p.description, p.price, p.discount_price,
                p.stock_quantity, p.is_active,
                COALESCE(a.name,'Admin') as artisan_name,
                COALESCE(c.name,'-')    as category_name,
                a.id as artisan_id, c.id as category_id
         FROM products p
         LEFT JOIN artisans   a ON p.artisan_id  = a.id
         LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = ? AND p.is_active = 1 AND p.approval_status = 'approved'"
    );
    $stmt->execute([$id]);
    $product = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$product) {
        http_response_code(404);
        echo json_encode(["error" => "Product not found"]);
        exit;
    }

    $imgStmt = $pdo->prepare(
        "SELECT id, image_url, is_primary FROM product_images
         WHERE product_id = ? ORDER BY is_primary DESC, id ASC"
    );
    $imgStmt->execute([$id]);
    $images = $imgStmt->fetchAll(PDO::FETCH_ASSOC);

    $revStmt = $pdo->prepare(
        "SELECT r.id, r.rating, r.comment, r.created_at, r.admin_reply,
                CONCAT(u.first_name,' ',u.last_name) as reviewer_name
         FROM reviews r JOIN users u ON r.user_id = u.id
         WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 20"
    );
    $revStmt->execute([$id]);
    $reviews = $revStmt->fetchAll(PDO::FETCH_ASSOC);

    $ratingStmt = $pdo->prepare(
        "SELECT AVG(rating) as avg_rating, COUNT(*) as total FROM reviews WHERE product_id = ?"
    );
    $ratingStmt->execute([$id]);
    $ratingData = $ratingStmt->fetch(PDO::FETCH_ASSOC);

    echo json_encode([
        "success"       => true,
        "product"       => $product,
        "images"        => $images,
        "reviews"       => $reviews,
        "avg_rating"    => round($ratingData['avg_rating'] ?? 0, 1),
        "total_reviews" => intval($ratingData['total'] ?? 0)
    ]);

// ===================== PUBLIC: SUBMIT REVIEW =====================
} elseif ($request === "review/submit" && $method === "POST") {
    $user_id = $_SESSION['user_id'] ?? null;
    if (!$user_id) { http_response_code(401); echo json_encode(["error" => "Login required"]); exit; }

    $data       = json_decode(file_get_contents("php://input"), true);
    $product_id = intval($data['product_id'] ?? 0);
    $rating     = intval($data['rating']     ?? 0);
    $comment    = trim($data['comment']      ?? '');

    if (!$product_id || $rating < 1 || $rating > 5 || !$comment) {
        echo json_encode(["error" => "Product, rating (1-5) and comment required"]); exit;
    }

    $check = $pdo->prepare("SELECT id FROM reviews WHERE user_id=? AND product_id=?");
    $check->execute([$user_id, $product_id]);
    if ($check->fetch()) { echo json_encode(["error" => "You have already reviewed this product"]); exit; }

    $pdo->prepare(
        "INSERT INTO reviews (user_id, product_id, rating, comment, created_at) VALUES (?,?,?,?,NOW())"
    )->execute([$user_id, $product_id, $rating, $comment]);

    echo json_encode(["success" => true, "message" => "Review submitted!"]);

// ===================== CONTACT (public) =====================
} elseif ($request === "contact/submit" && $method === "POST") {
    require_once "../helpers/artisan-mailer.php";
    $data    = json_decode(file_get_contents("php://input"), true);
    $name    = trim($data['name']    ?? '');
    $email   = trim($data['email']   ?? '');
    $subject = trim($data['subject'] ?? '');
    $message = trim($data['message'] ?? '');

    if (!$name || !$email || !$subject || !$message) { echo json_encode(["error" => "All fields required"]); exit; }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL))   { echo json_encode(["error" => "Invalid email"]); exit; }
    if (strlen($message) > 2000)                       { echo json_encode(["error" => "Message too long"]); exit; }

    $pdo->prepare(
        "INSERT INTO contact_messages (name,email,subject,message,status,ip_address,created_at)
         VALUES (?,?,?,?,'new',?,NOW())"
    )->execute([$name, $email, $subject, $message, $_SERVER['REMOTE_ADDR'] ?? null]);

    sendContactAutoReply($email, $name, $subject);
    echo json_encode(["success" => true, "message" => "Message sent! We'll get back to you within 24-48 hours."]);

// ===================== ADMIN =====================
} elseif (strpos($request, 'admin/') === 0) {
    require_once "../middleware/AdminMiddleware.php";
    require_once "../controllers/AdminController.php";
    AdminMiddleware::check();
    $admin = new AdminController($pdo);

    if      ($request === "admin/stats"                && $method === "GET")  { $admin->getStats(); }
    elseif  ($request === "admin/products"             && $method === "GET")  { $admin->getProducts(); }
    elseif  ($request === "admin/categories"           && $method === "GET")  { $admin->getCategories(); }
    elseif  ($request === "admin/artisans-list"        && $method === "GET")  { $admin->getApprovedArtisans(); }
    elseif  ($request === "admin/product/add"          && $method === "POST") { $admin->addProduct(); }
    elseif  ($request === "admin/product/images"       && $method === "POST") { $admin->uploadProductImages(); }
    elseif  ($request === "admin/product/image/delete" && $method === "POST") { $admin->deleteProductImage(); }
    elseif  ($request === "admin/product/delete"       && $method === "POST") { $admin->deleteProduct(); }
    elseif  ($request === "admin/product/status"       && $method === "POST") { $admin->toggleProductStatus(); }
    elseif  ($request === "admin/orders"               && $method === "GET")  { $admin->getOrders(); }
    elseif  ($request === "admin/order/detail"         && $method === "GET")  { $admin->getOrderDetail(); }
    elseif  ($request === "admin/order/status"         && $method === "POST") { $admin->updateOrderStatus(); }
    elseif  ($request === "admin/users"                && $method === "GET")  { $admin->getUsers(); }
    elseif  ($request === "admin/customers"            && $method === "GET")  { $admin->getUsers(); }
    elseif  ($request === "admin/customer/detail"      && $method === "GET")  { $admin->getCustomerDetail(); }
    elseif  ($request === "admin/block-customer"       && $method === "POST") { $admin->blockCustomer(); }
    elseif  ($request === "admin/artisans"             && $method === "GET")  { $admin->getArtisans(); }
    elseif  ($request === "admin/artisan/status"       && $method === "POST") { $admin->updateArtisanStatus(); }
    elseif  ($request === "admin/reviews"              && $method === "GET")  { $admin->getReviews(); }
    elseif  ($request === "admin/review/flag"          && $method === "POST") { $admin->flagReview(); }
    elseif  ($request === "admin/review/delete"        && $method === "POST") { $admin->deleteReview(); }
    elseif  ($request === "admin/review/reply"         && $method === "POST") { $admin->replyReview(); }
    elseif  ($request === "admin/contacts"             && $method === "GET")  { $admin->getContacts(); }
    elseif  ($request === "admin/contact/read"         && $method === "POST") { $admin->markContactRead(); }
    elseif  ($request === "admin/contact/reply"        && $method === "POST") { $admin->replyContact(); }
    else { http_response_code(404); echo json_encode(["error" => "Admin route not found"]); }

// ===================== ARTISAN AUTH — must come before artisan/* catch-all =====================
} elseif ($request === "artisan/register"   && $method === "POST") { $artisanAuth->register(); }
elseif   ($request === "artisan/verify-otp" && $method === "POST") { $artisanAuth->verifyOTP(); }
elseif   ($request === "artisan/resend-otp" && $method === "POST") { $artisanAuth->resendOTP(); }
elseif   ($request === "artisan/login"      && $method === "POST") { $artisanAuth->login(); }

// ===================== ARTISAN DASHBOARD (protected by ArtisanMiddleware) =====================
 elseif (strpos($request, 'artisan/') === 0) {

    require_once "../middleware/ArtisanMiddleware.php";
    require_once "../controllers/ArtisanDashboardController.php";

    $artisanId = ArtisanMiddleware::check($pdo);
    $dashboard = new ArtisanDashboardController($pdo, $artisanId);

    if      ($request === "artisan/profile"              && $method === "GET")  { $dashboard->getProfile(); }
    elseif  ($request === "artisan/profile/update"       && $method === "POST") { $dashboard->updateProfile(); }
    elseif  ($request === "artisan/profile/photo"        && $method === "POST") { $dashboard->uploadProfilePhoto(); }
    elseif  ($request === "artisan/stats"                && $method === "GET")  { $dashboard->getStats(); }
    elseif  ($request === "artisan/my-products"          && $method === "GET")  { $dashboard->getMyProducts(); }
    elseif  ($request === "artisan/product/upload"       && $method === "POST") { $dashboard->uploadProduct(); }
    elseif  ($request === "artisan/product/update"       && $method === "POST") { $dashboard->updateProduct(); }
    elseif  ($request === "artisan/product/image/delete" && $method === "POST") { $dashboard->deleteProductImage(); }
    elseif  ($request === "artisan/my-orders"            && $method === "GET")  { $dashboard->getMyOrders(); }
    elseif  ($request === "artisan/earnings"             && $method === "GET")  { $dashboard->getEarnings(); }
    elseif  ($request === "artisan/notifications"        && $method === "GET")  { $dashboard->getNotifications(); }
    elseif  ($request === "artisan/notification/read"    && $method === "POST") { $dashboard->markNotificationRead(); }
    else { http_response_code(404); echo json_encode(["error" => "Artisan route not found"]); }

} else {
    http_response_code(404);
    echo json_encode(["error" => "Route Not Found"]);
}