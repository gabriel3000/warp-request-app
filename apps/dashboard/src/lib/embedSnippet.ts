// Generates the copy-paste HTML a client drops into their website.
// It's plain HTML + a few lines of vanilla JS so it works on any site builder
// or static page, with no framework and no build step.

export interface EmbedOptions {
  apiUrl: string
  formId: string
  turnstileSiteKey: string
}

export function buildEmbedSnippet({ apiUrl, formId, turnstileSiteKey }: EmbedOptions): string {
  const endpoint = `${apiUrl.replace(/\/$/, '')}/api/forms/${formId}/submit`
  const elId = `warp-form-${formId}`

  return `<form id="${elId}" class="warp-form">
  <label>Name
    <input name="name" required maxlength="200" autocomplete="name">
  </label>
  <label>Email
    <input name="email" type="email" required maxlength="254" autocomplete="email">
  </label>
  <label>Message
    <textarea name="message" required maxlength="5000" rows="5"></textarea>
  </label>

  <!-- Spam trap: hidden from people, irresistible to bots. Leave it empty. -->
  <div aria-hidden="true" style="position:absolute;left:-9999px">
    <input name="website" tabindex="-1" autocomplete="off">
  </div>

  <div class="cf-turnstile" data-sitekey="${turnstileSiteKey}"></div>
  <button type="submit">Send message</button>
  <p class="warp-form-status" role="status" aria-live="polite"></p>
</form>

<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
(function () {
  var form = document.getElementById(${JSON.stringify(elId)});
  var status = form.querySelector('.warp-form-status');
  var button = form.querySelector('button[type="submit"]');

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    button.disabled = true;
    status.textContent = 'Sending…';

    fetch(${JSON.stringify(endpoint)}, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (res.ok) {
            form.reset();
            status.textContent = 'Thanks! Your message has been sent.';
          } else {
            status.textContent = data.fields ? Object.values(data.fields).join(' ') : data.error;
          }
        });
      })
      .catch(function () {
        status.textContent = 'Something went wrong. Please try again.';
      })
      .finally(function () {
        button.disabled = false;
        // Turnstile tokens are single-use; get a fresh one for the next attempt.
        if (window.turnstile) window.turnstile.reset(form.querySelector('.cf-turnstile'));
      });
  });
})();
</script>`
}
