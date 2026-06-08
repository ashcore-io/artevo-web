// ============================================================
// FILE: /tryartevo/assets/js/checkout.js
// ============================================================

const BACKEND = "/tryartevo/backend/public/index.php";

document.addEventListener("DOMContentLoaded", async function () {

    // ── 1. Check login ──
    try {
        const meRes  = await fetch(BACKEND + "?route=me", { credentials: "include" });
        const meData = await meRes.json();
        if (!meData.success) {
            sessionStorage.setItem("redirectAfterLogin", "/tryartevo/checkout.html");
            window.location.href = "/tryartevo/login.html";
            return;
        }
        // Pre-fill email from user session
        const emailInput = document.getElementById("email");
        if (emailInput && meData.user && meData.user.email) {
            emailInput.value = meData.user.email;
        }
    } catch (e) {
        window.location.href = "/tryartevo/login.html";
        return;
    }

    // ── 2. Load checkout data ──
    await loadCheckoutData();

    // ── 3. Billing address toggle ──
    document.querySelectorAll('input[name="billing"]').forEach(radio => {
        radio.addEventListener("change", () => {
            const billingForm = document.getElementById("billingForm");
            if (radio.value === "different" && radio.checked) {
                billingForm.classList.remove("hidden");
            } else {
                billingForm.classList.add("hidden");
            }
        });
    });

    // ── 4. Pay Now button ──
    document.getElementById("payNowBtn").addEventListener("click", handlePayNow);
});

// ============================================================
// LOAD CHECKOUT DATA
// ============================================================
async function loadCheckoutData() {
    try {
        const res  = await fetch(BACKEND + "?route=checkout/data", { credentials: "include" });
        const data = await res.json();

        if (!data.success) {
            // Cart is empty
            document.getElementById("checkoutMain").style.display = "none";
            document.getElementById("emptyCartMsg").style.display  = "block";
            return;
        }

        // Render cart items
        renderCheckoutItems(data.cart_items);

        // Update price breakdown
        document.getElementById("checkoutSubtotal").textContent = parseFloat(data.subtotal).toFixed(2);
        document.getElementById("checkoutTax").textContent      = parseFloat(data.tax).toFixed(2);
        document.getElementById("checkoutTotal").textContent    = parseFloat(data.total).toFixed(2);

        if (data.shipping == 0) {
            document.getElementById("checkoutShipping").innerHTML =
                '<span style="color:#4caf50;font-weight:600;">FREE</span>';
        } else {
            document.getElementById("checkoutShipping").textContent = "₹" + parseFloat(data.shipping).toFixed(2);
        }

        // Auto-fill address if saved
        if (data.saved_address) {
            fillAddress(data.saved_address);
        }

    } catch (err) {
        console.error("Checkout data error:", err);
    }
}

// ============================================================
// RENDER CART ITEMS IN ORDER SUMMARY
// ============================================================
function renderCheckoutItems(items) {
    const container = document.getElementById("checkoutItems");
    if (!items || items.length === 0) {
        container.innerHTML = '<p style="color:#888;text-align:center;">No items</p>';
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="checkout-item" style="display:flex;gap:14px;align-items:flex-start;padding:14px 0;border-bottom:1px solid #f0e8e0;">
            <img src="${item.image_url || '/tryartevo/assets/img/pot.png'}"
                 onerror="this.src='/tryartevo/assets/img/pot.png'"
                 style="width:100px;height:100px;object-fit:cover;border-radius:8px;flex-shrink:0;">
            <div style="flex:1;min-width:0;">
                <p style="margin:0 0 6px;font-weight:700;color:#3e2723;font-size:15px;line-height:1.4;">${item.name}</p>
                <p style="margin:0 0 6px;color:#8d6e63;font-size:14px;font-weight:600;">
                    Price: ₹${parseFloat(item.price).toFixed(2)}
                </p>
                <p style="margin:0;color:#888;font-size:13px;">
                    ${item.size ? 'Size: ' + item.size + ' | ' : ''}Qty: ${item.quantity}
                </p>
            </div>
        </div>
    `).join('');
}

// ============================================================
// AUTO-FILL ADDRESS FORM
// ============================================================
function fillAddress(addr) {
    const map = {
        firstName: addr.first_name,
        lastName:  addr.last_name,
        address:   addr.address_line,
        city:      addr.city,
        state:     addr.state,
        pincode:   addr.pincode,
        phone:     addr.phone
    };
    Object.entries(map).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el && val) el.value = val;
    });
}

// ============================================================
// HANDLE PAY NOW
// ============================================================
async function handlePayNow() {
    hideError();

    // Validate required fields
    const required = [
        { id: 'email',     label: 'Email' },
        { id: 'firstName', label: 'First Name' },
        { id: 'lastName',  label: 'Last Name' },
        { id: 'address',   label: 'Address' },
        { id: 'city',      label: 'City' },
        { id: 'state',     label: 'State' },
        { id: 'pincode',   label: 'PIN Code' },
        { id: 'phone',     label: 'Phone' }
    ];

    for (const field of required) {
        const el = document.getElementById(field.id);
        if (!el || !el.value.trim()) {
            showError(`Please fill in: ${field.label}`);
            el && el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el && el.focus();
            el && (el.style.borderColor = '#e53935');
            return;
        }
        el.style.borderColor = '';
    }

    // Validate email format
    const email = document.getElementById('email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Please enter a valid email address');
        return;
    }

    // Validate phone (10 digits)
    const phone = document.getElementById('phone').value.trim();
    if (!/^\d{10}$/.test(phone)) {
        showError('Phone number must be 10 digits');
        return;
    }

    // Validate pincode (6 digits)
    const pincode = document.getElementById('pincode').value.trim();
    if (!/^\d{6}$/.test(pincode)) {
        showError('PIN code must be 6 digits');
        return;
    }

    // Get payment method
    const paymentMethod = document.querySelector('input[name="payment"]:checked').value;

    // Collect all form data
    const checkoutData = {
        email,
        first_name:     document.getElementById('firstName').value.trim(),
        last_name:      document.getElementById('lastName').value.trim(),
        address:        document.getElementById('address').value.trim(),
        city:           document.getElementById('city').value.trim(),
        state:          document.getElementById('state').value,
        pincode,
        phone,
        payment_method: paymentMethod
    };

    // Store in sessionStorage → payment page reads this
    sessionStorage.setItem('checkoutData', JSON.stringify(checkoutData));

    // Redirect to payment page
    window.location.href = '/tryartevo/payment.html';
}

// ============================================================
// ERROR HELPERS
// ============================================================
function showError(msg) {
    const el = document.getElementById('checkoutError');
    if (el) {
        el.textContent = msg;
        el.style.display = 'block';
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function hideError() {
    const el = document.getElementById('checkoutError');
    if (el) el.style.display = 'none';
}