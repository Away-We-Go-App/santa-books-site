const code = /^\/invite\/([a-z0-9]{8})\/?$/i.exec(location.pathname)?.[1].toUpperCase();
if (code) {
  document.querySelector('#invite').hidden = false;
  const codeText = document.querySelector('#code');
  codeText.textContent = code;
  document.querySelector('#copy').addEventListener('click', async () => {
    const status = document.querySelector('#copy-status');
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = 'Gift code copied.';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(codeText);
      status.textContent = 'Your code is selected. Use Copy to save it.';
    }
  });

  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (appleMobile) {
    const open = document.querySelector('#open');
    open.href = 'santabooks://invite/' + code;
    open.hidden = false;
  } else if (!/Android|Mobile/i.test(navigator.userAgent)) {
    try {
      const { generate } = await import('/vendor/lean-qr-2.7.4.mjs');
      generate(new URL('/invite/' + code, location.origin).href).toCanvas(document.querySelector('#qr'));
      document.querySelector('#scan').hidden = false;
    } catch {
      // The code can still be entered on an iPhone when QR rendering is unavailable.
    }
  }
  const store = document.querySelector('#store');
  if (store.dataset.available === 'true') {
    document.querySelector('#install').textContent = 'After installing Santa Books, reopen this invitation or enter your gift code at checkout.';
    store.hidden = false;
  }
} else {
  document.querySelector('#heading').textContent = 'This invitation is incomplete';
  document.querySelector('#intro').textContent = 'Ask your friend to send their Santa Books link again, or enter their gift code at checkout.';
}
