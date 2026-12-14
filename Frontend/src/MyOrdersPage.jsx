
import { useEffect, useState } from 'react'
import './MyOrdersPage.css'

const API = import.meta.env.VITE_API_URL || '/api'

const statusOptions = [
  'All Orders',
  'Pending',
  'Confirmed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
]

function MyOrdersPage() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchOrder, setSearchOrder] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('All Orders')
    

useEffect(() => {
  const fetchOrders = async () => {
    try {
      let nextUrl = `${API}/orders/`;
      let allOrders = [];

      const tabToken = sessionStorage.getItem('eloria_tab_token');

      while (nextUrl) {
        const requestUrl = new URL(nextUrl, window.location.origin);

        const response = await fetch(
          requestUrl.pathname + requestUrl.search,
          {
            credentials: 'include',
            headers: tabToken
              ? { Authorization: `Bearer ${tabToken}` }
              : {},
          }
        );

        if (!response.ok) {
          throw new Error(`Unable to load orders (${response.status}).`);
        }

        const data = await response.json();

        if (Array.isArray(data)) {
          allOrders = data;
          nextUrl = null;
        } else {
          allOrders = allOrders.concat(data.results || []);

          if (data.next) {
            const nextPage = new URL(data.next, response.url);
            nextUrl = nextPage.pathname + nextPage.search;
          } else {
            nextUrl = null;
          }
        }
      }

      setOrders(allOrders);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  fetchOrders();
}, []);

   


  const filteredOrders = orders.filter((order) => {
    const matchesSearch = String(order.id).includes(searchOrder.trim())

    const orderStatus = String(order.status || 'Pending')
      .replaceAll('_', ' ')
      .toLowerCase()

    const matchesStatus =
      selectedStatus === 'All Orders' ||
      orderStatus === selectedStatus.toLowerCase()

    return matchesSearch && matchesStatus
  })

  const formatDate = (date) =>
    new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })

  const formatStatus = (status) =>
    String(status || 'Pending')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase())

  if (loading) {
    return (
      <main className="my-orders-page">
        <div className="orders-message">Preparing your order history...</div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="my-orders-page">
        <div className="orders-message">{error}</div>
      </main>
    )
  }

  return (
    <main className="my-orders-page">
      <section className="orders-hero">
        <p className="orders-eyebrow">MAISON ELORIA / CLIENT SERVICES</p>
        <span className="orders-hero-line"></span>
        <h1>My Orders</h1>
        <p className="orders-subtitle">
          A considered record of your Eloria purchases.
        </p>
        <div className="orders-count">
          <span>{String(orders.length).padStart(2, '0')}</span>
          <small>ORDERS PLACED</small>
        </div>
      </section>

      <section className="orders-content">
        <div className="orders-toolbar">
          <div>
            <p className="orders-section-label">YOUR PURCHASE HISTORY</p>
            <h2>Order archive</h2>
          </div>

          <div className="order-search">
            <input
              type="text"
              placeholder="Search order number..."
              value={searchOrder}
              onChange={(e) => setSearchOrder(e.target.value)}
            />

            <button
              type="button"
              className="clear-search"
              onClick={() => setSearchOrder('')}
              disabled={!searchOrder}
            >
              Clear ×
            </button>
          </div>
        </div>

        {orders.length > 0 && (
          
<div className="orders-status-filters">
  <select
    className="orders-status-select"
    value={selectedStatus}
    onChange={(e) => setSelectedStatus(e.target.value)}
  >
    <option value="All Orders">
      All Orders ({orders.length})
    </option>

    {statusOptions.slice(1).map((status) => {
      const count = orders.filter((order) =>
        String(order.status || 'Pending')
          .replaceAll('_', ' ')
          .toLowerCase() === status.toLowerCase()
      ).length;

      return (
        <option key={status} value={status}>
          {status} ({count})
        </option>
      );
    })}
  </select>
</div>

        )}

        {orders.length === 0 ? (
          <div className="empty-orders">
            <span className="empty-orders-icon">✧</span>
            <p className="orders-section-label">YOUR JOURNEY BEGINS HERE</p>
            <h2>No orders yet</h2>
            <p>Your purchases will appear here once you place an order.</p>
            <a href="/collections">EXPLORE COLLECTIONS →</a>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="empty-orders">
            <span className="empty-orders-icon">⌕</span>
            <h2>No matching orders</h2>
            <p>Try changing the status filter or order number.</p>
            <button
              type="button"
              onClick={() => {
                setSearchOrder('')
                setSelectedStatus('All Orders')
              }}
            >
              CLEAR FILTERS
            </button>
          </div>
        ) : (
          <div className="orders-list">
            {filteredOrders.map((order) => (
              <article className="order-card" key={order.id}>
                <div className="order-card-top">
                  <div className="order-number-block">
                    <span className="order-label">ORDER REFERENCE</span>
                    <h3>#{order.id}</h3>
                  </div>

                  <div className="order-date-block">
                    <span className="order-label">DATE PLACED</span>
                    <p>{formatDate(order.created_at)}</p>
                  </div>

                  <div className="order-status-block">
                    <span className="order-label">CURRENT STATUS</span>
                    <p className={`order-status status-${String(order.status || 'pending').toLowerCase().replaceAll(' ', '-')}`}>
                      <span className="status-dot"></span>
                      {formatStatus(order.status)}
                    </p>
                  </div>
                </div>

                <div className="order-card-bottom">
                  <div className="order-total-block">
                    <span className="order-label">ORDER TOTAL</span>
                    <strong>₹{Number(order.total_amount).toFixed(2)}</strong>
                  </div>

                  <div className="order-payment-block">
                    <span className="order-label">PAYMENT METHOD</span>
                    <p>{order.payment_method || 'Not specified'}</p>
                  </div>

                  <div className="order-payment-block">
                    <span className="order-label">PAYMENT STATUS</span>
                    <p>{formatStatus(order.payment_status || 'Pending')}</p>
                  </div>
                </div>

                <div className="order-view-details">
                  <a
                    href={`/order-details/${order.id}`}
                    className="order-details-link"
                  >
                    VIEW ORDER DETAILS <span>→</span>
                  </a>

                  <button
  type="button"
  className="download-invoice"
  onClick={async () => {
    try {
      const tabToken = sessionStorage.getItem('eloria_tab_token');

      const response = await fetch(
        `${API}/orders/${order.id}/invoice/`,
        {
          credentials: 'include',
          headers: tabToken
            ? { Authorization: `Bearer ${tabToken}` }
            : {},
        }
      );

      if (!response.ok) {
        throw new Error('Unable to download invoice.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `Eloria-Invoice-${order.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

    } catch (err) {
      alert(err.message);
    }
  }}
>
  DOWNLOAD INVOICE ↓
</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="orders-footer-note">
        <span>✧</span>
        <p>MAISON ELORIA — EVERY ORDER TELLS A STORY</p>
      </footer>
    </main>
  )
}

export default MyOrdersPage
