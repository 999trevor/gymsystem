// ── Element refs ──────────────────────────────────────────────────
const shell         = document.querySelector('.auth-shell');
const form          = document.querySelector('#auth-form');
const fieldFullname = document.querySelector('#field-fullname');
const fieldConfirm  = document.querySelector('#field-confirm');
const forgotWrap    = document.querySelector('#forgot-wrap');
const fullName      = document.querySelector('#full-name');
const email         = document.querySelector('#email');
const password      = document.querySelector('#password');
const confirmPw     = document.querySelector('#confirm-password');
const submitBtn     = document.querySelector('#auth-submit');
const btnLabel      = document.querySelector('.btn-label');
const switchMode    = document.querySelector('#switch-mode');
const eyebrow       = document.querySelector('#auth-eyebrow');
const title         = document.querySelector('#auth-title');
const subtitle      = document.querySelector('#auth-subtitle');
const formError     = document.querySelector('#form-error');
const forgotBtn     = document.querySelector('#forgot-password');

const errors = {
  fullname: document.querySelector('#error-fullname'),
  email:    document.querySelector('#error-email'),
  password: document.querySelector('#error-password'),
  confirm:  document.querySelector('#error-confirm'),
};

let isSignup = false;

// ── Mode switching ────────────────────────────────────────────────
function setMode(signup) {
  isSignup = signup;

  fieldFullname.classList.toggle('field-hidden', !signup);
  fieldConfirm.classList.toggle('field-hidden',  !signup);
  forgotWrap.classList.toggle('field-hidden',     signup);

  if (signup) {
    fieldFullname.style.maxHeight = fieldFullname.scrollHeight + 'px';
    fieldConfirm.style.maxHeight  = fieldConfirm.scrollHeight  + 'px';
  } else {
    fieldFullname.style.maxHeight = null;
    fieldConfirm.style.maxHeight  = null;
  }

  fullName.required  = signup;
  confirmPw.required = signup;

  eyebrow.textContent  = signup ? 'Join Pulse'                              : 'Welcome back';
  title.textContent    = signup ? 'Create your member account'              : 'Sign in to your portal';
  subtitle.textContent = signup ? 'Start tracking your fitness journey.'    : 'Your gym activity is waiting.';
  btnLabel.textContent = signup ? 'Create account'                          : 'Sign in';
  switchMode.innerHTML = signup
    ? 'Already a member? <strong>Sign in</strong>'
    : 'New to Pulse? <strong>Create a member account</strong>';

  password.autocomplete = signup ? 'new-password' : 'current-password';
  document.title = signup ? 'Join Pulse | Member Portal' : 'Member Sign in | Pulse Gym';

  clearAllErrors();
}

switchMode.addEventListener('click', () => setMode(!isSignup));

// ── Password visibility toggles ───────────────────────────────────
function makeToggle(buttonId, inputEl) {
  const btn       = document.querySelector(`#${buttonId}`);
  const svgOpen   = btn.querySelector('svg:first-of-type');
  const svgClosed = btn.querySelector('svg:last-of-type');
  btn.addEventListener('click', () => {
    const visible     = inputEl.type === 'text';
    inputEl.type      = visible ? 'password' : 'text';
    svgOpen.hidden    = !visible;
    svgClosed.hidden  = visible;
    btn.setAttribute('aria-label', visible ? 'Show password' : 'Hide password');
  });
}

makeToggle('toggle-password', password);
makeToggle('toggle-confirm',  confirmPw);

// ── Inline validation ─────────────────────────────────────────────
function showFieldError(key, message) {
  const el = errors[key];
  el.textContent = message;
  el.classList.toggle('visible', !!message);
  const inputEl = { fullname: fullName, email, password, confirm: confirmPw }[key];
  if (inputEl) {
    inputEl.classList.toggle('input-error', !!message);
    inputEl.classList.toggle('input-ok',    !message && inputEl.value.length > 0);
  }
}

function clearAllErrors() {
  Object.keys(errors).forEach((key) => showFieldError(key, ''));
  formError.textContent = '';
  formError.style.color = '';
  [fullName, email, password, confirmPw].forEach((el) => el.classList.remove('input-error', 'input-ok'));
}

function validateForm() {
  let valid = true;
  if (isSignup && !fullName.value.trim()) {
    showFieldError('fullname', 'Please enter your full name.');
    valid = false;
  }
  if (!email.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    showFieldError('email', 'Enter a valid email address.');
    valid = false;
  }
  if (password.value.length < 8) {
    showFieldError('password', 'Password must be at least 8 characters.');
    valid = false;
  }
  if (isSignup && confirmPw.value !== password.value) {
    showFieldError('confirm', 'Passwords do not match.');
    valid = false;
  }
  return valid;
}

fullName.addEventListener('input',  () => showFieldError('fullname', ''));
email.addEventListener('input',     () => showFieldError('email',    ''));
password.addEventListener('input',  () => showFieldError('password', ''));
confirmPw.addEventListener('input', () => {
  if (confirmPw.value && confirmPw.value !== password.value) {
    showFieldError('confirm', 'Passwords do not match.');
  } else {
    showFieldError('confirm', '');
  }
});

// ── Loading state ─────────────────────────────────────────────────
function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.classList.toggle('loading', loading);
}

// ── Form submit ───────────────────────────────────────────────────
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAllErrors();
  if (!validateForm()) return;

  setLoading(true);
  try {
    const endpoint = isSignup ? '/api/member/signup' : '/api/member/login';
    const body = isSignup
      ? { fullName: fullName.value.trim(), email: email.value.trim(), password: password.value }
      : { email: email.value.trim(), password: password.value };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      const msg = data.error || 'Authentication failed.';
      if (msg.toLowerCase().includes('email'))    showFieldError('email', msg);
      else if (msg.toLowerCase().includes('password')) showFieldError('password', msg);
      else formError.textContent = msg;
      return;
    }

    if (isSignup) {
      setMode(false);
      formError.style.color = '#4caf7d';
      formError.textContent = 'Account created! Please sign in to continue.';
    } else {
      window.location.href = '/member-portal';
    }

  } catch {
    formError.textContent = 'Could not reach the server. Please try again.';
  } finally {
    setLoading(false);
  }
});

// ── Forgot password ───────────────────────────────────────────────
forgotBtn.addEventListener('click', () => {
  formError.textContent = 'Password reset coming soon. Contact your gym for help.';
});

// ── Init ─────────────────────────────────────────────────────────
setMode(false);
