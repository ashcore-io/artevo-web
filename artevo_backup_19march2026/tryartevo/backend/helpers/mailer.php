<?php

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . "/PHPMailer/src/PHPMailer.php";
require_once __DIR__ . "/PHPMailer/src/SMTP.php";
require_once __DIR__ . "/PHPMailer/src/Exception.php";

define('BASE_URL', 'https://venerably-paediatric-roseanne.ngrok-free.dev');

// ============================================================
// FUNCTION 1 — Signup OTP Verification Email (existing)
// ============================================================
function sendVerificationEmail($toEmail, $otp)
{
    $mail = new PHPMailer(true);

    try {
        $mail->isSMTP();
        $mail->Host       = "smtp.gmail.com";
        $mail->SMTPAuth   = true;
        $mail->Username   = "tryartevo.dev@gmail.com";
        $mail->Password   = "eooqvrmflfojwnlq";
        $mail->SMTPSecure = "tls";
        $mail->Port       = 587;

        $mail->setFrom("tryartevo.dev@gmail.com", "ARTeVO");
        $mail->addAddress($toEmail);

        $mail->isHTML(true);
        $mail->Subject = "Your Verification Code - ARTeVO";
        $mail->Body    = "
            <html>
            <body style='font-family: Arial, sans-serif; color: #333; margin: 0; padding: 0;'>
                <div style='max-width: 600px; margin: 0 auto; padding: 20px;'>
                    <div style='text-align: center; padding: 20px 0; border-bottom: 2px solid #8d6e63;'>
                        <h1 style='color: #8d6e63; margin: 0; font-size: 28px;'>ARTeVO</h1>
                    </div>
                    <div style='padding: 30px 20px;'>
                        <h2 style='color: #333;'>Welcome to ARTeVO!</h2>
                        <p style='font-size: 16px; line-height: 1.6;'>We're excited to have you on board. To complete your registration, please enter the verification code below:</p>
                        
                        <div style='background: #f5f5f5; border: 2px solid #8d6e63; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0;'>
                            <p style='margin: 0 0 10px 0; color: #666; font-size: 14px;'>Your Verification Code:</p>
                            <div style='font-size: 36px; font-weight: bold; color: #8d6e63; letter-spacing: 5px;'>$otp</div>
                        </div>
                        
                        <p style='font-size: 15px;'>This code will expire in <strong>15 minutes</strong>.</p>
                        
                        <p style='color: #999; font-size: 13px;'>
                            If you didn't create an ARTeVO account, please ignore this email.
                        </p>
                        
                        <div style='color: #999; font-size: 13px; text-align: center; margin-top: 20px;'>
                            This is an automated message. Please do not reply to this email.
                        </div>
                    </div>
                    <div style='text-align: center; padding: 20px; border-top: 1px solid #eee; color: #999; font-size: 12px;'>
                        <p style='margin: 5px 0;'>© 2025 ARTeVO. All rights reserved. | From Tradition to Transformation</p>
                        <p style='margin: 5px 0;'>📧 artevo.startup@gmail.com | 📍 Maharashtra, India</p>
                        <p style='margin: 5px 0;'>VM</p>
                    </div>
                </div>
            </body>
            </html>
        ";

        $mail->send();
        return true;
    } catch (Exception $e) {
        return false;
    }
}

// ============================================================
// FUNCTION 2 — Forgot Password Reset Link Email (new)
// ============================================================
function sendPasswordResetEmail($toEmail, $firstName, $resetLink)
{
    $mail = new PHPMailer(true);

    try {
        $mail->isSMTP();
        $mail->Host       = "smtp.gmail.com";
        $mail->SMTPAuth   = true;
        $mail->Username   = "tryartevo.dev@gmail.com";
        $mail->Password   = "eooqvrmflfojwnlq";
        $mail->SMTPSecure = "tls";
        $mail->Port       = 587;

        $mail->setFrom("tryartevo.dev@gmail.com", "ARTeVO");
        $mail->addAddress($toEmail, $firstName);

        $mail->isHTML(true);
        $mail->Subject = "Reset Your ARTeVO Password";
        $mail->Body    = "
            <html>
            <body style='font-family: Arial, sans-serif; color: #333; margin: 0; padding: 0;'>
                <div style='max-width: 600px; margin: 0 auto; padding: 20px;'>
                    <div style='text-align: center; padding: 20px 0; border-bottom: 2px solid #8d6e63;'>
                        <h1 style='color: #8d6e63; margin: 0; font-size: 28px;'>ARTeVO</h1>
                    </div>
                    <div style='padding: 30px 20px;'>
                        <h2 style='color: #333;'>Reset Your Password</h2>
                        <p style='font-size: 16px; line-height: 1.6;'>
                            Hi <strong>$firstName</strong>,<br>
                            We received a request to reset your ARTeVO password.
                            Click the button below — this link expires in <strong>1 hour</strong>.
                        </p>

                        <div style='text-align: center; margin: 30px 0;'>
                            <a href='$resetLink'
                               style='background: #8d6e63; color: #fff; padding: 14px 36px;
                                      border-radius: 8px; text-decoration: none;
                                      font-weight: 700; font-size: 15px; display: inline-block;'>
                                Reset Password
                            </a>
                        </div>

                        <p style='color: #999; font-size: 13px;'>
                            If you didn't request a password reset, please ignore this email.
                            Your password will remain unchanged.
                        </p>

                        <div style='color: #999; font-size: 13px; text-align: center; margin-top: 20px;'>
                            This is an automated message. Please do not reply to this email.
                        </div>
                    </div>
                    <div style='text-align: center; padding: 20px; border-top: 1px solid #eee; color: #999; font-size: 12px;'>
                        <p style='margin: 5px 0;'>© 2025 ARTeVO. All rights reserved. | From Tradition to Transformation</p>
                        <p style='margin: 5px 0;'>📧 artevo.startup@gmail.com | 📍 Maharashtra, India</p>
                        <p style='margin: 5px 0;'>VM</p>
                    </div>
                </div>
            </body>
            </html>
        ";

        $mail->send();
        return true;
    } catch (Exception $e) {
        error_log("Password reset email error: " . $e->getMessage());
        return false;
    }
}
