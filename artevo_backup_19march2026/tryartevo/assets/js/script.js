// Initialize AOS
if (typeof AOS !== 'undefined') {
  AOS.init({
    duration: 1000,
    once: true
  });
}

// PRODUCT DATA
const products = [
  {
    id: 1,
    name: "terracotta work",
    price: 2800,
    image: "./assets/img/terracota.webp",
    description: "Beautiful handmade terracotta vase.",
    artisan: "Rajendra Singh",
    artisanImage: "https://randomuser.me/api/portraits/men/32.jpg",
    artisanBio: "20+ years of experience in pottery"
  },
  {
    id: 2,
    name: "Blue Pottery",
    price: 3200,
    image: "./assets/img/pot.png",
    description: "Traditional ceramic bowl.",
    artisan: "Sunita Devi",
    artisanImage: "./istockphoto-1143900243-612x612.jpg",
    artisanBio: "Expert ceramic artist from Jaipur"
  },
  {
    id: 3,
    name: "Bamboo work",
    price: 5500,
    image: "./assets/img/Bamboopecker-canebasket-oval-basket.jpg",
    description: "Authentic handwoven silk saree.",
    artisan: "Meera Patel",
    artisanImage: "https://randomuser.me/api/portraits/women/65.jpg",
    artisanBio: "Master weaver with 15 years of experience"
  },
  {
    id: 4,
    name: "Kolhapuri Chappal",
    price: 4200,
    image: "./assets/img/Kurundwadi-Kolhapuri-Chappal.webp",
    description: "Hand-carved wooden decorative wall art.",
    artisan: "Amit Verma",
    artisanImage: "https://randomuser.me/api/portraits/men/45.jpg",
    artisanBio: "Traditional wood carving specialist"
  },
  {
    id: 5,
    name: "Handloom Work",
    price: 3800,
    image: "./assets/img/handloom-kotpad-cotton-saree-handloom-sareecotton-priyadarshini-handloom-140604.webp",
    description: "Ethnic handmade tribal jewelry.",
    artisan: "Kavita Naik",
    artisanImage: "https://randomuser.me/api/portraits/women/32.jpg",
    artisanBio: "Tribal jewelry artisan from Odisha"
  }
];


// CART STATE
let cart = [];

// DOM ELEMENTS
const productGrid = document.getElementById("productGrid");
const cartBtn = document.getElementById("cartBtn");
const cartSidebar = document.getElementById("cartSidebar");
const closeCart = document.querySelector(".close-cart");
const cartItemsContainer = document.getElementById("cartItems");
const cartCount = document.getElementById("cartCount");
const cartTotal = document.getElementById("cartTotal");

// LOAD PRODUCTS
function displayProducts() {
  productGrid.innerHTML = "";

  products.forEach(product => {
    const div = document.createElement("div");
    div.className = "product-card";
    div.setAttribute("data-aos", "zoom-in");

    div.innerHTML = `
      <img src="${product.image}" class="product-image">
      <div class="product-info">
        <h3>${product.name}</h3>
        <p class="price">₹${product.price}</p>
        <button class="add-to-cart">Add to Cart</button>
      </div>
    `;

    div.onclick = () => {
  window.location.href = `product.html?id=${product.id}`;
};
    div.querySelector(".add-to-cart").onclick = (e) => {
      e.stopPropagation();
      addToCart(product.id);
    };

    productGrid.appendChild(div);
  });
}

// ADD TO CART
function addToCart(productId) {
  const product = products.find(p => p.id === productId);
  const existingItem = cart.find(item => item.id === productId);

  if (existingItem) {
    existingItem.quantity += 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  updateCart();
  openCartSidebar();
}

// UPDATE CART UI
function updateCart() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  cartCount.textContent = totalItems;

  cartItemsContainer.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${item.image}">
      <div>
        <h4>${item.name}</h4>
        <p>₹${item.price} x ${item.quantity}</p>
        <button onclick="removeFromCart(${item.id})">Remove</button>
      </div>
    </div>
  `).join("");

  const totalValue = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  cartTotal.textContent = totalValue;
}

// REMOVE ITEM
function removeFromCart(productId) {
  cart = cart.filter(item => item.id !== productId);
  updateCart();
}

// SIDEBAR
function openCartSidebar() {
  cartSidebar.classList.add("active");
}

if (cartBtn) cartBtn.addEventListener("click", openCartSidebar);
if (closeCart) closeCart.addEventListener("click", () => cartSidebar.classList.remove("active"));


if (productGrid) {
  displayProducts();
}


// HAMBURGER TOGGLE
const hamburger = document.getElementById("hamburger");
const navLinks = document.getElementById("navLinks");

if (hamburger) {
  hamburger.addEventListener("click", () => {
    navLinks.classList.toggle("active");
  });
}

// MOBILE DROPDOWN
document.querySelectorAll(".dropdown > a").forEach(drop => {
  drop.addEventListener("click", (e) => {
    if (window.innerWidth <= 768) {
      e.preventDefault();
      drop.parentElement.classList.toggle("open");
    }
  });
});

// NAVBAR SCROLL EFFECT (FIXED)
window.addEventListener("scroll", () => {
  const navbar = document.querySelector(".custom-navbar");
  if (!navbar) return;

  if (window.scrollY > 50) {
    navbar.style.padding = "0.8rem 5%";
    navbar.style.background = "rgba(255, 255, 255, 0.95)";
  } else {
    navbar.style.padding = "1rem 5%";
    navbar.style.background = "white";
  }
});



// popup

function openPopup() {
  document.getElementById("overlay").style.display = "flex";
}

function closePopup() {
  document.getElementById("overlay").style.display = "none";
}


//wishlist

function openWishlist() {
  document.getElementById("wishlistPanel").classList.add("open");
  document.getElementById("wishlistOverlay").style.display = "block";
}

function closeWishlist() {
  document.getElementById("wishlistPanel").classList.remove("open");
  document.getElementById("wishlistOverlay").style.display = "none";
}





document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.artisan-card').forEach(card => {
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => {
      const link = card.getAttribute('data-link');
      if(link) window.location.href = link;
    });
  });
});




