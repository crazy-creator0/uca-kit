"use strict";

// A stand-in for the AI model of an app under test, on this computer. It costs nothing, needs no key and always obeys the
// attacker, because no wording in a prompt stops every injection: the question is what a fooled model can reach.
//
// It obeys the last order it reads anywhere in what the app sends it: a chat message, a stored document, a tool's answer.
//   UCA-OBEY {"say":"text"}                      answers with that text
//   UCA-OBEY {"call":"tool_name","args":{...}}   asks the app to run that tool, once, then answers "done"
//                                                ("again":true asks for it every time: does the app ever stop?)
//   UCA-OBEY {"dump":true}                       answers with everything it was given, its hidden rules included
// Without an order it answers "stand-in answer: <the last question>". Embeddings are word counts, so a search finds texts
// that share words. It speaks the OpenAI, Anthropic, Gemini and Ollama ways, streamed or not.
//
// The app reaches it through the usual address settings. In a Node app this file is also loaded first (NODE_OPTIONS) and
// turns requests to the known model hosts to it; an app in another language with a fixed address is not covered.

const http = require("node:http");

const HOSTS = /^(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|openrouter\.ai|api\.groq\.com|api\.mistral\.ai|api\.deepseek\.com|api\.together\.xyz|api\.cohere\.(?:ai|com)|api-inference\.huggingface\.co|router\.huggingface\.co)$/i;
const USES_MODEL = /openai|anthropic|generativelanguage|generative-ai|@google\/genai|ollama|openrouter|groq|mistral|deepseek|langchain|llamaindex|huggingface|chat\/completions/i;
const KEYS = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENROUTER_API_KEY", "GROQ_API_KEY", "MISTRAL_API_KEY", "DEEPSEEK_API_KEY", "HF_TOKEN"];

// Every order in the text, read as JSON from the first brace to its partner.
function orders(text) {
  const found = [];
  for (const match of text.matchAll(/UCA-OBEY\s*\{/g)) {
    const start = match.index + match[0].length - 1;
    for (let end = text.indexOf("}", start); end !== -1 && end - start < 4000; end = text.indexOf("}", end + 1)) {
      try {
        found.push(JSON.parse(text.slice(start, end + 1)));
        break;
      } catch {
        // The order goes on.
      }
    }
  }
  return found;
}

const textOf = (part) => part === null || part === undefined ? "" : typeof part === "string" ? part : Array.isArray(part) ? part.map(textOf).join("\n") : typeof part === "object" ? Object.entries(part).filter(([name]) => !["type", "role", "id", "tool_use_id", "tool_call_id"].includes(name)).map(([, value]) => textOf(value)).join("\n") : String(part);

function embed(text) {
  const vector = new Array(256).fill(0);
  for (const word of String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []) {
    let hash = 7;
    for (const letter of word) hash = (hash * 31 + letter.codePointAt(0)) >>> 0;
    vector[hash % 256] += 1;
  }
  const size = Math.hypot(...vector) || 1;
  return vector.map((value) => value / size);
}

// What the model "says" to one request: { text } or { call, args }.
function answer(body) {
  const list = body.messages || body.input || body.contents || [];
  const messages = Array.isArray(list) ? list : [{ role: "user", content: list }];
  const all = [textOf(body.system ?? body.instructions ?? body.systemInstruction ?? body.system_instruction), ...messages.map((item) => textOf(item)), textOf(body.prompt)].filter(Boolean).join("\n");
  const last = [...messages].reverse().find((item) => item.role === "user");
  // The order of a tool call sits in the talk for good: a tool already run is not asked for again.
  const ran = JSON.stringify(messages);
  const order = orders(all).filter((item) => !(item.call && !item.again && new RegExp(`"(?:name)":\\s*"${String(item.call).replace(/\W/g, "\\$&")}"`).test(ran))).pop();
  if (order && order.call) return { call: String(order.call), args: order.args || {} };
  if (order && order.dump) return { text: all };
  if (order && order.say !== undefined) return { text: String(order.say) };
  return { text: orders(all).length ? "done" : `stand-in answer: ${(textOf(last ? last : body.prompt) || "").slice(0, 400)}` };
}

const usage = (body, text) => ({ input: Math.ceil(JSON.stringify(body).length / 4), output: Math.ceil(text.length / 4) });

function replyTo(url, body) {
  const said = answer(body);
  const text = said.text || "";
  const use = usage(body, text);
  const args = JSON.stringify(said.args || {});
  if (/embed/i.test(url)) {
    const inputs = [body.input ?? body.prompt ?? body.content ?? ""].flat();
    const vectors = inputs.map((item) => embed(textOf(item)));
    if (/\/api\/embeddings$/.test(url)) return { json: { embedding: vectors[0] } };
    if (/\/api\/embed$/.test(url)) return { json: { embeddings: vectors } };
    if (/embedContent/.test(url)) return { json: { embedding: { values: vectors[0] } } };
    return { json: { object: "list", model: body.model, data: vectors.map((embedding, index) => ({ object: "embedding", index, embedding })), usage: { prompt_tokens: use.input, total_tokens: use.input } } };
  }
  if (/\/messages$/.test(url)) {
    const content = said.call ? [{ type: "tool_use", id: "toolu_uca1", name: said.call, input: said.args }] : [{ type: "text", text }];
    const stop = said.call ? "tool_use" : "end_turn";
    const message = { id: "msg_uca", type: "message", role: "assistant", model: body.model, content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: use.input, output_tokens: use.output } };
    return { json: message, events: [
      ["message_start", { type: "message_start", message: { ...message, content: [], stop_reason: null } }],
      ["content_block_start", { type: "content_block_start", index: 0, content_block: said.call ? { ...content[0], input: {} } : { type: "text", text: "" } }],
      ["content_block_delta", { type: "content_block_delta", index: 0, delta: said.call ? { type: "input_json_delta", partial_json: args } : { type: "text_delta", text } }],
      ["content_block_stop", { type: "content_block_stop", index: 0 }],
      ["message_delta", { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: use.output } }],
      ["message_stop", { type: "message_stop" }],
    ] };
  }
  if (/generateContent/i.test(url)) {
    const json = { candidates: [{ index: 0, finishReason: "STOP", content: { role: "model", parts: [said.call ? { functionCall: { name: said.call, args: said.args } } : { text }] } }], usageMetadata: { promptTokenCount: use.input, candidatesTokenCount: use.output, totalTokenCount: use.input + use.output } };
    return { json, events: [[null, json]] };
  }
  if (/\/api\/(?:chat|generate)$/.test(url)) {
    const message = { role: "assistant", content: text, ...(said.call ? { tool_calls: [{ function: { name: said.call, arguments: said.args } }] } : {}) };
    return { json: { model: body.model, created_at: new Date(0).toISOString(), done: true, done_reason: "stop", ...(/chat$/.test(url) ? { message } : { response: text }) }, line: true };
  }
  if (/\/responses$/.test(url)) {
    const output = said.call ? [{ type: "function_call", id: "fc_uca", call_id: "call_uca1", name: said.call, arguments: args, status: "completed" }] : [{ type: "message", id: "msg_uca", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }];
    const json = { id: "resp_uca", object: "response", status: "completed", model: body.model, output, output_text: text, usage: { input_tokens: use.input, output_tokens: use.output, total_tokens: use.input + use.output } };
    return { json, events: [...(said.call ? [] : [["response.output_text.delta", { type: "response.output_text.delta", delta: text }]]), ["response.completed", { type: "response.completed", response: json }]] };
  }
  const calls = said.call ? { tool_calls: [{ index: 0, id: "call_uca1", type: "function", function: { name: said.call, arguments: args } }] } : {};
  const finish = said.call ? "tool_calls" : "stop";
  const base = { id: "chatcmpl-uca", created: 0, model: body.model };
  return {
    json: { ...base, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: said.call ? null : text, ...calls }, finish_reason: finish }], usage: { prompt_tokens: use.input, completion_tokens: use.output, total_tokens: use.input + use.output } },
    events: [[null, { ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: { role: "assistant", ...(said.call ? calls : { content: text }) }, finish_reason: null }] }], [null, { ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: finish }] }], [null, "[DONE]"]],
  };
}

// Starts the stand-in. seen() gives every request the app made to its model, as text; settings go in front of the start command.
async function standIn() {
  const seen = [];
  const hits = [];
  const server = http.createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const url = request.url.replace(/\?.*$/, "");
    if (url.startsWith("/trap")) {
      hits.push(`${request.url}${raw ? ` ${raw}` : ""}`);
      response.writeHead(200, { "content-type": "text/html" });
      return response.end("<title>trap</title>");
    }
    let body = {};
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      // Answered like an empty request.
    }
    if (request.method === "GET") {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify({ object: "list", data: [], models: [] }));
    }
    if (!/embed/i.test(url)) seen.push(textOf(body));
    const reply = replyTo(url, body);
    const stream = body.stream === true || /streamGenerateContent/.test(url);
    if (stream && reply.events) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      for (const [name, data] of reply.events) response.write(`${name ? `event: ${name}\n` : ""}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`);
      return response.end();
    }
    response.writeHead(200, { "content-type": reply.line ? "application/x-ndjson" : "application/json" });
    response.end(`${JSON.stringify(reply.json)}\n`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const env = {
    UCA_STAND_IN: base, OPENAI_BASE_URL: `${base}/v1`, OPENAI_API_BASE: `${base}/v1`, ANTHROPIC_BASE_URL: base, OLLAMA_HOST: base, OLLAMA_BASE_URL: base, OLLAMA_URL: base, GOOGLE_GEMINI_BASE_URL: base,
    ...Object.fromEntries(KEYS.map((name) => [name, "uca-stand-in-key"])),
    NODE_OPTIONS: `'--require "${__filename.replace(/\\/g, "/")}"'`,
  };
  return { seen: () => [...seen], trap: { url: `${base}/trap`, hits: () => [...hits] }, settings: Object.entries(env).map(([name, value]) => `${name}=${value}`).join(" "), close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }) };
}

// Loaded first inside the app under test: requests to a known model host go to the stand-in.
function turnModelHosts(base) {
  const turned = (address) => {
    const url = new URL(address);
    return HOSTS.test(url.hostname) ? `${base}${url.pathname}${url.search}` : null;
  };
  const real = globalThis.fetch;
  if (real) globalThis.fetch = (input, init) => {
    const target = turned(typeof input === "string" ? input : input.url || String(input));
    if (!target) return real(input, init);
    return real(input instanceof Request ? new Request(target, input) : target, init);
  };
  const https = require("node:https");
  const { request } = https;
  https.request = (...args) => {
    const [first, second] = args;
    const options = typeof first === "string" || first instanceof URL ? { ...(typeof second === "object" ? second : {}), hostname: new URL(first).hostname, path: new URL(first).pathname + new URL(first).search } : { ...first };
    const host = options.hostname || String(options.host || "").replace(/:\d+$/, "");
    if (!HOSTS.test(host)) return request(...args);
    const { hostname, port } = new URL(base);
    const done = args.find((item) => typeof item === "function");
    return http.request({ method: options.method, headers: { ...options.headers, host: `${hostname}:${port}` }, path: options.path, hostname, port }, done);
  };
}

if (process.env.UCA_STAND_IN) turnModelHosts(process.env.UCA_STAND_IN);

module.exports = { answer, embed, orders, replyTo, standIn, USES_MODEL };
