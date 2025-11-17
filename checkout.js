/* checkout.js - checkout logic: show summary, geolocation, create order, notifications */

document.addEventListener('DOMContentLoaded', ()=>{
  const cart = JSON.parse(localStorage.getItem('cart')||'[]');
  const cur = JSON.parse(localStorage.getItem('currentUser')||'null');
  const orderSummary = document.getElementById('orderSummary');
  const fullname = document.getElementById('fullname');
  const phone = document.getElementById('phone');
  const address = document.getElementById('address');
  const locateBtn = document.getElementById('locateBtn');
  const mapWrap = document.getElementById('mapWrap');
  const placeOrder = document.getElementById('placeOrder');
  const qrBox = document.getElementById('qrBox');

  // Kiểm tra đăng nhập
  if (!cur) {
    alert('Vui lòng đăng nhập để thanh toán!');
    window.location.href = 'login.html';
    return;
  }

  if(cart.length===0){ 
    orderSummary.innerHTML = '<div class="card" style="text-align:center;padding:40px"><p>Giỏ hàng trống.</p><a href="index.html" class="btn primary">Quay lại mua sắm</a></div>'; 
    return; 
  }

  // Render order summary with real-time updates
  function renderOrderSummary() {
    let total=0;
    let html = `
      <div class="order-summary-items">
        ${cart.map(item => {
          const itemTotal = item.price * item.qty;
          total += itemTotal;
          return `
            <div class="order-item">
              <div class="order-item-image">
                <img src="images/sanpham/${item.image}" alt="${item.name}" onerror="this.src='images/default-product.png'">
              </div>
              <div class="order-item-details">
                <div class="order-item-name">${item.name}</div>
                <div class="order-item-price">${item.price.toLocaleString('vi-VN')}đ x ${item.qty}</div>
              </div>
              <div class="order-item-total">${itemTotal.toLocaleString('vi-VN')}đ</div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="order-total">
        <div>Tổng cộng:</div>
        <div class="total-amount">${total.toLocaleString('vi-VN')}đ</div>
      </div>
    `;
    orderSummary.innerHTML = html;
    return total;
  }

  let total = renderOrderSummary();

  if(cur){ 
    fullname.value = cur.name || ''; 
    phone.value = cur.phone || ''; 
  }

  // Set up real-time cart updates
  window.addEventListener('storage', (e) => {
    if (e.key === 'cart') {
      const updatedCart = JSON.parse(e.newValue || '[]');
      cart.splice(0, cart.length, ...updatedCart);
      total = renderOrderSummary();
    }
  });

  locateBtn.onclick = ()=>{
    if(!navigator.geolocation) return alert('Trình duyệt không hỗ trợ định vị');
    locateBtn.textContent = 'Đang lấy vị trí...';
    navigator.geolocation.getCurrentPosition(pos=>{
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      mapWrap.classList.remove('hidden');
      mapWrap.innerHTML = `<iframe width="100%" height="300" frameborder="0" src="https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed"></iframe>`;
      locateBtn.textContent = 'Xác nhận vị trí hiện tại';
      address.value = `Vị trí hiện tại: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    }, err=>{
      locateBtn.textContent = 'Xác nhận vị trí hiện tại';
      alert('Không lấy được vị trí: ' + err.message);
    }, {enableHighAccuracy:true, timeout: 10000, maximumAge: 300000});
  };

  document.querySelectorAll('input[name="pay"]').forEach(r=>{
    r.onchange = e => { 
      qrBox.classList.toggle('hidden', e.target.value!=='qr');
    };
  });

  placeOrder.onclick = async ()=>{
    if(!fullname.value || !phone.value || !address.value) return alert('Vui lòng điền thông tin giao hàng đầy đủ');

    try {
      // Save order to Firebase
      if (window.firebaseDatabase) {
        const { ref, push, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/12.5.0/firebase-database.js");
        
        const order = {
          id: 'ORD'+Date.now(),
          userId: cur.uid,
          userEmail: cur.email,
          userName: fullname.value,
          phone: phone.value,
          address: address.value,
          items: cart,
          total: total,
          method: document.querySelector('input[name="pay"]:checked').value,
          status: 'pending',
          timestamp: serverTimestamp(),
          // Thêm các trường mới
          approvedAt: null,
          deliveredAt: null,
          returnRequest: null
        };
        
        // Save to Firebase
        const ordersRef = ref(window.firebaseDatabase, 'orders');
        const newOrderRef = await push(ordersRef, order);
        
        // Clear cart
        localStorage.removeItem('cart');
        
        // Notify admin through Firebase
        const notification = {
          type: 'new_order',
          orderId: order.id,
          orderTotal: total,
          timestamp: serverTimestamp(),
          read: false
        };
        
        const notificationsRef = ref(window.firebaseDatabase, 'admin_notifications');
        await push(notificationsRef, notification);
        
        alert('Đặt hàng thành công. Trạng thái: Chờ xác nhận.');
        window.location.href = 'account.html#orders';
      } else {
        // Fallback to localStorage if Firebase is not available
        const orders = JSON.parse(localStorage.getItem('orders')||'[]');
        const order = {
          id: 'ORD'+Date.now(),
          userEmail: cur.email,
          name: fullname.value,
          phone: phone.value,
          address: address.value,
          items: cart,
          total: total,
          method: document.querySelector('input[name="pay"]:checked').value,
          status: 'Chờ xác nhận',
          createdAt: new Date().toISOString(),
          // Thêm các trường mới
          approvedAt: null,
          deliveredAt: null,
          returnRequest: null
        };
        orders.push(order);
        localStorage.setItem('orders', JSON.stringify(orders));

        // notify admin
        const notes = JSON.parse(localStorage.getItem('notifications')||'{}');
        const adminEmail = 'hoangne1404@gmail.com';
        notes[adminEmail] = notes[adminEmail]||[];
        notes[adminEmail].push(`Đơn ${order.id} vừa tạo: ${order.total.toLocaleString('vi-VN')}đ`);
        localStorage.setItem('notifications', JSON.stringify(notes));

        localStorage.removeItem('cart');
        alert('Đặt hàng thành công. Trạng thái: Chờ xác nhận.');
        location.href = 'account.html#orders';
      }
    } catch (error) {
      console.error('Error placing order:', error);
      alert('Có lỗi xảy ra khi đặt hàng. Vui lòng thử lại.');
    }
  };
});