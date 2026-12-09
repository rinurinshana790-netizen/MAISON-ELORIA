
import { useEffect } from 'react';
import './PaymentSuccessPage.css';

function PaymentSuccessPage() {
  const orderId = window.location.pathname.split('/').pop();
  const params = new URLSearchParams(window.location.search);
  const isCOD = params.get('method') === 'cod';

  useEffect(() => {
    document.title = isCOD
      ? 'Order Placed Successfully | Eloria'
      : 'Payment Successful | Eloria';
  }, [isCOD]);

  return (
    <main className="payment-result-page">
      <div className="payment-result-card">
        <div className="payment-result-icon">✓</div>

        <h1>
          {isCOD
            ? 'Order Placed Successfully!'
            : 'Payment Successful!'}
        </h1>

        <p>
          {isCOD
            ? 'Thank you for shopping with Eloria. Your order has been placed successfully. You can pay when your order is delivered.'
            : 'Thank you for shopping with Eloria. Your payment has been completed successfully.'}
        </p>

        <p>
          Order ID: <strong>#{orderId}</strong>
        </p>

        <div className="payment-result-actions">
          <a className="payment-primary-button" href="/my-orders">
            VIEW MY ORDERS
          </a>

          <a className="payment-secondary-button" href="/">
            CONTINUE SHOPPING
          </a>
        </div>
      </div>
    </main>
  );
}

export default PaymentSuccessPage;
