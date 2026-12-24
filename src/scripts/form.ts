import { CONFIG, type ContactFormData } from './form-types.js';
import { validators } from './form-validators.js';
import { sanitize } from './form-utils.js';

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

  const startLock = () => localStorage.setItem(CONFIG.LOCK_KEY, Date.now().toString());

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
      setFieldError(
        privacyField,
        "Conferma di aver letto l'Informativa sulla Privacy per continuare.",
      );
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
  const clearStatus = () => {
    statusDiv.textContent = '';
    statusDiv.className = '';
  };

  const showSuccessUI = () => {
    contactForm.style.display = 'none';
    successScreen.hidden = false;
    successScreen.classList.add('active');
    clearStatus();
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

  const focusFirstInvalid = () => {
    contactForm.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  };

  /**
   * Status
   */
  const updateStatus = (msg: string, type: 'error' | 'success' | 'pending') => {
    statusDiv.textContent = msg;
    statusDiv.className = '';
    statusDiv.classList.add('active', type);
  };

  const invalidMessage = 'Correggi gli errori prima di inviare.';

  // The summary must not outlive the errors it summarises.
  const clearSummary = () => {
    if (statusDiv.textContent !== invalidMessage) return;
    if (contactForm.querySelector('[aria-invalid="true"]')) return;
    clearStatus();
  };

  // Typing during a send would be wiped by the reset that follows it.
  const setTextLocked = (locked: boolean) => {
    for (const field of [nameField, emailField, messageField]) field.readOnly = locked;
  };

  // The pressed button disappears with the form, so focus moves to the confirmation.
  const focusSuccess = () => successScreen.querySelector<HTMLElement>('h2')?.focus();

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
   * Success: the same ending for a real send and for a silently dropped bot.
   */
  const completeSubmission = () => {
    startLock();
    resetFormUI();
    showSuccessUI();
    focusSuccess();
  };

  /**
   * Preselect
   */
  const wantedSubject = new URLSearchParams(window.location.search).get('subject');
  if ([...fields.subject.options].some((option) => option.value === wantedSubject)) {
    fields.subject.value = wantedSubject ?? '';
  }

  /**
   * Submit
   */
  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const formData = new FormData(contactForm);
    const botField = formData.get('bot-field') as string;

    if (botField) {
      completeSubmission();
      return;
    }

    // Validate first: a person pressing send on an empty form must see errors, not a fake success.
    if (!validateFormUI()) {
      updateStatus(invalidMessage, 'error');
      focusFirstInvalid();
      return;
    }

    const now = Date.now();
    const timeToFill = (now - formLoadTime) / 1000;

    if (timeToFill < CONFIG.MIN_FILL_TIME_SECONDS) {
      completeSubmission();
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
    updateStatus('Invio in corso…', 'pending');
    setTextLocked(true);
    setSubmitAvailable(false);
    submitButton.setAttribute('aria-busy', 'true');
    submitButton.classList.add('loading');
    submitButton.textContent = 'Invio in corso…';

    try {
      const res = await fetch(
        'https://yeawb5yjfmqiz5bd7m2ehwqfem0gtqcw.lambda-url.eu-south-1.on.aws/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(CONFIG.REQUEST_TIMEOUT_MS),
        },
      );

      if (!res.ok) throw new Error();

      completeSubmission();
      formLoadTime = Date.now();
    } catch {
      updateStatus('Impossibile inviare il messaggio. Riprova più tardi.', 'error');
    } finally {
      isSubmitting = false;
      setTextLocked(false);
      submitButton.removeAttribute('aria-busy');
      submitButton.classList.remove('loading');
      submitButton.textContent = originalText;
      setSubmitAvailable(!hasActiveLock());
    }
  };

  /**
   * Events
   */
  Object.entries(fields).forEach(([key, field]) => {
    field.addEventListener('input', () => {
      // Clear a shown error as soon as the value is valid. Clearing it on blur moves the page
      // under the pointer, and the click that caused the blur is lost.
      if (field.getAttribute('aria-invalid') === 'true') {
        validateFieldUI(key as keyof typeof fields);
        clearSummary();
      }
      if (key === 'message') updateCounter();
    });

    field.addEventListener('blur', () => {
      validateFieldUI(key as keyof typeof fields);
    });
  });

  // Checkbox needs its own listener since it's not part of `fields`
  privacyField.addEventListener('change', () => {
    validatePrivacyUI();
    clearSummary();
  });

  window.addEventListener('beforeunload', (event) => {
    if (fields.message.value.trim()) event.preventDefault();
  });

  /**
   * Init
   */
  if (hasActiveLock()) {
    showSuccessUI();
  } else {
    showFormUI();
  }

  contactForm.addEventListener('submit', handleSubmit);

  setSubmitAvailable(!hasActiveLock());
  updateCounter();
}
