const BACKEND = "/tryartevo/backend/public/index.php";

// ===== REVIEW STARS =====
let currentRating = 0;

function setRating(rating) {
    currentRating = rating;
    const stars = document.querySelectorAll(".star-input span");
    stars.forEach((star, index) => {
        star.classList.toggle("active", index < rating);
    });
}

document.addEventListener("DOMContentLoaded", () => {

    // =========================
    // ELEMENT REFERENCES
    // =========================
    const sizeButtons = document.querySelectorAll(".sizes button");
    const addBagBtn   = document.querySelector(".add-to-cart");
    const buyNowBtn   = document.querySelector(".buy-now");
    const mainImage   = document.getElementById("mainProductImage");
    const thumbnails  = document.querySelectorAll(".pdp-thumbnails img");

    let selectedSize = "";

    const reviewImageInput = document.getElementById("reviewImage");
    const previewImage     = document.getElementById("previewImage");

    // Artisan name
    const artisanNameEl = document.getElementById("artisanName");
    if (artisanNameEl) artisanNameEl.innerText = "ARTeVO Artisan";

    // Update Buy Now price display
    const priceEl    = document.getElementById("price");
    const buyNowPrice = document.getElementById("buyNowPrice");
    if (priceEl && buyNowPrice) {
        buyNowPrice.textContent = priceEl.innerText.replace("₹", "").replace(",", "").trim();
    }

    // Review image preview
    if (reviewImageInput) {
        reviewImageInput.addEventListener("change", function () {
            const file = this.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = e => {
                    previewImage.src = e.target.result;
                    previewImage.style.display = "block";
                };
                reader.readAsDataURL(file);
            } else {
                previewImage.style.display = "none";
            }
        });
    }

    // =========================
    // IMAGE SWITCH
    // =========================
    thumbnails.forEach(img => {
        img.addEventListener("click", () => {
            mainImage.src = img.src;
            thumbnails.forEach(i => i.classList.remove("active"));
            img.classList.add("active");
        });
    });

    // =========================
    // SIZE SELECTION
    // =========================
    sizeButtons.forEach(button => {
        button.addEventListener("click", () => {
            sizeButtons.forEach(btn => btn.classList.remove("active"));
            button.classList.add("active");
            selectedSize = button.innerText;
        });
    });

    // Set default active size
    const defaultActive = document.querySelector(".sizes button.active");
    if (defaultActive) selectedSize = defaultActive.innerText;

    // =========================
    // ADD TO BAG — calls real cart API
    // =========================
    if (addBagBtn) {
        addBagBtn.addEventListener("click", async () => {
            try {
                // Check login first
                const meRes = await fetch(BACKEND + "?route=me", { credentials: "include" });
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

                const productId = document.getElementById("productId")?.value;
                if (!productId) { alert("Product not found."); return; }

                addBagBtn.innerText  = "Adding...";
                addBagBtn.disabled   = true;

                const res = await fetch(BACKEND + "?route=cart/add", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({
                        product_id: parseInt(productId),
                        size: selectedSize || "",
                        quantity: 1
                    })
                });
                const data = await res.json();

                if (data.success) {
                    addBagBtn.innerText = "Added ✔";
                    // Update cart count badges
                    const cartCount = document.getElementById("cartCount");
                    if (cartCount) cartCount.textContent = data.count || 0;
                    const drawerCartCount = document.getElementById("drawerCartCount");
                    if (drawerCartCount) drawerCartCount.textContent = data.count || 0;
                    // Open cart sidebar if available
                    if (typeof openCartSidebar === "function") openCartSidebar();

                    setTimeout(() => {
                        addBagBtn.innerText = "Add To Bag";
                        addBagBtn.disabled  = false;
                    }, 1500);
                } else {
                    alert(data.error || "Could not add to cart.");
                    addBagBtn.innerText = "Add To Bag";
                    addBagBtn.disabled  = false;
                }
            } catch (e) {
                alert("Connection error. Please try again.");
                addBagBtn.innerText = "Add To Bag";
                addBagBtn.disabled  = false;
            }
        });
    }

    // =========================
    // BUY NOW — opens popup (login check happens at checkout)
    // =========================
    if (buyNowBtn) {
        buyNowBtn.addEventListener("click", () => {
            openBuyPopup();
        });
    }

});

// ====================== BUY NOW POPUP ======================
let popupQty = 1;

function openBuyPopup() {
    const productName  = document.getElementById("productName")?.innerText || "";
    const priceText    = document.getElementById("price")?.innerText || "0";
    const productPrice = parseInt(priceText.replace(/[₹,]/g, "")) || 0;
    const productImage = document.getElementById("mainProductImage")?.src || "";
    const sizeBtn      = document.querySelector(".sizes button.active");
    const selectedSize = sizeBtn ? sizeBtn.innerText : "";

    document.getElementById("popupName").innerText  = productName;
    document.getElementById("popupPrice").innerText = productPrice;
    document.getElementById("popupSize").innerText  = selectedSize;
    document.getElementById("popupImage").src       = productImage;

    popupQty = 1;
    document.getElementById("popupQty").innerText   = popupQty;
    document.getElementById("popupTotal").innerText = productPrice;

    const overlay = document.getElementById("buyNowOverlay");
    if (overlay) {
        overlay.style.display        = "flex";
        overlay.style.justifyContent = "center";
        overlay.style.alignItems     = "center";
    }
}

function closeBuyPopup() {
    const overlay = document.getElementById("buyNowOverlay");
    if (overlay) overlay.style.display = "none";
}

// Close on outside click
const buyNowOverlay = document.getElementById("buyNowOverlay");
if (buyNowOverlay) {
    buyNowOverlay.addEventListener("click", function (e) {
        if (e.target.id === "buyNowOverlay") closeBuyPopup();
    });
}

// Close on × button
const closePopupBtn = document.getElementById("closePopupBtn");
if (closePopupBtn) closePopupBtn.addEventListener("click", closeBuyPopup);

// ====================== QUANTITY ======================
function changeQty(val) {
    popupQty += val;
    if (popupQty < 1) popupQty = 1;
    document.getElementById("popupQty").innerText = popupQty;
    const price = parseInt(document.getElementById("popupPrice").innerText) || 0;
    document.getElementById("popupTotal").innerText = price * popupQty;
}

// ====================== CHECKOUT (Buy Now) ======================
async function goToCheckout() {
    try {
        // Check login
        const meRes = await fetch(BACKEND + "?route=me", { credentials: "include" });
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

        // Add to cart first, then go to checkout
        const productId = document.getElementById("productId")?.value;
        if (!productId) { alert("Product not found."); return; }

        const size = document.getElementById("popupSize")?.innerText || "";
        const qty  = parseInt(document.getElementById("popupQty")?.innerText) || 1;

        const res = await fetch(BACKEND + "?route=cart/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
                product_id: parseInt(productId),
                size: size,
                quantity: qty
            })
        });
        const data = await res.json();

        if (data.success) {
            closeBuyPopup();
            window.location.href = "/tryartevo/checkout.html";
        } else {
            alert(data.error || "Could not proceed to checkout.");
        }
    } catch(e) {
        alert("Connection error. Please try again.");
    }
}

// ====================== SUBMIT REVIEW ======================
function submitReview() {
    const name    = document.getElementById("reviewUser")?.value.trim();
    const comment = document.getElementById("reviewText")?.value.trim();
    const stars   = currentRating;
    const imageSrc = document.getElementById("previewImage")?.src;

    if (!name || !comment || stars === 0) {
        alert("Please fill name, comment, and select rating!");
        return;
    }

    const reviewList = document.getElementById("reviewList");
    const reviewCard = document.createElement("div");
    reviewCard.classList.add("review-card");

    let starHtml = "";
    for (let i = 1; i <= 5; i++) {
        starHtml += `<span class="review-stars">${i <= stars ? "★" : "☆"}</span>`;
    }

    let imgHtml = "";
    if (imageSrc && imageSrc !== "#" && !imageSrc.endsWith("undefined")) {
        imgHtml = `<div class="review-image"><img src="${imageSrc}" alt="Review Image"></div>`;
    }

    reviewCard.innerHTML = `
        <strong>${name}</strong>
        <div>${starHtml}</div>
        <p>${comment}</p>
        ${imgHtml}
    `;

    if (reviewList) reviewList.appendChild(reviewCard);

    document.getElementById("reviewUser").value       = "";
    document.getElementById("reviewText").value       = "";
    document.getElementById("reviewImage").value      = "";
    document.getElementById("previewImage").style.display = "none";
    setRating(0);
}

// ===== ACCORDION TOGGLE =====
function toggleAccordion(element) {
    const currentItem = element.parentElement;
    const allItems    = document.querySelectorAll(".accordion-item");

    allItems.forEach(item => {
        const content = item.querySelector(".accordion-content");
        const icon    = item.querySelector(".accordion-header span");
        if (item !== currentItem) {
            content.style.display = "none";
            icon.textContent      = "+";
        }
    });

    const currentContent = currentItem.querySelector(".accordion-content");
    const currentIcon    = currentItem.querySelector(".accordion-header span");

    if (currentContent.style.display === "block") {
        currentContent.style.display = "none";
        currentIcon.textContent      = "+";
    } else {
        currentContent.style.display = "block";
        currentIcon.textContent      = "−";
    }
}

// ================= PDP WISHLIST BUTTON =================
document.addEventListener("DOMContentLoaded", function () {
    const pdpWishlistBtn = document.getElementById("pdpWishlistBtn");
    const productIdEl    = document.getElementById("productId");

    if (pdpWishlistBtn && productIdEl) {
        const productId = productIdEl.value;

        // Load wishlist state — handle 401 silently
        fetch(BACKEND + "?route=wishlist", { credentials: "include" })
            .then(res => {
                if (res.status === 401) return null; // ← not logged in, skip
                return res.json();
            })
            .then(data => {
                if (!data || !data.success) return;
                const ids = data.wishlist.map(w => String(w.product_id));
                if (ids.includes(String(productId))) {
                    pdpWishlistBtn.innerHTML = '<i class="fas fa-heart" style="color:#e53935;"></i> Wishlisted';
                    pdpWishlistBtn.classList.add("wishlisted");
                }
            })
            .catch(() => {});

        pdpWishlistBtn.addEventListener("click", async function () {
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

                const isWishlisted = pdpWishlistBtn.classList.contains("wishlisted");

                if (isWishlisted) {
                    const res  = await fetch(BACKEND + "?route=wishlist/remove", {
                        method: "DELETE",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ product_id: productId })
                    });
                    const data = await res.json();
                    if (data.success) {
                        pdpWishlistBtn.innerHTML = '<i class="far fa-heart"></i> Wishlist';
                        pdpWishlistBtn.classList.remove("wishlisted");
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
                        pdpWishlistBtn.innerHTML = '<i class="fas fa-heart" style="color:#e53935;"></i> Wishlisted';
                        pdpWishlistBtn.classList.add("wishlisted");
                    } else {
                        alert(data.error || "Could not add to wishlist");
                    }
                }
            } catch (err) {
                window.location.href = "/tryartevo/login.html";
            }
        });
    }
});