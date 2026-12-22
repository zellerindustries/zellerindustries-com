import { CONFIG, type ContactFormData } from './form-types.js';
import { validators } from './form-validators.js';
import { debounce, sanitize } from './form-utils.js';

/* ==========================================
   FORM INITIALIZATION
========================================== */

export function initForm(): void {
  let formLoadTime = Date.now();

  /**
   * DOM Elements (check if exist)
   */
  const contactForm = document.getElementById('contact-form') as HTMLFormElement | null;
  const submitButton = document.getElementById('submit-btn') as HTMLButtonElement | null;
  const statusDiv = document.getElementById('form-status') as HTMLDivElement | null;
  const successScreen = document.getElementById('form-success') as HTMLDivElement | null;

  // Exit early if form or required elements do not exist
  if (!contactForm || !submitButton || !statusDiv || !successScreen) {
    console.warn('Contact form script loaded, but no form found on this page.');
    return;
  }

  // True while a request is in flight, so a second press cannot send twice.
  let isSubmitting = false;

  /**
   * Fields (safe binding including select element)
   */
  const nameField = contactForm.querySelector('#name') as HTMLInputElement | null;
  const emailField = contactForm.querySelector('#email') as HTMLInputElement | null;
  const subjectField = contactForm.querySelector('#subject') as HTMLSelectElement | null;
  const messageField = contactForm.querySelector('#message') as HTMLTextAreaElement | null;
  const privacyField = contactForm.querySelector('#privacy') as HTMLInputElement | null;

  if (!nameField || !emailField || !subjectField || !messageField || !privacyField) {
    console.warn('Contact form fields not found — script will not initialize.');
    return;
  }

  // Text/select fields validated via .value — checkbox handled separately via .checked
  const fields = {
    name: nameField,
    email: emailField,
    subject: subjectField,
    message: messageField,
  };

  /**
   * Helpers
   */
  const getRemainingLockTime = () => {
    const last = localStorage.getItem(CONFIG.LOCK_KEY);
    if (!last) return 0;
    return Math.max(0, CONFIG.LOCK_DURATION_MS - (Date.now() - +last));
  };

  const hasActiveLock = () => getRemainingLockTime() > 0;

  /**
   * Character Counter
   */
  let counterEl = contactForm.querySelector('.char-counter') as HTMLDivElement | null;
  if (!counterEl) {
    counterEl = document.createElement('div');
    counterEl.className = 'char-counter';
    fields.message.after(counterEl);
  }

  /**
   * UI Helpers
   */
  const setFieldError = (
    field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    message: string,
  ) => {
    const id = `${field.id}-error`;
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'input-error';
      field.after(el);
    }
    el.textContent = message;
    field.classList.add('input-invalid');
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', id);
  };

  const clearFieldError = (field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
    const id = `${field.id}-error`;
    document.getElementById(id)?.remove();
    field.classList.remove('input-invalid');
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  };

  /**
   * Validation
   */
  const isFieldValid = (name: keyof typeof fields) => !validators[name](fields[name].value.trim());

  const isPrivacyValid = () => privacyField.checked;

  const isFormValid = () =>
    Object.keys(fields).every((k) => isFieldValid(k as keyof typeof fields)) && isPrivacyValid();

  const validateFieldUI = (name: keyof typeof fields) => {
    const field = fields[name];
    const error = validators[name](field.value.trim());
    if (error) {
      setFieldError(field, error);
      return false;
    }
    clearFieldError(field);
    return true;
  };

  const validatePrivacyUI = () => {
    if (!privacyField.checked) {
      setFieldError(privacyField, 'Devi accettare la Privacy Policy per continuare.');
      return false;
    }
    clearFieldError(privacyField);
    return true;
  };

  const validateFormUI = () => {
    // map, not every: every() stops at the first invalid field, hiding the other errors.
    const fieldsValid = Object.keys(fields)
      .map((k) => validateFieldUI(k as keyof typeof fields))
      .every(Boolean);
    const privacyValid = validatePrivacyUI();
    return fieldsValid && privacyValid;
  };

  /**
   * UI State
   */
  const showSuccessUI = () => {
    contactForm.style.display = 'none';
    successScreen.hidden = false;
    successScreen.classList.add('active');
    statusDiv.textContent = '';
    statusDiv.className = '';
  };

  const showFormUI = () => {
    contactForm.style.display = '';
    successScreen.hidden = true;
    successScreen.classList.remove('active');
  };

  /**
   * Submit state
   */
  // aria-disabled, not disabled: the button stays focusable and clickable, so pressing it on an
  // incomplete form shows what is missing instead of doing nothing.
  const setSubmitAvailable = (available: boolean) => {
    submitButton.setAttribute('aria-disabled', String(!available));
  };

  const updateSubmitState = () => {
    if (hasActiveLock() || isSubmitting) return;
    setSubmitAvailable(isFormValid());
  };

  const focusFirstInvalid = () => {
    contactForm.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  };

  /**
   * Status
   */
  const updateStatus = (msg: string, type: 'error' | 'success') => {
    statusDiv.textContent = msg;
    statusDiv.className = '';
    statusDiv.classList.add('active', type);
  };

  /**
   * Counter
   */
  const updateCounter = () => {
    const len = fields.message.value.length;
    counterEl!.textContent = `${len} / ${CONFIG.MAX_MESSAGE_LENGTH}`;
    counterEl!.classList.toggle('warning', len > CONFIG.MAX_MESSAGE_LENGTH * 0.9);
  };

  /**
   * Reset
   */
  const resetFormUI = () => {
    contactForm.reset();
    Object.values(fields).forEach(clearFieldError);
    clearFieldError(privacyField);
    updateCounter();
  };

  /**
   * Fake success (bot protection)
   */
  const fakeSuccess = () => {
    localStorage.setItem(CONFIG.LOCK_KEY, Date.now().toString());
    showSuccessUI();
  };

  /**
   * Submit
   */
  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const formData = new FormData(contactForm);
    const botField = formData.get('bot-field') as string;

    if (botField) {
      fakeSuccess();
      return;
    }

    // Validate first: a person pressing send on an empty form must see errors, not a fake success.
    if (!validateFormUI()) {
      updateStatus('Correggi gli errori prima di inviare.', 'error');
      focusFirstInvalid();
      return;
    }

    const now = Date.now();
    const timeToFill = (now - formLoadTime) / 1000;

    if (timeToFill < CONFIG.MIN_FILL_TIME_SECONDS) {
      fakeSuccess();
      return;
    }

    if (hasActiveLock()) {
      updateStatus('Per favore attendi 24 ore prima di inviare un altro messaggio.', 'error');
      return;
    }

    const data: ContactFormData = {
      name: sanitize(fields.name.value.trim()),
      email: fields.email.value.trim(),
      subject: fields.subject.value,
      message: sanitize(fields.message.value.trim()),
      privacy: privacyField.checked,
      'bot-field': '',
      submission_speed: timeToFill,
    };

    const originalText = submitButton.textContent || '';

    isSubmitting = true;
    updateStatus('Invio in corso...', 'success');
    setSubmitAvailable(false);
    submitButton.setAttribute('aria-busy', 'true');
    submitButton.classList.add('loading');
    submitButton.textContent = 'Invio in corso...';

    try {
      const res = await fetch(
        'https://yeawb5yjfmqiz5bd7m2ehwqfem0gtqcw.lambda-url.eu-south-1.on.aws/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
      );

      if (!res.ok) throw new Error();

      localStorage.setItem(CONFIG.LOCK_KEY, Date.now().toString());

      resetFormUI();
      showSuccessUI();
      formLoadTime = Date.now();
    } catch {
      updateStatus('Impossibile inviare il messaggio. Riprova più tardi.', 'error');
    } finally {
      isSubmitting = false;
      submitButton.removeAttribute('aria-busy');
      submitButton.classList.remove('loading');
      submitButton.textContent = originalText;
      updateSubmitState();
    }
  };

  /**
   * Events
   */
  const debouncedUpdate = debounce(updateSubmitState, CONFIG.DEBOUNCE_MS);

  Object.entries(fields).forEach(([key, field]) => {
    field.addEventListener('input', () => {
      debouncedUpdate();
      if (key === 'message') updateCounter();
    });

    field.addEventListener('blur', () => {
      validateFieldUI(key as keyof typeof fields);
    });
  });

  // Checkbox needs its own listener since it's not part of `fields`
  privacyField.addEventListener('change', () => {
    debouncedUpdate();
    if (!privacyField.checked) {
      validatePrivacyUI();
    } else {
      clearFieldError(privacyField);
    }
  });

  /**
   * Init
   */
  if (hasActiveLock()) {
    showSuccessUI();
  } else {
    showFormUI();
  }

  contactForm.removeEventListener('submit', handleSubmit);
  contactForm.addEventListener('submit', handleSubmit);

  updateSubmitState();
  updateCounter();
}
