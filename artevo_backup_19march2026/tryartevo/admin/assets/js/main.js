const BACKEND = "/tryartevo/backend/public/index.php";

// ── CSRF ──────────────────────────────────────────────────
window.csrfToken = '';

async function fetchCsrfToken() {
    try {
        const res  = await fetch(BACKEND + "?route=csrf-token", { credentials: "include" });
        const data = await res.json();
        if (data.success) window.csrfToken = data.token;
    } catch (err) { console.error("CSRF token fetch failed:", err); }
}

function csrfHeaders() {
    return { "Content-Type": "application/json", "X-CSRF-Token": window.csrfToken };
}

document.addEventListener("DOMContentLoaded", async function () {
    await fetchCsrfToken();
    try {
        const res  = await fetch(BACKEND + "?route=me", { credentials: "include" });
        const data = await res.json();
        if (!data.success || (data.user.role !== 'admin' && data.user.role !== 'super_admin')) {
            alert("Access Denied");
            window.location.href = "/tryartevo/login.html";
            return;
        }
        loadStats();
    } catch (err) { window.location.href = "/tryartevo/login.html"; }
});

function toggleSidebar() {
    document.getElementById("sidebar").classList.toggle("collapsed");
}

function showPage(id, title) {
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.getElementById(id).classList.add("active");
    document.getElementById("pageTitle").innerText = title;
    document.querySelectorAll(".menu li").forEach(li => li.classList.remove("active"));
if (event && event.currentTarget) event.currentTarget.classList.add("active");
    if (id === "dashboardSection") loadStats();
    if (id === "orderSection")     loadOrders();
    if (id === "customerSection")  loadCustomers();
    if (id === "artisanSection")   loadArtisans();
    if (id === "productSection")   loadProducts();
    if (id === "contactSection")   loadContacts();
    if (id === "reviewSection")    loadReviews();
}

// ══════════════════════════════════════
// STATS
// ══════════════════════════════════════
async function loadStats() {
    try {
        const res  = await fetch(BACKEND + "?route=admin/stats", { credentials: "include" });
        const data = await res.json();
        if (!data.success) return;

        document.getElementById("totalSales").innerText     = "₹ " + Number(data.total_sales).toLocaleString('en-IN');
        document.getElementById("totalProducts").innerText  = data.products;
        document.getElementById("totalArtisans").innerText  = data.artisans;
        document.getElementById("totalCustomers").innerText = data.customers;

        const totalOrdersEl = document.getElementById("totalOrders");
        if (totalOrdersEl) totalOrdersEl.innerText = data.total_orders || 0;

        const pendingEl   = document.getElementById("pendingArtisans");
        const pendingCard = document.getElementById("pendingCard");
        if (pendingEl) pendingEl.innerText = data.pending_artisans || 0;
        if (pendingCard) {
            data.pending_artisans > 0
                ? pendingCard.classList.add('has-pending')
                : pendingCard.classList.remove('has-pending');
        }

        const artisanBadge = document.getElementById('artisanPendingBadge');
        if (artisanBadge) {
            artisanBadge.textContent   = data.pending_artisans || 0;
            artisanBadge.style.display = data.pending_artisans > 0 ? 'inline-block' : 'none';
        }

        const contactBadge = document.getElementById('contactBadge');
        if (contactBadge) {
            contactBadge.textContent   = data.unread_contacts || 0;
            contactBadge.style.display = data.unread_contacts > 0 ? 'inline-block' : 'none';
        }

        renderRecentOrders(data.recent_orders || []);

        const labels = data.monthly_sales.map(r => r.month);
        const values = data.monthly_sales.map(r => r.total);
        if (window.salesChartInstance) window.salesChartInstance.destroy();
        window.salesChartInstance = new Chart(document.getElementById("salesChart"), {
            type: "line",
            data: {
                labels: labels.length ? labels : ["No Data"],
                datasets: [{
                    label: "Sales (₹)",
                    data: values.length ? values : [0],
                    borderColor: "#8d6e63",
                    backgroundColor: "rgba(141,110,99,0.1)",
                    borderWidth: 2, tension: 0.4, fill: true
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: '#f0ebe6' } },
                    x: { grid: { display: false } }
                }
            }
        });
    } catch(err) { console.error(err); }
}

function renderRecentOrders(orders) {
    const tbody = document.getElementById('recentOrdersBody');
    if (!tbody) return;
    if (!orders || orders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#aaa;padding:20px;">No orders yet</td></tr>`;
        return;
    }
    tbody.innerHTML = orders.map(o => `
        <tr>
            <td><strong>#${o.order_number || o.id}</strong></td>
            <td>${o.first_name} ${o.last_name}</td>
            <td>₹${Number(o.total).toLocaleString('en-IN')}</td>
            <td><span class="order-status-pill ${o.order_status}">${o.order_status}</span></td>
            <td>${formatDate(o.created_at)}</td>
        </tr>`).join('');
}

// ══════════════════════════════════════
// ORDERS — STEP 7 FULL VERSION
// ══════════════════════════════════════
let allOrders         = [];
let filteredOrders    = [];
let activeOrderStatus = 'all';
let currentOrderId    = null;
let allReviews      = [];
let filteredReviews = [];
let activeReviewTab = 'all';

async function loadOrders() {
    try {
        const res  = await fetch(BACKEND + "?route=admin/orders", { credentials: "include" });
        const data = await res.json();

        if (!data.success) { showOrdersError("Failed to load orders"); return; }

        allOrders = data.orders || [];

        // Update tab counts
        const c = data.counts || {};
        document.getElementById('otabAll').textContent        = `All (${c.all || allOrders.length})`;
        document.getElementById('otabPending').textContent    = `Pending (${c.pending    || 0})`;
        document.getElementById('otabProcessing').textContent = `Processing (${c.processing || 0})`;
        document.getElementById('otabShipped').textContent    = `Shipped (${c.shipped    || 0})`;
        document.getElementById('otabDelivered').textContent  = `Delivered (${c.delivered || 0})`;
        document.getElementById('otabCancelled').textContent  = `Cancelled (${c.cancelled || 0})`;

        filterOrdersByStatus(activeOrderStatus);
    } catch(e) {
        showOrdersError("Connection error. Please try again.");
    }
}

function showOrdersError(msg) {
    const tbody = document.getElementById('orderTableBody');
    if (tbody) tbody.innerHTML =
        `<tr><td colspan="7" style="text-align:center;padding:40px;color:#e57373;">
            <i class="fas fa-exclamation-circle" style="font-size:28px;display:block;margin-bottom:10px;"></i>
            ${escHtml(msg)}
         </td></tr>`;
}

function filterOrdersByStatus(status, btn) {
    activeOrderStatus = status;
    document.querySelectorAll('#orderTabs .filter-tab').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    filteredOrders = status === 'all'
        ? [...allOrders]
        : allOrders.filter(o => o.status && o.status.toLowerCase() === status);
    applyOrderSearch();
}

let orderSearchTimer;
function filterOrders() {
    clearTimeout(orderSearchTimer);
    orderSearchTimer = setTimeout(applyOrderSearch, 280);
}

function applyOrderSearch() {
    const q = (document.getElementById('orderSearch')?.value || '').trim().toLowerCase();
    const list = q
        ? filteredOrders.filter(o =>
            (o.order_number   || '').toLowerCase().includes(q) ||
            (o.customer_name  || '').toLowerCase().includes(q) ||
            (o.customer_email || '').toLowerCase().includes(q))
        : filteredOrders;
    renderOrders(list);
}

function renderOrders(list) {
    const tbody = document.getElementById('orderTableBody');
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;color:#aaa;">
            <i class="fas fa-box-open" style="font-size:36px;display:block;margin-bottom:12px;color:#ddd;"></i>
            No orders found</td></tr>`;
        return;
    }
    tbody.innerHTML = list.map(o => {
        const sc   = getOrderStatusClass(o.status);
        const date = o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN',
                     { day:'2-digit', month:'short', year:'numeric' }) : '—';
        const total = o.total_amount ? `₹${parseFloat(o.total_amount).toLocaleString('en-IN')}` : '—';
        return `<tr>
            <td><span style="font-weight:700;color:#3e2723;font-size:13px;">${escHtml(o.order_number || '#'+o.id)}</span></td>
            <td>
                <div style="font-weight:600;font-size:14px;">${escHtml(o.customer_name || 'Guest')}</div>
                <div style="font-size:12px;color:#999;">${escHtml(o.customer_email || '')}</div>
            </td>
            <td><span style="background:#f0e6df;color:#5d4037;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:600;">
                ${o.item_count || 0} item${o.item_count == 1 ? '' : 's'}
            </span></td>
            <td style="font-weight:700;color:#3e2723;">${total}</td>
            <td style="font-size:13px;color:#777;">${date}</td>
            <td><span class="status ${sc}">${ucFirst(o.status || 'unknown')}</span></td>
            <td>
                <button onclick="openOrderModal(${o.id})"
                    style="background:#f0e6df;color:#5d4037;border:none;padding:7px 14px;border-radius:7px;
                           font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background 0.2s;"
                    onmouseover="this.style.background='#8d6e63';this.style.color='#fff'"
                    onmouseout="this.style.background='#f0e6df';this.style.color='#5d4037'">
                    <i class="fas fa-eye"></i> View
                </button>
            </td>
        </tr>`;
    }).join('');
}

function getOrderStatusClass(s) {
    const m = { pending:'pending', processing:'progress', shipped:'shipped', delivered:'delivered', cancelled:'cancelled' };
    return m[(s||'').toLowerCase()] || 'pending';
}

function ucFirst(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; }

async function openOrderModal(orderId) {
    currentOrderId = orderId;
    document.getElementById('orderModalOverlay').style.display = 'block';
    document.getElementById('orderModal').style.display        = 'block';
    document.body.style.overflow = 'hidden';

    // Reset modal
    document.getElementById('modalOrderNum').textContent    = 'Loading…';
    document.getElementById('modalOrderDate').textContent   = '';
    document.getElementById('modalItemsList').innerHTML     = '<div style="text-align:center;padding:24px;color:#aaa;"><i class="fas fa-spinner fa-spin fa-2x"></i></div>';
    document.getElementById('orderTimeline').innerHTML      = '';
    document.getElementById('modalAddress').textContent     = '—';
    document.getElementById('modalCustName').textContent    = '—';
    document.getElementById('modalCustEmail').textContent   = '';
    document.getElementById('modalCustPhone').textContent   = '';
    document.getElementById('modalTotal').textContent       = '—';
    document.getElementById('modalStatusBadge').textContent = '—';
    document.getElementById('modalStatusBadge').className   = 'status';
    document.getElementById('modalPaymentMethod').innerHTML = '';

    try {
        const res  = await fetch(`${BACKEND}?route=admin/order/detail&order_id=${orderId}`, { credentials:"include" });
        const data = await res.json();
        if (!data.success) { alert(data.error || 'Failed to load order'); closeOrderModal(); return; }
        populateOrderModal(data.order, data.items, data.address);
    } catch(e) {
        alert('Connection error. Please try again.');
        closeOrderModal();
    }
}

function populateOrderModal(order, items, address) {
    document.getElementById('modalOrderNum').textContent  = order.order_number || `#${order.id}`;
    document.getElementById('modalOrderDate').textContent = order.created_at
        ? 'Placed on ' + new Date(order.created_at).toLocaleDateString('en-IN',
          { weekday:'long', day:'2-digit', month:'long', year:'numeric' }) : '';

    const badge = document.getElementById('modalStatusBadge');
    // use order_status (DB column) falling back to aliased status
    const currentStatus = order.order_status || order.status || 'pending';
    badge.textContent = ucFirst(currentStatus);
    badge.className   = `status ${getOrderStatusClass(currentStatus)}`;

    document.getElementById('modalStatusSelect').value = currentStatus.toLowerCase();

    renderOrderTimeline(currentStatus);

    const initials = (order.customer_name || 'G').split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
    document.getElementById('modalCustAvatar').textContent = initials;
    document.getElementById('modalCustName').textContent   = order.customer_name  || 'Guest';
    document.getElementById('modalCustEmail').textContent  = order.customer_email || '';
    document.getElementById('modalCustPhone').textContent  = order.customer_phone || order.shipping_phone || '';

    if (address) {
        const parts = [address.name, address.line, address.city, address.state, address.pincode].filter(Boolean);
        document.getElementById('modalAddress').textContent = parts.join(', ') || '—';
    } else {
        document.getElementById('modalAddress').textContent = 'Address not available';
    }

    const itemsEl = document.getElementById('modalItemsList');
    if (!items || !items.length) {
        itemsEl.innerHTML = '<p style="color:#aaa;font-size:14px;">No items found</p>';
    } else {
        itemsEl.innerHTML = items.map(item => {
            const imgSrc = item.image_url
                ? (item.image_url.startsWith('/') || item.image_url.startsWith('http')
                    ? item.image_url : `/tryartevo/${item.image_url}`)
                : null;
            const thumb = imgSrc
                ? `<img src="${imgSrc}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;" onerror="this.style.display='none'">`
                : `<div style="width:52px;height:52px;background:#f0e6df;border-radius:8px;display:flex;align-items:center;justify-content:center;"><i class="fas fa-image" style="color:#bbb;"></i></div>`;
            const lineTotal = (parseFloat(item.price||0) * parseInt(item.quantity||1)).toLocaleString('en-IN');
            return `<div style="display:flex;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid #eee;">
                ${thumb}
                <div style="flex:1;">
                    <p style="font-weight:600;font-size:14px;color:#1a1a1a;margin:0 0 2px;">${escHtml(item.product_name)}</p>
                    <p style="font-size:13px;color:#888;margin:0;">Qty: ${item.quantity} &nbsp;×&nbsp; ₹${parseFloat(item.price||0).toLocaleString('en-IN')}</p>
                </div>
                <p style="font-weight:700;color:#3e2723;font-size:15px;margin:0;">₹${lineTotal}</p>
            </div>`;
        }).join('');
    }

    document.getElementById('modalTotal').textContent = `₹${parseFloat(order.total||order.total_amount||0).toLocaleString('en-IN')}`;

    const method = (order.payment_method || 'Online Payment').toUpperCase();
    document.getElementById('modalPaymentMethod').innerHTML = `<i class="fas fa-credit-card" style="margin-right:6px;"></i>${escHtml(method)}`;
}

function renderOrderTimeline(currentStatus) {
    const steps = [
        { key:'pending',    icon:'fas fa-clock',        label:'Order Placed' },
        { key:'processing', icon:'fas fa-cogs',         label:'Processing'   },
        { key:'shipped',    icon:'fas fa-truck',        label:'Shipped'      },
        { key:'delivered',  icon:'fas fa-check-circle', label:'Delivered'    },
    ];
    const order = ['pending','processing','shipped','delivered','cancelled'];
    const currentIdx  = order.indexOf((currentStatus||'').toLowerCase());
    const isCancelled = (currentStatus||'').toLowerCase() === 'cancelled';

    const html = `<div style="display:flex;align-items:center;margin-bottom:6px;">
        ${steps.map((step, i) => {
            let state = 'future';
            if (isCancelled) { state = i===0 ? 'done' : 'future'; }
            else {
                const si = order.indexOf(step.key);
                if (si < currentIdx)  state = 'done';
                if (si === currentIdx) state = 'active';
            }
            const colors = {
                done:   { bg:'#4caf50', color:'#fff', line:'#4caf50' },
                active: { bg:'#8d6e63', color:'#fff', line:'#e0d6c6' },
                future: { bg:'#e0d6c6', color:'#999', line:'#e0d6c6' }
            };
            const c = colors[state];
            return `<div style="display:flex;flex-direction:column;align-items:center;flex:1;">
                <div style="width:38px;height:38px;border-radius:50%;background:${c.bg};color:${c.color};
                     display:flex;align-items:center;justify-content:center;font-size:14px;z-index:1;">
                    <i class="${step.icon}"></i>
                </div>
                <p style="font-size:11px;color:${state==='future'?'#bbb':'#555'};margin-top:6px;text-align:center;
                   font-weight:${state==='active'?'700':'400'};">${step.label}</p>
            </div>
            ${i < steps.length-1 ? `<div style="flex:1;height:3px;background:${c.line};margin-bottom:18px;"></div>` : ''}`;
        }).join('')}
    </div>
    ${isCancelled ? `<div style="text-align:center;background:#fff5f5;border-radius:8px;padding:10px;margin-top:4px;">
        <i class="fas fa-times-circle" style="color:#e53935;margin-right:6px;"></i>
        <span style="color:#e53935;font-weight:600;font-size:13px;">Order Cancelled</span></div>` : ''}`;

    document.getElementById('orderTimeline').innerHTML = html;
}

async function applyOrderStatus() {
    if (!currentOrderId) return;
    const newStatus = document.getElementById('modalStatusSelect').value;
    const btn = document.querySelector('#orderModal button[onclick="applyOrderStatus()"]');
    btn.disabled = true; btn.textContent = 'Updating…';

    try {
        const res  = await fetch(BACKEND + "?route=admin/order/status", {
            method:"POST", headers:csrfHeaders(), credentials:"include",
            body:JSON.stringify({ order_id: currentOrderId, status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
            const badge = document.getElementById('modalStatusBadge');
            badge.textContent = ucFirst(newStatus);
            badge.className   = `status ${getOrderStatusClass(newStatus)}`;
            renderOrderTimeline(newStatus);
            const o = allOrders.find(x => x.id === currentOrderId);
            if (o) o.status = newStatus;
            filterOrdersByStatus(activeOrderStatus);
            loadStats();
            btn.textContent = '✓ Updated!';
            btn.style.background = '#4caf50';
            setTimeout(() => { btn.disabled=false; btn.textContent='Update & Notify'; btn.style.background=''; }, 2000);
        } else {
            alert(data.error || 'Update failed');
            btn.disabled=false; btn.textContent='Update & Notify';
        }
    } catch(e) {
        alert('Connection error.');
        btn.disabled=false; btn.textContent='Update & Notify';
    }
}

function closeOrderModal() {
    document.getElementById('orderModalOverlay').style.display = 'none';
    document.getElementById('orderModal').style.display        = 'none';
    document.body.style.overflow = '';
    currentOrderId = null;
}

// ══════════════════════════════════════
// CUSTOMERS
// ══════════════════════════════════════
let allCustomers = [];

async function loadCustomers() {
    const tbody = document.querySelector("#customerSection table tbody");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;">
        <i class="fas fa-spinner fa-spin" style="font-size:22px;display:block;margin-bottom:8px;"></i>Loading...</td></tr>`;
    try {
        const res  = await fetch(BACKEND + "?route=admin/users", { credentials: "include" });
        const data = await res.json();
        if (!data.success) return;
        allCustomers = data.users;
        const active  = allCustomers.filter(u => u.status !== 'blocked').length;
        const blocked = allCustomers.filter(u => u.status === 'blocked').length;
        if (document.getElementById('ctabAll'))     document.getElementById('ctabAll').textContent     = allCustomers.length;
        if (document.getElementById('ctabActive'))  document.getElementById('ctabActive').textContent  = active;
        if (document.getElementById('ctabBlocked')) document.getElementById('ctabBlocked').textContent = blocked;
        renderCustomers(allCustomers);
    } catch(err) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#e53935;padding:20px;">Connection error</td></tr>`;
    }
}

function filterCustomers(status, btn) {
    document.querySelectorAll('#customerSection .filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const searchEl = document.getElementById('customerSearch');
    if (searchEl) searchEl.value = '';
    let filtered = allCustomers;
    if (status === 'active')  filtered = allCustomers.filter(u => u.status !== 'blocked');
    if (status === 'blocked') filtered = allCustomers.filter(u => u.status === 'blocked');
    renderCustomers(filtered);
}

let searchTimer = null;
function searchCustomers(query) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        const q = query.toLowerCase();
        renderCustomers(allCustomers.filter(u =>
            `${u.first_name} ${u.last_name}`.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            (u.phone && u.phone.includes(q))
        ));
    }, 300);
}

function renderCustomers(customers) {
    const tbody = document.querySelector("#customerSection table tbody");
    if (!tbody) return;
    if (!customers || customers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:#aaa;">
            <i class="fas fa-user" style="font-size:32px;opacity:.4;display:block;margin-bottom:10px;"></i>
            No customers found</td></tr>`;
        return;
    }
    tbody.innerHTML = customers.map(u => {
        const isBlocked   = u.status === 'blocked';
        const statusStyle = isBlocked ? 'background:#f8d7da;color:#721c24;' : u.is_email_verified ? 'background:#d4edda;color:#155724;' : 'background:#fff3cd;color:#856404;';
        const statusText  = isBlocked ? 'Blocked' : (u.is_email_verified ? 'Active' : 'Unverified');
        const blockBtn    = isBlocked
            ? `<button class="approve" onclick="blockCustomer(${u.id},0)" style="background:#27ae60;color:white;padding:6px 12px;border:none;border-radius:6px;cursor:pointer;font-size:12px;margin-right:4px;">Unblock</button>`
            : `<button class="reject"  onclick="blockCustomer(${u.id},1)" style="background:#e74c3c;color:white;padding:6px 12px;border:none;border-radius:6px;cursor:pointer;font-size:12px;margin-right:4px;">Block</button>`;
        return `<tr id="customer-row-${u.id}">
            <td><div style="font-weight:600;color:#3e2723;">${escHtml(u.first_name)} ${escHtml(u.last_name)}</div></td>
            <td style="font-size:13px;">${escHtml(u.email)}</td>
            <td style="font-size:13px;">${u.phone || '-'}</td>
            <td style="text-align:center;font-weight:600;">${u.total_orders || 0}</td>
            <td style="font-weight:600;">₹${Number(u.total_spent || 0).toLocaleString('en-IN')}</td>
            <td style="font-size:12px;color:#888;">${formatDate(u.created_at)}</td>
            <td><span style="${statusStyle}padding:4px 10px;border-radius:4px;font-size:12px;font-weight:700;">${statusText}</span></td>
            <td>${blockBtn}
                <button onclick="openCustomerModal(${u.id})" style="background:#3e2723;color:white;padding:6px 12px;border:none;border-radius:6px;cursor:pointer;font-size:12px;">
                    <i class="fas fa-eye"></i> View
                </button>
            </td>
        </tr>`;
    }).join('');
}

async function blockCustomer(userId, block) {
    if (block && !confirm('Block this customer?')) return;
    try {
        const res  = await fetch(BACKEND + "?route=admin/block-customer", {
            method:"POST", headers:csrfHeaders(), credentials:"include",
            body:JSON.stringify({user_id:userId, is_blocked:block})
        });
        const data = await res.json();
        if (data.success) {
            const u = allCustomers.find(x => x.id === userId);
            if (u) u.status = block ? 'blocked' : 'active';
            const activeTab = document.querySelector('#customerSection .filter-tab.active');
            const tabText   = activeTab ? activeTab.textContent.trim().toLowerCase() : 'all';
            if (tabText.includes('blocked'))     renderCustomers(allCustomers.filter(x=>x.status==='blocked'));
            else if (tabText.includes('active')) renderCustomers(allCustomers.filter(x=>x.status!=='blocked'));
            else renderCustomers(allCustomers);
            if (document.getElementById('ctabBlocked')) document.getElementById('ctabBlocked').textContent = allCustomers.filter(x=>x.status==='blocked').length;
            if (document.getElementById('ctabActive'))  document.getElementById('ctabActive').textContent  = allCustomers.filter(x=>x.status!=='blocked').length;
        }
    } catch(err) { console.error(err); }
}

async function openCustomerModal(userId) {
    document.getElementById('customerModal').classList.add('open');
    document.body.style.overflow = 'hidden';
    document.getElementById('customerModalBody').innerHTML = `
        <div style="text-align:center;padding:40px;color:#aaa;">
            <i class="fas fa-spinner fa-spin" style="font-size:28px;display:block;margin-bottom:12px;"></i>Loading...
        </div>`;
    try {
        const res  = await fetch(BACKEND + `?route=admin/customer/detail&id=${userId}`, { credentials:"include" });
        const data = await res.json();
        if (!data.success) { document.getElementById('customerModalBody').innerHTML = `<p style="color:#e53935;padding:20px;">Failed to load.</p>`; return; }
        const u = data.user, isBlocked = u.status === 'blocked';
        const statusStyle = isBlocked ? 'background:#f8d7da;color:#721c24;' : 'background:#d4edda;color:#155724;';
        const statusText  = isBlocked ? 'Blocked' : (u.is_email_verified ? 'Active' : 'Unverified');
        const ordersHtml  = data.orders.length > 0
            ? `<table style="width:100%;border-collapse:collapse;margin-top:8px;">
                <thead><tr style="background:#faf7f4;">
                    <th style="padding:8px 12px;text-align:left;font-size:12px;color:#8d6e63;border-bottom:1px solid #eee;">Order #</th>
                    <th style="padding:8px 12px;text-align:left;font-size:12px;color:#8d6e63;border-bottom:1px solid #eee;">Amount</th>
                    <th style="padding:8px 12px;text-align:left;font-size:12px;color:#8d6e63;border-bottom:1px solid #eee;">Status</th>
                    <th style="padding:8px 12px;text-align:left;font-size:12px;color:#8d6e63;border-bottom:1px solid #eee;">Date</th>
                </tr></thead>
                <tbody>${data.orders.map(o=>`<tr>
                    <td style="padding:8px 12px;font-size:13px;border-bottom:1px solid #f5f1ee;">#${o.order_number||o.id}</td>
                    <td style="padding:8px 12px;font-size:13px;font-weight:600;border-bottom:1px solid #f5f1ee;">₹${Number(o.total).toLocaleString('en-IN')}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #f5f1ee;"><span class="order-status-pill ${o.order_status}">${o.order_status}</span></td>
                    <td style="padding:8px 12px;font-size:12px;color:#888;border-bottom:1px solid #f5f1ee;">${formatDate(o.created_at)}</td>
                </tr>`).join('')}</tbody></table>`
            : `<p style="color:#aaa;font-size:13px;padding:12px 0;">No orders placed yet.</p>`;
        const addressHtml = data.addresses.length > 0
            ? data.addresses.map(a=>`<div style="background:#f9f5f0;border-radius:8px;padding:12px 14px;margin-bottom:8px;font-size:13px;color:#555;line-height:1.7;">
                ${a.street_address?escHtml(a.street_address)+'<br>':''}
                ${a.city?escHtml(a.city)+', ':''}${a.state?escHtml(a.state):''}${a.pin_code?' - '+escHtml(a.pin_code):''}</div>`).join('')
            : `<p style="color:#aaa;font-size:13px;">No saved addresses.</p>`;

        document.getElementById('customerModalBody').innerHTML = `
            <div class="customer-detail-grid">
                <div class="customer-detail-card">
                    <div class="customer-avatar">${escHtml(u.first_name.charAt(0))}${escHtml(u.last_name.charAt(0))}</div>
                    <div>
                        <div style="font-size:18px;font-weight:700;color:#3e2723;">${escHtml(u.first_name)} ${escHtml(u.last_name)}</div>
                        <div style="font-size:13px;color:#888;margin-top:2px;">${escHtml(u.email)}</div>
                        <div style="font-size:13px;color:#888;">${u.phone || 'No phone'}</div>
                        <div style="margin-top:8px;"><span style="${statusStyle}padding:4px 12px;border-radius:12px;font-size:12px;font-weight:700;">${statusText}</span></div>
                    </div>
                </div>
            </div>
            <div class="customer-stats-row">
                <div class="customer-stat"><div class="customer-stat-val">₹${Number(u.total_spent||0).toLocaleString('en-IN')}</div><div class="customer-stat-label">Total Spent</div></div>
                <div class="customer-stat"><div class="customer-stat-val">${u.total_orders||0}</div><div class="customer-stat-label">Total Orders</div></div>
                <div class="customer-stat"><div class="customer-stat-val">${u.is_email_verified?'✅':'❌'}</div><div class="customer-stat-label">Email Verified</div></div>
                <div class="customer-stat"><div class="customer-stat-val" style="font-size:12px;">${formatDate(u.created_at).split(' ')[0]}</div><div class="customer-stat-label">Joined</div></div>
            </div>
            <div class="customer-detail-section">
                <div class="customer-detail-section-title"><i class="fas fa-box"></i> Order History</div>${ordersHtml}
            </div>
            <div class="customer-detail-section">
                <div class="customer-detail-section-title"><i class="fas fa-map-marker-alt"></i> Saved Addresses</div>${addressHtml}
            </div>
            <div style="margin-top:20px;padding-top:16px;border-top:1px solid #f0ebe6;display:flex;justify-content:flex-end;">
                ${isBlocked
                    ? `<button onclick="blockCustomer(${u.id},0);closeCustomerModal();" style="background:#27ae60;color:white;padding:10px 24px;border:none;border-radius:22px;font-size:14px;font-weight:600;cursor:pointer;"><i class="fas fa-unlock"></i> Unblock Customer</button>`
                    : `<button onclick="if(confirm('Block this customer?')){blockCustomer(${u.id},1);closeCustomerModal();}" style="background:#e74c3c;color:white;padding:10px 24px;border:none;border-radius:22px;font-size:14px;font-weight:600;cursor:pointer;"><i class="fas fa-ban"></i> Block Customer</button>`}
            </div>`;
    } catch(err) {
        document.getElementById('customerModalBody').innerHTML = `<p style="color:#e53935;padding:20px;">Connection error.</p>`;
    }
}

function closeCustomerModal(e) {
    if (e && e.target !== document.getElementById('customerModal')) return;
    document.getElementById('customerModal').classList.remove('open');
    document.body.style.overflow = '';
}

// ══════════════════════════════════════
// ARTISANS
// ══════════════════════════════════════
let allArtisans = [];

async function loadArtisans() {
    const res  = await fetch(BACKEND + "?route=admin/artisans", { credentials: "include" });
    const data = await res.json();
    if (!data.success) return;
    allArtisans = data.artisans;
    if (document.getElementById('tabAll'))      document.getElementById('tabAll').textContent      = allArtisans.length;
    if (document.getElementById('tabPending'))  document.getElementById('tabPending').textContent  = allArtisans.filter(a=>a.approval_status==='pending').length;
    if (document.getElementById('tabApproved')) document.getElementById('tabApproved').textContent = allArtisans.filter(a=>a.approval_status==='approved').length;
    if (document.getElementById('tabRejected')) document.getElementById('tabRejected').textContent = allArtisans.filter(a=>a.approval_status==='rejected').length;
    renderArtisans(allArtisans);
}

function filterArtisans(status, btn) {
    document.querySelectorAll('#artisanSection .filter-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    renderArtisans(status==='all' ? allArtisans : allArtisans.filter(a=>a.approval_status===status));
}

function renderArtisans(artisans) {
    const tbody = document.querySelector("#artisanSection table tbody");
    if (!tbody) return;
    if (artisans.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:#aaa;">No artisans found</td></tr>`;
        return;
    }
    tbody.innerHTML = artisans.map(a => {
        const sStyle = a.approval_status==='approved' ? 'background:#d4edda;color:#155724;' : a.approval_status==='rejected' ? 'background:#f8d7da;color:#721c24;' : 'background:#fff3cd;color:#856404;';
        return `<tr id="artisan-${a.id}">
            <td><strong>${escHtml(a.name)}</strong></td>
            <td style="font-size:13px;">${escHtml(a.email||'-')}</td>
            <td>${escHtml(a.craft_category||'-')}</td>
            <td style="font-size:12px;color:#888;">${formatDate(a.created_at)}</td>
            <td><span class="status ${a.approval_status}" style="${sStyle}padding:6px 12px;border-radius:4px;font-weight:bold;">${a.approval_status}</span></td>
            <td>
                <button class="approve" onclick="approveArtisan(${a.id})" style="background:#27ae60;color:white;padding:7px 14px;border:none;border-radius:6px;cursor:pointer;margin-right:5px;font-size:12px;">Approve</button>
                <button class="reject"  onclick="rejectArtisan(${a.id})"  style="background:#e74c3c;color:white;padding:7px 14px;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Reject</button>
            </td>
        </tr>`;
    }).join('');
}

async function approveArtisan(id) {
    try {
        const res  = await fetch(BACKEND + "?route=admin/artisan/status", { method:"POST", headers:csrfHeaders(), credentials:"include", body:JSON.stringify({artisan_id:id, status:'approved'}) });
        const data = await res.json();
        if (data.success) { const a = allArtisans.find(x=>x.id===id); if(a) a.approval_status='approved'; loadArtisans(); loadStats(); }
    } catch(err) { console.error(err); }
}

async function rejectArtisan(id) {
    try {
        const res  = await fetch(BACKEND + "?route=admin/artisan/status", { method:"POST", headers:csrfHeaders(), credentials:"include", body:JSON.stringify({artisan_id:id, status:'rejected'}) });
        const data = await res.json();
        if (data.success) { const a = allArtisans.find(x=>x.id===id); if(a) a.approval_status='rejected'; loadArtisans(); loadStats(); }
    } catch(err) { console.error(err); }
}

// ══════════════════════════════════════
// PRODUCTS
// ══════════════════════════════════════
let allProducts    = [];
let newProductId   = null;
let selectedImages = [];

async function loadProducts() {
    const tbody = document.querySelector("#productSection table tbody");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;"><i class="fas fa-spinner fa-spin" style="font-size:22px;display:block;margin-bottom:8px;"></i>Loading...</td></tr>`;
    try {
        const res  = await fetch(BACKEND + "?route=admin/products", { credentials:"include" });
        const data = await res.json();
        if (!data.success) return;
        allProducts = data.products;
        if (document.getElementById('ptabAll'))      document.getElementById('ptabAll').textContent      = allProducts.length;
        if (document.getElementById('ptabActive'))   document.getElementById('ptabActive').textContent   = allProducts.filter(p=>p.is_active==1).length;
        if (document.getElementById('ptabInactive')) document.getElementById('ptabInactive').textContent = allProducts.filter(p=>p.is_active==0).length;
        renderProducts(allProducts);
    } catch(err) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#e53935;padding:20px;">Connection error</td></tr>`;
    }
}

function filterProducts(status, btn) {
    document.querySelectorAll('#productSection .filter-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    let filtered = allProducts;
    if (status === 'active')   filtered = allProducts.filter(p=>p.is_active==1);
    if (status === 'inactive') filtered = allProducts.filter(p=>p.is_active==0);
    renderProducts(filtered);
}

function renderProducts(products) {
    const tbody = document.querySelector("#productSection table tbody");
    if (!tbody) return;
    if (!products || products.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:#aaa;"><i class="fas fa-box" style="font-size:32px;opacity:.4;display:block;margin-bottom:10px;"></i>No products found.</td></tr>`;
        return;
    }
    tbody.innerHTML = products.map(p => {
        const imgSrc = p.primary_image
            ? (p.primary_image.startsWith('/') || p.primary_image.startsWith('http') ? p.primary_image : `/tryartevo/${p.primary_image}`)
            : null;
        const img = imgSrc
            ? `<img src="${imgSrc}" class="product-thumb" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="product-thumb-placeholder" style="display:none;"><i class="fas fa-image"></i></div>`
            : `<div class="product-thumb-placeholder"><i class="fas fa-image"></i></div>`;
        const sStyle = p.is_active==1 ? 'background:#d4edda;color:#155724;' : 'background:#fff3cd;color:#856404;';
        return `<tr id="product-${p.id}">
            <td>${img}</td>
            <td><strong>${escHtml(p.name)}</strong>${p.description?`<br><span style="font-size:12px;color:#aaa;">${escHtml(p.description.substring(0,50))}${p.description.length>50?'...':''}</span>`:''}</td>
            <td style="font-size:13px;">${escHtml(p.artisan_name||'Admin')}</td>
            <td style="font-size:13px;">${escHtml(p.category_name||'-')}</td>
            <td style="font-weight:600;">₹${Number(p.price).toLocaleString('en-IN')}</td>
            <td style="text-align:center;">${p.stock_quantity||0}</td>
            <td><span class="status" style="${sStyle}padding:5px 12px;border-radius:4px;font-weight:bold;font-size:12px;">${p.is_active==1?'Active':'Inactive'}</span></td>
            <td>
                <button class="approve" onclick="toggleProduct(${p.id},${p.is_active==1?0:1})" style="background:${p.is_active==1?'#ff9800':'#27ae60'};color:white;padding:6px 12px;border:none;border-radius:6px;cursor:pointer;font-size:12px;margin-right:4px;">${p.is_active==1?'Deactivate':'Activate'}</button>
                <button onclick="confirmDeleteProduct(${p.id})" style="background:#e53935;color:white;padding:6px 12px;border:none;border-radius:6px;cursor:pointer;font-size:12px;"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');
}

async function toggleProduct(productId, newActive) {
    try {
        await fetch(BACKEND + "?route=admin/product/status", { method:"POST", headers:csrfHeaders(), credentials:"include", body:JSON.stringify({product_id:productId, is_active:newActive}) });
        const p = allProducts.find(x=>x.id===productId);
        if (p) p.is_active = newActive;
        loadProducts();
    } catch(err) { console.error(err); }
}

function confirmDeleteProduct(productId) {
    if (!confirm('Are you sure you want to delete this product?')) return;
    deleteProduct(productId);
}

async function deleteProduct(productId) {
    try {
        const res  = await fetch(BACKEND + "?route=admin/product/delete", { method:"POST", headers:csrfHeaders(), credentials:"include", body:JSON.stringify({product_id:productId}) });
        const data = await res.json();
        if (data.success) {
            allProducts = allProducts.filter(p => p.id !== productId);
            if (document.getElementById('ptabAll'))      document.getElementById('ptabAll').textContent      = allProducts.length;
            if (document.getElementById('ptabActive'))   document.getElementById('ptabActive').textContent   = allProducts.filter(p=>p.is_active==1).length;
            if (document.getElementById('ptabInactive')) document.getElementById('ptabInactive').textContent = allProducts.filter(p=>p.is_active==0).length;
            renderProducts(allProducts);
        } else { alert('Delete failed: ' + (data.error || 'Unknown error')); }
    } catch(err) { alert('Connection error.'); }
}

async function openAddProductModal() {
    newProductId = null; selectedImages = [];
    document.getElementById('pName').value = ''; document.getElementById('pDescription').value = '';
    document.getElementById('pPrice').value = ''; document.getElementById('pStock').value = '0';
    document.getElementById('imagePreviewGrid').innerHTML = '';
    document.getElementById('addProductStep1').style.display = 'block';
    document.getElementById('addProductStep2').style.display = 'none';
    document.getElementById('step1Buttons').style.display    = 'flex';
    document.getElementById('step2Buttons').style.display    = 'none';
    document.getElementById('doneBtn').style.display         = 'none';
    hideModalMsg('addProductMsg');
    await loadCategoriesDropdown();
    await loadArtisansDropdown();
    document.getElementById('addProductModal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeAddProductModal(e) {
    if (e && e.target !== document.getElementById('addProductModal')) return;
    document.getElementById('addProductModal').classList.remove('open');
    document.body.style.overflow = '';
    if (newProductId) loadProducts();
}

async function loadCategoriesDropdown() {
    try {
        const res  = await fetch(BACKEND + "?route=admin/categories", { credentials:"include" });
        const data = await res.json();
        const sel  = document.getElementById('pCategory');
        sel.innerHTML = '<option value="">Select Category</option>';
        if (data.categories) data.categories.forEach(c => sel.innerHTML += `<option value="${c.id}">${escHtml(c.name)}</option>`);
    } catch(err) {}
}

async function loadArtisansDropdown() {
    try {
        const res  = await fetch(BACKEND + "?route=admin/artisans-list", { credentials:"include" });
        const data = await res.json();
        const sel  = document.getElementById('pArtisan');
        sel.innerHTML = '<option value="">None / Admin Product</option>';
        if (data.artisans) data.artisans.forEach(a => sel.innerHTML += `<option value="${a.id}">${escHtml(a.name)}</option>`);
    } catch(err) {}
}

async function saveProduct() {
    const name = document.getElementById('pName').value.trim(), description = document.getElementById('pDescription').value.trim();
    const price = document.getElementById('pPrice').value, stock = document.getElementById('pStock').value;
    const category_id = document.getElementById('pCategory').value, artisan_id = document.getElementById('pArtisan').value;
    if (!name)                { showModalMsg('addProductMsg','Product name is required.','error'); return; }
    if (!price || price <= 0) { showModalMsg('addProductMsg','Enter a valid price.','error'); return; }
    if (!category_id)         { showModalMsg('addProductMsg','Please select a category.','error'); return; }
    const btn = document.getElementById('saveProductBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    try {
        const res  = await fetch(BACKEND + "?route=admin/product/add", { method:"POST", headers:csrfHeaders(), credentials:"include", body:JSON.stringify({name, description, price:parseFloat(price), stock:parseInt(stock), category_id:parseInt(category_id), artisan_id:artisan_id?parseInt(artisan_id):null}) });
        const data = await res.json();
        if (data.success) {
            newProductId = data.product_id;
            document.getElementById('addProductStep1').style.display = 'none';
            document.getElementById('addProductStep2').style.display = 'block';
            document.getElementById('step1Buttons').style.display    = 'none';
            document.getElementById('step2Buttons').style.display    = 'flex';
        } else { showModalMsg('addProductMsg', data.error || 'Failed.', 'error'); }
    } catch(err) { showModalMsg('addProductMsg', 'Connection error.', 'error'); }
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Save & Add Images';
}

function handleImageSelect(event) { addImagesToPreview(Array.from(event.target.files)); event.target.value = ''; }
function handleImageDrop(event) {
    event.preventDefault();
    document.getElementById('imageDropArea').classList.remove('dragover');
    addImagesToPreview(Array.from(event.dataTransfer.files).filter(f=>f.type.startsWith('image/')));
}

function addImagesToPreview(files) {
    files.forEach(file => {
        if (selectedImages.length >= 5) return;
        if (file.size > 2*1024*1024) { alert(`${file.name} too large (max 2MB).`); return; }
        const reader = new FileReader();
        reader.onload = (e) => {
            selectedImages.push(file);
            const idx = selectedImages.length - 1, grid = document.getElementById('imagePreviewGrid');
            const div = document.createElement('div'); div.className='image-preview-item'; div.id='preview-'+idx;
            div.innerHTML = `<img src="${e.target.result}"><button class="remove-preview" onclick="removePreview(${idx})"><i class="fas fa-times"></i></button>`;
            grid.appendChild(div);
        };
        reader.readAsDataURL(file);
    });
}

function removePreview(index) { selectedImages[index] = null; const el = document.getElementById('preview-'+index); if (el) el.remove(); }

async function uploadImages() {
    if (!newProductId) { alert('No product created yet.'); return; }
    const validImages = selectedImages.filter(f=>f!==null);
    if (validImages.length === 0) { showModalMsg('uploadMsg','No images selected.','info'); document.getElementById('doneBtn').style.display='flex'; return; }
    const btn = document.getElementById('uploadImagesBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
    const formData = new FormData();
    formData.append('product_id', newProductId);
    validImages.forEach(file => formData.append('images[]', file));
    try {
        const res  = await fetch(BACKEND + "?route=admin/product/images", { method:"POST", headers:{"X-CSRF-Token":window.csrfToken}, credentials:"include", body:formData });
        const data = await res.json();
        if (data.success) { showModalMsg('uploadMsg',`✅ ${data.uploaded} image(s) uploaded!`,'success'); document.getElementById('uploadImagesBtn').style.display='none'; document.getElementById('doneBtn').style.display='flex'; }
        else { showModalMsg('uploadMsg', data.error || 'Upload failed.', 'error'); }
    } catch(err) { showModalMsg('uploadMsg','Connection error.','error'); }
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-upload"></i> Upload Images';
}

function finishAddProduct() { closeAddProductModal(); }

function showModalMsg(id, text, type) { const el=document.getElementById(id); if(!el) return; el.textContent=text; el.className='modal-msg '+type; el.style.display='block'; }
function hideModalMsg(id) { const el=document.getElementById(id); if(el) el.style.display='none'; }

// ══════════════════════════════════════
// LOGOUT
// ══════════════════════════════════════
async function logoutAdmin() {
    await fetch(BACKEND + "?route=logout", { method:"POST", headers:csrfHeaders(), credentials:"include" });
    window.location.href = "/tryartevo/login.html";
}

// ══════════════════════════════════════
// CONTACT MESSAGES
// ══════════════════════════════════════
let allContacts = [], currentFilter = 'all';

async function loadContacts() {
    const list = document.getElementById('contactList');
    if (!list) return;
    list.innerHTML = `<div style="text-align:center;padding:40px;color:#aaa;"><i class="fas fa-spinner fa-spin" style="font-size:24px;display:block;margin-bottom:10px;"></i>Loading...</div>`;
    try {
        const res  = await fetch(BACKEND + "?route=admin/contacts", { credentials:"include" });
        const data = await res.json();
        if (!data.success) { list.innerHTML=`<div style="text-align:center;padding:40px;color:#e53935;">Failed to load.</div>`; return; }
        allContacts = data.messages;
        renderContacts(allContacts);
    } catch(err) { list.innerHTML=`<div style="text-align:center;padding:40px;color:#e53935;">Connection error.</div>`; }
}

function renderContacts(messages) {
    const list = document.getElementById('contactList');
    if (!list) return;
    if (!messages || messages.length === 0) {
        list.innerHTML = `<div style="text-align:center;padding:48px 20px;color:#aaa;"><i class="fas fa-envelope-open" style="font-size:40px;opacity:.4;display:block;margin-bottom:12px;"></i><p style="font-size:14px;">No messages yet</p></div>`;
        return;
    }
    list.innerHTML = messages.map(m=>`
        <div class="msg-row ${m.status}" id="msgRow-${m.id}" onclick="openMessage(${m.id})">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                <div style="flex:1;min-width:0;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="msg-name">${escHtml(m.name)}</span>
                        <span class="msg-status-badge ${m.status}">${m.status.toUpperCase()}</span>
                    </div>
                    <div class="msg-subject">${escHtml(m.subject)}</div>
                    <div class="msg-preview">${escHtml(m.message)}</div>
                    ${m.admin_reply?`<div class="msg-reply-text"><strong>Your reply:</strong> ${escHtml(m.admin_reply)}</div>`:''}
                </div>
                <div class="msg-meta" style="text-align:right;flex-shrink:0;"><div>${escHtml(m.email)}</div><div>${formatDate(m.created_at)}</div></div>
            </div>
            <div class="reply-box" id="replyBox-${m.id}" onclick="event.stopPropagation()">
                <textarea id="replyText-${m.id}" placeholder="Type your reply to ${escHtml(m.name)}..."></textarea><br>
                <button class="reply-send-btn" onclick="sendReply(${m.id})"><i class="fas fa-paper-plane"></i> Send Reply</button>
                <button onclick="closeReply(${m.id})" style="margin-left:10px;background:none;border:1.5px solid #ccc;padding:8px 18px;border-radius:20px;font-size:13px;cursor:pointer;">Cancel</button>
            </div>
        </div>`).join('');
}

function filterContacts(status, btn) {
    currentFilter = status;
    document.querySelectorAll('.contact-filter-btn').forEach(b=>{ b.style.background='#fff'; b.style.color='#555'; b.style.borderColor='#e0d6cc'; });
    btn.style.background='#8d6e63'; btn.style.color='#fff'; btn.style.borderColor='#8d6e63';
    renderContacts(status==='all'?allContacts:allContacts.filter(m=>m.status===status));
}

async function openMessage(id) {
    const row=document.getElementById('msgRow-'+id), box=document.getElementById('replyBox-'+id);
    if (!row||!box) return;
    if (box.style.display==='block'){box.style.display='none';return;}
    box.style.display='block';
    const ta=document.getElementById('replyText-'+id); if(ta) ta.focus();
    const msg=allContacts.find(m=>m.id===id);
    if (msg && msg.status==='new') {
        try {
            await fetch(BACKEND+"?route=admin/contact/read",{method:"POST",headers:csrfHeaders(),credentials:"include",body:JSON.stringify({id})});
            msg.status='read'; row.classList.remove('new'); row.classList.add('read');
            const badge=row.querySelector('.msg-status-badge');
            if(badge){badge.textContent='READ';badge.className='msg-status-badge read';}
            loadStats();
        } catch(e){}
    }
}

function closeReply(id){const box=document.getElementById('replyBox-'+id);if(box)box.style.display='none';}

async function sendReply(id) {
    const replyText=document.getElementById('replyText-'+id).value.trim();
    const btn=document.querySelector(`#replyBox-${id} .reply-send-btn`);
    if(!replyText){alert('Please type a reply.');return;}
    btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Sending...';
    try {
        const res=await fetch(BACKEND+"?route=admin/contact/reply",{method:"POST",headers:csrfHeaders(),credentials:"include",body:JSON.stringify({id,reply:replyText})});
        const data=await res.json();
        if(data.success){
            const msg=allContacts.find(m=>m.id===id);
            if(msg){msg.status='replied';msg.admin_reply=replyText;}
            const row=document.getElementById('msgRow-'+id);
            if(row){
                row.classList.remove('new','read');row.classList.add('replied');
                const badge=row.querySelector('.msg-status-badge');
                if(badge){badge.textContent='REPLIED';badge.className='msg-status-badge replied';}
                const preview=row.querySelector('.msg-preview'), existing=row.querySelector('.msg-reply-text');
                if(preview&&!existing) preview.insertAdjacentHTML('afterend',`<div class="msg-reply-text"><strong>Your reply:</strong> ${escHtml(replyText)}</div>`);
            }
            closeReply(id); alert('✅ Reply sent!');
        } else { alert('Error: '+(data.error||'Failed')); }
    } catch(err){alert('Connection error.');}
    btn.disabled=false; btn.innerHTML='<i class="fas fa-paper-plane"></i> Send Reply';
}

// ══════════════════════════════════════
// HELPERS
// ══════════════════════════════════════
function escHtml(str) {
    if(!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(dateStr) {
    if(!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})
         + ' ' + d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
}

// ── Load ───────────────────────────────────────────────────
async function loadReviews() {
    const tbody = document.getElementById('reviewTableBody');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:#aaa;">
        <i class="fas fa-spinner fa-spin" style="font-size:24px;display:block;margin-bottom:10px;"></i>
        Loading reviews...
    </td></tr>`;

    try {
        const res  = await fetch(BACKEND + "?route=admin/reviews", { credentials: "include" });
        const data = await res.json();

        if (!data.success) { showReviewsError("Failed to load reviews."); return; }

        allReviews = data.reviews || [];
        const c    = data.counts  || {};

        // Update tab counts
        document.getElementById('rtabAll').textContent     = `All (${c.all     || allReviews.length})`;
        document.getElementById('rtabFlagged').textContent = `🚩 Flagged (${c.flagged || 0})`;
        document.getElementById('rtabReplied').textContent = `✅ Replied (${c.replied || 0})`;
        document.getElementById('rtabPending').textContent = `⏳ No Reply (${allReviews.length - (c.replied || 0)})`;

        filterReviewsByTab(activeReviewTab);
    } catch(e) {
        showReviewsError("Connection error. Please try again.");
    }
}

function showReviewsError(msg) {
    const tbody = document.getElementById('reviewTableBody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:#e57373;">
        <i class="fas fa-exclamation-circle" style="font-size:28px;display:block;margin-bottom:10px;"></i>
        ${escHtml(msg)}</td></tr>`;
}

// ── Filter by tab ───────────────────────────────────────────
function filterReviewsByTab(tab, btn) {
    activeReviewTab = tab;
    document.querySelectorAll('#reviewTabs .filter-tab').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    switch (tab) {
        case 'flagged': filteredReviews = allReviews.filter(r => r.is_flagged == 1);            break;
        case 'replied': filteredReviews = allReviews.filter(r => r.admin_reply);                break;
        case 'pending': filteredReviews = allReviews.filter(r => !r.admin_reply);               break;
        default:        filteredReviews = [...allReviews];
    }

    applyReviewSearch();
}

// ── Search ──────────────────────────────────────────────────
let reviewSearchTimer;
function filterReviewSearch() {
    clearTimeout(reviewSearchTimer);
    reviewSearchTimer = setTimeout(applyReviewSearch, 280);
}

function applyReviewSearch() {
    const q = (document.getElementById('reviewSearch')?.value || '').trim().toLowerCase();
    const list = q
        ? filteredReviews.filter(r =>
            (r.product_name   || '').toLowerCase().includes(q) ||
            (r.customer_name  || '').toLowerCase().includes(q) ||
            (r.customer_email || '').toLowerCase().includes(q) ||
            (r.comment        || '').toLowerCase().includes(q))
        : filteredReviews;

    renderReviews(list);
}

// ── Render Table ────────────────────────────────────────────
function renderReviews(list) {
    const tbody = document.getElementById('reviewTableBody');
    if (!tbody) return;

    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:#aaa;">
            <i class="fas fa-star" style="font-size:36px;display:block;margin-bottom:12px;color:#ddd;opacity:.5;"></i>
            No reviews found</td></tr>`;
        return;
    }

    tbody.innerHTML = list.map(r => {
        // Star rating
        const stars = Array.from({length:5}, (_,i) =>
            `<i class="fas fa-star" style="color:${i < r.rating ? '#ff9800' : '#e0d6c6'};font-size:12px;"></i>`
        ).join('');

        // Flag indicator
        const flagBadge = r.is_flagged == 1
            ? `<span style="background:#fff3e0;color:#e65100;font-size:10px;font-weight:700;
                    padding:2px 8px;border-radius:10px;margin-left:6px;">🚩 FLAGGED</span>`
            : '';

        // Reply indicator
        const replyBadge = r.admin_reply
            ? `<span style="background:#e8f5e9;color:#2e7d32;font-size:10px;font-weight:700;
                    padding:2px 8px;border-radius:10px;display:block;margin-top:4px;">✅ Replied</span>`
            : '';

        const date = r.created_at
            ? new Date(r.created_at).toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})
            : '—';

        // Comment (truncated) + reply preview
        const commentText = r.comment
            ? escHtml(r.comment.substring(0, 120)) + (r.comment.length > 120 ? '…' : '')
            : '<span style="color:#bbb;font-style:italic;">No comment</span>';

        const replyPreview = r.admin_reply
            ? `<div style="margin-top:6px;padding:6px 10px;background:#f0fff4;border-left:3px solid #4caf50;
                    border-radius:0 6px 6px 0;font-size:12px;color:#2e7d32;font-style:italic;">
                   <strong>Reply:</strong> ${escHtml(r.admin_reply.substring(0,80))}${r.admin_reply.length>80?'…':''}
               </div>`
            : '';

        return `<tr id="review-row-${r.id}" style="${r.is_flagged==1?'background:#fffbf5;':''}">
            <td>
                <div style="font-weight:600;font-size:14px;color:#3e2723;">${escHtml(r.customer_name || 'Unknown')}</div>
                <div style="font-size:12px;color:#aaa;">${escHtml(r.customer_email || '')}</div>
            </td>
            <td style="font-size:13px;font-weight:500;color:#555;max-width:160px;">
                ${escHtml(r.product_name || '—')}
            </td>
            <td>
                <div>${stars}</div>
                <div style="font-size:12px;color:#888;margin-top:2px;">${r.rating}/5</div>
            </td>
            <td style="max-width:240px;">
                <div style="font-size:13px;color:#444;line-height:1.5;">
                    ${commentText}${flagBadge}
                </div>
                ${replyPreview}
                ${replyBadge}
                <!-- Inline reply box -->
                <div id="reviewReplyBox-${r.id}" style="display:none;margin-top:10px;">
                    <textarea id="reviewReplyText-${r.id}"
                        style="width:100%;min-height:70px;padding:8px 12px;border:1.5px solid #e0d6cc;
                               border-radius:8px;font-family:inherit;font-size:13px;resize:vertical;outline:none;"
                        placeholder="Write your reply…"></textarea>
                    <div style="display:flex;gap:8px;margin-top:6px;">
                        <button onclick="submitReviewReply(${r.id})"
                            style="background:#8d6e63;color:#fff;border:none;padding:7px 16px;
                                   border-radius:20px;font-size:12px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-paper-plane"></i> Send
                        </button>
                        <button onclick="toggleReviewReply(${r.id})"
                            style="background:none;border:1.5px solid #ccc;padding:7px 14px;
                                   border-radius:20px;font-size:12px;cursor:pointer;">
                            Cancel
                        </button>
                    </div>
                </div>
            </td>
            <td style="font-size:12px;color:#888;white-space:nowrap;">${date}</td>
            <td>
                <div style="display:flex;flex-direction:column;gap:6px;">
                    <!-- Reply button -->
                    <button onclick="toggleReviewReply(${r.id})"
                        style="background:#e3f2fd;color:#1565c0;border:none;padding:6px 12px;
                               border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;
                               transition:background 0.2s;text-align:left;">
                        <i class="fas fa-reply"></i> Reply
                    </button>
                    <!-- Flag / Unflag button -->
                    <button onclick="toggleReviewFlag(${r.id}, ${r.is_flagged==1?0:1})"
                        id="flagBtn-${r.id}"
                        style="background:${r.is_flagged==1?'#fff3e0':'#fff8f0'};
                               color:${r.is_flagged==1?'#e65100':'#8d6e63'};
                               border:none;padding:6px 12px;border-radius:6px;
                               font-size:12px;font-weight:600;cursor:pointer;
                               transition:background 0.2s;text-align:left;">
                        ${r.is_flagged==1 ? '✅ Unflag' : '🚩 Flag'}
                    </button>
                    <!-- Delete button -->
                    <button onclick="deleteReview(${r.id})"
                        style="background:#ffebee;color:#c62828;border:none;padding:6px 12px;
                               border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;
                               transition:background 0.2s;text-align:left;">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

// ── Toggle Reply Box ────────────────────────────────────────
function toggleReviewReply(reviewId) {
    const box = document.getElementById(`reviewReplyBox-${reviewId}`);
    if (!box) return;
    const isOpen = box.style.display === 'block';
    box.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) {
        const ta = document.getElementById(`reviewReplyText-${reviewId}`);
        if (ta) ta.focus();
    }
}

// ── Submit Reply ────────────────────────────────────────────
async function submitReviewReply(reviewId) {
    const ta    = document.getElementById(`reviewReplyText-${reviewId}`);
    const reply = ta ? ta.value.trim() : '';
    if (!reply) { alert('Please write a reply first.'); return; }

    const sendBtn = document.querySelector(`#reviewReplyBox-${reviewId} button`);
    if (sendBtn) { sendBtn.disabled = true; sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending…'; }

    try {
        const res  = await fetch(BACKEND + "?route=admin/review/reply", {
            method:"POST", headers:csrfHeaders(), credentials:"include",
            body: JSON.stringify({ review_id: reviewId, reply })
        });
        const data = await res.json();

        if (data.success) {
            // Update local data
            const r = allReviews.find(x => x.id === reviewId);
            if (r) r.admin_reply = reply;

            // Close box
            const box = document.getElementById(`reviewReplyBox-${reviewId}`);
            if (box) box.style.display = 'none';

            // Show success + update tab counts
            loadReviews();
        } else {
            alert(data.error || 'Reply failed.');
            if (sendBtn) { sendBtn.disabled=false; sendBtn.innerHTML='<i class="fas fa-paper-plane"></i> Send'; }
        }
    } catch(e) {
        alert('Connection error.');
        if (sendBtn) { sendBtn.disabled=false; sendBtn.innerHTML='<i class="fas fa-paper-plane"></i> Send'; }
    }
}

// ── Flag / Unflag ───────────────────────────────────────────
async function toggleReviewFlag(reviewId, flag) {
    try {
        const res  = await fetch(BACKEND + "?route=admin/review/flag", {
            method:"POST", headers:csrfHeaders(), credentials:"include",
            body: JSON.stringify({ review_id: reviewId, flag })
        });
        const data = await res.json();

        if (data.success) {
            const r = allReviews.find(x => x.id === reviewId);
            if (r) r.is_flagged = flag;

            // Update row background
            const row = document.getElementById(`review-row-${reviewId}`);
            if (row) row.style.background = flag ? '#fffbf5' : '';

            // Update flag button
            const btn = document.getElementById(`flagBtn-${reviewId}`);
            if (btn) {
                btn.textContent = flag ? '✅ Unflag' : '🚩 Flag';
                btn.style.background = flag ? '#fff3e0' : '#fff8f0';
                btn.style.color      = flag ? '#e65100' : '#8d6e63';
                btn.setAttribute('onclick', `toggleReviewFlag(${reviewId}, ${flag?0:1})`);
            }

            // Update tab counts
            const flagged = allReviews.filter(r => r.is_flagged == 1).length;
            const rtabFlagged = document.getElementById('rtabFlagged');
            if (rtabFlagged) rtabFlagged.textContent = `🚩 Flagged (${flagged})`;
        } else {
            alert(data.error || 'Action failed.');
        }
    } catch(e) {
        alert('Connection error.');
    }
}

// ── Delete Review ───────────────────────────────────────────
async function deleteReview(reviewId) {
    if (!confirm('Permanently delete this review? This cannot be undone.')) return;

    try {
        const res  = await fetch(BACKEND + "?route=admin/review/delete", {
            method:"POST", headers:csrfHeaders(), credentials:"include",
            body: JSON.stringify({ review_id: reviewId })
        });
        const data = await res.json();

        if (data.success) {
            // Remove from local array
            allReviews = allReviews.filter(r => r.id !== reviewId);

            // Remove row from DOM instantly
            const row = document.getElementById(`review-row-${reviewId}`);
            if (row) row.remove();

            // Update tab counts
            const c = {
                all:     allReviews.length,
                flagged: allReviews.filter(r => r.is_flagged == 1).length,
                replied: allReviews.filter(r => r.admin_reply).length,
            };
            document.getElementById('rtabAll').textContent     = `All (${c.all})`;
            document.getElementById('rtabFlagged').textContent = `🚩 Flagged (${c.flagged})`;
            document.getElementById('rtabReplied').textContent = `✅ Replied (${c.replied})`;
            document.getElementById('rtabPending').textContent = `⏳ No Reply (${c.all - c.replied})`;
        } else {
            alert(data.error || 'Delete failed.');
        }
    } catch(e) {
        alert('Connection error.');
    }
}