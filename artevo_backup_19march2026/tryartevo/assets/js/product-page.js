// ===== REVIEW STARS FUNCTIONALITY =====
let currentRating = 0; // store selected stars

function setRating(rating) {
  currentRating = rating;
  const stars = document.querySelectorAll(".star-input span");
  stars.forEach((star, index) => {
    if (index < rating) {
      star.classList.add("active");
    } else {
      star.classList.remove("active");
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  // =========================
  // ELEMENT REFERENCES
  // =========================
  const sizeButtons = document.querySelectorAll(".sizes button");
  const addBagBtn = document.querySelector(".add-bag");
  const buyNowBtn = document.querySelector(".buy-now");
  const mainImage = document.getElementById("mainProductImage");
  const thumbnails = document.querySelectorAll(".pdp-thumbnails img");

  let selectedSize = "M"; // default size
  const reviewImageInput = document.getElementById("reviewImage");
  const previewImage = document.getElementById("previewImage");

  // Set artisan name dynamically when page loads
  document.getElementById("artisanName").innerText = "Ramesh Kulkarni"; // Replace with real artisan name

  reviewImageInput.addEventListener("change", function () {
    const file = this.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = function (e) {
        previewImage.src = e.target.result;
        previewImage.style.display = "block";
      };
      reader.readAsDataURL(file);
    } else {
      previewImage.style.display = "none";
    }
  });

  // =========================
  // IMAGE SWITCH
  // =========================
  thumbnails.forEach((img) => {
    img.addEventListener("click", () => {
      mainImage.src = img.src;
      thumbnails.forEach((i) => i.classList.remove("active"));
      img.classList.add("active");
    });
  });

  // =========================
  // SIZE SELECTION
  // =========================
  sizeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      sizeButtons.forEach((btn) => btn.classList.remove("active"));
      button.classList.add("active");
      selectedSize = button.innerText;
    });
  });

  // =========================
  // ADD TO BAG
  // =========================
  addBagBtn.addEventListener("click", () => {
    addBagBtn.innerText = "Added ✔";
    addBagBtn.disabled = true;

    setTimeout(() => {
      addBagBtn.innerText = "Add To Bag";
      addBagBtn.disabled = false;
    }, 1200);
  });

  // =========================
  // BUY NOW
  // =========================
  buyNowBtn.addEventListener("click", () => {
    openBuyPopup();
  });
});

// ====================== BUY NOW POPUP ======================
let popupQty = 1;
function openBuyPopup() {
  const productName = document.getElementById("productName").innerText;
  const productPrice = parseInt(
    document
      .getElementById("price")
      .innerText.replace("₹", "")
      .replace(",", ""),
  );
  const productImage = document.getElementById("mainProductImage").src;
  const sizeBtn = document.querySelector(".sizes button.active");
  const selectedSize = sizeBtn ? sizeBtn.innerText : "M";

  document.getElementById("popupName").innerText = productName;
  document.getElementById("popupPrice").innerText = productPrice;
  document.getElementById("popupSize").innerText = selectedSize;
  document.getElementById("popupImage").src = productImage;

  popupQty = 1;
  document.getElementById("popupQty").innerText = popupQty;
  document.getElementById("popupTotal").innerText = productPrice;

  // Show popup centered
  const overlay = document.getElementById("buyNowOverlay");
  overlay.style.display = "flex";
  overlay.style.justifyContent = "center";
  overlay.style.alignItems = "center";
}

function closeBuyPopup() {
  // Hide the popup completely
  document.getElementById("buyNowOverlay").style.display = "none";
}

// Close when clicking outside popup
document
  .getElementById("buyNowOverlay")
  .addEventListener("click", function (e) {
    if (e.target.id === "buyNowOverlay") {
      closeBuyPopup();
    }
  });

// Close when clicking the × button
const closePopupBtn = document.getElementById("closePopupBtn");
if (closePopupBtn) {
  closePopupBtn.addEventListener("click", closeBuyPopup);
}
// ====================== QUANTITY ======================
function changeQty(val) {
  popupQty += val;
  if (popupQty < 1) popupQty = 1;

  document.getElementById("popupQty").innerText = popupQty;
  const price = parseInt(document.getElementById("popupPrice").innerText);
  document.getElementById("popupTotal").innerText = price * popupQty;
}

// ====================== CHECKOUT ======================
function goToCheckout() {
  const product = {
    name: document.getElementById("popupName").innerText,
    price: parseInt(document.getElementById("popupPrice").innerText),
    image: document.getElementById("popupImage").src,
    qty: parseInt(document.getElementById("popupQty").innerText),
    size: document.getElementById("popupSize").innerText,
  };

  localStorage.setItem("checkoutProduct", JSON.stringify(product));
  window.location.href = "checkout.html";
}

// ===== SUBMIT REVIEW =====
function submitReview() {
  const name = document.getElementById("reviewUser").value.trim();
  const comment = document.getElementById("reviewText").value.trim();
  const stars = currentRating;
  const imageSrc = document.getElementById("previewImage").src;

  if (!name || !comment || stars === 0) {
    alert("Please fill name, comment, and select rating!");
    return;
  }

  // Create review card
  const reviewList = document.getElementById("reviewList");
  const reviewCard = document.createElement("div");
  reviewCard.classList.add("review-card");

  // Stars
  let starHtml = "";
  for (let i = 1; i <= 5; i++) {
    starHtml += `<span class="review-stars">${i <= stars ? "★" : "☆"}</span>`;
  }

  // Image HTML
  let imgHtml = "";
  if (imageSrc && imageSrc !== "#") {
    imgHtml = `<div class="review-image"><img src="${imageSrc}" alt="Review Image"></div>`;
  }

  reviewCard.innerHTML = `
    <strong>${name}</strong>
    <div>${starHtml}</div>
    <p>${comment}</p>
    ${imgHtml}
  `;

  // Add to review list
  reviewList.appendChild(reviewCard);

  // Reset form
  document.getElementById("reviewUser").value = "";
  document.getElementById("reviewText").value = "";
  document.getElementById("reviewImage").value = "";
  document.getElementById("previewImage").style.display = "none";
  setRating(0); // reset stars
}

// ===== ACCORDION TOGGLE =====
function toggleAccordion(element) {
  const currentItem = element.parentElement;
  const allItems = document.querySelectorAll(".accordion-item");

  allItems.forEach((item) => {
    const content = item.querySelector(".accordion-content");
    const icon = item.querySelector(".accordion-header span");

    // Close all other sections
    if (item !== currentItem) {
      content.style.display = "none";
      icon.textContent = "+";
    }
  });

  const currentContent = currentItem.querySelector(".accordion-content");
  const currentIcon = currentItem.querySelector(".accordion-header span");

  // Toggle current section
  if (currentContent.style.display === "block") {
    currentContent.style.display = "none";
    currentIcon.textContent = "+";
  } else {
    currentContent.style.display = "block";
    currentIcon.textContent = "−";
  }
}
