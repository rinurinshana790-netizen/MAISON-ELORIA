
import './PaymentFailedPage.css';

function PaymentFailedPage() {
  const orderId = window.location.pathname.split('/').pop();

  const handleRetry = () => {
    window.location.href = `/checkout?retry=${orderId}`;
  };

  return (
    <main className="payment-result-page">
      <div className="payment-result-card">
        <div className="payment-failed-icon">✕</div>

        <h1>Payment Failed</h1>

        <p>
          Your payment was not completed.
          Don't worry! You can try again.
        </p>

        <p>
          Order ID: <strong>#{orderId}</strong>
        </p>

        <div className="payment-result-actions">
  <button
    type="button"
    className="payment-primary-button"
    onClick={handleRetry}
  >
    TRY AGAIN
  </button>

  <a className="payment-secondary-button" href="/my-orders">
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

export default PaymentFailedPage;
