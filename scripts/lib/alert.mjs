// Ops alerts for scheduled jobs. One GitHub issue per alert key, labelled `ops-alert`, opened or updated
// in place (so a job failing every day makes one issue with comments, not dozens), plus an email to
// ADMIN_EMAILS through SendGrid. The repo is PUBLIC: every text is redacted (no email addresses, no tokens).
//
// From a workflow step (usually `if: failure()`):
//   node scripts/lib/alert.mjs --key weekly-send --title "Weekly newsletter send failed" --body "..."
//   node scripts/lib/alert.mjs --resolve --key supabase-paused --body "Supabase answered again."
// Needs GITHUB_TOKEN (permissions: issues: write) and GITHUB_REPOSITORY; both exist in every Actions run.
// Email is skipped quietly when SENDGRID_API_KEY or ADMIN_EMAILS is unset. Alerting never throws.

const API = 'https://api.github.com';
export const LABEL = 'ops-alert';

/** Removes email addresses, bearer/API tokens and JWT-looking strings. Exported for tests. */
export function redact(text) {
  return String(text ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\bSG\.[\w-]{10,}\.[\w-]{10,}/g, '[sendgrid-key]')
    .replace(/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, '[jwt]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[github-token]')
    .replace(/(Bearer\s+)[\w.~+/-]{12,}=*/gi, '$1[token]')
    .replace(/([?&](?:token|key|apikey|secret)=)[^&\s]+/gi, '$1[redacted]')
    .slice(0, 6000);
}

export const markerFor = (key) => `<!-- ops-alert-key: ${String(key).replace(/[^\w.-]/g, '-')} -->`;

function runUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  return GITHUB_RUN_ID ? `${GITHUB_SERVER_URL ?? 'https://github.com'}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : '';
}

async function gh(path, init = {}) {
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'aiff-ops', ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`GitHub ${init.method ?? 'GET'} ${path}: ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function findOpen(repo, key) {
  const marker = markerFor(key);
  const issues = await gh(`/repos/${repo}/issues?state=open&labels=${LABEL}&per_page=100`);
  return issues.find((i) => (i.body ?? '').includes(marker));
}

async function email(subject, body) {
  const key = process.env.SENDGRID_API_KEY;
  const to = (process.env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!key || !to.length) return false;
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: to.map((e) => ({ to: [{ email: e }] })),
      from: { email: process.env.SENDGRID_FROM_EMAIL || 'info@aifounderfiles.com', name: process.env.SENDGRID_FROM_NAME || 'AI Founder Files' },
      subject: `[AI Founder Files] ${subject}`,
      content: [{ type: 'text/plain', value: body }],
    }),
  });
  // Say so when SendGrid refuses it: a dropped alert email is otherwise invisible.
  if (!res.ok) console.log(`::warning::SendGrid refused the alert email (${res.status}): ${redact(await res.text()).slice(0, 300)}`);
  else console.log(`SendGrid accepted the alert email (message id ${res.headers?.get?.('x-message-id') ?? 'not given'}).`);
  return res.ok;
}

/** Opens or updates the alert issue for `key` and emails the admins. Returns the issue URL (or '' if GitHub was unavailable). */
export async function raiseAlert({ key, title, body, emailAdmins = true }) {
  const repo = process.env.GITHUB_REPOSITORY;
  const text = redact(body);
  const run = runUrl();
  const stamped = `${text}\n\n${run ? `Run: ${run}\n` : ''}Time: ${new Date().toISOString()}`;
  let url = '';
  try {
    if (repo && process.env.GITHUB_TOKEN) {
      const open = await findOpen(repo, key);
      if (open) {
        await gh(`/repos/${repo}/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body: `Still happening.\n\n${stamped}` }) });
        url = open.html_url;
      } else {
        const created = await gh(`/repos/${repo}/issues`, {
          method: 'POST',
          body: JSON.stringify({ title: redact(title), labels: [LABEL], body: `${markerFor(key)}\n${stamped}\n\nThis issue closes itself when the job next succeeds, where the job supports that.` }),
        });
        url = created.html_url;
      }
    } else {
      console.log(`::warning::No GITHUB_TOKEN/GITHUB_REPOSITORY, so no ops-alert issue for "${key}".`);
    }
  } catch (err) {
    console.log(`::warning::Could not write the ops-alert issue: ${redact(err.message)}`);
  }
  if (emailAdmins) {
    try {
      await email(redact(title), `${stamped}${url ? `\n\nIssue: ${url}` : ''}`);
    } catch (err) {
      console.log(`::warning::Could not email the alert: ${redact(err.message)}`);
    }
  }
  console.log(`::error title=${redact(title).replace(/[\r\n]/g, ' ')}::${text.split('\n')[0]}`);
  return url;
}

/** Closes the open alert issue for `key`, if any, with a note. */
export async function resolveAlert({ key, body = 'Resolved: the job succeeded.' }) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GITHUB_TOKEN) return false;
  try {
    const open = await findOpen(repo, key);
    if (!open) return false;
    await gh(`/repos/${repo}/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body: redact(body) }) });
    await gh(`/repos/${repo}/issues/${open.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
    return true;
  } catch (err) {
    console.log(`::warning::Could not close the ops-alert issue: ${redact(err.message)}`);
    return false;
  }
}

// CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const get = (name) => {
    const i = args.indexOf(`--${name}`);
    return i === -1 ? undefined : args[i + 1];
  };
  const key = get('key');
  if (!key) {
    console.error('Usage: alert.mjs --key <key> [--title <title>] [--body <text>] [--resolve] [--no-email]');
    process.exit(2);
  }
  if (args.includes('--resolve')) await resolveAlert({ key, body: get('body') });
  else await raiseAlert({ key, title: get('title') ?? `Ops alert: ${key}`, body: get('body') ?? 'A scheduled job failed. See the run log.', emailAdmins: !args.includes('--no-email') });
}
