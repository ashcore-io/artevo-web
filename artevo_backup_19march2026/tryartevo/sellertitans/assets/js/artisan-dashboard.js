// ══════════════════════════════════════════════════════
// File: sellertitans/assets/js/artisan-dashboard.js
// ══════════════════════════════════════════════════════

const BACKEND = "/tryartevo/backend/public/index.php";

let allProducts          = [];
let allOrders            = [];
let selectedImages       = [];
let editingProductId     = null;
let confirmCallback      = null;
let earningsChartInstance    = null;
let earningsBarChartInstance = null;
let notifPollInterval    = null;

document.addEventListener("DOMContentLoaded", async () => {
    await checkAuth();
    loadCategories();
    startNotificationPolling();
    setupCharCounters();
});

// ── CSRF Token ────────────────────────────────────
async function getCsrfToken() {
    try {
        const res = await fetch(BACKEND + "?route=csrf-token", { credentials: "include" });
        const data = await res.json();
        return data.token || '';
    } catch(e) { return ''; }
}

async function checkAuth() {
    try {
        const res  = await fetch(BACKEND + "?route=artisan/profile", { credentials:"include" });
        const data = await res.json();
        if (!data.success) { window.location.href = "../sellerlogin.html"; return; }
        const artisan = data.artisan;
        if (artisan.approval_status === 'pending')  { showPendingScreen(artisan.name); return; }
        if (artisan.approval_status === 'rejected') { showRejectedScreen(); return; }
        populateSidebar(artisan);
        loadStats();
        loadNotifications();
        loadRecentOrders();
    } catch(e) {
        window.location.href = "../sellerlogin.html";
    }
}

function showPendingScreen(name) {
    document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;
                    background:#f9f5f0;font-family:'Segoe UI',sans-serif;padding:20px;">
            <div style="text-align:center;max-width:460px;">
                <div style="font-size:60px;margin-bottom:20px;">🕐</div>
                <h1 style="color:#3e2723;font-size:26px;margin-bottom:12px;">
                    Hi ${escHtml(name)}, your account is under review
                </h1>
                <p style="color:#888;font-size:15px;line-height:1.7;margin-bottom:24px;">
                    Our team is reviewing your artisan profile. This usually takes 24-48 hours.
                    You'll receive an email once approved.
                </p>
                <a href="../sellerlogin.html"
                   style="background:#8d6e63;color:#fff;padding:12px 28px;border-radius:22px;
                          text-decoration:none;font-weight:600;font-size:14px;">
                    Back to Login
                </a>
            </div>
        </div>`;
}

function showRejectedScreen() {
    document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;
                    background:#f9f5f0;font-family:'Segoe UI',sans-serif;padding:20px;">
            <div style="text-align:center;max-width:460px;">
                <div style="font-size:60px;margin-bottom:20px;">❌</div>
                <h1 style="color:#3e2723;font-size:26px;margin-bottom:12px;">Account Not Approved</h1>
                <p style="color:#888;font-size:15px;line-height:1.7;margin-bottom:24px;">
                    Your artisan account was not approved. Please contact support.
                </p>
                <a href="mailto:artevo.startup@gmail.com"
                   style="background:#8d6e63;color:#fff;padding:12px 28px;border-radius:22px;
                          text-decoration:none;font-weight:600;font-size:14px;">
                    Contact Support
                </a>
            </div>
        </div>`;
}

function populateSidebar(artisan) {
    document.getElementById('sidebarName').textContent  = artisan.name || 'Artisan';
    document.getElementById('sidebarCraft').textContent = artisan.craft_category || 'ARTeVO Artisan';
    const avatarEl = document.getElementById('sidebarAvatar');
    if (artisan.profile_photo) {
        const src = buildImgSrc(artisan.profile_photo);
        avatarEl.innerHTML = `<img src="${src}" alt="${escHtml(artisan.name)}" onerror="this.style.display='none'">`;
    } else {
        avatarEl.innerHTML = `<span style="font-size:20px;font-weight:700;color:#ffcc80;">
            ${(artisan.name || 'A').charAt(0).toUpperCase()}</span>`;
    }
}

function showPage(id, title) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.getElementById('pageTitle').textContent = title;
    document.querySelectorAll('.menu li').forEach(li => li.classList.remove('active'));
    if (event && event.currentTarget) event.currentTarget.classList.add('active');
    if (id === 'dashboardSection') { loadStats(); loadRecentOrders(); }
    if (id === 'productsSection')  loadMyProducts('all');
    if (id === 'ordersSection')    loadMyOrders('all');
    if (id === 'earningsSection')  loadEarnings('last6months');
    if (id === 'profileSection')   loadProfile();
    if (id === 'uploadSection')    resetUploadForm();
}

async function loadStats() {
    try {
        const res  = await fetch(BACKEND + "?route=artisan/stats", { credentials:"include" });
        const data = await res.json();
        if (!data.success) return;
        document.getElementById('statProducts').textContent    = data.total_products || 0;
        document.getElementById('statProductsSub').textContent = `${data.approved_products||0} live · ${data.pending_products||0} pending`;
        document.getElementById('statOrders').textContent      = data.total_orders || 0;
        document.getElementById('statOrdersSub').textContent   = `${data.pending_orders||0} pending · ${data.completed_orders||0} delivered`;
        document.getElementById('statEarnings').textContent    = '₹' + Number(data.this_month_earnings||0).toLocaleString('en-IN');
        document.getElementById('statEarningsSub').textContent = '₹' + Number(data.total_earnings||0).toLocaleString('en-IN') + ' total';
        const avg = parseFloat(data.avg_rating || 0);
        document.getElementById('statRating').textContent    = avg > 0 ? avg.toFixed(1) + ' ★' : '—';
        document.getElementById('statRatingSub').textContent = data.total_reviews > 0 ? data.total_reviews + ' reviews' : 'No reviews yet';
        renderDashboardAlerts(data);
        renderEarningsLineChart(data.monthly_earnings || []);
        const badge = document.getElementById('pendingProductsBadge');
        if (badge) { badge.textContent = data.pending_products||0; badge.style.display = data.pending_products>0?'inline-block':'none'; }
    } catch(e) { console.error(e); }
}

function renderDashboardAlerts(data) {
    const alertsEl = document.getElementById('dashboardAlerts');
    if (!alertsEl) return;
    let html = '';
    if (data.pending_products > 0) {
        html += `<div class="alert-box warning"><i class="fas fa-clock"></i>
            You have <strong>${data.pending_products}</strong> product(s) awaiting admin review.
            <a onclick="showPage('productsSection','My Products')">View Products →</a></div>`;
    }
    if (data.rejected_products > 0) {
        html += `<div class="alert-box danger"><i class="fas fa-times-circle"></i>
            <strong>${data.rejected_products}</strong> product(s) were rejected and need changes.
            <a onclick="showPage('productsSection','My Products')">Edit & Resubmit →</a></div>`;
    }
    alertsEl.innerHTML = html;
}

function renderEarningsLineChart(monthlyData) {
    const labels = monthlyData.map(m => m.month);
    const values = monthlyData.map(m => parseFloat(m.earning));
    if (earningsChartInstance) earningsChartInstance.destroy();
    earningsChartInstance = new Chart(document.getElementById('earningsChart'), {
        type: 'line',
        data: {
            labels: labels.length ? labels : ['No Data'],
            datasets: [{
                label: 'Earnings (₹)', data: values.length ? values : [0],
                borderColor:'#8d6e63', backgroundColor:'rgba(141,110,99,0.1)',
                borderWidth:2, tension:0.4, fill:true, pointBackgroundColor:'#8d6e63'
            }]
        },
        options: { responsive:true, plugins:{legend:{display:false}},
            scales:{ y:{beginAtZero:true,grid:{color:'#f0ebe6'}}, x:{grid:{display:false}} } }
    });
}

async function loadRecentOrders() {
    try {
        const res  = await fetch(BACKEND + "?route=artisan/my-orders", { credentials:"include" });
        const data = await res.json();
        const tbody = document.getElementById('recentOrdersBody');
        if (!tbody) return;
        const orders = (data.orders || []).slice(0, 5);
        if (!orders.length) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#aaa;padding:20px;">No orders yet</td></tr>`;
            return;
        }
        tbody.innerHTML = orders.map(o => `<tr>
            <td><strong>${escHtml(o.order_number||'#'+o.order_id)}</strong></td>
            <td style="font-size:13px;">${escHtml(o.product_name)}</td>
            <td style="text-align:center;">${o.quantity}</td>
            <td style="font-weight:600;">₹${Number(o.artisan_earning).toLocaleString('en-IN')}</td>
            <td><span class="status-pill ${o.order_status}">${o.order_status}</span></td>
            <td style="font-size:12px;color:#888;">${o.order_date}</td>
        </tr>`).join('');
    } catch(e) { console.error(e); }
}

async function loadMyProducts(filter = 'all') {
    const grid = document.getElementById('productGrid');
    if (!grid) return;
    grid.innerHTML = `<div class="loading-row"><i class="fas fa-spinner fa-spin"></i> Loading...</div>`;
    try {
        const res  = await fetch(BACKEND + `?route=artisan/my-products&status=${filter}`, { credentials:"include" });
        const data = await res.json();
        if (!data.success) { grid.innerHTML = `<div class="loading-row" style="color:#e53935;">Failed to load.</div>`; return; }
        allProducts = data.products;
        const allRes  = await fetch(BACKEND + "?route=artisan/my-products&status=all", { credentials:"include" });
        const allData = await allRes.json();
        const ap = allData.products || [];
        document.getElementById('ptabAll').textContent      = ap.length;
        document.getElementById('ptabApproved').textContent = ap.filter(p=>p.approval_status==='approved'&&p.is_active==1).length;
        document.getElementById('ptabPending').textContent  = ap.filter(p=>p.approval_status==='pending').length;
        document.getElementById('ptabRejected').textContent = ap.filter(p=>p.approval_status==='rejected').length;
        renderProductCards(data.products);
    } catch(e) { grid.innerHTML = `<div class="loading-row" style="color:#e53935;">Connection error.</div>`; }
}

function filterProducts(status, btn) {
    document.querySelectorAll('#productsSection .filter-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    loadMyProducts(status);
}

function renderProductCards(products) {
    const grid = document.getElementById('productGrid');
    if (!grid) return;
    if (!products || !products.length) {
        grid.innerHTML = `<div class="empty-state"><i class="fas fa-paint-brush"></i><p>No products found.</p>
            <button class="btn-primary" onclick="showPage('uploadSection','Upload Product')">
            <i class="fas fa-plus"></i> Upload Your First Product</button></div>`;
        return;
    }
    grid.innerHTML = products.map(p => {
        const img = p.images && p.images.length > 0
            ? `<img src="${buildImgSrc(p.images[0].path)}" alt="${escHtml(p.name)}" onerror="this.style.display='none'">`
            : `<div class="no-img"><i class="fas fa-image"></i></div>`;
        let statusHtml = '';
        if (p.approval_status==='approved' && p.is_active==1) {
            statusHtml = `<span class="badge badge-approved">🟢 Live</span>
                <div style="font-size:11px;color:#888;margin-top:4px;">
                Views: ${p.views_count||0} · Orders: ${p.total_orders||0}${p.avg_rating>0?'· ★ '+p.avg_rating:''}</div>`;
        } else if (p.approval_status==='pending') {
            statusHtml = `<span class="badge badge-pending">🟡 Pending Review</span>
                <div style="font-size:11px;color:#888;margin-top:4px;">Admin will review within 24-48 hours.</div>`;
        } else if (p.approval_status==='rejected') {
            statusHtml = `<span class="badge badge-rejected">🔴 Rejected</span>
                ${p.reject_reason?`<div class="reject-reason"><strong>Reason:</strong> ${escHtml(p.reject_reason)}</div>`:''}`;
        }
        const editBtn = p.approval_status==='rejected'
            ? `<button class="btn-edit-product" onclick="editProduct(${p.id})"><i class="fas fa-edit"></i> Edit & Resubmit</button>` : '';
        return `<div class="product-card" id="pcard-${p.id}">
            <div class="product-card-img">${img}</div>
            <div class="product-card-body">
                <div class="product-card-name" title="${escHtml(p.name)}">${escHtml(p.name)}</div>
                <div class="product-card-price">₹${Number(p.price).toLocaleString('en-IN')}</div>
                <div class="product-card-meta">Stock: ${p.stock_quantity||0} · ${escHtml(p.category_name||'-')}</div>
                ${statusHtml}<div class="product-card-actions">${editBtn}</div>
            </div></div>`;
    }).join('');
}

async function editProduct(productId) {
    const product = allProducts.find(p=>p.id===productId);
    if (!product) return;
    editingProductId = productId;
    showPage('uploadSection','Edit Product');
    document.getElementById('uploadSectionTitle').textContent = 'Edit & Resubmit Product';
    document.getElementById('upName').value        = product.name || '';
    document.getElementById('upDescription').value = product.description || '';
    document.getElementById('upPrice').value       = product.price || '';
    document.getElementById('upStock').value       = product.stock_quantity || '';
    document.getElementById('upCategory').value    = product.category_id || '';
    updateCharCount('upName','upNameCount',150);
    updateCharCount('upDescription','upDescCount',2000);
    document.getElementById('submitProductBtn').innerHTML = '<i class="fas fa-paper-plane"></i> Resubmit for Review';
    showFormMsg('uploadMsg','This product was rejected. Edit it and resubmit for review.','info');
}

function resetUploadForm() {
    editingProductId = null;
    document.getElementById('uploadSectionTitle').textContent = 'Upload New Product';
    document.getElementById('upName').value        = '';
    document.getElementById('upDescription').value = '';
    document.getElementById('upPrice').value       = '';
    document.getElementById('upStock').value       = '1';
    document.getElementById('upCategory').value    = '';
    document.getElementById('imagePreviewGrid').innerHTML = '';
    document.getElementById('sizesTable').innerHTML = '';
    document.getElementById('sizesSection').style.display = 'none';
    document.getElementById('submitProductBtn').innerHTML = '<i class="fas fa-paper-plane"></i> Submit for Review';
    selectedImages = [];
    hideFormMsg('uploadMsg');
    updateCharCount('upName','upNameCount',150);
    updateCharCount('upDescription','upDescCount',2000);
}

// ── FIX: changed from admin/categories to public categories route ──
async function loadCategories() {
    try {
        const res  = await fetch(BACKEND + "?route=categories", { credentials:"include" });
        const data = await res.json();
        const sel  = document.getElementById('upCategory');
        if (!sel || !data.categories) return;
        sel.innerHTML = '<option value="">Select Category</option>';
        data.categories.forEach(c => {
            sel.innerHTML += `<option value="${c.id}">${escHtml(c.name)}</option>`;
        });
    } catch(e) {}
}

function toggleSizesSection() {
    const sec = document.getElementById('sizesSection');
    const btn = document.getElementById('sizesToggleBtn');
    if (sec.style.display==='none') {
        sec.style.display='block'; btn.innerHTML='<i class="fas fa-minus"></i> Hide Sizes';
    } else {
        sec.style.display='none'; btn.innerHTML='<i class="fas fa-plus"></i> Add Sizes';
        document.getElementById('sizesTable').innerHTML='';
    }
}

function addPresetSize(size) { addSizeRow(size); }

function addSizeRow(sizeName='') {
    const table = document.getElementById('sizesTable');
    const idx   = Date.now();
    const div   = document.createElement('div');
    div.className = 'sizes-row'; div.id = 'sizeRow-'+idx;
    div.innerHTML = `
        <input type="text" placeholder="Size name" value="${escHtml(sizeName)}" style="flex:1;" class="size-name-input">
        <input type="number" placeholder="Price modifier (₹0)" min="0" value="0" style="width:160px;" class="size-price-input">
        <button type="button" class="btn-remove-size" onclick="document.getElementById('sizeRow-${idx}').remove()">
            <i class="fas fa-times"></i></button>`;
    table.appendChild(div);
}

function handleImageSelect(event) { addImagesToPreview(Array.from(event.target.files)); event.target.value=''; }
function handleDrop(event) {
    event.preventDefault();
    document.getElementById('dropZone').classList.remove('drag-active');
    addImagesToPreview(Array.from(event.dataTransfer.files).filter(f=>f.type.startsWith('image/')));
}

function addImagesToPreview(files) {
    files.forEach(file => {
        if (selectedImages.length>=5)   { showToast('Max 5 images allowed','error'); return; }
        if (file.size>2*1024*1024)      { showToast(`${file.name} too large (max 2MB)`,'error'); return; }
        const reader = new FileReader();
        reader.onload = e => {
            selectedImages.push(file);
            const idx  = selectedImages.length-1;
            const grid = document.getElementById('imagePreviewGrid');
            const div  = document.createElement('div');
            div.className='preview-item'; div.id='prev-'+idx;
            div.innerHTML=`<img src="${e.target.result}" alt="preview">
                <button class="remove-btn" onclick="removeImage(${idx})"><i class="fas fa-times"></i></button>`;
            grid.appendChild(div);
        };
        reader.readAsDataURL(file);
    });
}

function removeImage(index) {
    selectedImages[index]=null;
    const el=document.getElementById('prev-'+index); if(el) el.remove();
}

async function submitProduct() {
    const name        = document.getElementById('upName').value.trim();
    const description = document.getElementById('upDescription').value.trim();
    const price       = document.getElementById('upPrice').value;
    const stock       = document.getElementById('upStock').value;
    const category_id = document.getElementById('upCategory').value;

    if (!name)        { showFormMsg('uploadMsg','Product name is required.','error'); return; }
    if (!description) { showFormMsg('uploadMsg','Description is required.','error'); return; }
    if (!price||parseFloat(price)<1) { showFormMsg('uploadMsg','Enter a valid price (min ₹1).','error'); return; }
    if (!category_id) { showFormMsg('uploadMsg','Please select a category.','error'); return; }

    const validImages = selectedImages.filter(f=>f!==null);
    if (!editingProductId && validImages.length===0) {
        showFormMsg('uploadMsg','Please upload at least 1 image.','error'); return;
    }

    const btn = document.getElementById('submitProductBtn');
    btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Submitting...';

    try {
        const sizeRows = document.querySelectorAll('.sizes-row');
        const sizes    = [];
        sizeRows.forEach(row => {
            const sizeName = row.querySelector('.size-name-input')?.value?.trim();
            const modifier = row.querySelector('.size-price-input')?.value||'0';
            if (sizeName) sizes.push({size:sizeName, price_modifier:parseFloat(modifier)});
        });

        if (editingProductId) {
            const res = await fetch(BACKEND+"?route=artisan/product/update", {
                method:"POST", headers:{"Content-Type":"application/json"}, credentials:"include",
                body:JSON.stringify({product_id:editingProductId,name,description,
                    price:parseFloat(price),stock_qty:parseInt(stock),category_id:parseInt(category_id),sizes})
            });
            const data = await res.json();
            if (data.success) {
                showToast('Product resubmitted for review!','success');
                editingProductId=null;
                setTimeout(()=>showPage('productsSection','My Products'),1500);
            } else { showFormMsg('uploadMsg',data.error||'Update failed.','error'); }
        } else {
            const formData = new FormData();
            formData.append('name',name); formData.append('description',description);
            formData.append('price',price); formData.append('stock_qty',stock);
            formData.append('category_id',category_id);
            sizes.forEach((s,i)=>{ formData.append(`sizes[${i}][size]`,s.size); formData.append(`sizes[${i}][price_modifier]`,s.price_modifier); });
            validImages.forEach(file=>formData.append('images[]',file));
            const csrfToken = await getCsrfToken();
formData.append('_csrf', csrfToken);
const res = await fetch(BACKEND+"?route=artisan/product/upload", {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrfToken },
    body: formData
});
            const data = await res.json();
            if (data.success) {
                showToast('Product submitted for review! 🎉','success');
                resetUploadForm();
                setTimeout(()=>showPage('productsSection','My Products'),1800);
            } else { showFormMsg('uploadMsg',data.error||'Submission failed.','error'); }
        }
    } catch(e) { showFormMsg('uploadMsg','Connection error. Please try again.','error'); }

    btn.disabled=false;
    btn.innerHTML=editingProductId
        ?'<i class="fas fa-paper-plane"></i> Resubmit for Review'
        :'<i class="fas fa-paper-plane"></i> Submit for Review';
}

async function loadMyOrders(status='all') {
    const tbody=document.getElementById('ordersTableBody');
    if(!tbody) return;
    tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;color:#aaa;padding:30px;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>`;
    try {
        const url  = BACKEND+`?route=artisan/my-orders${status!=='all'?'&status='+status:''}`;
        const res  = await fetch(url,{credentials:"include"});
        const data = await res.json();
        if(!data.success){tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;color:#e53935;padding:20px;">Failed to load.</td></tr>`;return;}
        allOrders=data.orders||[];
        if(!allOrders.length){
            tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;color:#aaa;padding:40px;">No orders yet.</td></tr>`;return;
        }
        tbody.innerHTML=allOrders.map(o=>`<tr>
            <td><strong style="color:#3e2723;">${escHtml(o.order_number||'#'+o.order_id)}</strong></td>
            <td style="font-size:13px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(o.product_name)}</td>
            <td style="text-align:center;">${o.size||'—'}</td>
            <td style="text-align:center;">${o.quantity}</td>
            <td style="font-weight:700;color:#2e7d32;">₹${Number(o.artisan_earning).toLocaleString('en-IN')}</td>
            <td style="font-size:12px;color:#888;">₹${Number(o.commission).toLocaleString('en-IN')}</td>
            <td><span class="status-pill ${o.order_status}">${o.order_status}</span></td>
            <td style="font-size:12px;color:#888;">${o.order_date}</td>
            <td style="font-size:12px;color:#888;">${escHtml(o.delivery_region||'—')}</td>
        </tr>`).join('');
    } catch(e){tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;color:#e53935;padding:20px;">Connection error.</td></tr>`;}
}

function filterOrders(status,btn){
    document.querySelectorAll('#ordersSection .filter-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); loadMyOrders(status);
}

async function loadEarnings(period='last6months'){
    try {
        const res  = await fetch(BACKEND+`?route=artisan/earnings&period=${period}`,{credentials:"include"});
        const data = await res.json();
        if(!data.success) return;
        document.getElementById('eTotalEarned').textContent='₹'+Number(data.total_earned).toLocaleString('en-IN');
        document.getElementById('eTotalOrders').textContent=data.total_orders;
        document.getElementById('eCommission').textContent='₹'+Number(data.commission_paid).toLocaleString('en-IN');
        document.getElementById('ePending').textContent='₹'+Number(data.pending_payout).toLocaleString('en-IN');
        const labels=data.monthly_breakdown.map(m=>m.month);
        const values=data.monthly_breakdown.map(m=>parseFloat(m.earning));
        if(earningsBarChartInstance) earningsBarChartInstance.destroy();
        earningsBarChartInstance=new Chart(document.getElementById('earningsBarChart'),{
            type:'bar',
            data:{labels:labels.length?labels:['No Data'],datasets:[{label:'Earnings (₹)',data:values.length?values:[0],backgroundColor:'#8d6e63',borderRadius:6}]},
            options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,grid:{color:'#f0ebe6'}},x:{grid:{display:false}}}}
        });
        const tbody=document.getElementById('topProductsBody');
        if(tbody){
            if(!data.top_products||!data.top_products.length){
                tbody.innerHTML=`<tr><td colspan="3" style="text-align:center;color:#aaa;padding:20px;">No data yet</td></tr>`;
            } else {
                tbody.innerHTML=data.top_products.map(p=>`<tr>
                    <td>${escHtml(p.product_name)}</td>
                    <td style="text-align:center;">${p.total_sold}</td>
                    <td style="font-weight:600;color:#2e7d32;">₹${Number(p.total_earning).toLocaleString('en-IN')}</td>
                </tr>`).join('');
            }
        }
    } catch(e){console.error(e);}
}

async function loadProfile(){
    try {
        const res  = await fetch(BACKEND+"?route=artisan/profile",{credentials:"include"});
        const data = await res.json();
        if(!data.success) return;
        const a=data.artisan;
        document.getElementById('profName').value    = a.name||'';
        document.getElementById('profPhone').value   = a.phone||'';
        document.getElementById('profBio').value     = a.bio||'';
        document.getElementById('profCraft').value   = a.craft_category||'';
        document.getElementById('profWebsite').value = a.website||'';
        document.getElementById('profSocial').value  = a.social_links||'';
        document.getElementById('profEmail').value   = a.email||'';
        const photoImg=document.getElementById('profilePhotoImg');
        const photoInitials=document.getElementById('profilePhotoInitials');
        if(a.profile_photo){
            photoImg.src=buildImgSrc(a.profile_photo); photoImg.style.display='block'; photoInitials.style.display='none';
        } else {
            photoImg.style.display='none'; photoInitials.textContent=(a.name||'A').charAt(0).toUpperCase(); photoInitials.style.display='flex';
        }
        document.getElementById('profileDisplayName').textContent  = a.name||'';
        document.getElementById('profileDisplayCraft').textContent = a.craft_category||'ARTeVO Artisan';
        const statusRows=document.getElementById('accountStatusRows');
        if(statusRows){
            statusRows.innerHTML=`
                <div class="status-row"><i class="fas fa-envelope" style="color:#8d6e63;"></i>Email Verified<span style="margin-left:auto;">${a.is_email_verified?'✅':'❌'}</span></div>
                <div class="status-row"><i class="fas fa-check-circle" style="color:#4caf50;"></i>Account Approved<span style="margin-left:auto;">✅</span></div>
                <div class="status-row"><i class="fas fa-calendar" style="color:#8d6e63;"></i>Member Since<span style="margin-left:auto;">${a.member_since||'—'}</span></div>`;
        }
        const addrEl=document.getElementById('addressDisplay');
        if(addrEl){
            const addr=a.address;
            if(addr){
                addrEl.innerHTML=`
                    <div class="info-row"><div class="info-label">Street Address</div><div class="info-value">${escHtml(addr.street_address||'—')}</div></div>
                    <div class="info-row"><div class="info-label">Locality</div><div class="info-value">${escHtml(addr.locality||'—')}</div></div>
                    <div class="info-row"><div class="info-label">City</div><div class="info-value">${escHtml(addr.city||'—')}</div></div>
                    <div class="info-row"><div class="info-label">State</div><div class="info-value">${escHtml(addr.state||'—')}</div></div>
                    <div class="info-row"><div class="info-label">PIN Code</div><div class="info-value">${escHtml(addr.pin_code||'—')}</div></div>
                    <div class="info-row"><div class="info-label">Landmark</div><div class="info-value">${escHtml(addr.landmark||'—')}</div></div>`;
            } else { addrEl.innerHTML=`<p style="color:#aaa;font-size:13px;text-align:center;padding:20px;">No address on file.</p>`; }
        }
        const bankEl=document.getElementById('bankDisplay');
        if(bankEl){
            const bank=a.bank;
            if(bank){
                bankEl.innerHTML=`
                    <div class="info-row"><div class="info-label">Account Holder</div><div class="info-value">${escHtml(bank.account_holder_name||'—')}</div></div>
                    <div class="info-row"><div class="info-label">Bank Name</div><div class="info-value">${escHtml(bank.bank_name||'—')}</div></div>
                    <div class="info-row"><div class="info-label">Account Number</div><div class="info-value">${escHtml(bank.account_number_masked||'XXXXXXXX')}</div></div>
                    <div class="info-row"><div class="info-label">IFSC Code</div><div class="info-value">${escHtml(bank.ifsc_code||'—')}</div></div>`;
            } else { bankEl.innerHTML=`<p style="color:#aaa;font-size:13px;text-align:center;padding:20px;">No bank details on file.</p>`; }
        }
    } catch(e){console.error(e);}
}

function switchProfileTab(tabId,btn){
    document.querySelectorAll('.profile-tab-content').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.profile-tab').forEach(b=>b.classList.remove('active'));
    document.getElementById(tabId).classList.add('active'); btn.classList.add('active');
}

async function updateProfile(){
    const name=document.getElementById('profName').value.trim();
    const phone=document.getElementById('profPhone').value.trim();
    const bio=document.getElementById('profBio').value.trim();
    const craft=document.getElementById('profCraft').value.trim();
    const website=document.getElementById('profWebsite').value.trim();
    const social=document.getElementById('profSocial').value.trim();
    if(!name){showFormMsg('profileMsg','Name is required.','error');return;}
    const btn=document.querySelector('#personalTab .btn-submit');
    if(btn){btn.disabled=true;btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Saving...';}
    try {
        const res=await fetch(BACKEND+"?route=artisan/profile/update",{
            method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",
            body:JSON.stringify({name,phone,bio,craft_category:craft,website,social_links:social})
        });
        const data=await res.json();
        if(data.success){
            showToast('Profile updated!','success'); hideFormMsg('profileMsg');
            document.getElementById('sidebarName').textContent=name;
            document.getElementById('sidebarCraft').textContent=craft||'ARTeVO Artisan';
            document.getElementById('profileDisplayName').textContent=name;
            document.getElementById('profileDisplayCraft').textContent=craft||'ARTeVO Artisan';
        } else {showFormMsg('profileMsg',data.error||'Update failed.','error');}
    } catch(e){showFormMsg('profileMsg','Connection error.','error');}
    if(btn){btn.disabled=false;btn.innerHTML='<i class="fas fa-save"></i> Save Changes';}
}

async function uploadProfilePhoto(event){
    const file=event.target.files[0]; if(!file) return;
    if(file.size>1*1024*1024){showToast('Photo too large (max 1MB)','error');return;}
    const formData=new FormData(); formData.append('photo',file);
    try {
        const csrfToken = await getCsrfToken();
const res = await fetch(BACKEND+"?route=artisan/profile/photo", {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrfToken },
    body: formData
});
        const data=await res.json();
        if(data.success){
            const src=buildImgSrc(data.photo_url);
            document.getElementById('profilePhotoImg').src=src;
            document.getElementById('profilePhotoImg').style.display='block';
            document.getElementById('profilePhotoInitials').style.display='none';
            document.getElementById('sidebarAvatar').innerHTML=`<img src="${src}" alt="Photo">`;
            showToast('Profile photo updated!','success');
        } else {showToast(data.error||'Photo upload failed.','error');}
    } catch(e){showToast('Connection error.','error');}
}

async function loadNotifications(){
    try {
        const res=await fetch(BACKEND+"?route=artisan/notifications",{credentials:"include"});
        const data=await res.json(); if(!data.success) return;
        const count=data.unread_count||0;
        const countEl=document.getElementById('notifCount');
        if(countEl){countEl.textContent=count;countEl.style.display=count>0?'flex':'none';}
        renderNotifications(data.notifications||[]);
    } catch(e){}
}

function renderNotifications(notifications){
    const list=document.getElementById('notifList'); if(!list) return;
    if(!notifications.length){list.innerHTML='<div class="notif-empty">No notifications yet</div>';return;}
    const iconMap={
        product_approved:{cls:'approved',icon:'fas fa-check'},
        product_rejected:{cls:'rejected',icon:'fas fa-times'},
        product_submitted:{cls:'default',icon:'fas fa-paper-plane'},
        new_order:{cls:'order',icon:'fas fa-box'},
        new_review:{cls:'review',icon:'fas fa-star'},
        account_approved:{cls:'approved',icon:'fas fa-user-check'},
    };
    list.innerHTML=notifications.map(n=>{
        const ic=iconMap[n.type]||{cls:'default',icon:'fas fa-bell'};
        return `<div class="notif-item ${n.is_read==0?'unread':''}" onclick="markRead(${n.id})">
            <div class="notif-icon ${ic.cls}"><i class="${ic.icon}"></i></div>
            <div class="notif-body">
                <div class="notif-title">${escHtml(n.title)}</div>
                <div class="notif-msg">${escHtml(n.message)}</div>
                <div class="notif-time">${timeAgo(n.created_at)}</div>
            </div></div>`;
    }).join('');
}

function toggleNotifications(){
    const dd=document.getElementById('notifDropdown');
    if(dd.style.display==='none'){dd.style.display='block';loadNotifications();}
    else dd.style.display='none';
}

async function markAllRead(){
    try {
        await fetch(BACKEND+"?route=artisan/notification/read",{
            method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",
            body:JSON.stringify({mark_all:true})
        });
        const countEl=document.getElementById('notifCount');
        if(countEl) countEl.style.display='none';
        document.querySelectorAll('.notif-item.unread').forEach(el=>el.classList.remove('unread'));
    } catch(e){}
}

async function markRead(id){
    try {
        await fetch(BACKEND+"?route=artisan/notification/read",{
            method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",
            body:JSON.stringify({notification_id:id})
        });
        loadNotifications();
    } catch(e){}
}

function startNotificationPolling(){
    if(notifPollInterval) clearInterval(notifPollInterval);
    notifPollInterval=setInterval(async()=>{
        try {
            const res=await fetch(BACKEND+"?route=artisan/notifications",{credentials:"include"});
            const data=await res.json();
            if(data.success){
                const countEl=document.getElementById('notifCount');
                if(countEl){countEl.textContent=data.unread_count||0;countEl.style.display=data.unread_count>0?'flex':'none';}
            }
        } catch(e){}
    },30000);
}

async function logoutArtisan(){
    try { await fetch(BACKEND+"?route=logout",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"include"}); } catch(e){}
    window.location.href="../sellerlogin.html";
}

function showToast(message,type='info'){
    const wrap=document.getElementById('toastWrap'); if(!wrap) return;
    const icons={success:'fas fa-check-circle',error:'fas fa-times-circle',info:'fas fa-info-circle'};
    const toast=document.createElement('div');
    toast.className=`toast ${type}`;
    toast.innerHTML=`<i class="${icons[type]||icons.info}"></i> ${escHtml(message)}`;
    wrap.appendChild(toast);
    setTimeout(()=>{toast.style.opacity='0';toast.style.transition='opacity 0.3s';setTimeout(()=>toast.remove(),300);},3000);
}

function showConfirm(message,onOk){
    document.getElementById('confirmMsg').textContent=message;
    document.getElementById('confirmOverlay').style.display='flex';
    confirmCallback=onOk;
}
function confirmAccept(){document.getElementById('confirmOverlay').style.display='none';if(confirmCallback)confirmCallback();confirmCallback=null;}
function confirmReject(){document.getElementById('confirmOverlay').style.display='none';confirmCallback=null;}

function showFormMsg(id,text,type){const el=document.getElementById(id);if(!el)return;el.textContent=text;el.className='form-msg '+type;el.style.display='block';}
function hideFormMsg(id){const el=document.getElementById(id);if(el)el.style.display='none';}

function setupCharCounters(){
    [{inputId:'upName',countId:'upNameCount',max:150},{inputId:'upDescription',countId:'upDescCount',max:2000}]
    .forEach(f=>{const el=document.getElementById(f.inputId);if(el)el.addEventListener('input',()=>updateCharCount(f.inputId,f.countId,f.max));});
}
function updateCharCount(inputId,countId,max){
    const el=document.getElementById(inputId),cnt=document.getElementById(countId);
    if(!el||!cnt) return;
    const len=el.value.length; cnt.textContent=len; cnt.style.color=len>max*0.9?'#e53935':'#aaa';
}

function escHtml(str){
    if(!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function buildImgSrc(url){
    if(!url) return '';
    if(url.startsWith('/')||url.startsWith('http')) return url;
    return '/tryartevo/'+url;
}
function timeAgo(dateStr){
    if(!dateStr) return '';
    const diff=Math.floor((Date.now()-new Date(dateStr))/1000);
    if(diff<60)    return 'Just now';
    if(diff<3600)  return Math.floor(diff/60)+' min ago';
    if(diff<86400) return Math.floor(diff/3600)+' hr ago';
    return Math.floor(diff/86400)+' days ago';
}