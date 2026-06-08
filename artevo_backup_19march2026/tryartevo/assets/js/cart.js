document.addEventListener("DOMContentLoaded", function () {

    const BACKEND = "/tryartevo/backend/public/index.php";

    // ================= AUTH CHECK — UPDATE HEADER =================
    fetch(BACKEND + "?route=me", { credentials: "include" })
        .then(res => {
            if (res.status === 401) return null; // ← not logged in, skip silently
            return res.json();
        })
        .then(data => {
            if (!data) {
                // Not logged in — still load counts (will show 0 gracefully)
                loadCartCount();
                loadWishlistCount();
                return;
            }

            const loginTrigger = document.getElementById("loginTrigger");
            const loginCard    = document.getElementById("loginDropdownCard");

            if (data.success) {
                const user = data.user;
                const name = user.first_name || "Account";

                if (loginTrigger) {
                    loginTrigger.innerHTML = `
                        <i class="fas fa-user-circle" style="font-size:16px;"></i>
                        <span class="login-label">Hi, ${name}</span>
                        <i class="fas fa-chevron-down login-chevron" id="loginChevron"></i>
                    `;
                }

                if (loginCard) {
                    loginCard.innerHTML = `
                        <p class="dropdown-heading">My Account</p>
                        <a href="/tryartevo/profile.html" class="dropdown-row">
                            <div class="dropdown-icon-wrap customer-icon">
                                <i class="fas fa-user"></i>
                            </div>
                            <div class="dropdown-text">
                                <span class="dropdown-title">${user.first_name} ${user.last_name || ''}</span>
                                <span class="dropdown-sub">${user.email}</span>
                            </div>
                        </a>
                        <a href="/tryartevo/profile.html?panel=orders" class="dropdown-row">
                            <div class="dropdown-icon-wrap" style="background:#f0ebe6;color:#8d6e63;">
                                <i class="fas fa-box"></i>
                            </div>
                            <div class="dropdown-text">
                                <span class="dropdown-title">My Orders</span>
                                <span class="dropdown-sub">Track your orders</span>
                            </div>
                        </a>
                        <a href="/tryartevo/profile.html?panel=wishlist" class="dropdown-row">
                            <div class="dropdown-icon-wrap" style="background:#fdf0f0;color:#e57373;">
                                <i class="fas fa-heart"></i>
                            </div>
                            <div class="dropdown-text">
                                <span class="dropdown-title">Wishlist</span>
                                <span class="dropdown-sub">Your saved items</span>
                            </div>
                        </a>
                        <div class="dropdown-divider"></div>
                        <button class="dropdown-logout-btn" id="dropdownLogoutBtn">
                            <i class="fas fa-sign-out-alt"></i> Logout
                        </button>
                    `;

                    document.getElementById("dropdownLogoutBtn").addEventListener("click", async () => {
                        await fetch(BACKEND + "?route=logout", {
                            method: "POST",
                            credentials: "include"
                        });
                        window.location.href = "/tryartevo/login.html";
                    });
                }

                // ── UPDATE MOBILE DRAWER — logged in state ──
                const drawerAuthSection   = document.getElementById("drawerAuthSection");
                const drawerLogoutSection = document.getElementById("drawerLogoutSection");
                const drawerUserSection   = document.getElementById("drawerUserSection");
                const drawerUserName      = document.getElementById("drawerUserName");
                const drawerUserInitials  = document.getElementById("drawerUserInitials");
                const drawerUserEmail     = document.getElementById("drawerUserEmail");

                if (drawerAuthSection)   drawerAuthSection.style.display   = "none";
                if (drawerLogoutSection) drawerLogoutSection.style.display = "block";
                if (drawerUserSection)   drawerUserSection.style.display   = "block";

                if (drawerUserName)     drawerUserName.textContent     = `${user.first_name} ${user.last_name || ""}`;
                if (drawerUserEmail)    drawerUserEmail.textContent    = user.email || "";
                if (drawerUserInitials) drawerUserInitials.textContent =
                    (user.first_name ? user.first_name.charAt(0).toUpperCase() : "") +
                    (user.last_name  ? user.last_name.charAt(0).toUpperCase()  : "");

                const drawerLogoutBtn = document.getElementById("drawerLogoutBtn");
                if (drawerLogoutBtn) {
                    drawerLogoutBtn.addEventListener("click", async () => {
                        await fetch(BACKEND + "?route=logout", {
                            method: "POST",
                            credentials: "include"
                        });
                        window.location.href = "/tryartevo/login.html";
                    });
                }
            }

            // Always load cart + wishlist counts
            loadCartCount();
            loadWishlistCount();
        })
        .catch(() => {
            // Network error — still try loading counts
            loadCartCount();
            loadWishlistCount();
        });

    // ================= LOAD CART COUNT =================
    function loadCartCount() {
        fetch(BACKEND + "?route=cart", { credentials: "include" })
            .then(res => {
                if (res.status === 401) return null; // ← not logged in, show 0
                return res.json();
            })
            .then(data => {
                const count = (data && data.success && data.count) ? data.count : 0;

                const cartCount = document.getElementById("cartCount");
                if (cartCount) cartCount.textContent = count;

                const drawerCartCount = document.getElementById("drawerCartCount");
                if (drawerCartCount) drawerCartCount.textContent = count;
            })
            .catch(() => {});
    }

    // ================= LOAD WISHLIST COUNT =================
    function loadWishlistCount() {
        fetch(BACKEND + "?route=wishlist", { credentials: "include" })
            .then(res => {
                if (res.status === 401) return null; // ← not logged in, show 0
                return res.json();
            })
            .then(data => {
                if (!data || !data.success) return;
                const count = data.wishlist ? data.wishlist.length : 0;

                const badge = document.getElementById("wishlistCount");
                if (badge) {
                    badge.textContent   = count;
                    badge.style.display = count > 0 ? "flex" : "none";
                }

                const drawerWishlistCount = document.getElementById("drawerWishlistCount");
                if (drawerWishlistCount) drawerWishlistCount.textContent = count;
            })
            .catch(() => {});
    }

    // ================= RENDER CART SIDEBAR =================
    function renderCart() {
        const cartItemsContainer = document.getElementById("cartItems");
        const cartTotal = document.getElementById("cartTotal");
        if (!cartItemsContainer) return;

        fetch(BACKEND + "?route=cart", { credentials: "include" })
            .then(res => {
                if (res.status === 401) return null;
                return res.json();
            })
            .then(data => {
                cartItemsContainer.innerHTML = "";

                if (!data || !data.success || !data.cart || data.cart.length === 0) {
                    cartItemsContainer.innerHTML = "<p style='padding:20px;text-align:center;color:#888;'>Your cart is empty</p>";
                    if (cartTotal) cartTotal.textContent = "0";

                    const drawerCartCount = document.getElementById("drawerCartCount");
                    if (drawerCartCount) drawerCartCount.textContent = 0;
                    return;
                }

                data.cart.forEach(item => {
                    const price = item.discount_price || item.price;
                    const div = document.createElement("div");
                    div.classList.add("cart-item");
                    div.innerHTML = `
                        <img src="${item.image_url || '/tryartevo/assets/img/pot.png'}">
                        <div>
                            <h4>${item.name}</h4>
                            <p>₹${price}</p>
                            <p>Qty: ${item.quantity} ${item.size ? '| Size: ' + item.size : ''}</p>
                            <button onclick="removeFromCart(${item.id})">Remove</button>
                        </div>
                    `;
                    cartItemsContainer.appendChild(div);
                });

                if (cartTotal) cartTotal.textContent = data.total;

                const cartCount = document.getElementById("cartCount");
                if (cartCount) cartCount.textContent = data.count || 0;

                const drawerCartCount = document.getElementById("drawerCartCount");
                if (drawerCartCount) drawerCartCount.textContent = data.count || 0;
            })
            .catch(() => {});
    }

    // ================= REMOVE FROM CART =================
    window.removeFromCart = function (cartId) {
        fetch(BACKEND + "?route=cart/remove", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ cart_id: cartId })
        })
        .then(res => res.json())
        .then(data => { if (data.success) renderCart(); })
        .catch(() => {});
    };

    // ================= OPEN/CLOSE CART SIDEBAR =================
    const cartSidebar = document.getElementById("cartSidebar");
    const cartOverlay = document.getElementById("cartOverlay");
    const cartBtn     = document.getElementById("cartBtn");
    const closeCart   = document.querySelector(".close-cart");

    window.openCartSidebar = function () {
        if (cartSidebar) cartSidebar.classList.add("active");
        if (cartOverlay) cartOverlay.classList.add("active");
        renderCart();
    };

    function closeCartSidebar() {
        if (cartSidebar) cartSidebar.classList.remove("active");
        if (cartOverlay) cartOverlay.classList.remove("active");
    }

    if (cartBtn)     cartBtn.addEventListener("click", openCartSidebar);
    if (closeCart)   closeCart.addEventListener("click", closeCartSidebar);
    if (cartOverlay) cartOverlay.addEventListener("click", closeCartSidebar);

    const drawerCartBtn = document.getElementById("drawerCartBtn");
    if (drawerCartBtn) {
        drawerCartBtn.addEventListener("click", function (e) {
            e.preventDefault();
            const mobileDrawer  = document.getElementById("mobileDrawer");
            const drawerOverlay = document.getElementById("drawerOverlay");
            if (mobileDrawer)  mobileDrawer.classList.remove("open");
            if (drawerOverlay) drawerOverlay.classList.remove("open");
            document.body.style.overflow = "";
            openCartSidebar();
        });
    }

    // ================= ADD TO CART =================
    document.addEventListener("click", function (e) {

        if (e.target.classList.contains("add-to-cart")) {
            fetch(BACKEND + "?route=me", { credentials: "include" })
                .then(res => {
                    if (res.status === 401) return { success: false };
                    return res.json();
                })
                .then(data => {
                    if (!data.success) {
                        const redirect = window.location.href;
                        if (!redirect.includes("login") && !redirect.includes("signup")) {
                            sessionStorage.setItem("redirectAfterLogin", redirect);
                        }
                        window.location.href = "/tryartevo/login.html";
                        return;
                    }

                    const productId = document.getElementById("productId")?.value || 1;
                    const sizeBtn   = document.querySelector(".sizes button.active");
                    const size      = sizeBtn ? sizeBtn.innerText : "";

                    fetch(BACKEND + "?route=cart/add", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ product_id: productId, size: size, quantity: 1 })
                    })
                    .then(res => res.json())
                    .then(result => {
                        if (result.success) {
                            openCartSidebar();
                            const cartCount = document.getElementById("cartCount");
                            if (cartCount) cartCount.textContent = result.count;
                            const drawerCartCount = document.getElementById("drawerCartCount");
                            if (drawerCartCount) drawerCartCount.textContent = result.count;
                        } else {
                            alert(result.error || "Could not add to cart");
                        }
                    });
                })
                .catch(() => { window.location.href = "/tryartevo/login.html"; });
        }

        // ================= CHECKOUT CLICK =================
        if (e.target.classList.contains("checkout-btn") || e.target.id === "checkoutBtn") {
            fetch(BACKEND + "?route=me", { credentials: "include" })
                .then(res => {
                    if (res.status === 401) return { success: false };
                    return res.json();
                })
                .then(data => {
                    if (!data.success) {
                        sessionStorage.setItem("redirectAfterLogin", "/tryartevo/checkout.html");
                        window.location.href = "/tryartevo/login.html";
                        return;
                    }
                    fetch(BACKEND + "?route=cart", { credentials: "include" })
                        .then(res => res.json())
                        .then(cartData => {
                            if (!cartData.success || !cartData.cart || cartData.cart.length === 0) {
                                alert("Your cart is empty!");
                                return;
                            }
                            window.location.href = "/tryartevo/checkout.html";
                        });
                })
                .catch(() => {
                    sessionStorage.setItem("redirectAfterLogin", "/tryartevo/checkout.html");
                    window.location.href = "/tryartevo/login.html";
                });
        }
    });

    // ================= HEADER JS — DROPDOWN & DRAWER =================
    (function () {

        const loginTrigger = document.getElementById("loginTrigger");
        const loginCard    = document.getElementById("loginDropdownCard");
        const loginWrap    = document.getElementById("loginDropdownWrap");

        if (loginTrigger && loginCard) {
            loginTrigger.addEventListener("click", function (e) {
                e.stopPropagation();
                const isOpen = loginCard.classList.contains("open");
                loginCard.classList.toggle("open", !isOpen);
                const chevron = document.getElementById("loginChevron");
                if (chevron) chevron.classList.toggle("rotated", !isOpen);
            });

            document.addEventListener("click", function (e) {
                if (loginWrap && !loginWrap.contains(e.target)) {
                    loginCard.classList.remove("open");
                    const chevron = document.getElementById("loginChevron");
                    if (chevron) chevron.classList.remove("rotated");
                }
            });
        }

        const hamburgerBtn  = document.getElementById("hamburgerBtn");
        const mobileDrawer  = document.getElementById("mobileDrawer");
        const drawerOverlay = document.getElementById("drawerOverlay");
        const drawerClose   = document.getElementById("drawerClose");

        function openDrawer() {
            if (mobileDrawer)  mobileDrawer.classList.add("open");
            if (drawerOverlay) drawerOverlay.classList.add("open");
            document.body.style.overflow = "hidden";
        }

        function closeDrawer() {
            if (mobileDrawer)  mobileDrawer.classList.remove("open");
            if (drawerOverlay) drawerOverlay.classList.remove("open");
            document.body.style.overflow = "";
        }

        if (hamburgerBtn)  hamburgerBtn.addEventListener("click", openDrawer);
        if (drawerClose)   drawerClose.addEventListener("click", closeDrawer);
        if (drawerOverlay) drawerOverlay.addEventListener("click", closeDrawer);

        const mobileSearchBtn   = document.getElementById("mobileSearchBtn");
        const mobileSearchBox   = document.getElementById("mobileSearchBox");
        const mobileSearchClose = document.getElementById("mobileSearchClose");
        const mobileSearchInput = document.getElementById("mobileSearchInput");

       if (mobileSearchBtn && mobileSearchBox) {
    mobileSearchBtn.addEventListener("click", function () {
        mobileSearchBox.classList.add("expanded");
        // ← small delay so box finishes opening before focus triggers dropdown
        setTimeout(() => {
            if (mobileSearchInput) {
                mobileSearchInput.focus();
                mobileSearchInput.dispatchEvent(new Event('focus'));
            }
        }, 150);
    });
            if (mobileSearchClose) {
                mobileSearchClose.addEventListener("click", function () {
                    mobileSearchBox.classList.remove("expanded");
                });
            }
            document.addEventListener("click", function (e) {
                if (
                    mobileSearchBox.classList.contains("expanded") &&
                    !mobileSearchBox.contains(e.target) &&
                    e.target !== mobileSearchBtn
                ) {
                    mobileSearchBox.classList.remove("expanded");
                }
            });
        }

    })();

    // ================= HEADER WISHLIST ICON =================
    const wishlistBtn = document.getElementById("wishlistBtn");
    if (wishlistBtn) {
        wishlistBtn.addEventListener("click", function (e) {
            e.preventDefault();
            fetch(BACKEND + "?route=me", { credentials: "include" })
                .then(res => {
                    if (res.status === 401) return { success: false };
                    return res.json();
                })
                .then(data => {
                    if (data.success) {
                        window.location.href = "/tryartevo/profile.html?panel=wishlist";
                    } else {
                        sessionStorage.setItem("redirectAfterLogin", "/tryartevo/profile.html?panel=wishlist");
                        window.location.href = "/tryartevo/login.html";
                    }
                })
                .catch(() => {
                    window.location.href = "/tryartevo/login.html";
                });
        });
    }

});

// ── Mega Dropdown position fix ──
const megaWrap     = document.querySelector(".mega-wrap");
const megaDropdown = document.querySelector(".mega-dropdown");

if (megaWrap && megaDropdown) {
    megaWrap.addEventListener("mouseenter", function () {
        const rect = document.querySelector(".header").getBoundingClientRect();
        megaDropdown.style.top = rect.bottom + "px";
    });
}