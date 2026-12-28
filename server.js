
const http = require("http");

const PORT = process.env.PORT || 3000;

const MODELS = {
  qwen: "qwen/qwen2.5-coder-32b-instruct",
  gemma: "google/gemma-3-27b-it"
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }

  if (req.method !== "POST") {
    res.writeHead(405, cors);
    return res.end("Use POST");
  }

  let raw = "";

  req.on("data", c => {
    raw += c;
    if (raw.length > 200000) req.destroy();
  });

  req.on("end", async () => {
    try {
      const body = JSON.parse(raw || "{}");

      const messages = (
        Array.isArray(body.messages) ? body.messages : []
      )
        .filter(m =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string"
        )
        .slice(-12);

      const selectedModel = MODELS[body.model] || MODELS.qwen;

      const r = await fetch(
        "https://integrate.api.nvidia.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.NVIDIA_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: selectedModel,
            messages: [
              {
                role: "system",
                content: "You are CODER, a friendly coding helper. Give clear explanations and complete code in fenced blocks."
              },
              ...messages,
            ],
            max_tokens: 1024,
            temperature: 0.3,
          }),
        }
      );

      const data = await r.json();

      if (!r.ok) {
        res.writeHead(502, {
          ...cors,
          "Content-Type": "application/json"
        });
        return res.end(JSON.stringify({
          error: data?.error?.message || "NVIDIA request failed",
          status: r.status
        }));
      }

      const text =
        data?.choices?.[0]?.message?.content ?? "No answer. Try again.";

      res.writeHead(200, {
        ...cors,
        "Content-Type": "application/json"
      });

      res.end(JSON.stringify({ text }));

    } catch (e) {
      res.writeHead(500, {
        ...cors,
        "Content-Type": "application/json"
      });

      res.end(JSON.stringify({ error: "Server error" }));
    }
  });
}).listen(PORT);
