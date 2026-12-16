// Draw a twisting ring of light on the hero canvas.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const { sin, cos, PI } = Math;
const stars = Array.from({ length: 420 }, () => [
  Math.random() * 1200, Math.random() * 1200, Math.random() * 2.4
]);

ctx.translate(600, 600);
ctx.rotate(-0.6);
ctx.globalCompositeOperation = 'lighter';

function draw(time) {
  ctx.clearRect(-900, -900, 1800, 1800);
  ctx.fillStyle = '#b393ff88';
  for (const [x, y, size] of stars) {
    if (Math.hypot(x - 600, y - 600) < 585) {
      ctx.fillRect(x - 600, y - 600, size, size);
    }
  }

  for (let i = 0; i < 128; i++) {
    const phase = i * 2 * PI / 128;
    ctx.beginPath();
    for (let j = 0; j <= 240; j++) {
      const angle = j * PI / 120;
      const twist = phase + 2 * angle + time;
      const radius = 362 + 118 * cos(twist) + 35 * sin(3 * angle - time);
      const x = radius * cos(angle);
      const y = radius * sin(angle) * 0.77 + 139 * sin(twist);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(86,24,255,0.043)';
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(138,74,255,0.52)';
    ctx.stroke();
  }
}

let frame;
let previous = -100;
function animate(now) {
  if (now - previous >= 40) {
    draw(now * 0.00032);
    previous = now;
  }
  frame = requestAnimationFrame(animate);
}

function updateMotion() {
  cancelAnimationFrame(frame);
  draw(0);
  if (!reducedMotion.matches && canvas.getBoundingClientRect().bottom > 0) {
    frame = requestAnimationFrame(animate);
  }
}
reducedMotion.addEventListener('change', updateMotion);
new IntersectionObserver(updateMotion).observe(canvas);
updateMotion();

const inquiry = document.querySelector('#inquiry');
const inquiryStatus = inquiry.querySelector('[role="status"]');
const fields = [...inquiry.querySelectorAll('[required]')];
const messages = {
  'project-client': 'Enter your name.',
  'project-email': 'Enter a valid email address, such as you@example.com.',
  'project-service': 'Choose a service.',
  'project-budget': 'Choose a range or select “Not decided yet”.',
  'project-description': 'Describe your project.'
};

function validateField(field) {
  const valid = field.value.trim() !== '' && field.validity.valid;
  const error = document.getElementById(field.getAttribute('aria-describedby'));
  error.textContent = valid ? '' : messages[field.id];
  field.setAttribute('aria-invalid', String(!valid));
  return valid;
}

inquiry.addEventListener('input', ({ target }) => {
  inquiryStatus.textContent = '';
  if (target.hasAttribute('aria-invalid')) validateField(target);
});

const submitButton = inquiry.querySelector('[type="submit"]');
const buttonLabel = submitButton.querySelector('span');
const idleLabel = buttonLabel.textContent;

const widget = document.getElementById('turnstile');
const verificationError = document.getElementById('verification-error');
let busy = false;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const api = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      api.remove();
      reject(new Error('Verification could not load. Check your connection and try again.'));
    };
    const timer = setTimeout(fail, 15000);
    api.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    api.async = true;
    api.onerror = fail;
    api.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve();
      else fail();
    };
    document.head.append(api);
  });
}

async function verifyInquiry() {
  await loadTurnstile();
  // Each attempt owns its widget and promise. Late callbacks cannot submit again.
  let widgetId;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Verification failed. Please try again.'));
      const timeout = () => reject(new Error('Verification timed out. Please try again.'));
      timer = setTimeout(timeout, 300000);
      try {
        widgetId = turnstile.render(widget, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          size: widget.clientWidth < 300 ? 'compact' : 'flexible',
          execution: 'execute',
          retry: 'never',
          'refresh-expired': 'never',
          'refresh-timeout': 'never',
          callback: token => typeof token === 'string' && token.trim() ? resolve(token) : fail(),
          'expired-callback': () => reject(new Error('Verification expired. Please try again.')),
          'timeout-callback': timeout,
          'error-callback': fail
        });
        if (widgetId == null) return fail();
        turnstile.execute(widgetId);
      } catch {
        fail();
      }
    });
  } finally {
    clearTimeout(timer);
    if (widgetId != null) turnstile.remove(widgetId);
  }
}

function setBusy(label) {
  busy = Boolean(label);
  submitButton.disabled = busy;
  buttonLabel.textContent = label || idleLabel;
  for (const field of fields) field.disabled = busy;
}

inquiry.addEventListener('submit', async event => {
  event.preventDefault();
  if (MAINTENANCE_MODE || busy) return;
  verificationError.textContent = '';
  inquiryStatus.textContent = '';
  const invalid = fields.filter(field => !validateField(field));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }

  setBusy('Verifying...');
  try {
    const token = await verifyInquiry();
    setBusy('Sending...');
    await sendInquiry(token);
  } catch (error) {
    verificationError.textContent = error.message;
  } finally {
    setBusy('');
  }
});

async function sendInquiry(turnstileToken) {
  const payload = {
    name: inquiry.querySelector('#project-client').value.trim(),
    email: inquiry.querySelector('#project-email').value.trim(),
    service: inquiry.querySelector('#project-service').value,
    budget: inquiry.querySelector('#project-budget').value,
    message: inquiry.querySelector('#project-description').value.trim(),
    turnstileToken
  };

  inquiryStatus.classList.remove('failed');
  inquiryStatus.textContent = 'Sending your inquiry…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(SUPABASE_PROJECT_URL + '/functions/v1/submit-inquiry', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: 'error'
    });
    if (response.status === 201) {
      const result = await response.json();
      if (result?.success === true) {
        inquiry.reset();
        for (const field of fields) field.removeAttribute('aria-invalid');
        inquiryStatus.textContent = 'Your inquiry has been submitted successfully!';
        return;
      }
    }
    const errors = {
      400: 'Check your entries and verify again.',
      403: 'Verification was rejected. Please verify again.',
      413: 'Your inquiry is too large. Shorten your message and try again.',
      429: 'Too many requests. Please try again in a minute.',
      500: 'The server could not process your inquiry. Please try again later.',
      503: 'Submission is temporarily unavailable. Please try again later.'
    };
    inquiryStatus.classList.add('failed');
    inquiryStatus.textContent = errors[response.status] || 'Unexpected server response. We could not confirm submission.';
  } catch (error) {
    inquiryStatus.classList.add('failed');
    const prefix = error.name === 'AbortError' ? 'The request timed out.'
      : error.name === 'SyntaxError' ? 'Unexpected server response.'
      : 'Check your network connection.';
    inquiryStatus.textContent = prefix + ' We could not confirm submission.';
  } finally {
    clearTimeout(timeout);
  }
}

inquiry.noValidate = true;
submitButton.disabled = MAINTENANCE_MODE;
