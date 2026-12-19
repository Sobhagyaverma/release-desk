const fail = (status, message) => Object.assign(new Error(message), { status });

export async function callModel(prompt, schema, key) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  let res, data;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    data = await res.json();
  } catch (err) {
    throw fail(502, `no usable response (${err.name})`);
  }
  if (!res.ok) {
    const badKey = res.status === 400 && /api key/i.test(data?.error?.message);
    throw fail(badKey ? 401 : res.status, `Gemini returned ${res.status}: ${data?.error?.message}`);
  }
  try {
    return JSON.parse(data.candidates[0].content.parts.map(p => p.text ?? '').join(''));
  } catch (err) {
    throw fail(502, 'reply was not JSON');
  }
}
