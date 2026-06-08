// ============================================================
// FILE: /tryartevo/assets/js/payment.js
// ============================================================

const BACKEND = "/tryartevo/backend/public/index.php";

let checkoutData  = null;
let currentTotal  = 0;
let activeTab     = 'card';
let upiVerified   = false;

document.addEventListener("DOMContentLoaded", async function () {

    // ── 1. Check login ──
    try {
        const res  = await fetch(BACKEND + "?route=me", { credentials: "include" });
        const data = await res.json();
        if (!data.success) {
            window.location.href = "/tryartevo/login.html";
            return;
        }
    } catch (e) {
        window.location.href = "/tryartevo/login.html";
        return;
    }

    // ── 2. Read checkout data from sessionStorage ──
    const stored = sessionStorage.getItem('checkoutData');
    if (!stored) {
        window.location.href = "/tryartevo/checkout.html";
        return;
    }
    checkoutData = JSON.parse(stored);

    // ── 3. Fetch real total from backend ──
    await loadTotal();

    // ── 4. Set up payment tabs ──
    setupTabs();

    // ── 5. Card number formatting ──
    setupCardFormatting();

    // ── 6. Expiry formatting ──
    setupExpiryFormatting();

    // ── 7. UPI verify ──
    document.getElementById('verifyUpiBtn').addEventListener('click', verifyUpi);

    // ── 8. Pay button ──
    document.getElementById('payBtn').addEventListener('click', handlePay);

    // Set active tab based on checkout selection
    if (checkoutData.payment_method) {
        switchTab(checkoutData.payment_method);
    }
});

// ============================================================
// LOAD TOTAL FROM BACKEND
// ============================================================
async function loadTotal() {
    try {
        const res  = await fetch(BACKEND + "?route=checkout/data", { credentials: "include" });
        const data = await res.json();

        if (!data.success) {
            window.location.href = "/tryartevo/checkout.html";
            return;
        }

        currentTotal = parseFloat(data.total);
        const formatted = currentTotal.toFixed(2);

        document.getElementById('payAmount').textContent  = formatted;
        document.getElementById('codAmount').textContent  = formatted;
        document.getElementById('codAmount2').textContent = formatted;
        document.getElementById('payBtnText').textContent = `Pay ₹${formatted} Securely`;

    } catch (err) {
        console.error("Failed to load total:", err);
    }
}

// ============================================================
// TAB SWITCHING
// ============================================================
function setupTabs() {
    document.querySelectorAll('.payment-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            switchTab(tab.dataset.tab);
        });
    });
}

function switchTab(tabName) {
    activeTab = tabName;
    upiVerified = false;
    document.getElementById('upiVerified').style.display = 'none';

    document.querySelectorAll('.payment-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.tab === tabName);
    });

    document.querySelectorAll('.tab-content').forEach(c => {
        c.classList.toggle('active', c.id === 'tab-' + tabName);
    });

    // Update pay button text
    const btnText = document.getElementById('payBtnText');
    if (tabName === 'cod') {
        btnText.textContent = `Confirm COD Order ₹${currentTotal.toFixed(2)}`;
    } else {
        btnText.textContent = `Pay ₹${currentTotal.toFixed(2)} Securely`;
    }
}

// ============================================================
// CARD NUMBER FORMATTING
// ============================================================
function setupCardFormatting() {
    const input = document.getElementById('cardNumber');
    input.addEventListener('input', function () {
        let val = this.value.replace(/\D/g, '').substring(0, 16);
        this.value = val.replace(/(.{4})/g, '$1 ').trim();

        // Card type detection
        const visaIcon = document.getElementById('visaIcon');
        const mcIcon   = document.getElementById('mcIcon');
        visaIcon.classList.remove('active');
        mcIcon.classList.remove('active');

        if (val.startsWith('4'))   visaIcon.classList.add('active');
        if (val.startsWith('5'))   mcIcon.classList.add('active');
    });
}

// ============================================================
// EXPIRY FORMATTING
// ============================================================
function setupExpiryFormatting() {
    const input = document.getElementById('cardExpiry');
    input.addEventListener('input', function () {
        let val = this.value.replace(/\D/g, '').substring(0, 4);
        if (val.length >= 2) {
            val = val.substring(0, 2) + ' / ' + val.substring(2);
        }
        this.value = val;
    });
}

// ============================================================
// UPI VERIFY
// ============================================================
function verifyUpi() {
    const upiId = document.getElementById('upiId').value.trim();
    if (!upiId || !upiId.includes('@')) {
        showError('Please enter a valid UPI ID (e.g. name@upi)');
        return;
    }

    const btn = document.getElementById('verifyUpiBtn');
    btn.textContent = '...';
    btn.disabled = true;

    setTimeout(() => {
        upiVerified = true;
        btn.textContent = '✓';
        btn.style.background = '#4caf50';
        const verifiedEl = document.getElementById('upiVerified');
        verifiedEl.style.display = 'flex';
        hideError();
    }, 1000);
}

// ============================================================
// HANDLE PAY
// ============================================================
async function handlePay() {
    hideError();

    // Validate based on tab
    if (activeTab === 'card') {
        const cardNum  = document.getElementById('cardNumber').value.replace(/\s/g, '');
        const expiry   = document.getElementById('cardExpiry').value;
        const cvv      = document.getElementById('cardCvv').value;
        const name     = document.getElementById('cardName').value.trim();

        if (cardNum.length < 16) { showError('Please enter a valid 16-digit card number'); return; }
        if (expiry.length < 7)   { showError('Please enter a valid expiry date'); return; }
        if (cvv.length < 3)      { showError('Please enter a valid CVV'); return; }
        if (!name)               { showError('Please enter the cardholder name'); return; }
    }

    if (activeTab === 'upi') {
        if (!upiVerified) {
            const upiId = document.getElementById('upiId').value.trim();
            if (!upiId || !upiId.includes('@')) {
                showError('Please enter and verify your UPI ID');
                return;
            }
        }
    }

    // Show processing overlay
    document.getElementById('processingOverlay').classList.add('show');
    document.getElementById('payBtn').disabled = true;

    // Wait 2 seconds (simulated processing)
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Build payload
    const cardLast4 = activeTab === 'card'
        ? document.getElementById('cardNumber').value.replace(/\s/g, '').slice(-4)
        : null;

    const payload = {
        ...checkoutData,
        payment_method: activeTab,
        card_last4: cardLast4
    };

    try {
        const res  = await fetch(BACKEND + "?route=checkout/place", {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (data.success) {
            // Clear sessionStorage
            sessionStorage.removeItem('checkoutData');
            // Redirect to success page
            window.location.href = `/tryartevo/order-success.html?order_id=${data.order_id}`;
        } else {
            document.getElementById('processingOverlay').classList.remove('show');
            document.getElementById('payBtn').disabled = false;
            showError(data.error || 'Payment failed. Please try again.');
        }

    } catch (err) {
        document.getElementById('processingOverlay').classList.remove('show');
        document.getElementById('payBtn').disabled = false;
        showError('Connection error. Please try again.');
    }
}

// ============================================================
// ERROR HELPERS
// ============================================================
function showError(msg) {
    const el = document.getElementById('payError');
    el.textContent = msg;
    el.style.display = 'block';
}

function hideError() {
    const el = document.getElementById('payError');
    if (el) el.style.display = 'none';
}