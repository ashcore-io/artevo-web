document.addEventListener("DOMContentLoaded", async function () {
  const BACKEND = "/tryartevo/backend/public/index.php";

  // ================= LOAD USER FROM BACKEND =================
  async function loadUserData() {
    try {
      const res = await fetch(BACKEND + "?route=me", {
        method: "GET",
        credentials: "include",
      });

      const data = await res.json();

      if (!data.success || res.status === 401) {
        window.location.href = "/tryartevo/login.html";
        return;
      }

      const user = data.user;

      // Sidebar Name
      const sidebarName = document.getElementById("sidebarName");
      if (sidebarName)
        sidebarName.textContent =
          user.first_name + " " + (user.last_name || "");

      // Avatar Initials
      const avatarInitials = document.getElementById("avatarInitials");
      const profileImage = document.getElementById("profileImage");

      if (user.profile_image && profileImage) {
        profileImage.src = user.profile_image;
        profileImage.style.display = "block";
        if (avatarInitials) avatarInitials.style.display = "none";
      } else if (avatarInitials) {
        avatarInitials.textContent =
          (user.first_name ? user.first_name.charAt(0).toUpperCase() : "") +
          (user.last_name ? user.last_name.charAt(0).toUpperCase() : "");
        avatarInitials.style.display = "flex";
        if (profileImage) profileImage.style.display = "none";
      }

      // Form Fields
      if (document.getElementById("firstName"))
        document.getElementById("firstName").value = user.first_name || "";
      if (document.getElementById("lastName"))
        document.getElementById("lastName").value = user.last_name || "";
      if (document.getElementById("email"))
        document.getElementById("email").value = user.email || "";
      if (document.getElementById("phone"))
        document.getElementById("phone").value = user.phone || "";

      updateGreeting(user.first_name);
    } catch (err) {
      console.error("Profile load error:", err);
      window.location.href = "/tryartevo/login.html";
    }
  }

  await loadUserData();

  // ================= GREETING =================
  function updateGreeting(name) {
    const hour = new Date().getHours();
    let greet = "Hello";
    if (hour < 12) greet = "Good Morning";
    else if (hour < 18) greet = "Good Afternoon";
    else greet = "Good Evening";

    const greetEl = document.getElementById("greetingText");
    if (greetEl) greetEl.textContent = `${greet} Ji! ${name || ""}`;
  }

  // ================= LIVE CLOCK =================
  function updateClock() {
    const clockEl = document.getElementById("clock");
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString();
  }
  setInterval(updateClock, 1000);
  updateClock();

  // ================= PANEL SWITCHING =================
  const menuItems = document.querySelectorAll(".menu-item");
  const panels = document.querySelectorAll(".panel");

  menuItems.forEach((item) => {
    item.addEventListener("click", () => {
      const target = item.getAttribute("data-target");
      if (target === "logout") {
        handleLogout();
        return;
      }

      menuItems.forEach((i) => i.classList.remove("active"));
      panels.forEach((p) => p.classList.remove("active"));
      item.classList.add("active");

      const activePanel = document.getElementById(target);
      if (activePanel) activePanel.classList.add("active");
    });
  });

  // ================= EDIT PROFILE =================
  const editBtn = document.querySelector(".edit-btn");
  const saveBtn = document.getElementById("saveProfile");
  const profileInputs = document.querySelectorAll(".profile-form input");

  if (editBtn) {
    editBtn.addEventListener("click", () => {
      profileInputs.forEach((input) => input.removeAttribute("readonly"));
      if (saveBtn) saveBtn.style.display = "inline-block";
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      const firstName = document.getElementById("firstName").value.trim();
      const lastName = document.getElementById("lastName").value.trim();
      const phone = document.getElementById("phone").value.trim();

      try {
        const res = await fetch(BACKEND + "?route=profile/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            phone,
          }),
        });
        const data = await res.json();

        if (data.success) {
          document.getElementById("sidebarName").textContent =
            firstName + " " + lastName;
          const av = document.getElementById("avatarInitials");
          if (av)
            av.textContent =
              firstName.charAt(0).toUpperCase() +
              lastName.charAt(0).toUpperCase();
          updateGreeting(firstName);
          alert("Profile Updated Successfully!");
          profileInputs.forEach((input) =>
            input.setAttribute("readonly", true),
          );
          saveBtn.style.display = "none";
        } else {
          alert(data.error || "Update failed.");
        }
      } catch (err) {
        alert("Connection error. Try again.");
      }
    });
  }

  // ================= LOGOUT =================
  async function handleLogout() {
    try {
      await fetch(BACKEND + "?route=logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {}
    window.location.href = "/tryartevo/login.html";
  }

  // ================= WISHLIST =================
  async function loadWishlist() {
    const container = document.getElementById("wishlistItems");
    if (!container) return;

    try {
      const res = await fetch(BACKEND + "?route=wishlist", {
        credentials: "include",
      });
      const data = await res.json();

      container.innerHTML = "";

      // ── Update header heart badge ──
      const headerBadge = document.getElementById("wishlistCount");
      if (headerBadge) {
        const count = data.success && data.wishlist ? data.wishlist.length : 0;
        headerBadge.textContent = count;
        headerBadge.style.display = count > 0 ? "flex" : "none";
      }

      // ── Update sidebar badge ──
      const sidebarBadge = document.querySelector(
        '[data-target="wishlist"] .badge',
      );
      if (sidebarBadge) {
        sidebarBadge.textContent =
          data.success && data.wishlist ? data.wishlist.length : 0;
      }

      if (!data.success || !data.wishlist || data.wishlist.length === 0) {
        container.innerHTML = `
                    <div style="text-align:center;padding:40px 20px;">
                        <i class="fas fa-heart" style="font-size:48px;color:#e0d6cf;margin-bottom:16px;display:block;"></i>
                        <p style="color:#999;font-size:15px;margin-bottom:16px;">Your wishlist is empty</p>
                        <a href="/tryartevo/categories/Ceramic_ClayArts/all.html" style="padding:10px 24px;background:#8d6e63;color:white;border-radius:8px;text-decoration:none;font-size:14px;">Explore Products</a>
                    </div>`;
        return;
      }

      data.wishlist.forEach((item) => {
        const price = `<span style="color:#8d6e63;font-weight:700;">₹${item.price}</span>`;

        const div = document.createElement("div");
        div.classList.add("wishlist-item");
        div.id = "wishlist-item-" + item.product_id;
        div.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:16px;gap:10px;">
        <img src="${item.image_url || "./assets/img/pot.png"}"
             onerror="this.src='./assets/img/pot.png'"
             style="width:120px;height:120px;object-fit:cover;border-radius:10px;" />
        <h4 style="font-size:15px;font-weight:600;color:#222;margin:0;">${item.name}</h4>
        <span style="color:#8d6e63;font-weight:700;font-size:15px;">₹${item.price}</span>
        <button class="add-cart-wish"
            style="width:100%;background:#8d6e63;color:white;border:none;padding:10px;border-radius:8px;font-size:13px;cursor:pointer;">
            <i class="fas fa-shopping-cart"></i> Add to Cart
        </button>
        <button class="remove-wishlist" data-id="${item.product_id}"
            style="width:100%;background:#fff0f0;color:#e53935;border:none;padding:10px;border-radius:8px;font-size:13px;cursor:pointer;">
            <i class="fas fa-trash"></i> Remove
        </button>
    </div>
`;

        // Remove from wishlist
        div
          .querySelector(".remove-wishlist")
          .addEventListener("click", async (e) => {
            const productId = e.currentTarget.getAttribute("data-id");
            const removeRes = await fetch(BACKEND + "?route=wishlist/remove", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({ product_id: productId }),
            });
            const removeData = await removeRes.json();
            if (removeData.success) {
              const card = document.getElementById(
                "wishlist-item-" + productId,
              );
              if (card) {
                card.style.opacity = "0";
                card.style.transition = "opacity 0.3s";
                setTimeout(() => {
                  card.remove();
                  loadWishlist();
                }, 300);
              }
            }
          });

        // Add to cart from wishlist
        div
          .querySelector(".add-cart-wish")
          .addEventListener("click", async () => {
            const addRes = await fetch(BACKEND + "?route=cart/add", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                product_id: item.product_id,
                quantity: 1,
                size: "",
              }),
            });
            const addData = await addRes.json();
            if (addData.success) {
              const cartCount = document.getElementById("cartCount");
              if (cartCount) cartCount.textContent = addData.count;
              if (typeof openCartSidebar === "function") openCartSidebar();
            } else {
              alert(addData.error || "Could not add to cart");
            }
          });

        container.appendChild(div);
      });
    } catch (err) {
      console.error("Wishlist error:", err);
    }
  }

  loadWishlist();

  // ================= ORDERS — PROFESSIONAL UI =================
  async function loadOrders() {
    const ordersPanel = document.getElementById("orders");
    if (!ordersPanel) return;

    try {
      const res = await fetch(BACKEND + "?route=orders", {
        credentials: "include",
      });
      const data = await res.json();
      const card = ordersPanel.querySelector(".card");
      if (!card) return;

      // ── Update sidebar badge ──
      const badge = document.querySelector('[data-target="orders"] .badge');
      if (badge && data.orders) badge.textContent = data.orders.length;

      if (!data.success || !data.orders || data.orders.length === 0) {
        card.innerHTML = `
                    <h2 style="margin-bottom:24px;">Order History</h2>
                    <div style="text-align:center;padding:48px 20px;">
                        <i class="fas fa-box-open" style="font-size:56px;color:#e0d6cf;margin-bottom:16px;display:block;"></i>
                        <p style="color:#999;font-size:15px;margin-bottom:20px;">You haven't placed any orders yet.</p>
                        <a href="/tryartevo/categories/Ceramic_ClayArts/all.html"
                           style="padding:12px 28px;background:#8d6e63;color:white;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">
                           Start Shopping
                        </a>
                    </div>`;
        return;
      }

      // ── Payment method icons ──
      const paymentIcon = {
        card: "💳",
        upi: "📱",
        cod: "🏠",
      };

      // ── Status colors ──
      const statusColor = {
        confirmed: { bg: "#e8f5e9", color: "#2e7d32" },
        pending: { bg: "#fff8e1", color: "#f57f17" },
        processing: { bg: "#e3f2fd", color: "#1565c0" },
        shipped: { bg: "#f3e5f5", color: "#6a1b9a" },
        delivered: { bg: "#e8f5e9", color: "#1b5e20" },
        cancelled: { bg: "#ffebee", color: "#b71c1c" },
      };

      let html = `
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;flex-wrap:wrap;gap:12px;">
                    <h2 style="margin:0;font-size:20px;color:#3e2723;">Order History</h2>
                    <span style="background:#f0e8e0;color:#8d6e63;padding:4px 14px;border-radius:20px;font-size:13px;font-weight:600;">
                        ${data.orders.length} Order${data.orders.length > 1 ? "s" : ""}
                    </span>
                </div>`;

      data.orders.forEach((order) => {
        const date = new Date(order.created_at).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
        const status = order.order_status || "confirmed";
        const sc = statusColor[status] || statusColor.confirmed;
        const method = order.payment_method || "cod";
        const icon = paymentIcon[method] || "💰";
        const pStatus =
          order.payment_status === "paid"
            ? `<span style="color:#2e7d32;font-weight:600;">✅ Paid</span>`
            : `<span style="color:#f57f17;font-weight:600;">⏳ Pay on Delivery</span>`;

        html += `
                <div style="
                    border:1px solid #f0e8e0;
                    border-radius:12px;
                    margin-bottom:16px;
                    overflow:hidden;
                    box-shadow:0 2px 8px rgba(62,39,35,0.06);
                    transition: box-shadow 0.2s;
                " onmouseover="this.style.boxShadow='0 4px 16px rgba(62,39,35,0.12)'"
                   onmouseout="this.style.boxShadow='0 2px 8px rgba(62,39,35,0.06)'">

                    <!-- ORDER HEADER -->
                    <div style="
                        background:#fdf8f5;
                        padding:14px 18px;
                        display:flex;
                        align-items:center;
                        justify-content:space-between;
                        flex-wrap:wrap;
                        gap:8px;
                        border-bottom:1px solid #f0e8e0;
                    ">
                        <div>
                            <span style="font-size:13px;color:#888;margin-right:8px;">Order</span>
                            <span style="font-size:14px;font-weight:700;color:#3e2723;">#${order.order_number}</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <span style="font-size:12px;color:#888;">📅 ${date}</span>
                            <span style="
                                background:${sc.bg};
                                color:${sc.color};
                                padding:4px 12px;
                                border-radius:20px;
                                font-size:12px;
                                font-weight:700;
                                text-transform:capitalize;
                            ">${status}</span>
                        </div>
                    </div>

                    <!-- ORDER BODY -->
                    <div style="padding:16px 18px;">

                        <!-- Items list -->
                        ${
                          order.items && order.items.length > 0
                            ? `
                        <div style="margin-bottom:14px;">
                            ${order.items
                              .map(
                                (item) => `
                                <div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid #f5f0eb;">
                                    <img src="${item.image_url || "./assets/img/pot.png"}"
                                         onerror="this.src='./assets/img/pot.png'"
                                         style="width:52px;height:52px;object-fit:cover;border-radius:8px;flex-shrink:0;">
                                    <div style="flex:1;min-width:0;">
                                        <p style="margin:0 0 3px;font-size:14px;font-weight:600;color:#3e2723;">${item.name}</p>
                                        <p style="margin:0;font-size:12px;color:#888;">
                                            ${item.size ? "Size: " + item.size + " | " : ""}Qty: ${item.quantity}
                                        </p>
                                    </div>
                                    <span style="font-weight:700;color:#8d6e63;font-size:14px;white-space:nowrap;">
                                        ₹${parseFloat(item.price * item.quantity).toFixed(2)}
                                    </span>
                                </div>
                            `,
                              )
                              .join("")}
                        </div>`
                            : ""
                        }

                        <!-- Order Footer Row -->
                        <div style="
                            display:flex;
                            align-items:center;
                            justify-content:space-between;
                            flex-wrap:wrap;
                            gap:8px;
                            padding-top:4px;
                        ">
                            <div style="display:flex;align-items:center;gap:6px;font-size:13px;color:#666;">
                                ${icon}
                                <span style="text-transform:capitalize;">${method === "cod" ? "Cash on Delivery" : method === "upi" ? "UPI Payment" : "Card Payment"}</span>
                                <span style="margin-left:4px;">${pStatus}</span>
                            </div>
                            <div style="font-size:16px;font-weight:800;color:#3e2723;">
                                Total: <span style="color:#8d6e63;">₹${parseFloat(order.total).toFixed(2)}</span>
                            </div>
                        </div>
                    </div>

                </div>`;
      });

      card.innerHTML = html;
    } catch (err) {
      console.error("Orders error:", err);
    }
  }

  loadOrders();

  // ================= AUTO-SCROLL TO WISHLIST IF HASH =================
  if (window.location.hash === "#wishlist") {
    const wishlistMenu = document.querySelector('[data-target="wishlist"]');
    if (wishlistMenu) {
      wishlistMenu.click();
      wishlistMenu.scrollIntoView({ behavior: "smooth" });
    }
  }

  // ================= URL PANEL NAVIGATION =================
  const urlParams = new URLSearchParams(window.location.search);
  const panel = urlParams.get("panel");
  if (panel) {
    document
      .querySelectorAll(".panel")
      .forEach((p) => p.classList.remove("active"));
    document
      .querySelectorAll(".menu-item")
      .forEach((i) => i.classList.remove("active"));
    const targetPanel = document.getElementById(panel);
    const targetMenu = document.querySelector(`[data-target="${panel}"]`);
    if (targetPanel) targetPanel.classList.add("active");
    if (targetMenu) targetMenu.classList.add("active");
  }
});

// ================= ADDRESS SYSTEM =================
const addAddressBtn = document.getElementById("addAddressBtn");
const addressForm = document.getElementById("addressForm");
const addressList = document.getElementById("addressList");

if (addAddressBtn) {
  addAddressBtn.addEventListener("click", () => {
    addressForm.style.display = "block";
  });
}

if (addressForm) {
  addressForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const address = {
      name: document.getElementById("fullName").value,
      phone: document.getElementById("phoneNumber").value,
      pincode: document.getElementById("pincode").value,
      city: document.getElementById("city").value,
      state: document.getElementById("state").value,
      line: document.getElementById("addressLine").value,
    };
    localStorage.setItem("artevo_address", JSON.stringify(address));
    loadAddress();
    addressForm.reset();
    addressForm.style.display = "none";
  });
}

if (addressList) loadAddress();
