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

const submitButton = inquiry.querySelector('button');
const buttonLabel = submitButton.querySelector('span');
const idleLabel = buttonLabel.textContent;

function setSending(sending) {
  submitButton.disabled = sending;
  buttonLabel.textContent = sending ? 'Sending…' : idleLabel;
  for (const field of fields) field.disabled = sending;
}

inquiry.addEventListener('submit', async event => {
  event.preventDefault();
  if (MAINTENANCE_MODE || submitButton.disabled) return;
  const invalid = fields.filter(field => !validateField(field));
  if (invalid.length) {
    inquiryStatus.textContent = '';
    invalid[0].focus();
    return;
  }

  const payload = {
    name: inquiry.querySelector('#project-client').value.trim(),
    email: inquiry.querySelector('#project-email').value.trim(),
    service: inquiry.querySelector('#project-service').value,
    budget: inquiry.querySelector('#project-budget').value,
    message: inquiry.querySelector('#project-description').value.trim()
  };

  setSending(true);
  inquiryStatus.classList.remove('failed');
  inquiryStatus.textContent = 'Sending your test inquiry…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(SUPABASE_REST_URL + 'inquiries', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: 'error'
    });
    if (!response.ok) {
      inquiryStatus.classList.add('failed');
      inquiryStatus.textContent = 'The server rejected your inquiry. Your entries are still here. Please try again later.';
      return;
    }
    inquiry.reset();
    for (const field of fields) field.removeAttribute('aria-invalid');
    inquiryStatus.textContent = 'Your test inquiry was submitted successfully.';
  } catch {
    inquiryStatus.classList.add('failed');
    inquiryStatus.textContent = 'We could not confirm delivery. Your entries are still here. Check your connection before retrying.';
  } finally {
    clearTimeout(timeout);
    setSending(false);
  }
});
inquiry.noValidate = true;
setSending(false);
