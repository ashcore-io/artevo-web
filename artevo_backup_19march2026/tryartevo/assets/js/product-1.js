(function () {
// ============================================================
// product-1.js — Artisans page JS (IIFE prevents variable conflicts)
// ============================================================

const BACKEND = "/tryartevo/backend/public/index.php";

// ================= SIDEBAR ACCORDION =================
const sidebarHeaders = document.querySelectorAll(".sidebar .accordion-header");

sidebarHeaders.forEach(header => {
    header.addEventListener("click", () => {
        const currentItem    = header.parentElement;
        const currentContent = currentItem.querySelector(".accordion-content");
        const currentIcon    = header.querySelector(".icon");

        document.querySelectorAll(".sidebar .accordion-item").forEach(item => {
            if (item !== currentItem) {
                item.querySelector(".accordion-content").style.display = "none";
                item.querySelector(".icon").textContent = "+";
            }
        });

        if (currentContent.style.display === "block") {
            currentContent.style.display = "none";
            currentIcon.textContent = "+";
        } else {
            currentContent.style.display = "block";
            currentIcon.textContent = "−";
        }
    });
});

// ================= FAQ ACCORDION — FIXED =================
const faqQuestions = document.querySelectorAll(".faq-question");

faqQuestions.forEach(question => {
    question.addEventListener("click", () => {
        // Close all others
        faqQuestions.forEach(q => {
            if (q !== question) {
                q.nextElementSibling.style.display = "none";
                q.querySelector(".faq-icon").textContent = "+";
                q.classList.remove("faq-active");
            }
        });

        const answer = question.nextElementSibling;
        const icon   = question.querySelector(".faq-icon");
        const isOpen = question.classList.contains("faq-active");

        if (isOpen) {
            answer.style.display = "none";
            icon.textContent     = "+";
            question.classList.remove("faq-active");
        } else {
            answer.style.display = "block";
            icon.textContent     = "−";
            question.classList.add("faq-active");
        }
    });
});

// ================= MOBILE FILTER =================
const openFilterBtn = document.getElementById("openFilter");
const sidebar       = document.querySelector(".sidebar");

if (sidebar) {
    document.addEventListener("click", (e) => {
        if (sidebar.classList.contains("active") &&
            !sidebar.contains(e.target) &&
            e.target.id !== "openFilter") {
            sidebar.classList.remove("active");
            document.body.style.overflow = "auto";
        }
    });
}

if (openFilterBtn) {
    openFilterBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        sidebar.classList.toggle("active");
        document.body.style.overflow = sidebar.classList.contains("active") ? "hidden" : "auto";
    });
}

document.addEventListener("keydown", (e) => {
    if (sidebar && e.key === "Escape" && sidebar.classList.contains("active")) {
        sidebar.classList.remove("active");
        document.body.style.overflow = "auto";
    }
});

// ================= SCROLL SHADOW =================
window.addEventListener("scroll", function () {
    const header = document.querySelector(".header");
    if (header) {
        header.style.boxShadow = window.scrollY > 10
            ? "0 4px 18px rgba(0,0,0,0.1)"
            : "0 2px 10px rgba(0,0,0,0.05)";
    }
});

// ================= HELPER — UPDATE WISHLIST BADGE =================
function updateWishlistBadge(count) {
    const badge = document.getElementById("wishlistCount");
    if (badge) {
        badge.textContent   = count;
        badge.style.display = count > 0 ? "flex" : "none";
    }
}

function loadWishlistBadge() {
    fetch(BACKEND + "?route=wishlist", { credentials: "include" })
        .then(res => {
            if (res.status === 401) return null;
            return res.json();
        })
        .then(data => {
            if (data && data.success) updateWishlistBadge(data.wishlist.length);
        })
        .catch(() => {});
}

function showToast(message) {
    const toast = document.getElementById("wishlistToast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2000);
}

// ================= WISHLIST =================
document.addEventListener("DOMContentLoaded", function () {

    loadWishlistBadge();

    fetch(BACKEND + "?route=wishlist", { credentials: "include" })
        .then(res => {
            if (res.status === 401) return null;
            return res.json();
        })
        .then(data => {
            if (!data || !data.success) return;
            const wishlistedIds = data.wishlist.map(w => String(w.product_id));

            document.querySelectorAll(".product-card").forEach(card => {
                const productId = card.getAttribute("data-id");
                const icon      = card.querySelector(".wishlist-icon");
                if (icon && wishlistedIds.includes(productId)) {
                    icon.classList.add("active");
                    icon.innerHTML = '<i class="fas fa-heart" style="color:#e53935;"></i>';
                }
            });
        })
        .catch(() => {});

    document.querySelectorAll(".wishlist-icon").forEach((icon) => {
        icon.addEventListener("click", async function (e) {
            e.stopPropagation();

            try {
                const meRes  = await fetch(BACKEND + "?route=me", { credentials: "include" });
                if (meRes.status === 401) {
                    sessionStorage.setItem("redirectAfterLogin", window.location.href);
                    window.location.href = "/tryartevo/login.html";
                    return;
                }
                const meData = await meRes.json();
                if (!meData.success) {
                    sessionStorage.setItem("redirectAfterLogin", window.location.href);
                    window.location.href = "/tryartevo/login.html";
                    return;
                }

                const productCard  = icon.closest(".product-card");
                const productId    = productCard.getAttribute("data-id");
                const isWishlisted = icon.classList.contains("active");

                if (isWishlisted) {
                    const res  = await fetch(BACKEND + "?route=wishlist/remove", {
                        method: "DELETE",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ product_id: productId })
                    });
                    const data = await res.json();
                    if (data.success) {
                        icon.classList.remove("active");
                        icon.innerHTML = '<i class="far fa-heart"></i>';
                        showToast("Removed from Wishlist");
                        loadWishlistBadge();
                    }
                } else {
                    const res  = await fetch(BACKEND + "?route=wishlist/add", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ product_id: productId })
                    });
                    const data = await res.json();
                    if (data.success) {
                        icon.classList.add("active");
                        icon.innerHTML = '<i class="fas fa-heart" style="color:#e53935;"></i>';
                        showToast("Added to Wishlist ❤️");
                        loadWishlistBadge();
                    } else {
                        alert(data.error || "Could not add to wishlist");
                    }
                }
            } catch (err) {
                window.location.href = "/tryartevo/login.html";
            }
        });
    });

    // ================= PRODUCT CARD REDIRECT =================
    document.querySelectorAll(".product-card").forEach(card => {
        card.addEventListener("click", function (e) {
            if (e.target.closest(".wishlist-icon")) return;
            const productId = card.getAttribute("data-id");
            window.location.href = "product" + productId + ".html";
        });
    });

});

})(); // end IIFE