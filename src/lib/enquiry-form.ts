// Shared behaviour of the contact, sponsorship, consultation, teardown and AI time audit forms (posts to /api/enquiry/).
const params = new URLSearchParams(location.search);
const count = (event: string) => (window as unknown as { aiffTrack?: (e: string) => void }).aiffTrack?.(event);

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-enquiry]')) {
  const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement | null;
  form.hidden = false;
  field('started')!.value = String(Date.now());
  const service = field('service') as HTMLSelectElement | null;
  const wanted = params.get('service');
  if (service && wanted && [...service.options].some((o) => o.value === wanted)) service.value = wanted;
  const msg = form.querySelector<HTMLElement>('[data-msg]')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    // The page the form is on, and a campaign tag if the link had one (?from= or ?utm_campaign=). Nothing else.
    const body = { ...Object.fromEntries(new FormData(form).entries()), page: location.pathname, from: (params.get('from') ?? params.get('utm_campaign') ?? '').toLowerCase() };
    const button = form.querySelector('button')!;
    button.disabled = true;
    msg.textContent = 'Sending…';
    try {
      const res = await fetch('/api/enquiry/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        msg.textContent = form.dataset.success ?? 'Thanks: we’ve got your message and will reply by email.';
        if (form.dataset.enquiry === 'consultation') count('consultation_submit');
        form.reset();
        field('started')!.value = String(Date.now());
      } else msg.textContent = data.error ?? 'Something went wrong. Please email us instead.';
    } catch {
      msg.textContent = 'We couldn’t reach the server. Please email us instead.';
    } finally {
      button.disabled = false;
    }
  });
}
