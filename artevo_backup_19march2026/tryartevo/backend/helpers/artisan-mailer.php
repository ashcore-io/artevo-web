<?php
// ══════════════════════════════════════════════════════
// File: backend/helpers/artisan-mailer.php
// Purpose: All email functions for ARTeVO
// Version: 2.0 (product email functions added)
// ══════════════════════════════════════════════════════

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/PHPMailer/src/Exception.php';
require_once __DIR__ . '/PHPMailer/src/PHPMailer.php';
require_once __DIR__ . '/PHPMailer/src/SMTP.php';

// ── Shared mailer factory ─────────────────────────────
function createMailer(): PHPMailer
{
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->Host       = 'smtp.gmail.com';
    $mail->SMTPAuth   = true;
    $mail->Username   = 'tryartevo.dev@gmail.com';
    $mail->Password   = 'eooqvrmflfojwnlq';
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Port       = 587;
    $mail->Timeout    = 30;
    $mail->SMTPDebug  = 0;
    $mail->CharSet    = 'UTF-8';
    $mail->isHTML(true);
    $mail->setFrom('tryartevo.dev@gmail.com', 'ARTeVO');
    $mail->addReplyTo('tryartevo.dev@gmail.com', 'ARTeVO');
    return $mail;
}

// ── Shared email wrapper ──────────────────────────────
function artevoSendMail(string $to, string $toName, string $subject, string $body): bool
{
    try {
        $mail = createMailer();
        $mail->addAddress($to, $toName);
        $mail->Subject = $subject;
        $mail->Body    = $body;
        $mail->AltBody = strip_tags($body);
        $mail->send();
        return true;
    } catch (Exception $e) {
        error_log('ARTeVO email error to ' . $to . ': ' . $e->getMessage());
        return false;
    }
}

// ── Shared email template wrapper ────────────────────
function artevoEmailTemplate(string $title, string $content, string $ctaUrl = '', string $ctaText = ''): string
{
    $cta = '';
    if ($ctaUrl && $ctaText) {
        $cta = "
        <div style='text-align:center;margin:32px 0;'>
            <a href='$ctaUrl'
               style='background:#8d6e63;color:#ffffff;padding:14px 32px;
                      border-radius:8px;text-decoration:none;font-weight:600;
                      font-size:15px;display:inline-block;'>
                $ctaText
            </a>
        </div>";
    }

    return "
    <!DOCTYPE html>
    <html>
    <head><meta charset='UTF-8'></head>
    <body style='margin:0;padding:0;background:#f9f5f0;font-family:Segoe UI,Arial,sans-serif;'>
        <div style='max-width:600px;margin:0 auto;padding:40px 20px;'>

            <!-- Header -->
            <div style='background:linear-gradient(135deg,#3e2723,#5d4037);
                        border-radius:16px 16px 0 0;padding:32px;text-align:center;'>
                <h1 style='color:#ffcc80;margin:0;font-size:28px;letter-spacing:2px;'>ARTeVO</h1>
                <p style='color:rgba(255,255,255,0.8);margin:6px 0 0;font-size:13px;'>
                    From Tradition to Transformation
                </p>
            </div>

            <!-- Body -->
            <div style='background:#ffffff;padding:36px 32px;border-radius:0 0 16px 16px;
                        box-shadow:0 4px 20px rgba(0,0,0,0.08);'>
                <h2 style='color:#3e2723;margin-top:0;font-size:22px;'>$title</h2>
                $content
                $cta
                <hr style='border:none;border-top:1px solid #f0e8e0;margin:28px 0;'>
                <p style='color:#aaa;font-size:12px;margin:0;'>
                    © 2026 ARTeVO. All rights reserved.<br>
                    Maharashtra, India | artevo.startup@gmail.com
                </p>
            </div>
        </div>
    </body>
    </html>";
}

// ════════════════════════════════════════════════════════
// EMAIL 1 — OTP Verification (Customer)
// ════════════════════════════════════════════════════════
function sendOTPEmail(string $email, string $name, string $otp): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Thank you for joining ARTeVO! Use the OTP below to verify your email address.
        </p>
        <div style='background:#f9f5f0;border:2px dashed #8d6e63;border-radius:12px;
                    padding:24px;text-align:center;margin:24px 0;'>
            <p style='margin:0 0 8px;color:#888;font-size:13px;'>Your OTP Code</p>
            <span style='font-size:40px;font-weight:800;color:#3e2723;letter-spacing:12px;'>$otp</span>
            <p style='margin:12px 0 0;color:#aaa;font-size:12px;'>Valid for 10 minutes</p>
        </div>
        <p style='color:#888;font-size:13px;'>
            If you didn't create an account, please ignore this email.
        </p>";

    $body = artevoEmailTemplate('Verify Your Email', $content);
    return artevoSendMail($email, $name, 'ARTeVO: Email Verification OTP 🎨', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 2 — Welcome Email (Customer)
// ════════════════════════════════════════════════════════
function sendWelcomeEmail(string $email, string $name): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Welcome to ARTeVO! 🎉 Your account has been verified and you're all set to explore
            beautiful handcrafted art from India's most talented artisans.
        </p>
        <div style='background:#f9f5f0;border-radius:12px;padding:20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;font-weight:600;'>✨ What you can do:</p>
            <ul style='color:#555;font-size:14px;line-height:2;margin:10px 0 0;padding-left:20px;'>
                <li>Browse unique handcrafted products</li>
                <li>Add items to your wishlist</li>
                <li>Place orders with COD option</li>
                <li>Leave reviews for products you buy</li>
            </ul>
        </div>";

    $body = artevoEmailTemplate(
        'Welcome to ARTeVO! 🎨',
        $content,
        'https://artevoshop.store',
        'Start Shopping'
    );
    return artevoSendMail($email, $name, 'Welcome to ARTeVO — Handcrafted Art Marketplace', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 3 — Artisan OTP
// ════════════════════════════════════════════════════════
function sendArtisanOTPEmail(string $email, string $name, string $otp): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Thank you for registering as an artisan on ARTeVO! 
            Use the OTP below to verify your email.
        </p>
        <div style='background:#f9f5f0;border:2px dashed #8d6e63;border-radius:12px;
                    padding:24px;text-align:center;margin:24px 0;'>
            <p style='margin:0 0 8px;color:#888;font-size:13px;'>Your OTP Code</p>
            <span style='font-size:40px;font-weight:800;color:#3e2723;letter-spacing:12px;'>$otp</span>
            <p style='margin:12px 0 0;color:#aaa;font-size:12px;'>Valid for 10 minutes</p>
        </div>
        <p style='color:#888;font-size:13px;'>
            After verification, your account will be reviewed by our team.
            You'll receive an email once approved.
        </p>";

    $body = artevoEmailTemplate('Verify Your Artisan Account', $content);
    return artevoSendMail($email, $name, 'ARTeVO: Artisan Email Verification OTP', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 4 — Artisan Approval
// ════════════════════════════════════════════════════════
function sendArtisanApprovalEmail(string $email, string $name): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Congratulations! 🎉 Your artisan account has been <strong style='color:#2e7d32;'>approved</strong>
            by the ARTeVO team. You can now log in and start selling your handcrafted creations!
        </p>
        <div style='background:#e8f5e9;border-left:4px solid #4caf50;border-radius:0 8px 8px 0;
                    padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#2e7d32;font-size:14px;font-weight:600;'>✅ What's next:</p>
            <ul style='color:#555;font-size:14px;line-height:2;margin:10px 0 0;padding-left:20px;'>
                <li>Login to your artisan dashboard</li>
                <li>Complete your profile with a photo and bio</li>
                <li>Upload your first product for review</li>
                <li>Start earning with every sale</li>
            </ul>
        </div>";

    $dashboardUrl = 'https://artevoshop.store/sellerlogin.html';
    $body = artevoEmailTemplate(
        'Your Account is Approved! 🎨',
        $content,
        $dashboardUrl,
        'Login to Dashboard'
    );
    return artevoSendMail($email, $name, 'ARTeVO: Artisan Account Approved! 🎉', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 5 — Artisan Rejection
// ════════════════════════════════════════════════════════
function sendArtisanRejectionEmail(string $email, string $name): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Thank you for your interest in joining ARTeVO. After reviewing your application,
            we are unable to approve your account at this time.
        </p>
        <p style='color:#555;font-size:14px;line-height:1.7;'>
            Please contact our support team at
            <a href='mailto:artevo.startup@gmail.com' style='color:#8d6e63;'>artevo.startup@gmail.com</a>
            if you believe this was a mistake or need more information.
        </p>";

    $body = artevoEmailTemplate('Application Status Update', $content);
    return artevoSendMail($email, $name, 'ARTeVO: Application Update', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 6 — Order Status Update (Customer)
// ════════════════════════════════════════════════════════
function sendOrderStatusEmail(string $email, string $firstName, string $orderNumber, string $status): bool
{
    $statusMessages = [
        'confirmed'  => ['Confirmed ✅',    'Your order has been confirmed and is being prepared.', '#1565c0'],
        'processing' => ['Processing ⚙️',   'Your order is currently being processed.',             '#283593'],
        'shipped'    => ['Shipped 🚚',       'Your order is on its way! It will arrive soon.',       '#6a1b9a'],
        'delivered'  => ['Delivered 📦',     'Your order has been delivered. Enjoy your purchase!',  '#2e7d32'],
        'cancelled'  => ['Cancelled ❌',     'Your order has been cancelled. Contact us for help.',  '#c62828'],
    ];

    $info    = $statusMessages[$status] ?? ['Updated', 'Your order status has been updated.', '#8d6e63'];
    $label   = $info[0];
    $message = $info[1];
    $color   = $info[2];

    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$firstName</strong>,<br>
            Your order status has been updated.
        </p>
        <div style='background:#f9f5f0;border-radius:12px;padding:20px;margin:20px 0;text-align:center;'>
            <p style='margin:0 0 6px;color:#888;font-size:13px;'>Order Number</p>
            <p style='margin:0 0 16px;font-size:18px;font-weight:700;color:#3e2723;'>
                #$orderNumber
            </p>
            <span style='background:$color;color:#fff;padding:8px 20px;border-radius:20px;
                         font-size:14px;font-weight:600;'>$label</span>
            <p style='margin:16px 0 0;color:#555;font-size:14px;'>$message</p>
        </div>";

    $body = artevoEmailTemplate(
        'Order Status Update',
        $content,
        'https://artevoshop.store/profile.html?panel=orders',
        'View My Orders'
    );
    return artevoSendMail($email, $firstName, "ARTeVO: Your order #$orderNumber is $label", $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 7 — Contact Auto-Reply (Customer)
// ════════════════════════════════════════════════════════
function sendContactAutoReply(string $email, string $name, string $subject): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Thank you for contacting ARTeVO! We've received your message
            regarding <strong>\"$subject\"</strong>.
        </p>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;'>
                📬 We aim to respond within <strong>24-48 hours</strong>.<br>
                In the meantime, feel free to browse our collection of handcrafted products.
            </p>
        </div>";

    $body = artevoEmailTemplate(
        "We've Received Your Message",
        $content,
        'https://artevoshop.store',
        'Continue Shopping'
    );
    return artevoSendMail($email, $name, "ARTeVO: We received your message — \"$subject\"", $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 8 — Admin Reply to Contact Message
// ════════════════════════════════════════════════════════
function sendContactAdminReply(string $email, string $name, string $subject, string $reply): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            The ARTeVO team has replied to your message about <strong>\"$subject\"</strong>.
        </p>
        <div style='background:#f9f5f0;border-left:4px solid #8d6e63;border-radius:0 8px 8px 0;
                    padding:16px 20px;margin:20px 0;'>
            <p style='margin:0 0 8px;color:#8d6e63;font-size:12px;font-weight:600;
                       text-transform:uppercase;letter-spacing:1px;'>ARTeVO Response</p>
            <p style='margin:0;color:#444;font-size:14px;line-height:1.8;'>
                " . nl2br(htmlspecialchars($reply, ENT_QUOTES, 'UTF-8')) . "
            </p>
        </div>
        <p style='color:#888;font-size:13px;'>
            If you have further questions, feel free to reply to this email.
        </p>";

    $body = artevoEmailTemplate(
        'Reply to Your Enquiry',
        $content,
        'https://artevoshop.store/contact.html',
        'Contact Us Again'
    );
    return artevoSendMail($email, $name, "ARTeVO: Reply to your message — \"$subject\"", $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 9 — Product Submitted (to Artisan) ← NEW
// ════════════════════════════════════════════════════════
function sendProductSubmittedEmail(string $email, string $artisanName, string $productName): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$artisanName</strong>,<br>
            Your product has been successfully submitted for review.
        </p>
        <div style='background:#fff8f0;border:1.5px solid #ffcc80;border-radius:12px;
                    padding:20px;margin:20px 0;'>
            <p style='margin:0 0 8px;color:#8d6e63;font-size:13px;font-weight:600;
                       text-transform:uppercase;letter-spacing:1px;'>Product Submitted</p>
            <p style='margin:0;font-size:18px;font-weight:700;color:#3e2723;'>
                🎨 " . htmlspecialchars($productName, ENT_QUOTES, 'UTF-8') . "
            </p>
        </div>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;line-height:1.8;'>
                ⏱️ Expected review time: <strong>24-48 hours</strong><br>
                📧 You'll receive an email once approved or if changes are needed.<br>
                📊 Track your product status in your dashboard.
            </p>
        </div>";

    $body = artevoEmailTemplate(
        'Product Under Review 🎨',
        $content,
        'https://artevoshop.store/sellertitans/dashboard.html',
        'View Dashboard'
    );
    return artevoSendMail($email, $artisanName, 'ARTeVO: Your product is under review 🎨', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 10 — Product Approved (to Artisan) ← NEW
// ════════════════════════════════════════════════════════
function sendProductApprovedEmail(string $email, string $artisanName, string $productName, string $productUrl = ''): bool
{
    if (!$productUrl) {
        $productUrl = 'https://artevoshop.store/sellertitans/dashboard.html';
    }

    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$artisanName</strong>,<br>
            Great news! Your product has been reviewed and is now <strong style='color:#2e7d32;'>LIVE</strong> on ARTeVO! 🎉
        </p>
        <div style='background:#e8f5e9;border:1.5px solid #4caf50;border-radius:12px;
                    padding:20px;margin:20px 0;'>
            <p style='margin:0 0 8px;color:#2e7d32;font-size:13px;font-weight:600;
                       text-transform:uppercase;letter-spacing:1px;'>✅ Now Live</p>
            <p style='margin:0;font-size:18px;font-weight:700;color:#3e2723;'>
                " . htmlspecialchars($productName, ENT_QUOTES, 'UTF-8') . "
            </p>
        </div>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;line-height:1.8;'>
                🛍️ Customers can now discover and purchase your product.<br>
                📊 Track views, orders and earnings in your dashboard.<br>
                💰 You earn 90% of every sale — commission is only 10%.
            </p>
        </div>";

    $body = artevoEmailTemplate(
        'Your Product is Live! 🎉',
        $content,
        $productUrl,
        'View Your Product'
    );
    return artevoSendMail($email, $artisanName, 'ARTeVO: Your product is LIVE! 🎉', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 11 — Product Rejected (to Artisan) ← NEW
// ════════════════════════════════════════════════════════
function sendProductRejectedEmail(string $email, string $artisanName, string $productName, string $rejectReason): bool
{
    $safeReason = htmlspecialchars($rejectReason, ENT_QUOTES, 'UTF-8');
    $safeProduct = htmlspecialchars($productName, ENT_QUOTES, 'UTF-8');

    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$artisanName</strong>,<br>
            Your product has been reviewed. Unfortunately, it needs some changes before it can go live.
        </p>
        <div style='background:#fff5f5;border:1.5px solid #ef9a9a;border-radius:12px;
                    padding:20px;margin:20px 0;'>
            <p style='margin:0 0 8px;color:#c62828;font-size:13px;font-weight:600;
                       text-transform:uppercase;letter-spacing:1px;'>Product Needs Changes</p>
            <p style='margin:0 0 12px;font-size:16px;font-weight:700;color:#3e2723;'>
                $safeProduct
            </p>
            <p style='margin:0 0 6px;color:#888;font-size:12px;font-weight:600;
                       text-transform:uppercase;letter-spacing:1px;'>Reason:</p>
            <p style='margin:0;color:#444;font-size:14px;line-height:1.7;
                       background:#fff;border-radius:8px;padding:12px;'>
                $safeReason
            </p>
        </div>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;line-height:1.8;'>
                ✏️ You can edit and resubmit this product from your dashboard.<br>
                📧 Contact us at artevo.startup@gmail.com if you have questions.
            </p>
        </div>";

    $body = artevoEmailTemplate(
        'Product Review Update',
        $content,
        'https://artevoshop.store/sellertitans/dashboard.html',
        'Edit & Resubmit'
    );
    return artevoSendMail($email, $artisanName, "ARTeVO: Product review update — \"$safeProduct\"", $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 12 — New Product Pending (to Admin) ← NEW
// ════════════════════════════════════════════════════════
function sendAdminNewProductEmail(string $adminEmail, string $artisanName, string $productName, int $productId): bool
{
    $safeArtisan = htmlspecialchars($artisanName, ENT_QUOTES, 'UTF-8');
    $safeProduct = htmlspecialchars($productName, ENT_QUOTES, 'UTF-8');
    $adminUrl    = 'https://artevoshop.store/admin/';

    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            A new product has been submitted by an artisan and is awaiting your review.
        </p>
        <div style='background:#f9f5f0;border-radius:12px;padding:20px;margin:20px 0;'>
            <table style='width:100%;border-collapse:collapse;font-size:14px;'>
                <tr>
                    <td style='padding:8px 0;color:#888;width:140px;'>Artisan:</td>
                    <td style='padding:8px 0;color:#3e2723;font-weight:600;'>$safeArtisan</td>
                </tr>
                <tr>
                    <td style='padding:8px 0;color:#888;'>Product:</td>
                    <td style='padding:8px 0;color:#3e2723;font-weight:600;'>$safeProduct</td>
                </tr>
                <tr>
                    <td style='padding:8px 0;color:#888;'>Product ID:</td>
                    <td style='padding:8px 0;color:#3e2723;font-weight:600;'>#$productId</td>
                </tr>
                <tr>
                    <td style='padding:8px 0;color:#888;'>Status:</td>
                    <td style='padding:8px 0;'>
                        <span style='background:#fff3cd;color:#856404;padding:4px 12px;
                                     border-radius:12px;font-size:12px;font-weight:600;'>
                            🕐 Pending Review
                        </span>
                    </td>
                </tr>
            </table>
        </div>";

    $body = artevoEmailTemplate(
        'New Product Awaiting Review',
        $content,
        $adminUrl,
        'Review in Admin Panel'
    );
    return artevoSendMail($adminEmail, 'ARTeVO Admin', "ARTeVO Admin: New product pending review — \"$safeProduct\"", $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 13 — Artisan Email Verified — Pending Approval
// ════════════════════════════════════════════════════════
function sendArtisanVerifiedEmail(string $email, string $name): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Your email has been successfully verified! 🎉 Welcome to the ARTeVO artisan community.
        </p>
        <div style='background:#fff8f0;border:1.5px solid #ffcc80;border-radius:12px;
                    padding:20px;margin:20px 0;text-align:center;'>
            <div style='font-size:40px;margin-bottom:10px;'>🕐</div>
            <p style='margin:0;font-size:16px;font-weight:700;color:#3e2723;'>Pending Admin Approval</p>
            <p style='margin:10px 0 0;color:#888;font-size:14px;line-height:1.7;'>
                Our team will review your profile within <strong>24-48 hours</strong>.<br>
                You'll receive another email once your account is approved.
            </p>
        </div>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0;color:#5d4037;font-size:14px;line-height:1.8;font-weight:600;'>What happens next?</p>
            <ul style='color:#555;font-size:14px;line-height:2;margin:8px 0 0;padding-left:20px;'>
                <li>Our team reviews your artisan profile</li>
                <li>You receive an approval email</li>
                <li>Login and start uploading your products</li>
                <li>Earn 90% on every sale — we only charge 10%</li>
            </ul>
        </div>
        <p style='color:#aaa;font-size:13px;'>
            Questions? Contact us at
            <a href='mailto:artevo.startup@gmail.com' style='color:#8d6e63;'>artevo.startup@gmail.com</a>
        </p>";

    $body = artevoEmailTemplate(
        'Email Verified Successfully! ✅',
        $content,
        'https://artevoshop.store/sellerlogin.html',
        'Go to Login'
    );
    return artevoSendMail($email, $name, 'ARTeVO: Email Verified — Application Under Review', $body);
}

// ════════════════════════════════════════════════════════
// EMAIL 14 — Artisan Welcome Email
// ════════════════════════════════════════════════════════
function sendArtisanWelcomeEmail(string $email, string $name): bool
{
    $content = "
        <p style='color:#555;font-size:15px;line-height:1.7;'>
            Hi <strong>$name</strong>,<br>
            Welcome to the ARTeVO artisan family! 🎨 We're thrilled to have you on board.
        </p>
        <div style='background:linear-gradient(135deg,#3e2723,#5d4037);border-radius:12px;
                    padding:24px;margin:20px 0;text-align:center;'>
            <div style='font-size:44px;margin-bottom:8px;'>🏺</div>
            <p style='margin:0;font-size:18px;font-weight:700;color:#ffcc80;'>
                You're now part of ARTeVO
            </p>
            <p style='margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px;'>
                India's platform for authentic handcrafted art
            </p>
        </div>
        <div style='background:#f9f5f0;border-radius:12px;padding:16px 20px;margin:20px 0;'>
            <p style='margin:0 0 10px;color:#5d4037;font-size:14px;font-weight:600;'>
                ✨ As an ARTeVO artisan you get:
            </p>
            <ul style='color:#555;font-size:14px;line-height:2;margin:0;padding-left:20px;'>
                <li>Your own artisan dashboard</li>
                <li>Upload unlimited products for review</li>
                <li><strong>90% earnings</strong> on every sale</li>
                <li>Direct exposure to thousands of customers</li>
                <li>Email support from our team</li>
            </ul>
        </div>
        <p style='color:#888;font-size:13px;line-height:1.7;'>
            Your account is currently under review. Once approved by our team,
            you'll receive a confirmation email and can start selling immediately.
        </p>";

    $body = artevoEmailTemplate(
        'Welcome to ARTeVO! 🎨',
        $content,
        'https://artevoshop.store/sellerlogin.html',
        'Go to Login'
    );
    return artevoSendMail($email, $name, 'ARTeVO: Welcome to the Artisan Family! 🎨', $body);
}