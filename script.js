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

inquiry.addEventListener('submit', event => {
  event.preventDefault();
  const invalid = fields.filter(field => !validateField(field));
  if (invalid.length) {
    inquiryStatus.textContent = '';
    invalid[0].focus();
    return;
  }
  inquiryStatus.textContent = 'Demo mode. Your inquiry was not sent or saved.';
});
inquiry.noValidate = true;
inquiry.querySelector('button').disabled = false;
