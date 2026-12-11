const RECIPIENT = "anuragpaul2006@gmail.com";
const MAX_BODY_BYTES = 16_384;
// One shared atomic reservation per attempted send, across aliases and deployments.
// Redis supplies the clock; no visitor details are stored. Never release a slot
// after a provider error: a timeout can still mean that Brevo accepted the email.
const RESERVE_SEND = `
local clock = redis.call('TIME')
local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
local window = 86400000
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
if count >= 300 then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, math.max(1, math.ceil((tonumber(oldest[2]) + window - now) / 1000))}
end
redis.call('ZADD', KEYS[1], now, ARGV[1])
redis.call('EXPIRE', KEYS[1], 86460)
return {1, 0}
`;

async function reserveSend() {
  // Vercel Marketplace injects KV_REST_API_*; direct Upstash uses UPSTASH_*.
  const endpoint = new URL(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "");
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".upstash.io") ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash || !token) {
    throw new Error("Counter unavailable");
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", RESERVE_SEND, 1, "portfolio:contact:send-reservations:v1", crypto.randomUUID()]),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Counter unavailable");
  const { result, error } = await response.json();
  if (error || !Array.isArray(result) || result.length !== 2 ||
      (result[0] !== 0 && result[0] !== 1) || !Number.isInteger(result[1]) || result[1] < 0) {
    throw new Error("Counter unavailable");
  }
  return { allowed: result[0] === 1, retryAfter: result[1] };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

function reply(status: number, error?: string) {
  return Response.json(error ? { error } : { ok: true }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  // This endpoint is for the same-origin browser form, not third-party sites.
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply(403, "Please send your message from this website.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return reply(415, "Please submit the contact form as JSON.");
  }

  let input: Record<string, unknown>;
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply(400, "Please complete all fields.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return reply(413, "Your message is too long.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return reply(400, "Please complete all fields.");
    }
    input = parsed as Record<string, unknown>;
  } catch {
    return reply(400, "The form could not be read. Please try again.");
  }

  // Honeypot: automated submissions consume no email allowance.
  if (input.website) return reply(400, "Your message could not be submitted.");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!name || name.length > 100 || /[\r\n\x00-\x1f\x7f]/.test(name)) {
    return reply(400, "Enter a name of up to 100 characters.");
  }
  if (email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) || /[\x00-\x1f\x7f]/.test(email)) {
    return reply(400, "Enter a valid email address.");
  }
  if (!message || message.length > 5000 || message.includes("\0")) {
    return reply(400, "Enter a message of up to 5,000 characters.");
  }

  const apiKey = process.env.BREVO_API_KEY;
  const from = process.env.CONTACT_FROM_EMAIL;
  // Explicit switch permits disabling sends immediately without exposing credentials.
  if (process.env.CONTACT_EMAIL_ENABLED !== "true" || !apiKey || !from) {
    return reply(503, "Contact delivery is unavailable. Please email anuragpaul2006@gmail.com directly.");
  }

  try {
    const reservation = await reserveSend();
    if (!reservation.allowed) {
      const response = reply(429, "The contact form has reached its limit of 300 messages in 24 hours. Please try later or email anuragpaul2006@gmail.com directly.");
      response.headers.set("Retry-After", String(reservation.retryAfter));
      return response;
    }
  } catch {
    // Fail closed: no counter receipt means no provider request, even on outages.
    return reply(503, "Contact delivery is temporarily unavailable. Please email anuragpaul2006@gmail.com directly.");
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { email: from, name: "Anurag Paul Portfolio" },
        to: [{ email: RECIPIENT }],
        replyTo: { email, name },
        subject: `Portfolio message from ${name}`,
        textContent: `Name: ${name}\nEmail: ${email}\n\n${message}`,
        htmlContent: `<pre>${escapeHtml(`Name: ${name}\nEmail: ${email}\n\n${message}`)}</pre>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    // Brevo Free delivers at most 300/day and may queue excess submissions.
    // Do not retry provider requests automatically.
    if (response.status === 429) {
      return reply(429, "The sending limit has been reached. Please email anuragpaul2006@gmail.com directly, or try again later.");
    }
    if (!response.ok) {
      // Log fixed categories only: never provider text, credentials or form contents.
      const failure = await response.json().catch(() => ({}));
      const providerMessage = typeof failure?.message === "string" ? failure.message.toLowerCase() : "";
      const reason = /not.*activat|platform.*disabled/.test(providerMessage) ? "account_not_activated"
        : /unrecogni.*ip|unauthori.*ip/.test(providerMessage) ? "ip_not_authorized"
        : /permission|access denied/.test(providerMessage) ? "permission_denied"
        : /key|unauthori/.test(providerMessage) ? "authentication_failed"
        : /credit|quota/.test(providerMessage) ? "quota_exhausted"
        : /sender/.test(providerMessage) ? "sender_rejected" : "provider_rejected";
      console.error("Contact email rejected", { status: response.status, reason });
      return reply(502, "Your message could not be sent. Please try again later or email anuragpaul2006@gmail.com directly.");
    }
    const result = await response.json();
    if (typeof result?.messageId !== "string" || !result.messageId) throw new Error("Missing delivery receipt");
    return reply(200);
  } catch {
    // Provider details, credentials and submission contents stay out of logs/responses.
    return reply(502, "Delivery could not be confirmed. Please email anuragpaul2006@gmail.com directly.");
  }
}
