const $ = selector => document.querySelector(selector);

async function api(route, payload) {
  const response = await fetch('/api/' + route, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The payment service is temporarily unavailable.');
  return result;
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => window.Razorpay ? resolve() : reject(new Error('Razorpay checkout could not be loaded.'));
    script.onerror = () => reject(new Error('Could not load secure Razorpay checkout. Check your connection and retry.'));
    document.head.append(script);
  });
}

function showError(message) {
  const target = $('#member-error');
  if (target) { target.textContent = message; target.hidden = false; }
}

$('#member-orders')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-pay-order]');
  if (!button || button.disabled) return;
  button.disabled = true;
  const original = button.textContent;
  button.textContent = 'Opening secure checkout…';
  if ($('#member-error')) $('#member-error').hidden = true;

  try {
    await loadRazorpay();
    const orderId = button.dataset.payOrder;
    const payment = await api('payment/create', { orderId });
    const checkout = new window.Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'Vazhiyidam Thattukada',
      description: 'Restaurant order ' + payment.reference,
      order_id: payment.razorpayOrderId,
      prefill: { name: payment.name, contact: payment.phone },
      notes: { order_reference: payment.reference },
      theme: { color: '#064b32' },
      handler: async response => {
        button.textContent = 'Verifying payment…';
        try {
          const verified = await api('payment/verify', {
            orderId,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });
          if (!verified.verified) throw new Error('Razorpay has not confirmed this payment yet. Refresh your order history and retry.');
          window.dispatchEvent(new CustomEvent('vzh:payment-verified', { detail: { reference: verified.reference } }));
        } catch (error) {
          showError(error.message + ' If your bank shows a debit, do not pay again; contact the restaurant with your Razorpay payment ID.');
        } finally {
          button.disabled = false;
          button.textContent = original;
        }
      },
      modal: { ondismiss: () => { button.disabled = false; button.textContent = original; } }
    });
    checkout.on('payment.failed', response => {
      const description = response.error?.description || 'Payment was not completed.';
      showError(description + ' You can retry from My orders. If your bank shows a debit, contact the restaurant before paying again.');
      button.disabled = false;
      button.textContent = original;
    });
    checkout.open();
  } catch (error) {
    showError(error.message);
    button.disabled = false;
    button.textContent = original;
  }
});
